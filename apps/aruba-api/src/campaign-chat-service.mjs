import {randomUUID} from 'node:crypto';
import {createChatPresence} from './chat-presence.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export class CampaignChatRejected extends Error{constructor(message,status=400){super(message);this.status=status;}}
const id=(value,label)=>{if(!UUID.test(value??''))throw new CampaignChatRejected(label+' non valido');return value;};
function entry(row){return {id:row.id,campaignId:row.campaign_id,kind:row.kind,senderId:row.sender_id,senderName:row.sender_name,...(row.sender_has_avatar?{senderAvatarUrl:'/vtt/user-avatar/'+row.sender_id+'/content'}:{}),content:row.content,createdAt:new Date(row.created_at).toISOString(),...(row.kind==='roll'&&row.payload?{roll:row.payload}:{}),...(row.kind==='message'&&row.payload?.quote?{quote:row.payload.quote}:{}),...(row.kind==='attachment'&&row.payload?.attachment?{attachment:row.payload.attachment}:{}),reactions:Array.isArray(row.reactions)?row.reactions:[]};}
function privateEntry(row){return {id:row.id,campaignId:row.campaign_id,kind:row.kind,senderId:row.sender_id,senderName:row.sender_name,...(row.sender_has_avatar?{senderAvatarUrl:'/vtt/user-avatar/'+row.sender_id+'/content'}:{}),recipientId:row.recipient_id,recipientName:row.recipient_name,...(row.recipient_has_avatar?{recipientAvatarUrl:'/vtt/user-avatar/'+row.recipient_id+'/content'}:{}),content:row.content,createdAt:new Date(row.created_at).toISOString(),...(row.payload?.attachment?{attachment:row.payload.attachment}:{}),...(row.deleted_at?{deletedAt:new Date(row.deleted_at).toISOString()}: {})};}
export function createCampaignChatService({pool,presence=createChatPresence(),changes=null,chatChanges=null,privateChanges=null}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
  async function list(userId,campaignId){id(userId,'Utente');id(campaignId,'Campagna');const result=await pool.query('SELECT * FROM hollowgate_vtt.list_campaign_chat($1,$2)',[userId,campaignId]);return {messages:result.rows.map(entry)};}
  async function diceStarts(userId,campaignId){
   id(userId,'Utente');id(campaignId,'Campagna');
   const result=await pool.query('SELECT * FROM hollowgate_vtt.list_campaign_dice_starts($1,$2)',[userId,campaignId]);
   return {starts:result.rows.map(row=>({id:row.id,senderId:row.sender_id,roll:row.roll,createdAt:new Date(row.created_at).toISOString()}))};
  }
  async function startDice(userId,campaignId,body){
   id(userId,'Utente');id(campaignId,'Campagna');
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='roll'
    ||!body.roll||typeof body.roll!=='object'||Array.isArray(body.roll)
    ||!UUID.test(body.roll.id??'')||body.roll.campaignId!==campaignId
    ||body.roll.rollerId!==userId||body.roll.visibility!=='public'
    ||!Array.isArray(body.roll.sourceItems)||!Number.isFinite(body.roll.createdAt))
    throw new CampaignChatRejected('Tiro non valido');
   const result=await pool.query('SELECT hollowgate_vtt.start_campaign_dice($1,$2,$3,$4::jsonb) AS started',
    [userId,campaignId,body.roll.id,JSON.stringify(body.roll)]);
   if(result.rows[0]?.started!==true)throw new CampaignChatRejected('Tiro non autorizzato',404);
   return {started:true};
  }
 async function send(userId,campaignId,draft){id(userId,'Utente');id(campaignId,'Campagna');if(!draft||typeof draft!=='object'||Array.isArray(draft))throw new CampaignChatRejected('Messaggio non valido');const kind=draft.kind??'message';const content=kind==='attachment'?draft.attachment?.fileName:draft.content;if(!['message','roll','attachment'].includes(kind)||typeof content!=='string'||content.length>10000||kind==='message'&&!content.trim())throw new CampaignChatRejected('Messaggio non valido');const messageId=draft.id===undefined?randomUUID():id(draft.id,'Messaggio');const payload=kind==='roll'?draft.roll:kind==='attachment'?{attachment:draft.attachment}:draft.quote?{quote:draft.quote}:null;
  // Face publication is performed by the SQL AFTER INSERT trigger, atomically
  // with the actual message; there is no separate publish call or allowed flag.
  const result=await pool.query('SELECT hollowgate_vtt.insert_campaign_chat($1,$2,$3,$4,$5,$6::jsonb) AS id',[userId,campaignId,messageId,kind,content,payload===null?null:JSON.stringify(payload)]);if(result.rows[0]?.id!==messageId)throw new CampaignChatRejected('Campagna non autorizzata',404);const rows=await pool.query('SELECT * FROM hollowgate_vtt.list_campaign_chat($1,$2) WHERE id=$3',[userId,campaignId,messageId]);if(rows.rows.length!==1)throw new Error('Campaign chat write failed');return {message:entry(rows.rows[0])};}
 async function remove(userId,campaignId,messageId){id(userId,'Utente');id(campaignId,'Campagna');id(messageId,'Messaggio');const result=await pool.query('SELECT hollowgate_vtt.delete_campaign_chat_message($1,$2,$3) AS id',[userId,campaignId,messageId]);if(result.rows[0]?.id!==messageId)throw new CampaignChatRejected('Messaggio non trovato o non autorizzato',404);return {deleted:true};}
 async function clear(userId,campaignId){id(userId,'Utente');id(campaignId,'Campagna');const result=await pool.query('SELECT hollowgate_vtt.clear_campaign_chat($1,$2) AS count',[userId,campaignId]);if(!Number.isInteger(result.rows[0]?.count))throw new CampaignChatRejected('Campagna non autorizzata',404);return {cleared:result.rows[0].count};}
 async function react(userId,campaignId,messageId,char){id(userId,'Utente');id(campaignId,'Campagna');id(messageId,'Messaggio');if(typeof char!=='string'||[...char].length<1||char.length>16)throw new CampaignChatRejected('Reazione non valida');const result=await pool.query('SELECT hollowgate_vtt.toggle_campaign_chat_reaction($1,$2,$3,$4) AS reactions',[userId,campaignId,messageId,char]);if(!Array.isArray(result.rows[0]?.reactions))throw new CampaignChatRejected('Messaggio non trovato o non autorizzato',404);return {reactions:result.rows[0].reactions};}
  async function participants(userId,campaignId,markOnline=true){id(userId,'Utente');id(campaignId,'Campagna');const result=await pool.query('SELECT * FROM hollowgate_vtt.list_campaign_chat_participants($1,$2)',[userId,campaignId]);const ids=result.rows.map(row=>row.profile_id);const online=markOnline?presence.observe(campaignId,userId,ids):presence.snapshot(campaignId,ids);return {participants:result.rows.map(row=>({id:row.profile_id,name:row.display_name,isGm:row.is_gm===true,isOnline:online.has(row.profile_id),...(row.has_avatar?{avatarUrl:'/vtt/user-avatar/'+row.profile_id+'/content'}:{})}))};}
  async function presenceStream(userId,campaignId,res,verifySession,{watchOnly=false}={}){
   id(userId,'Utente');id(campaignId,'Campagna');
   // The existing authorized directory query is also the stream's membership gate.
   const initial=await participants(userId,campaignId,!watchOnly);
   if(!initial.participants.some(person=>person.id===userId))
    throw new CampaignChatRejected('Campagna non autorizzata',404);
   const disconnect=watchOnly?()=>{}:presence.connect(campaignId,userId);
   res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8',
    'cache-control':'no-store, no-transform','x-accel-buffering':'no',
    'x-content-type-options':'nosniff','referrer-policy':'no-referrer'});
    let closed=false,busy=false,dirty=false,changedPending=false;
    const pendingEvents=new Set();
    const send=async(changed=false)=>{
     if(closed)return;
     if(changed)changedPending=true;
     if(busy){dirty=true;return;}
    busy=true;
    try{
     do{
       dirty=false;
        const publishChange=changedPending;
        changedPending=false;
        const events=[...pendingEvents];pendingEvents.clear();
      if(!(await verifySession())){close();return;}
      const current=await participants(userId,campaignId,!watchOnly);
      if(closed)return;
      if(!current.participants.some(person=>person.id===userId)){close();return;}
       if(res.write(`event: presence\ndata: ${JSON.stringify(current)}\n\n`)===false){
        close();return;
       }
        if(publishChange&&res.write('event: campaign-changed\ndata: {}\n\n')===false){
         close();return;
        }
        for(const event of events){
         if(res.write(`event: ${event}\ndata: {}\n\n`)===false){close();return;}
        }
     }while(dirty&&!closed);
    }catch{close();}
    finally{busy=false;}
   };
    const unsubscribe=presence.subscribe(campaignId,()=>void send());
     const unsubscribeChanges=changes?.subscribe(campaignId,()=>void send(true))??(()=>{});
     const invalidate=event=>{pendingEvents.add(event);void send();};
     const unsubscribeChat=chatChanges?.subscribe(campaignId,()=>invalidate('chat-changed'))??(()=>{});
     const unsubscribePrivate=privateChanges?.subscribe(userId,()=>invalidate('private-chat-changed'))??(()=>{});
   const check=setInterval(()=>void send(),15000);
   // The interval validates idle credentials and sends a keepalive, not a
   // UI refresh clock. New connections and departures push immediately.
   const close=()=>{
    if(closed)return;
     closed=true;clearInterval(check);unsubscribe();unsubscribeChanges();unsubscribeChat();unsubscribePrivate();disconnect();res.end();
   };
   res.on('close',close);
   void send();
  }
 async function privateList(userId,campaignId,peerId=null){id(userId,'Utente');id(campaignId,'Campagna');if(peerId!==null)id(peerId,'Partecipante');const result=await pool.query('SELECT * FROM hollowgate_vtt.list_private_chat($1,$2,$3)',[userId,campaignId,peerId]);return {messages:result.rows.map(privateEntry)};}
 async function privateSend(userId,campaignId,draft){id(userId,'Utente');id(campaignId,'Campagna');if(!draft||typeof draft!=='object'||Array.isArray(draft))throw new CampaignChatRejected('Messaggio privato non valido');const recipientId=id(draft.recipientId,'Destinatario');const kind=draft.attachment?'attachment':'message';const content=kind==='attachment'?draft.attachment?.fileName:draft.content?.trim();if(typeof content!=='string'||!content||content.length>10000)throw new CampaignChatRejected('Messaggio privato non valido');const messageId=randomUUID();const payload=kind==='attachment'?{attachment:draft.attachment}:null;const result=await pool.query('SELECT hollowgate_vtt.insert_private_chat($1,$2,$3,$4,$5,$6,$7::jsonb) AS id',[userId,campaignId,messageId,recipientId,kind,content,payload?JSON.stringify(payload):null]);if(result.rows[0]?.id!==messageId)throw new CampaignChatRejected('Conversazione non autorizzata',404);const rows=await pool.query('SELECT * FROM hollowgate_vtt.list_private_chat($1,$2,$3) WHERE id=$4',[userId,campaignId,recipientId,messageId]);if(rows.rows.length!==1)throw new Error('Private chat write failed');return {message:privateEntry(rows.rows[0])};}
 async function privateRemove(userId,campaignId,messageId){id(userId,'Utente');id(campaignId,'Campagna');id(messageId,'Messaggio');const result=await pool.query('SELECT hollowgate_vtt.delete_private_chat_message($1,$2,$3) AS id',[userId,campaignId,messageId]);if(result.rows[0]?.id!==messageId)throw new CampaignChatRejected('Messaggio non trovato o non autorizzato',404);return {deleted:true};}
 async function privateClear(userId,campaignId,peerId){id(userId,'Utente');id(campaignId,'Campagna');id(peerId,'Partecipante');const result=await pool.query('SELECT hollowgate_vtt.clear_private_chat($1,$2,$3) AS count',[userId,campaignId,peerId]);const count=Number(result.rows[0]?.count);if(!Number.isInteger(count)||count<0)throw new CampaignChatRejected('Conversazione non autorizzata',404);return {cleared:count};}
 async function saveAttachment(userId,campaignId,body){id(userId,'Utente');id(campaignId,'Campagna');if(!body||typeof body!=='object'||Array.isArray(body)||typeof body.fileName!=='string'||body.fileName.length<1||body.fileName.length>255||typeof body.mimeType!=='string'||body.mimeType.length<1||body.mimeType.length>200||typeof body.dataBase64!=='string'||body.dataBase64.length<4||body.dataBase64.length>69905068||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.dataBase64))throw new CampaignChatRejected('Allegato non valido');const recipientId=body.recipientId===undefined||body.recipientId===null?null:id(body.recipientId,'Destinatario');const bytes=Buffer.from(body.dataBase64,'base64');if(bytes.length<1||bytes.length>52428800||bytes.toString('base64')!==body.dataBase64)throw new CampaignChatRejected('Allegato non valido');const attachmentId=randomUUID();const result=await pool.query('SELECT hollowgate_vtt.save_chat_attachment($1,$2,$3,$4,$5,$6,$7) AS saved',[userId,campaignId,attachmentId,recipientId,body.fileName,body.mimeType,bytes]);if(result.rows[0]?.saved!==true)throw new CampaignChatRejected('Allegato non autorizzato',404);return {attachment:{fileName:body.fileName,size:bytes.length,contentType:body.mimeType,bucket:'aruba-chat-attachments',assetPath:attachmentId,storage:'cloud'}};}
 async function readAttachment(userId,campaignId,attachmentId){id(userId,'Utente');id(campaignId,'Campagna');id(attachmentId,'Allegato');const result=await pool.query('SELECT * FROM hollowgate_vtt.read_chat_attachment($1,$2,$3)',[userId,campaignId,attachmentId]);const row=result.rows[0];if(!row)throw new CampaignChatRejected('Allegato non disponibile',404);if(typeof row.file_name!=='string'||typeof row.mime_type!=='string'||!Buffer.isBuffer(row.bytes)||row.bytes.length<1||row.bytes.length>52428800)throw new Error('Corrupt chat attachment');return {fileName:row.file_name,mimeType:row.mime_type,bytes:row.bytes};}
 async function removeAttachment(userId,campaignId,attachmentId){id(userId,'Utente');id(campaignId,'Campagna');id(attachmentId,'Allegato');const result=await pool.query('SELECT hollowgate_vtt.delete_chat_attachment($1,$2,$3) AS id',[userId,campaignId,attachmentId]);if(result.rows[0]?.id!==attachmentId)throw new CampaignChatRejected('Allegato non trovato o non autorizzato',404);return {deleted:true};}
   return {list,send,diceStarts,startDice,remove,clear,react,participants,presenceStream,privateList,privateSend,privateRemove,privateClear,saveAttachment,readAttachment,removeAttachment};
}
