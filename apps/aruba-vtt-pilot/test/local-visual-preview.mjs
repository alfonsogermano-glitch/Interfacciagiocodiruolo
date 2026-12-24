// Local, read-only visual preview. Synthetic data only; never forwards API
// requests to production or sends account invitations.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {preview} from 'vite';

const root=resolve(import.meta.dirname,'..');
const id=n=>'e9810000-0000-4000-8000-'+String(n).padStart(12,'0');
const [owner,campaign,secondCampaign]=[1,2,19].map(id);
const pgPortrait=readFileSync(resolve(import.meta.dirname,'fixtures/pg-heroine-portrait.png')).toString('base64');
const campaignRecord={
  id:campaign,ownerId:owner,name:'La scuola degli Orrori',
  description:'Una scuola infestata',ruleset:'hsc',
  coverImageUrl:`/vtt/campaigns/${campaign}/visual-assets/${id(17)}/content`,
  logoUrl:`/vtt/campaigns/${campaign}/visual-assets/${id(18)}/content`,
  createdAt:'2026-06-24T10:00:00Z',
};
const secondCampaignRecord={
 id:secondCampaign,ownerId:owner,name:'La notte più buia',
 description:'Una notte di paura senza fine',ruleset:'hsc',
 createdAt:'2026-06-24T10:00:00Z',
};
const cover=`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="300" viewBox="0 0 900 300">
 <defs><linearGradient id="night" x2="0" y2="1"><stop stop-color="#455461"/><stop offset="1" stop-color="#171719"/></linearGradient></defs>
 <path fill="url(#night)" d="M0 0h900v300H0z"/>
 <path fill="#202327" d="M0 230l90-55 40 22 80-80 95 70 105-105 70 60 100-42 85 60 95-38 140 70v108H0z"/>
 <path fill="#c6a575" opacity=".8" d="M407 130h8v12h-8zm215 36h8v12h-8zm48-16h7v10h-7z"/>
 </svg>`;
const portrait=`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 480 480">
 <defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#526d6c"/><stop offset="1" stop-color="#132633"/></linearGradient></defs>
 <path fill="url(#bg)" d="M0 0h480v480H0z"/>
 <circle fill="#d2a876" cx="240" cy="199" r="95"/>
 <path fill="#292322" d="M143 209q-31-146 99-148 124 5 96 148-16-67-40-81-65 59-154 81z"/>
 <path fill="#221d28" d="M60 480q10-184 180-184t180 184z"/>
 <path fill="#b68e64" d="M212 289h56v69h-56z"/>
 <path fill="#f3e5cb" d="M202 352l38 47 38-47-10-25-28 25-28-25z"/>
 <circle fill="#26211f" cx="203" cy="203" r="6"/><circle fill="#26211f" cx="277" cy="203" r="6"/>
</svg>`;
const vite=await preview({configFile:resolve(root,'vite.config.mjs'),
 preview:{host:'127.0.0.1',port:0,strictPort:false}});
const upstream=`http://127.0.0.1:${vite.httpServer.address().port}`;
function json(res,value,status=200){
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
 res.end(JSON.stringify(value));
}
const server=createServer(async(req,res)=>{
 const path=new URL(req.url??'/', 'http://localhost').pathname;
 if(path.startsWith('/vtt/')&&req.method!=='GET'){
  json(res,{error:'Anteprima locale di sola lettura'},403);return;
 }
 if(path==='/vtt/bootstrap'){
  json(res,{backend:'aruba-staging',
    user:{id:owner,email:'preview@fixture.invalid',displayName:'Anteprima locale',role:'standard'},
     capabilities:{campaigns:{read:true,write:true},characters:{read:true,write:true},
      logicalCharacters:{read:true,write:true},logicalCharacterCatalog:{read:true,write:true},
      nativeCatalog:{read:true,write:true},
     characterAvailability:{read:true,write:true},characterAssignments:{read:true,write:true},
     characterPortraits:{read:true,write:true},
    campaignRoster:{read:true,write:false},narrativeContent:{read:true,write:true},
    chapters:{read:true,write:true},scenes:{read:true,write:true},
    campaignInvites:{read:false,write:false},gameSession:false}});return;
 }
  if(path==='/vtt/campaigns'){json(res,{campaigns:[campaignRecord,secondCampaignRecord]});return;}
  if(/^\/vtt\/campaigns\/[0-9a-f-]+\/chapters$/.test(path)){json(res,{chapters:[]});return;}
  if(path==='/vtt/catalog/events'){res.writeHead(204);res.end();return;}
  if(path==='/vtt/catalog/claimed-custody'){json(res,{characters:[]});return;}
  if(path==='/vtt/player-character-claims'){json(res,{characters:[]});return;}
  if(path==='/vtt/catalog/logical-characters'){
   json(res,{characters:[
    {id:id(7),ownerId:owner,logicalOwnerId:owner,campaignId:campaign,name:'Eroina senza ritratto',
     ruleset:'hsc',status:'active',availableForPlayers:true,sheetData:{description:'PG di prova'},
     revision:1,createdAt:'2026-06-24T10:00:00Z'},
    {id:id(12),ownerId:owner,logicalOwnerId:owner,campaignId:secondCampaign,name:'Eroina con ritratto',
     ruleset:'hsc',status:'active',sheetData:{description:'PG con immagine'},revision:1,createdAt:'2026-06-24T10:00:00Z'},
    {id:id(13),ownerId:owner,logicalOwnerId:owner,campaignId:null,name:'Esploratrice indipendente',
      ruleset:null,status:'active',sheetData:{description:'PG senza campagna'},revision:1,createdAt:'2026-06-24T10:00:00Z'},
    {id:id(16),ownerId:owner,logicalOwnerId:owner,campaignId:null,name:'Avventuriera di un altro mondo',
     ruleset:'dnd5e',status:'active',sheetData:{description:'PG di un altro set'},revision:1,createdAt:'2026-06-24T10:00:00Z'},
   ],nextCursor:null});return;
  }
  if(/^\/vtt\/catalog\/native\/(characters|npcs|monsters)$/.test(path)){
   const kind=path.split('/').at(-1);
   const item=kind==='npcs'?{kind,id:id(14),name:'Viandante senza campagna',
     data:{description:'PNG personale'},ownerId:owner,campaignId:null,ruleset:'hsc',
     revision:1,status:'active',media:[],createdAt:'2026-06-24T10:00:00Z'}:
    kind==='monsters'?{kind,id:id(15),name:'Ombra senza campagna',
     data:{description:'Mostro personale'},ownerId:owner,campaignId:null,ruleset:'hsc',
     revision:1,status:'active',media:[],createdAt:'2026-06-24T10:00:00Z'}:null;
   json(res,{items:item?[item]:[],nextCursor:null});return;
  }
  if(path===`/vtt/campaigns/${campaign}/chapters`){json(res,{chapters:[]});return;}
 if(path===`/vtt/campaigns/${campaign}/roster`){
  json(res,{members:[{userId:owner,displayName:'Anteprima locale',role:'gm'}]});return;
 }
  if(path==='/vtt/characters'){
   json(res,{characters:[{id:id(7),campaignId:campaign,ownerId:owner,
    name:'Eroina senza ritratto',status:'active',
    sheetData:{description:'PG di prova'}},
    {id:id(12),campaignId:campaign,ownerId:owner,
     name:'Eroina con ritratto',status:'active',
     sheetData:{description:'PG con immagine di prova'}}]});return;
  }
  if(path==='/vtt/character-availability'){json(res,{characters:[]});return;}
  if(path==='/vtt/character-assignments'){json(res,{assignments:[]});return;}
  if(path===`/vtt/character-portrait/${id(12)}`){
   json(res,{characterId:id(12),mimeType:'image/png',dataBase64:pgPortrait});return;
  }
  if(path===`/vtt/character-portrait/${id(7)}`){
   json(res,{error:'Nessun ritratto'},404);return;
  }
 if(/^\/vtt\/campaigns\/[0-9a-f-]+\/narrative\/(npcs|monsters)$/.test(path)&&
    path!==`/vtt/campaigns/${campaign}/narrative/npcs`&&
    path!==`/vtt/campaigns/${campaign}/narrative/monsters`){
  json(res,{items:[]});return;
 }
 if(path===`/vtt/campaigns/${campaign}/narrative/npcs`){
  json(res,{items:[{id:id(8),campaignId:campaign,name:'Custode con ritratto',
   portraitImageUrl:`/vtt/campaigns/${campaign}/visual-assets/${id(10)}/content`},
   {id:id(11),campaignId:campaign,name:'Bibliotecaria senza ritratto',
    description:'Seconda scheda di prova per verificare due card affiancate.'}]});return;
 }
 if(path===`/vtt/campaigns/${campaign}/narrative/monsters`){
  json(res,{items:[{id:id(9),campaignId:campaign,name:'Mostro senza ritratto'}]});return;
 }
  if(path===`/vtt/campaigns/${campaign}/visual-assets/${id(10)}/content`){
   res.writeHead(200,{'Content-Type':'image/svg+xml','Cache-Control':'no-store'});res.end(portrait);return;
  }
  if(path===`/vtt/campaigns/${campaign}/visual-assets/${id(17)}/content`){
   res.writeHead(200,{'Content-Type':'image/svg+xml','Cache-Control':'no-store'});res.end(cover);return;
  }
  if(path===`/vtt/campaigns/${campaign}/visual-assets/${id(18)}/content`){
   res.writeHead(200,{'Content-Type':'image/svg+xml','Cache-Control':'no-store'});
   res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
    <path d="M12 86V34L50 9l38 25v52H12zm20 0V47h36v39" fill="#e0cfab" stroke="#291d18" stroke-width="5"/>
    <circle cx="50" cy="59" r="10" fill="#291d18"/></svg>`);return;
  }
 if(path.startsWith('/vtt/')&&!path.includes('/assets/')&&!/\.[a-z0-9]+$/i.test(path)&&
    path!=='/vtt/'&&path!=='/vtt/index.html'){
  json(res,{error:'Risorsa non disponibile nella demo'},404);return;
 }
 try{
  const response=await fetch(upstream+req.url,{redirect:'manual'});
  const headers=Object.fromEntries(response.headers);
  // Node's fetch decompresses the body; do not forward encoded-body headers.
  delete headers['content-encoding'];
  delete headers['content-length'];
  res.writeHead(response.status,headers);
  res.end(Buffer.from(await response.arrayBuffer()));
 }catch(error){json(res,{error:String(error)},502);}
});
server.listen(4180,'127.0.0.1',()=>{
 console.log('Anteprima grafica locale: http://127.0.0.1:4180/vtt/');
 console.log('Solo dati fittizi; API di scrittura disabilitate.');
});
process.on('SIGINT',()=>{server.close();vite.httpServer.close();});
