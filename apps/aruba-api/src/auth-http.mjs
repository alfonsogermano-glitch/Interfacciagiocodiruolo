// HTTP boundary for future Aruba authentication; NOT enabled by index.mjs.
// Production activation requires a trusted reverse proxy, separate restricted
// DB role, and a rehearsal with disposable accounts. No server-side logging
// of credentials or raw bearer/session tokens is permitted.
import { LoginRejected } from './login-service.mjs';
import { PasswordActionRejected } from './password-reset-service.mjs';
import { SignupRejected } from './signup-service.mjs';
import { CampaignRejected } from './campaign-service.mjs';
import {CampaignNoteRevisionConflict} from './campaign-notes-service.mjs';
import { ChapterRejected } from './chapter-contract.mjs';
import { NarrativeContentRejected } from './narrative-content-contract.mjs';
import { EquipmentCatalogRejected } from './equipment-catalog-contract.mjs';
import { CampaignDocumentRejected } from './campaign-document-contract.mjs';
import { VisualAssetRejected } from './visual-asset-contract.mjs';
import { CatalogRejected } from './unassigned-catalog-contract.mjs';
import {CustomDieRejected} from './custom-die-contract.mjs';
import {CampaignChatRejected} from './campaign-chat-service.mjs';
import {AccountAdminRejected} from './account-admin-service.mjs';
import {AccountProfileRejected} from './account-profile-service.mjs';

const COOKIE = '__Host-hg_session';
const COOKIE_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const LOGOUT_COOKIE = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
const OAUTH_COOKIE='__Host-hg_oauth';
const CLEAR_OAUTH=`${OAUTH_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
const MAX_BODY = 4096;
const MAX_NOTE_BODY = 1100000;

function response(res, status, data, cookie) {
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  };
  if (cookie) headers['set-cookie'] = cookie;
  res.writeHead(status, headers);
  res.end(JSON.stringify(data));
}

function diceFaceResponse(res,status,image,cookie,conditional=false){
 const headers={'content-type':image.mimeType,'cache-control':'private, no-cache, must-revalidate',
  'etag':image.etag,'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
  'content-security-policy':"default-src 'none'; sandbox"};
 if(conditional)headers.etag=image.etag;
 if(cookie)headers['set-cookie']=cookie;
 res.writeHead(status,headers);
 res.end(status===304||status===204?undefined:image.bytes);
}
function binaryResponse(res, status, mimeType, bytes) {
  const headers = {
    'content-type': mimeType,
    'content-length': String(bytes.length),
    'cache-control': 'private, max-age=300',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  };
  res.writeHead(status, headers);
  res.end(Buffer.from(bytes));
}

function extractSession(req) {
  const cookies = req.headers.cookie;
  if (typeof cookies !== 'string') return null;
  const matches = cookies.split(';').map(s => s.trim()).filter(s => s.startsWith(COOKIE + '='));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(COOKIE.length + 1);
  return COOKIE_PATTERN.test(value) ? value : null;
}

function extractOAuthBrowser(req){
  const cookies=req.headers.cookie;
  if(typeof cookies!=='string')return null;
  const matches=cookies.split(';').map(s=>s.trim()).filter(s=>s.startsWith(OAUTH_COOKIE+'='));
  if(matches.length!==1)return null;
  const value=matches[0].slice(OAUTH_COOKIE.length+1);
  return COOKIE_PATTERN.test(value)?value:null;
}

function oauthRedirect(res,location,cookies){
  res.writeHead(303,{'location':location,'set-cookie':cookies,'cache-control':'no-store',
    'referrer-policy':'no-referrer','x-content-type-options':'nosniff',
    'content-security-policy':"default-src 'none'; frame-ancestors 'none'"});
  res.end();
}

async function readJson(req,maxBody=MAX_BODY) {
  if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) {
    throw new HttpProblem(415, 'Content-Type non supportato');
  }
  const length = Number(req.headers['content-length'] ?? 0);
  if (!Number.isSafeInteger(length) || length > maxBody) {
    throw new HttpProblem(413, 'Richiesta troppo grande');
  }
  let total = 0;
  const chunks = [];
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBody) throw new HttpProblem(413, 'Richiesta troppo grande');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error();
    return value;
  } catch {
    throw new HttpProblem(400, 'JSON non valido');
  }
}

class HttpProblem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createAuthHttpHandler({ diceCore = null, diceFaceImages = null, origin, login, getSessionUser, revokeSession, oauth = null, passwordReset = null, signupService = null, campaigns = null,campaignInvites = null,campaignInviteNotifications = null,chapters = null,chapterMaps = null,scenes = null,narrativeContent = null,narrativeLocations = null,unassignedCatalog = null,unassignedCatalogNotes = null,equipmentCatalog = null,campaignDocuments = null,campaignChat = null,diceFormulas = null,diceStandardStyles = null,visualAssets = null,characters = null,entityNotes = null,narrativeEntityNotes = null,campaignNotes = null,campaignFolders = null,campaignEntityFolders = null,noteImages = null,noteImageMapEnabled = false,notesPanelEnabled = false,campaignRoster = null,characterAvailability = null,characterAssignments = null,playerCharacters = null,characterClaims = null,characterPortraits = null,userAvatars = null,news = null,bugReports = null,accountAdmin = null,accountProfile = null, logicalCharacters = null, turnCredentials = null, gameSessionBootstrap = null,nativeCatalog = null,nativeCatalogNotes = null,nativeCampaignCatalog = null,storidoPngMostri = null,nativeGlobalEditor = null }) {
  if(diceFaceImages!==null&&(!diceCore||
   typeof diceFaceImages.images?.upload!=='function'||
   typeof diceFaceImages.images?.read!=='function'||
   typeof diceFaceImages.images?.cancel!=='function'||
   typeof diceFaceImages.customDice?.create!=='function'))
   throw new TypeError('Native dice face images require the core library and valid services');
  if(diceCore!==null&&(!campaigns||!diceFormulas||
   ['list','create','update','remove'].some(key=>typeof diceCore.customDice?.[key]!=='function')||
   ['list','create','update','remove','move'].some(key=>typeof diceCore.library?.[key]!=='function')))
   throw new TypeError('Native dice library core requires campaigns, formulas and valid private services');
  if(typeof notesPanelEnabled!=='boolean'||(notesPanelEnabled&&(!campaignNotes||!campaignFolders)))
    throw new TypeError('Original Notes panel requires both authenticated Notes and folders');
  const allowedOrigin = new URL(origin);
  if(typeof noteImageMapEnabled!=='boolean'||(noteImageMapEnabled&&(!campaignDocuments||typeof noteImages?.readMap!=='function')))
    throw new TypeError('Map Note images require native Note images and campaign documents');
  if(noteImages!==null&&(!notesPanelEnabled||['upload','read','cancel'].some(k=>typeof noteImages[k]!=='function')))
    throw new TypeError('Note images require the authenticated Notes panel and a valid service');
  if (allowedOrigin.protocol !== 'https:' || allowedOrigin.origin !== origin ||
      !allowedOrigin.hostname) throw new TypeError('HTTPS origin required');
  for (const [name, fn] of Object.entries({ login, getSessionUser, revokeSession })) {
    if (typeof fn !== 'function') throw new TypeError(name + ' required');
  }
  if(turnCredentials!==null&&typeof turnCredentials.issue!=='function')
    throw new TypeError('Invalid TURN credential service');
  if (passwordReset !== null && (typeof passwordReset.request !== 'function' || typeof passwordReset.redeem !== 'function')) {
    throw new TypeError('Invalid passwordReset service');
  }
  if (signupService !== null && (typeof signupService.signup !== 'function' || typeof signupService.verify !== 'function')) {
    throw new TypeError('Invalid signupService');
  }
  if(oauth!==null&&(!oauth.start||!oauth.finish))throw new TypeError('Invalid OAuth service');
  if (campaigns !== null && (typeof campaigns.list !== 'function' || typeof campaigns.create !== 'function' || typeof campaigns.update !== 'function'))
    throw new TypeError('Invalid campaign service');
  if(campaignInvites!==null&&(!campaigns||['rotate','preview','join'].some(key=>typeof campaignInvites[key]!=='function')))
    throw new TypeError('Campaign invites require campaigns and a valid invite service');
  if(campaignInviteNotifications!==null&&(!campaigns||!campaignInvites||
    ['listInvitees','send','list','respond','markRead','leave'].some(key=>typeof campaignInviteNotifications[key]!=='function')))
   throw new TypeError('Targeted campaign invites require campaigns, invites and a valid service');
  if(chapters!==null&&(!campaigns||['list','save','remove'].some(k=>typeof chapters[k]!=='function')))
    throw new TypeError('Chapter endpoints require campaigns and a valid chapter service');
  if(scenes!==null&&(!chapters||['list','save','remove'].some(k=>typeof scenes[k]!=='function')))
    throw new TypeError('Scene endpoints require chapters and a valid scene service');
  if(narrativeContent!==null&&(!scenes||['list','save','remove'].some(k=>typeof narrativeContent[k]!=='function')))
    throw new TypeError('Narrative content endpoints require scenes and a valid service');
  if(narrativeLocations!==null&&(!narrativeContent||typeof narrativeLocations.list!=='function'))
    throw new TypeError('Narrative locations require narrative content and a valid service');
  if(unassignedCatalog!==null&&['list','read','create','save','saveMedia','readMedia'].some(k=>typeof unassignedCatalog[k]!=='function'))
    throw new TypeError('Invalid unassigned catalog service');
  if(nativeCatalog!==null&&['list','read','create','save','saveMedia','readMedia','duplicate','copyToCampaign','assign','archive'].some(k=>typeof nativeCatalog[k]!=='function'))
    throw new TypeError('Invalid native catalog service');
  if(logicalCharacters?.catalog&&['list','read','create','save','duplicate','archive'].some(k=>typeof logicalCharacters.catalog[k]!=='function'))
    throw new TypeError('Invalid logical character catalog service');
  if(nativeCatalogNotes!==null&&(!nativeCatalog||['list','create','save','archive','reorder'].some(k=>typeof nativeCatalogNotes[k]!=='function')))
    throw new TypeError('Invalid native catalog notes service');
  if(unassignedCatalogNotes!==null&&(!unassignedCatalog||['list','create','save','archive','reorder'].some(k=>typeof unassignedCatalogNotes[k]!=='function')))
    throw new TypeError('Catalog notes require unassigned catalog and a valid notes service');
  if(campaignChat!==null&&(!campaigns||['list','send','remove','clear','react','participants','privateList','privateSend','privateRemove','privateClear','saveAttachment','readAttachment','removeAttachment'].some(k=>typeof campaignChat[k]!=='function')))
    throw new TypeError('Campaign chat endpoints require campaigns and a valid service');
  if(diceFormulas!==null&&(!campaigns||['list','create','update','remove','reorder'].some(k=>typeof diceFormulas[k]!=='function')))
    throw new TypeError('Dice formula endpoints require campaigns and a valid service');
  if(diceStandardStyles!==null&&(!campaigns||['list','save'].some(k=>typeof diceStandardStyles[k]!=='function')))
    throw new TypeError('Dice standard style endpoints require campaigns and a valid service');
  if(characterPortraits!==null&&(!characters||typeof characterPortraits.save!=='function'||typeof characterPortraits.read!=='function'||typeof characterPortraits.readSource!=='function'||typeof characterPortraits.saveSource!=='function'))
    throw new TypeError('Portrait service requires characters');
  if(characterAvailability!==null&&(!characters||
      typeof characterAvailability.list!=='function'||typeof characterAvailability.set!=='function'))
    throw new TypeError('Invalid character availability service');
  if(playerCharacters!==null&&(!characterAssignments||(typeof playerCharacters.list!=='function'||typeof playerCharacters.listCampaigns!=='function')))
    throw new TypeError('Player character reads require assignments');
  if(characterAssignments!==null&&(!characters||!campaignRoster||!characterAvailability||
      typeof characterAssignments.list!=='function'||typeof characterAssignments.set!=='function'))
    throw new TypeError('Character assignments require characters, roster and availability');
  if(characterClaims!==null&&(!playerCharacters||!characterAssignments||typeof characterClaims.list!=='function'||typeof characterClaims.current!=='function'||typeof characterClaims.owned!=='function'||
      typeof characterClaims.claim!=='function'||typeof characterClaims.release!=='function'||typeof characterClaims.save!=='function'))
    throw new TypeError('Character claims require player reads and assignments');
  if(logicalCharacters!==null&&(!characters||typeof logicalCharacters.list!=='function'||typeof logicalCharacters.assign!=='function'))
    throw new TypeError('Logical character lifecycle requires characters and a valid service');
  if(campaignRoster!==null&&(!campaigns||typeof campaignRoster.list!=='function'))
    throw new TypeError('Invalid campaign roster service');
  if(characters!==null && (typeof characters.list!=='function'||typeof characters.create!=='function'||typeof characters.save!=='function'||typeof characters.archive!=='function'||!campaigns))
    throw new TypeError('Invalid character service');
  if(entityNotes!==null && (!characters ||
    ['list','create','save','archive'].some(k=>typeof entityNotes[k]!=='function')))
    throw new TypeError('Invalid entity notes service');
  if(narrativeEntityNotes!==null && (!narrativeContent ||
    ['list','create','save','archive','setSubtabOrder'].some(k=>typeof narrativeEntityNotes[k]!=='function')))
    throw new TypeError('Invalid narrative entity notes service');
  if(campaignNotes!==null && (!campaigns ||
   ['listForMember','create','save','archive'].some(key=>typeof campaignNotes[key]!=='function')))
    throw new TypeError('Invalid campaign notes service');
  if(campaignFolders!==null && (!campaignNotes ||
   ['list','create','update','presentation','archive'].some(key=>typeof campaignFolders[key]!=='function')))
    throw new TypeError('Invalid campaign folders service');
  if(campaignEntityFolders!==null && (!narrativeContent ||
   ['list','create','update','presentation','remove'].some(key=>typeof campaignEntityFolders[key]!=='function')))
    throw new TypeError('Invalid campaign entity folders service');
  return async (req, res) => {
    try {
      if(req.url==='/auth/oauth/complete'&&req.method==='GET'){
        // A same-origin document navigation makes the Strict session cookie
        // available to the VTT after the cross-site provider redirect. Never
        // put the authorization code or session token in this URL or page.
        res.writeHead(200,{'content-type':'text/html; charset=utf-8',
          'cache-control':'no-store','referrer-policy':'no-referrer',
          'x-content-type-options':'nosniff',
          'content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
        return res.end('<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="refresh" content="0;url=/vtt/"><title>Hollowgate</title></head><body><a href="/vtt/">Entra in Hollowgate</a></body></html>');
      }
      if(req.url==='/auth/oauth/providers'&&req.method==='GET')
        return response(res,200,{providers:oauth?['google','discord']:[]});
      if(oauth&&['GET','POST'].includes(req.method)&&typeof req.url==='string'&&req.url.length<=4096){
        const match=/^\/auth\/oauth\/(google|discord)\/(start|callback)(?:\?|$)/.exec(req.url);
        if(match){
          const [,provider,action]=match;
          const url=new URL(req.url,origin);
          if(action==='start'){
            if([...url.searchParams.keys()].some(key=>key!=='link')||
              url.searchParams.getAll('link').length>1||
              (url.searchParams.has('link')&&url.searchParams.get('link')!=='1'))
              return response(res,400,{error:'Richiesta OAuth non valida'});
            const link=url.searchParams.get('link')==='1';
            if(link?(req.method!=='POST'||req.headers.origin!==origin):req.method!=='GET')
              return response(res,405,{error:'Metodo OAuth non consentito'});
            if(link&&!extractSession(req))return response(res,401,{error:'Non autenticato'});
            const result=await oauth.start({provider,networkSubject:req.socket.remoteAddress,
              linkSession:link?extractSession(req):null,requireLink:link});
            const cookie=`${OAUTH_COOKIE}=${result.browser}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`;
            return link?response(res,200,{url:result.url},cookie):oauthRedirect(res,result.url,cookie);
          }
          if(req.method!=='GET')return response(res,405,{error:'Metodo OAuth non consentito'});
          try{
            // Google may append these informational fields to a successful
            // authorization-code redirect. Never use them for identity or state.
            const allowed=provider==='google'
              ?['code','state','iss','error','scope','authuser','prompt']
              :['code','state','iss','error'];
            if([...url.searchParams.keys()].some(key=>!allowed.includes(key))||
              allowed.some(key=>url.searchParams.getAll(key).length>1)||
              url.searchParams.has('error'))throw new Error('OAuth callback rejected');
            const result=await oauth.finish({provider,state:url.searchParams.get('state'),
              code:url.searchParams.get('code'),issuer:url.searchParams.get('iss'),
              browser:extractOAuthBrowser(req)});
            return oauthRedirect(res,'/auth/oauth/complete',[CLEAR_OAUTH,
              `${COOKIE}=${result.token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=43200`]);
           }catch(error){return oauthRedirect(res,error?.message==='Account momentaneamente bloccato'
             ?'/login?oauth=blocked':'/login?oauth=failed',CLEAR_OAUTH);}
        }
      }
      // Staging-only, authenticated and same-origin. No persistent TURN secret
      // or browser-supplied identity is accepted. Do not cache credentials.
      if(turnCredentials&&req.url==='/vtt/ice-credentials'&&req.method==='POST'){
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const sessionToken=extractSession(req);
        if(!sessionToken)return response(res,401,{error:'Non autenticato'});
        const body=await readJson(req);
        if(Object.keys(body).sort().join(',')!=='campaignId,role')
          throw new HttpProblem(400,'Richiesta TURN non valida');
        return response(res,200,await turnCredentials.issue({
          sessionToken,campaignId:body.campaignId,connectionRole:body.role,
        }));
      }
      if (req.url === '/auth/login' && req.method === 'POST') {
        if (req.headers.origin !== origin) throw new HttpProblem(403, 'Origine non consentita');
        const { email, password } = await readJson(req);
        // This is only safe when the reverse proxy has been deliberately
        // configured to provide a verified client address to the service.
        // Never read X-Forwarded-For directly from an untrusted request.
        const result = await login({ email, password, networkSubject: req.socket.remoteAddress });
        return response(res, 200, { status: 'ok', expiresAt: result.expiresAt },
          `${COOKIE}=${result.token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=43200`);
      }
      // Entire recovery feature is absent until deliberately enabled at boot.
      // Require exact Origin for both mutations, regardless of cookie state.
      if (passwordReset && req.url === '/auth/password/request' && req.method === 'POST') {
        if (req.headers.origin !== origin) throw new HttpProblem(403, 'Origine non consentita');
        const { email } = await readJson(req);
        const result = await passwordReset.request({email,networkSubject:req.socket.remoteAddress});
        return response(res, 202, result);
      }
      if (passwordReset && req.url === '/auth/password/redeem' && req.method === 'POST') {
        if (req.headers.origin !== origin) throw new HttpProblem(403, 'Origine non consentita');
        const { token, newPassword } = await readJson(req);
        const result = await passwordReset.redeem({token,newPassword});
        return response(res, 200, result);
      }
      if (signupService && req.url === '/auth/signup' && req.method === 'POST') {
        if (req.headers.origin !== origin) throw new HttpProblem(403, 'Origine non consentita');
        const {email,displayName,password} = await readJson(req);
        const result = await signupService.signup({
          email,displayName,password,networkSubject:req.socket.remoteAddress,
        });
        return response(res,202,result);
      }
      if (signupService && req.url === '/auth/verify-email' && req.method === 'POST') {
        if (req.headers.origin !== origin) throw new HttpProblem(403, 'Origine non consentita');
        const {token} = await readJson(req);
        const result = await signupService.verify({token});
        return response(res,200,result);
      }
      const mapNoteImageRead=noteImageMapEnabled?/^\/vtt\/campaigns\/([0-9a-f-]{36})\/map-note-images\/([0-9a-f-]{36})\/content$/i.exec(req.url??''):null;
      const noteImageRead=mapNoteImageRead||/^\/vtt\/campaigns\/([0-9a-f-]{36})\/note-images\/([0-9a-f-]{36})\/content$/i.exec(req.url??'');
      const noteImageWrite=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/notes\/([0-9a-f-]{36})\/images(?:\/([0-9a-f-]{36}))?$/i.exec(req.url??'');
      if(noteImages&&(noteImageRead||noteImageWrite)){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(noteImageRead){
          if(req.method!=='GET')throw new HttpProblem(405,'Metodo non consentito');
          // Authorize against current Note visibility BEFORE conditional 304.
          const image=await(mapNoteImageRead?noteImages.readMap:noteImages.read)(user.id,noteImageRead[1],noteImageRead[2]);
          const headers={'content-type':image.mimeType,'cache-control':'private, no-cache, must-revalidate',
            'etag':image.etag,'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
            'content-security-policy':"default-src 'none'; sandbox"};
          const validators=String(req.headers['if-none-match']??'').split(',').map(v=>v.trim().replace(/^W\//,''));
          if(validators.includes(image.etag)||validators.includes('*')){res.writeHead(304,headers);return res.end();}
          res.writeHead(200,{...headers,'content-length':String(image.bytes.length)});
          return res.end(image.bytes);
        }
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='POST'&&!noteImageWrite[3]){
          const body=await readJson(req,700000);
          return response(res,201,await noteImages.upload(user.id,noteImageWrite[1],noteImageWrite[2],body));
        }
        if(req.method==='DELETE'&&noteImageWrite[3]){
          const body=await readJson(req);
          if(Object.keys(body).join(',')!=='leaseId')throw new HttpProblem(400,'Conferma annullamento immagine non valida');
          return response(res,200,await noteImages.cancel(user.id,noteImageWrite[1],noteImageWrite[2],noteImageWrite[3],body.leaseId));
        }
        throw new HttpProblem(405,'Metodo non consentito');
      }
      // Campaign authorization uses ONLY the active cookie session.
      // No owner ID, role, or Supabase token from the request body is trusted.
      if (campaigns && req.url === '/vtt/campaigns' && (req.method === 'GET' || req.method === 'POST')) {
        const token=extractSession(req);
        if (!token) return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if (!user) return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if (req.method === 'GET') return response(res,200,await campaigns.list(user.id));
        if (req.headers.origin !== origin) throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req);
        return response(res,201,await campaigns.create(user.id,body));
      }
       if(chapterMaps&&/^\/vtt\/campaigns\/[^/]+\/chapter-maps\//.test(req.url??'')){
         const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/chapter-maps\/([0-9a-f-]{36})(\/content)?$/i.exec(req.url);
         if(!match)throw new HttpProblem(400,'Percorso mappa non valido');
         if(match[3]?req.method!=='GET':req.method!=='PUT')
           throw new HttpProblem(405,'Metodo non consentito');
         const token=extractSession(req);
         if(!token)return response(res,401,{error:'Non autenticato'});
         const user=await getSessionUser(token);
         if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
         if(match[3]){
           const image=await chapterMaps.read(user.id,match[1],match[2]);
           const headers={'content-type':image.mimeType,'content-length':String(image.bytes.length),
            'cache-control':'private, no-store','vary':'Cookie','etag':image.etag,
            'x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
           res.writeHead(200,headers);return res.end(image.bytes);
         }
         if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
         return response(res,200,await chapterMaps.save(user.id,match[1],match[2],
          await readJson(req,5700000)));
       }
       // GM-owned chapter documents; disabled unless explicitly enabled in staging.
      if(chapters&&/^\/vtt\/campaigns\/[^/]+\/chapters(?:\/[^/]+)?$/.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/chapters(?:\/([0-9a-f-]{36}))?$/i.exec(req.url);
        if(!match)throw new HttpProblem(400,'Percorso capitoli non valido');
        if(!['GET','PUT','DELETE'].includes(req.method))throw new HttpProblem(405,'Metodo non consentito');
        if(req.method==='GET'&&match[2])throw new HttpProblem(405,'Metodo non consentito');
        if(req.method==='DELETE'&&!match[2])throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET')return response(res,200,await chapters.list(user.id,match[1]));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='DELETE')return response(res,200,await chapters.remove(user.id,match[1],match[2]));
        if(match[2])throw new HttpProblem(405,'Metodo non consentito');
        return response(res,200,await chapters.save(user.id,match[1],await readJson(req,100000)));
      }
      // Original GM Scenes; disabled unless explicit staging opt-in.
      if(scenes&&/^\/vtt\/campaigns\/[^/]+\/scenes(?:\/[^/]+)?$/.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/scenes(?:\/([0-9a-f-]{36}))?$/i.exec(req.url);
        if(!match)throw new HttpProblem(400,'Percorso scene non valido');
        if(!['GET','PUT','DELETE'].includes(req.method))throw new HttpProblem(405,'Metodo non consentito');
        if(req.method==='GET'&&match[2]||req.method==='DELETE'&&!match[2]||req.method==='PUT'&&match[2])
          throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET')return response(res,200,await scenes.list(user.id,match[1]));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='DELETE')return response(res,200,await scenes.remove(user.id,match[1],match[2]));
        return response(res,200,await scenes.save(user.id,match[1],await readJson(req,100000)));
      }
      if(logicalCharacters?.personalAttachments&&/^\/vtt\/campaigns\/[^/]+\/personal-character-(?:sheets|media)\//.test(req.url??'')){
        const url=new URL(req.url,origin);
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/personal-character-(sheets|media)\/([0-9a-f-]{36})(?:\/(portrait|cover))?$/i.exec(url.pathname);
        if(!match||url.searchParams.size||match[2]==='media'&&!match[4]||match[2]==='sheets'&&match[4])
          throw new HttpProblem(400,'Percorso scheda personale non valido');
        if(!['GET','PUT'].includes(req.method)||match[2]==='media'&&req.method!=='GET')throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const personal=logicalCharacters.personalAttachments;
        if(match[2]==='media'){
          const value=await personal.media(user.id,match[1],match[3],match[4]);
          res.writeHead(200,{'content-type':value.mimeType,'cache-control':'private, no-store',
            'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer'});
          return res.end(Buffer.from(value.dataBase64,'base64'));
        }
        if(req.method==='GET')return response(res,200,await personal.read(user.id,match[1],match[3]));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        return response(res,200,await personal.save(user.id,match[1],match[3],await readJson(req,110000)));
      }
      if(logicalCharacters?.catalog?.media?.wizardEnabled&&req.url?.startsWith('/vtt/catalog/logical-characters/')&&req.url.includes('/wizard')){
        const url=new URL(req.url,origin);
        const match=/^\/vtt\/catalog\/logical-characters(?:\/([0-9a-f-]{36}))?\/wizard$/i.exec(url.pathname);
        if(!match||url.searchParams.size)throw new HttpProblem(400,'Percorso wizard non valido');
        if(req.method!=='POST')throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        return response(res,match[1]?200:201,await logicalCharacters.catalog.media.saveWizard(user.id,match[1]??null,await readJson(req,6400000)));
      }
      if(logicalCharacters?.catalog?.media&&req.url?.startsWith('/vtt/catalog/logical-characters/')&&req.url.includes('/media/')){
        const url=new URL(req.url,origin);
        const match=/^\/vtt\/catalog\/logical-characters\/([0-9a-f-]{36})\/media\/(portrait-bundle|portrait|source|cover)(\/content)?$/i.exec(url.pathname);
        if(!match||url.searchParams.size)throw new HttpProblem(400,'Percorso immagine personale non valido');
        if(!['GET','PUT'].includes(req.method)||match[3]&&req.method!=='GET'||
          match[2]==='portrait-bundle'&&(req.method!=='PUT'||match[3]))throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const media=logicalCharacters.catalog.media;
        if(req.method==='GET'){
          const value=await media.read(user.id,match[1],match[2]);
          if(!match[3])return response(res,200,value);
          res.writeHead(200,{'content-type':value.mimeType,'cache-control':'private, no-store',
            'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer'});
          return res.end(Buffer.from(value.dataBase64,'base64'));
        }
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(match[2]==='portrait-bundle')return response(res,200,await media.savePortrait(user.id,match[1],await readJson(req,3500000)));
        return response(res,200,await media.save(user.id,match[1],match[2],await readJson(req,2800000)));
      }
      if(logicalCharacters?.catalog&&req.url?.startsWith('/vtt/catalog/claimed-custody')){
        const match=/^\/vtt\/catalog\/claimed-custody(?:\/([0-9a-f-]{36})\/reclaim)?$/i.exec(req.url);
        if(!match)throw new HttpProblem(400,'Percorso catalogo non valido');
        if(req.method!==(match[1]?'POST':'GET'))throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(!match[1])return response(res,200,await logicalCharacters.catalog.listCustody(user.id));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        return response(res,200,await logicalCharacters.catalog.reclaim(user.id,match[1],await readJson(req)));
      }
      if(logicalCharacters?.catalog&&req.url?.startsWith('/vtt/catalog/logical-characters')){
        const url=new URL(req.url,origin);
        const match=/^\/vtt\/catalog\/logical-characters(?:\/([0-9a-f-]{36})(\/duplicate)?)?$/i.exec(url.pathname);
        if(!match)throw new HttpProblem(400,'Percorso catalogo PG non valido');
        const [,id,duplicate]=match;
        const methods=duplicate?['POST']:id?['GET','PUT','DELETE']:['GET','POST'];
        if(!methods.includes(req.method))throw new HttpProblem(405,'Metodo non consentito');
        const keys=[...url.searchParams.keys()];
        if(keys.length&&(req.method!=='GET'||id||keys.length!==1||keys[0]!=='after'))
          throw new HttpProblem(400,'Query catalogo PG non valida');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const catalog=logicalCharacters.catalog;
        if(req.method==='GET')return response(res,200,id?await catalog.read(user.id,id):
          await catalog.list(user.id,url.searchParams.get('after')));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req,100000);
        if(duplicate)return response(res,200,await catalog.duplicate(user.id,id,body));
        if(req.method==='DELETE')return response(res,200,await catalog.archive(user.id,id,body));
        if(id)return response(res,200,await catalog.save(user.id,id,body));
        return response(res,201,await catalog.create(user.id,body));
      }
      // Read-only historical PNG/Mostri of the old site. Historical rows stay
      // in npcs/monsters; the native catalog is never written.
      if(storidoPngMostri&&req.url?.startsWith('/vtt/storico/png-mostri')){
        const url=new URL(req.url,origin);
        const match=/^\/vtt\/storico\/png-mostri(?:\/([0-9a-f-]{36}))?$/i.exec(url.pathname);
        if(!match)throw new HttpProblem(400,'Percorso storico PNG/Mostri non valido');
        const [,id]=match;
        if(req.method!=='GET')throw new HttpProblem(405,'Metodo non consentito');
        const keys=[...url.searchParams.keys()];
        if(id&&keys.length||!id&&(keys.length>1||(keys[0]&&keys[0]!=='after')))
          throw new HttpProblem(400,'Query storico non valida');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        return response(res,200,id?await storidoPngMostri.read(user.id,id):
          await storidoPngMostri.list(user.id,url.searchParams.get('after')));
      }
      // Global editor surface for native entries: owner-wide listing plus
      // media/notes editing on entries in any campaign.
      if(nativeGlobalEditor&&req.url?.startsWith('/vtt/catalog/native/global/')){
        const url=new URL(req.url,origin);
        const match=/^\/vtt\/catalog\/native\/global\/(characters|npcs|monsters)(?:\/([0-9a-f-]{36})(?:\/media\/(portrait|source|cover)|\/notes(?:\/([0-9a-f-]{36}))?)?)?$/i.exec(url.pathname);
        if(!match)throw new HttpProblem(400,'Percorso catalogo globale non valido');
        const [,kind,id,media,noteId]=match;
        const allowed=id?(media||noteId?['GET','PUT']:['GET']):['GET','POST'];
        if(!allowed.includes(req.method))throw new HttpProblem(405,'Metodo non consentito');
        const keys=[...url.searchParams.keys()];
        if(keys.length)throw new HttpProblem(400,'Query catalogo globale non valida');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==="GET"){
          if(!id)return response(res,200,await nativeGlobalEditor.list(user.id,kind));
          if(media)return response(res,200,await nativeGlobalEditor.mediaRead(user.id,kind,id,media));
          const listed=await nativeGlobalEditor.notesList(user.id,kind,id);
          return response(res,200,listed);
        }
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req,100000);
        if(media)return response(res,200,await nativeGlobalEditor.mediaSave(user.id,kind,id,body,media));
        if(noteId)return response(res,200,await nativeGlobalEditor.noteSave(user.id,kind,id,noteId,body));
        return response(res,201,await nativeGlobalEditor.noteCreate(user.id,kind,id,body));
      }
      // Explicit native catalog opt-in. This is NOT the complete global catalog.
      if(unassignedCatalog&&req.url?.startsWith('/vtt/catalog/unassigned/')||
         nativeCatalog&&req.url?.startsWith('/vtt/catalog/native/')){
         const isNative=req.url.startsWith('/vtt/catalog/native/');
         const catalog=isNative?nativeCatalog:unassignedCatalog;
         const catalogNotes=isNative?nativeCatalogNotes:unassignedCatalogNotes;
         const url=new URL(req.url,origin);
         const match=/^\/vtt\/catalog\/(?:unassigned|native)\/(characters|npcs|monsters)(?:\/([0-9a-f-]{36})(\/.*)?)?$/i.exec(url.pathname);
        if(!match)throw new HttpProblem(400,'Percorso catalogo non valido');
        const [,kind,id,tail]=match;
        const media=tail&&/^\/media\/(portrait|source|cover)$/.exec(tail);
        const notes=tail&&/^\/notes(?:\/([0-9a-f-]{36})(\/order)?)?$/i.exec(tail);
        const duplicate=tail==='/duplicate';
         const copyToCampaign=tail==='/campaign'&&id;
         const assign=isNative&&tail==='/assignment'&&id;
         const archive=isNative&&id&&!tail&&req.method==='DELETE';
         if(tail&&!media&&!notes&&!duplicate&&!copyToCampaign&&!assign)throw new HttpProblem(400,'Percorso catalogo non valido');
         if(notes&&!catalogNotes||duplicate&&typeof catalog.duplicate!=='function'||copyToCampaign&&typeof catalog.copyToCampaign!=='function')
           return response(res,404,{error:'Not found'});
        const role=media?.[1];
         const mediaDelete=media&&isNative&&typeof catalog.removeMedia==='function'&&req.method==='DELETE';
         const methods=assign?['PATCH']:archive?['DELETE']:duplicate||copyToCampaign?['POST']:notes?(notes[2]?['PUT']:notes[1]?['PUT','DELETE']:['GET','POST']):media?(isNative&&typeof catalog.removeMedia==='function'?['GET','PUT','DELETE']:['GET','PUT']):['GET',id?'PUT':'POST'];
        if(!methods.includes(req.method))throw new HttpProblem(405,'Metodo non consentito');
        const keys=[...url.searchParams.keys()];
        const allowedQuery=notes&&!notes[1]?'parentId':!id?'after':null;
        if(keys.length&&(req.method!=='GET'||!allowedQuery||keys.length!==1||keys[0]!==allowedQuery))
          throw new HttpProblem(400,'Query catalogo non valida');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET'){
           if(notes)return response(res,200,await catalogNotes.list(user.id,kind,id,url.searchParams.get('parentId')));
           if(role)return response(res,200,await catalog.readMedia(user.id,kind,id,role));
           if(id)return response(res,200,await catalog.read(user.id,kind,id));
           return response(res,200,await catalog.list(user.id,kind,url.searchParams.get('after')));
        }
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req,role?2800000:notes?1100000:100000);
         if(assign)return response(res,200,await catalog.assign(user.id,kind,id,body));
         if(archive)return response(res,200,await catalog.archive(user.id,kind,id,body));
         if(copyToCampaign)return response(res,200,await catalog.copyToCampaign(user.id,kind,id,body));
         if(duplicate)return response(res,200,await catalog.duplicate(user.id,kind,id,body));
        if(notes){
           if(!notes[1])return response(res,201,await catalogNotes.create(user.id,kind,id,body));
           if(notes[2])return response(res,200,await catalogNotes.reorder(user.id,kind,id,notes[1],body));
           if(req.method==='DELETE')return response(res,200,await catalogNotes.archive(user.id,kind,id,notes[1],body));
           return response(res,200,await catalogNotes.save(user.id,kind,id,notes[1],body));
        }
         if(mediaDelete){
          if(!body||Object.keys(body).join(',')!=='revision')
           throw new HttpProblem(400,'Rimozione immagine catalogo non valida');
          return response(res,200,await catalog.removeMedia(user.id,kind,id,role,body));
         }
         if(role)return response(res,200,await catalog.saveMedia(user.id,kind,id,role,body));
         if(id)return response(res,200,await catalog.save(user.id,kind,id,body));
         return response(res,201,await catalog.create(user.id,kind,body));
      }
      // Read-only projection of native entries assigned to a campaign.
      if(nativeCampaignCatalog&&req.url?.startsWith('/vtt/catalog/native/by-campaign/')){
        const url=new URL(req.url,origin);
        const match=/^\/vtt\/catalog\/native\/by-campaign\/(characters|npcs|monsters)\/([0-9a-f-]{36})$/i.exec(url.pathname);
        if(!match)throw new HttpProblem(400,'Percorso catalogo non valido');
        if(req.method!=='GET')throw new HttpProblem(405,'Metodo non consentito');
        const keys=[...url.searchParams.keys()];
        if(keys.length)throw new HttpProblem(400,'Query catalogo non valida');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        return response(res,200,await nativeCampaignCatalog.list(user.id,match[1],match[2]));
      }
      // Narrow mutation: do not round-trip legacy narrative media/private data.
      if(narrativeContent?.setVisibility&&
       /^\/vtt\/campaigns\/[^/]+\/narrative\/(?:npcs|monsters)\/[^/]+\/visibility(?:\?.*)?$/.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/narrative\/(npcs|monsters)\/([0-9a-f-]{36})\/visibility$/i.exec(req.url);
        if(!match)throw new HttpProblem(400,'Percorso visibilità non valido');
        if(req.method!=='PATCH')throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        return response(res,200,await narrativeContent.setVisibility(user.id,match[1],match[2],match[3],await readJson(req,1024)));
      }
      // Owner-scoped locations for narrative environment placement.
      const narrativeLocationsMatch=narrativeLocations?
       /^\/vtt\/campaigns\/([0-9a-f-]{36})\/locations$/i.exec(req.url??''):null;
      if(narrativeLocationsMatch){
        if(req.method!=='GET')throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        return response(res,200,await narrativeLocations.list(user.id,narrativeLocationsMatch[1]));
      }
      // PNG/Monster folder assignment and cross-campaign actions. Exact body
      // and same-origin validation; discovery/authorization stays in SQL.
      const narrativeFolderMatch=narrativeContent?.setFolder?
       /^\/vtt\/campaigns\/([0-9a-f-]{36})\/narrative\/(npcs|monsters)\/([0-9a-f-]{36})\/folder$/i.exec(req.url??''):null;
      if(narrativeFolderMatch){
        if(req.method!=='PATCH')throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req,1024);
        if(Object.keys(body).join(',')!=='folderId')
          throw new HttpProblem(400,'Assegnazione cartella non valida');
        return response(res,200,await narrativeContent.setFolder(user.id,
         narrativeFolderMatch[1],narrativeFolderMatch[2],narrativeFolderMatch[3],body.folderId));
      }
      const narrativeCopyMatch=narrativeContent?.copy?
       /^\/vtt\/campaigns\/([0-9a-f-]{36})\/narrative\/(npcs|monsters)\/([0-9a-f-]{36})\/copy$/i.exec(req.url??''):null;
      if(narrativeCopyMatch){
        if(req.method!=='POST')throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req,1024);
        if(Object.keys(body).join(',')!=='targetCampaignId')
          throw new HttpProblem(400,'Copia contenuto non valida');
        return response(res,200,await narrativeContent.copy(user.id,narrativeCopyMatch[1],
         narrativeCopyMatch[2],narrativeCopyMatch[3],body.targetCampaignId));
      }
      const narrativeUnassignMatch=narrativeContent?.unassign?
       /^\/vtt\/campaigns\/([0-9a-f-]{36})\/narrative\/(npcs|monsters)\/([0-9a-f-]{36})\/unassign$/i.exec(req.url??''):null;
      if(narrativeUnassignMatch){
        if(req.method!=='POST')throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        return response(res,200,await narrativeContent.unassign(user.id,narrativeUnassignMatch[1],
         narrativeUnassignMatch[2],narrativeUnassignMatch[3]));
      }
      // Original NPC, Monster, Clue and Situation documents. Explicit staging opt-in only.
      if(narrativeContent&&/^\/vtt\/campaigns\/[^/]+\/narrative\/(?:npcs|monsters|clues|events)(?:\/[^/]+)?$/.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/narrative\/(npcs|monsters|clues|events)(?:\/([0-9a-f-]{36}))?$/i.exec(req.url);
        if(!match)throw new HttpProblem(400,'Percorso contenuti non valido');
        if(!['GET','PUT','DELETE'].includes(req.method)||req.method==='GET'&&match[3]||req.method==='PUT'&&match[3]||req.method==='DELETE'&&!match[3])
          throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET')return response(res,200,await narrativeContent.list(user.id,match[1],match[2]));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='DELETE')return response(res,200,await narrativeContent.remove(user.id,match[1],match[2],match[3]));
        return response(res,200,await narrativeContent.save(user.id,match[1],match[2],await readJson(req,100000)));
      }
       if(campaignChat&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/chat\/participants(?:\?watch=1)?$/i.test(req.url??'')){
         if(req.method!=='GET')throw new HttpProblem(405,'Metodo non consentito');const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/chat\/participants(\?watch=1)?$/i.exec(req.url);
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
         return response(res,200,await campaignChat.participants(user.id,match[1],!match[2]));
      }
      if(campaignChat&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/chat\/attachments(?:\/[0-9a-f-]{36})?$/i.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/chat\/attachments(?:\/([0-9a-f-]{36}))?$/i.exec(req.url);if(!['GET','POST','DELETE'].includes(req.method))throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET'&&match[2]){const file=await campaignChat.readAttachment(user.id,match[1],match[2]);return binaryResponse(res,200,file.mimeType,file.bytes);}
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='POST'&&!match[2])return response(res,201,await campaignChat.saveAttachment(user.id,match[1],await readJson(req,70000000)));
        if(req.method==='DELETE'&&match[2])return response(res,200,await campaignChat.removeAttachment(user.id,match[1],match[2]));
        throw new HttpProblem(405,'Metodo non consentito');
      }
      if(campaignChat&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/chat\/private(?:\/[0-9a-f-]{36})?$/i.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/chat\/private(?:\/([0-9a-f-]{36}))?$/i.exec(req.url);if(!['GET','POST','DELETE'].includes(req.method))throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET')return response(res,200,await campaignChat.privateList(user.id,match[1],match[2]??null));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='POST'&&!match[2])return response(res,201,await campaignChat.privateSend(user.id,match[1],await readJson(req,100000)));
        if(req.method==='DELETE'&&match[2])return response(res,200,await campaignChat.privateRemove(user.id,match[1],match[2]));
        throw new HttpProblem(405,'Metodo non consentito');
      }
      if(campaignChat&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/chat\/private-clear\/[0-9a-f-]{36}$/i.test(req.url??'')){
        if(req.method!=='DELETE')throw new HttpProblem(405,'Metodo non consentito');const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/chat\/private-clear\/([0-9a-f-]{36})$/i.exec(req.url);
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');return response(res,200,await campaignChat.privateClear(user.id,match[1],match[2]));
      }
      if(campaignChat&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/chat\/[0-9a-f-]{36}\/reaction$/i.test(req.url??'')){
        if(req.method!=='PUT')throw new HttpProblem(405,'Metodo non consentito');const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/chat\/([0-9a-f-]{36})\/reaction$/i.exec(req.url);
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');const body=await readJson(req);if(Object.keys(body).join(',')!=='char')throw new HttpProblem(400,'Reazione non valida');return response(res,200,await campaignChat.react(user.id,match[1],match[2],body.char));
      }
       if(campaignChat&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/chat\/dice-starts$/i.test(req.url??'')){
         const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/chat\/dice-starts$/i.exec(req.url);
         if(!['GET','POST'].includes(req.method))throw new HttpProblem(405,'Metodo non consentito');
         const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
         const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
         if(req.method==='GET')return response(res,200,await campaignChat.diceStarts(user.id,match[1]));
         if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
         return response(res,201,await campaignChat.startDice(user.id,match[1],await readJson(req,110000)));
       }
       if(campaignChat&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/chat\/presence-stream(?:\?watch=1)?$/i.test(req.url??'')){
        if(req.method!=='GET')throw new HttpProblem(405,'Metodo non consentito');
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/chat\/presence-stream(\?watch=1)?$/i.exec(req.url);
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        return await campaignChat.presenceStream(user.id,match[1],res,async()=>{
          const current=await getSessionUser(token);
          return current?.id===user.id;
        },{watchOnly:!!match[2]});
      }
      if(campaignChat&&/^\/vtt\/campaigns\/[^/]+\/chat(?:\/[^/]+)?$/.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/chat(?:\/([0-9a-f-]{36}))?$/i.exec(req.url);
        if(!match||!['GET','POST','DELETE'].includes(req.method)||req.method==='GET'&&match[2]||req.method==='POST'&&match[2])throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET')return response(res,200,await campaignChat.list(user.id,match[1]));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='POST')return response(res,201,await campaignChat.send(user.id,match[1],await readJson(req,100000)));
        if(match[2])return response(res,200,await campaignChat.remove(user.id,match[1],match[2]));
        return response(res,200,await campaignChat.clear(user.id,match[1]));
      }
      const diceFaceRoute=diceFaceImages?/^\/vtt\/campaigns\/([0-9a-f-]{36})\/custom-dice\/([0-9a-f-]{36})\/face-images(?:\/([0-9a-f-]{36}))?$/i.exec(req.url??''):null;
      const diceFaceRead=diceFaceImages?/^\/vtt\/campaigns\/([0-9a-f-]{36})\/dice-face-images\/([0-9a-f-]{36})\/content$/i.exec(req.url??''):null;
      if(diceFaceRoute){
        const [,campaign,die,image]=diceFaceRoute;
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET')throw new HttpProblem(405,'Metodo non consentito');
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='POST'&&!image)
          return response(res,201,await diceFaceImages.images.upload(user.id,campaign,die,await readJson(req,180000)));
        if(req.method==='DELETE'&&image)
          return response(res,200,await diceFaceImages.images.cancel(user.id,campaign,die,image,await readJson(req)));
        throw new HttpProblem(405,'Metodo non consentito');
      }
      if(diceFaceRead){
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method!=='GET')throw new HttpProblem(405,'Metodo non consentito');
        const image=await diceFaceImages.images.read(user.id,diceFaceRead[1],diceFaceRead[2]);
        if(req.headers['if-none-match']===image.etag)return diceFaceResponse(res,304,image,null,true);
        return diceFaceResponse(res,200,image);
      }
      const diceCoreRoute=diceCore?/^\/vtt\/campaigns\/([0-9a-f-]{36})\/(custom-dice|dice-folders)(?:\/([0-9a-f-]{36}))?$/i.exec(req.url??''):null;
      const diceMoveRoute=diceCore?/^\/vtt\/campaigns\/([0-9a-f-]{36})\/dice-library\/move$/i.exec(req.url??''):null;
      if(diceCoreRoute||diceMoveRoute){
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(diceMoveRoute){
          if(req.method!=='POST')throw new HttpProblem(405,'Metodo non consentito');
          if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
          return response(res,200,await diceCore.library.move(user.id,diceMoveRoute[1],await readJson(req)));
        }
        const [,campaign,collection,item]=diceCoreRoute;
        const folders=collection.toLowerCase()==='dice-folders';
        const service=folders?diceCore.library:(diceFaceImages?.customDice??diceCore.customDice);
        if(req.method==='GET'&&!item)return response(res,200,await service.list(user.id,campaign));
        if(!((req.method==='POST'&&!item)||(['PATCH','DELETE'].includes(req.method)&&item)))
          throw new HttpProblem(405,'Metodo non consentito');
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='POST')return response(res,201,await service.create(user.id,campaign,await readJson(req,100000)));
        if(req.method==='PATCH')return response(res,200,await service.update(user.id,campaign,item,await readJson(req,100000)));
        return response(res,200,folders?
          await service.remove(user.id,campaign,item,await readJson(req)):
          await service.remove(user.id,campaign,item));
      }
      if(diceFormulas&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/dice-formulas(?:\/[0-9a-f-]{36})?$/i.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/dice-formulas(?:\/([0-9a-f-]{36}))?$/i.exec(req.url);
        if(!['GET','POST','PUT','PATCH','DELETE'].includes(req.method))throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET'&&!match[2])return response(res,200,await diceFormulas.list(user.id,match[1]));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='POST'&&!match[2])return response(res,201,await diceFormulas.create(user.id,match[1],await readJson(req)));
        if((req.method==='PUT'||req.method==='PATCH')&&match[2])return response(res,200,await diceFormulas.update(user.id,match[2],await readJson(req)));
        if(req.method==='DELETE'&&match[2])return response(res,200,await diceFormulas.remove(user.id,match[2]));
        throw new HttpProblem(405,'Metodo non consentito');
      }
      if(diceFormulas&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/dice-formulas\/reorder$/i.test(req.url??'')){
        if(req.method!=='POST')throw new HttpProblem(405,'Metodo non consentito');
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/dice-formulas\/reorder$/i.exec(req.url);
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req);if(!Array.isArray(body.ids))throw new HttpProblem(400,'Lista ordinamento non valida');
        return response(res,200,await diceFormulas.reorder(user.id,match[1],body.ids));
      }
      if(diceStandardStyles&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/dice-standard-styles$/i.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/dice-standard-styles$/i.exec(req.url);
        if(!['GET','PUT'].includes(req.method))throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET')return response(res,200,await diceStandardStyles.list(user.id,match[1]));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req,20000);
        if(!body||typeof body!=='object'||Array.isArray(body)||
           Object.keys(body).sort().join(',')!=='styles'||!Array.isArray(body.styles))
          throw new HttpProblem(400,'Stili dadi non validi');
        return response(res,200,await diceStandardStyles.save(user.id,match[1],body.styles));
      }
      if(equipmentCatalog&&/^\/vtt\/campaigns\/[^/]+\/equipment(?:\/[^/]+)?$/.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/equipment(?:\/([0-9a-f-]{36}))?$/i.exec(req.url);
        if(!match)throw new HttpProblem(400,'Percorso oggetti non valido');
        if(!['GET','PUT','DELETE'].includes(req.method)||req.method==='GET'&&match[2]||req.method==='PUT'&&match[2]||req.method==='DELETE'&&!match[2])throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET')return response(res,200,await equipmentCatalog.list(user.id,match[1]));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='DELETE')return response(res,200,await equipmentCatalog.remove(user.id,match[1],match[2]));
        return response(res,200,await equipmentCatalog.save(user.id,match[1],await readJson(req,100000)));
      }
      if(campaignDocuments&&/^\/vtt\/campaigns\/[^/]+\/documents\/[^/]+$/.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/documents\/([a-z-]+)$/i.exec(req.url);
        if(!match)throw new HttpProblem(400,'Percorso documento non valido');
        if(!['GET','PUT','DELETE'].includes(req.method))throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET')return response(res,200,await campaignDocuments.read(user.id,match[1],match[2]));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='DELETE')return response(res,200,await campaignDocuments.remove(user.id,match[1],match[2]));
        const body=await readJson(req,510000);return response(res,200,await campaignDocuments.save(user.id,match[1],match[2],body.value));
      }
      if(visualAssets?.collection&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/visual-asset-collection(?:\/[0-9a-f-]{36})?$/i.test(req.url??'')){
       const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/visual-asset-collection(?:\/([0-9a-f-]{36}))?$/i.exec(req.url);
       const token=extractSession(req);
       if(!token)return response(res,401,{error:'Non autenticato'});
       const user=await getSessionUser(token);
       if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
       if(req.method==='GET'&&!match[2])return response(res,200,await visualAssets.collection(user.id,match[1]));
       if(req.method!=='DELETE'||!match[2])throw new HttpProblem(405,'Metodo non consentito');
       if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
       return response(res,200,await visualAssets.removeFromCollection(user.id,match[1],match[2],await readJson(req)));
      }
      if(visualAssets&&/^\/vtt\/campaigns\/[^/]+\/visual-assets\/[^/]+\/content$/.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/visual-assets\/([0-9a-f-]{36})\/content$/i.exec(req.url);
        if(!match||req.method!=='GET')throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const asset=await visualAssets.read(user.id,match[1],match[2]);
        return binaryResponse(res,200,asset.mimeType,asset.bytes);
      }
      if(visualAssets&&/^\/vtt\/campaigns\/[^/]+\/visual-assets(?:\/[^/]+)?$/.test(req.url??'')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/visual-assets(?:\/([0-9a-f-]{36}))?$/i.exec(req.url);
        if(!match)throw new HttpProblem(400,'Percorso asset non valido');
        if(!['GET','PUT','DELETE'].includes(req.method)||req.method==='GET'&&match[2]||req.method==='PUT'&&match[2]||req.method==='DELETE'&&!match[2])throw new HttpProblem(405,'Metodo non consentito');
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET')return response(res,200,await visualAssets.list(user.id,match[1]));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='DELETE')return response(res,200,await visualAssets.remove(user.id,match[1],match[2]));
        return response(res,200,await visualAssets.save(user.id,match[1],await readJson(req,9*1024*1024)));
      }
      // Read-only roster. No membership changes or email addresses in the response.
      if(campaignRoster && req.method==='GET' &&
         req.url?.startsWith('/vtt/campaigns/') &&
         req.url.endsWith('/roster')){
        const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/roster$/i.exec(req.url);
        if(!match)throw new HttpProblem(400,'Campagna non valida');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        return response(res,200,await campaignRoster.list(user.id,match[1]));
      }
      if(campaigns && typeof campaigns.remove==='function' && req.method==='DELETE' &&
         /^\/vtt\/campaigns\/[0-9a-f-]{36}$/i.test(req.url??'')){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        return response(res,200,await campaigns.remove(user.id,
          req.url.slice('/vtt/campaigns/'.length),await readJson(req)));
      }
      if(campaigns && req.url?.startsWith('/vtt/campaigns/') && req.url.length === '/vtt/campaigns/'.length + 36 && req.method==='PATCH'){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const campaignId=req.url.slice('/vtt/campaigns/'.length);
        const body=await readJson(req);
        return response(res,200,await campaigns.update(user.id,campaignId,body));
      }
      if(campaigns?.brandingSource&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/branding-source\/(logo|cover)$/i.test(req.url??'')){
       const match=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/branding-source\/(logo|cover)$/i.exec(req.url);
       if(!['GET','PUT'].includes(req.method))throw new HttpProblem(405,'Metodo non consentito');
       const token=extractSession(req);
       if(!token)return response(res,401,{error:'Non autenticato'});
       const user=await getSessionUser(token);
       if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
       if(req.method==='PUT'&&req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
       return response(res,200,await campaigns.brandingSource(user.id,match[1],match[2],
        req.method==='PUT'?await readJson(req):undefined));
      }
      // Campaign logo/cover references. Same-origin, cookie-only owner write;
      // the SQL routine also verifies that each asset belongs to the campaign.
      if(campaigns && typeof campaigns.setBranding==='function' && req.method==='PUT' &&
         /^\/vtt\/campaigns\/[0-9a-f-]{36}\/branding$/i.test(req.url??'')){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const campaignId=req.url.slice('/vtt/campaigns/'.length,-'/branding'.length);
        return response(res,200,await campaigns.setBranding(user.id,campaignId,await readJson(req)));
      }
      if(campaignInvites&&req.method==='POST'&&
         /^\/vtt\/campaigns\/[0-9a-f-]{36}\/invite-code$/i.test(req.url??'')){
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const campaignId=req.url.slice('/vtt/campaigns/'.length,-'/invite-code'.length);
        return response(res,200,await campaignInvites.rotate(user.id,campaignId));
      }
      if(campaignInvites&&req.method==='GET'&&req.url?.startsWith('/vtt/campaign-invites/preview?')){
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const url=new URL(req.url,origin);
        if(url.pathname!=='/vtt/campaign-invites/preview'||
           [...url.searchParams.keys()].join(',')!=='code'||url.searchParams.getAll('code').length!==1)
          throw new HttpProblem(400,'Query invito non valida');
        return response(res,200,await campaignInvites.preview(user.id,url.searchParams.get('code')));
      }
      if(campaignInvites&&req.method==='POST'&&req.url==='/vtt/campaign-invites/join'){
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req);
        if(Object.keys(body).join(',')!=='code'||typeof body.code!=='string')
          throw new HttpProblem(400,'Codice invito non valido');
        return response(res,200,await campaignInvites.join(user.id,body.code));
      }
      if(campaignInviteNotifications){
       const sessionUser=async req=>{
        const token=extractSession(req);if(!token)return null;
        return getSessionUser(token);};
       const sameOrigin=req=>{
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');};
        if(req.method==='GET'&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/invitees\?/i.test(req.url??'')){
         const user=await sessionUser(req);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
         const url=new URL(req.url,origin);
         if(!/^\/vtt\/campaigns\/[0-9a-f-]{36}\/invitees$/i.test(url.pathname)||
          [...url.searchParams.keys()].join(',')!=='q'||
          url.searchParams.getAll('q').length!==1)throw new HttpProblem(400,'Query non valida');
         const campaignId=url.pathname.slice('/vtt/campaigns/'.length,-'/invitees'.length);
         return response(res,200,await campaignInviteNotifications.listInvitees(user.id,campaignId,url.searchParams.get('q')));
       }
       if(req.method==='POST'&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/invite-account$/i.test(req.url??'')){
        const user=await sessionUser(req);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        sameOrigin(req);
        const campaignId=req.url.slice('/vtt/campaigns/'.length,-'/invite-account'.length);
        const body=await readJson(req);
        if(Object.keys(body).join(',')!=='inviteeId'||typeof body.inviteeId!=='string')
         throw new HttpProblem(400,'Destinatario non valido');
        return response(res,200,await campaignInviteNotifications.send(user.id,campaignId,body.inviteeId));
       }
       if(req.method==='GET'&&req.url==='/vtt/campaign-invites'){
        const user=await sessionUser(req);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        return response(res,200,await campaignInviteNotifications.list(user.id));
       }
        if(req.method==='POST'&&req.url==='/vtt/campaign-invites/respond'){
        const user=await sessionUser(req);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        sameOrigin(req);
        const body=await readJson(req);
        if(Object.keys(body).sort().join(',')!=='action,id'||typeof body.id!=='string'||
         !['accept','decline'].includes(body.action))throw new HttpProblem(400,'Risposta non valida');
         return response(res,200,await campaignInviteNotifications.respond(user.id,body.id,body.action));
        }
        if(req.method==='POST'&&req.url==='/vtt/campaign-invites/read'){
         const user=await sessionUser(req);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
         sameOrigin(req);
         const body=await readJson(req);
         if(Object.keys(body).join(',')!=='id'||typeof body.id!=='string')
          throw new HttpProblem(400,'Notifica non valida');
         return response(res,200,await campaignInviteNotifications.markRead(user.id,body.id));
        }
        if(req.method==='POST'&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/leave$/i.test(req.url??'')){
         const user=await sessionUser(req);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
         sameOrigin(req);
         const body=await readJson(req);
         if(Object.keys(body).length!==0)throw new HttpProblem(400,'Richiesta non valida');
         const campaignId=req.url.slice('/vtt/campaigns/'.length,-'/leave'.length);
         return response(res,200,await campaignInviteNotifications.leave(user.id,campaignId));
        }
        if(req.method==='POST'&&/^\/vtt\/campaigns\/[0-9a-f-]{36}\/remove-player$/i.test(req.url??'')){
         const user=await sessionUser(req);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
         sameOrigin(req);
         const body=await readJson(req);
         if(Object.keys(body).sort().join(',')!=='playerId'||typeof body.playerId!=='string')
          throw new HttpProblem(400,'Giocatore non valido');
         const campaignId=req.url.slice('/vtt/campaigns/'.length,-'/remove-player'.length);
         return response(res,200,await campaignInviteNotifications.removePlayer(user.id,campaignId,body.playerId));
        }
       }
      // Current player memberships are queried independently from GM-owned campaigns.
      if(playerCharacters&&req.method==='GET'&&req.url==='/vtt/player-campaigns'){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        return response(res,200,await playerCharacters.listCampaigns(user.id));
      }
      // Read-only player access to visual assets CURRENTLY referenced by the
      // player's assigned sheets. Owner list/save/remove stay on /vtt/campaigns.
      if(visualAssets&&playerCharacters&&req.method==='GET'&&
         /^\/vtt\/player-campaigns\/[0-9a-f-]{36}\/visual-assets$/.test(req.url??'')){
        const match=/^\/vtt\/player-campaigns\/([0-9a-f-]{36})\/visual-assets$/i.exec(req.url);
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        return response(res,200,await visualAssets.listForPlayer(user.id,match[1]));
      }
       // Dedicated member-facing sheet reads; SQL rechecks membership and
       // projects public fields. Full JSON is separately claimant-only.
       if(playerCharacters?.listMemberSheets&&req.method==='GET'&&
          req.url?.startsWith('/vtt/player-sheets?')){
         const token=extractSession(req);
         if(!token)return response(res,401,{error:'Non autenticato'});
         const user=await getSessionUser(token);
         if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
         const url=new URL(req.url,origin);
         if(url.pathname!=='/vtt/player-sheets'||
            [...url.searchParams.keys()].join(',')!=='campaignId'||
            url.searchParams.getAll('campaignId').length!==1)
           throw new HttpProblem(400,'Query non valida');
         return response(res,200,await playerCharacters.listMemberSheets(user.id,url.searchParams.get('campaignId')));
       }
       if(playerCharacters?.readClaimed&&req.method==='GET'&&
          req.url?.startsWith('/vtt/player-claimed-sheet/')){
         const token=extractSession(req);
         if(!token)return response(res,401,{error:'Non autenticato'});
         const user=await getSessionUser(token);
         if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
         const url=new URL(req.url,origin);
         const match=/^\/vtt\/player-claimed-sheet\/([0-9a-f-]{36})$/i.exec(url.pathname);
         if(!match||[...url.searchParams.keys()].join(',')!=='campaignId'||
            url.searchParams.getAll('campaignId').length!==1)
           throw new HttpProblem(400,'Query non valida');
         return response(res,200,await playerCharacters.readClaimed(user.id,url.searchParams.get('campaignId'),match[1]));
       }
       // Read-only player access to CURRENTLY assigned sheets; no owner write API.
      // The SQL function checks the logged-in player, membership and campaign.
      if(playerCharacters&&req.method==='GET'&&
         req.url?.startsWith('/vtt/player-characters?')){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const url=new URL(req.url,origin);
        if(url.pathname!=='/vtt/player-characters'||
           [...url.searchParams.keys()].join(',')!=='campaignId'||
           url.searchParams.getAll('campaignId').length!==1)
          throw new HttpProblem(400,'Query non valida');
        return response(res,200,await playerCharacters.list(user.id,url.searchParams.get('campaignId')));
      }
      // Original portrait source: restricted to active GM owner, never players.
      // Feature flag is the same as cropped portrait, but schema 032 must be applied.
      if(characterPortraits&&req.url?.startsWith('/vtt/character-portrait-source/')){
        const match=/^\/vtt\/character-portrait-source\/([0-9a-f-]{36})\?campaignId=([0-9a-f-]{36})$/i.exec(req.url);
        if(!match||!['GET','PUT'].includes(req.method))
         throw new HttpProblem(400,'Richiesta sorgente non valida');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET')return response(res,200,
         await characterPortraits.readSource(user.id,match[2],match[1]));
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req,2900000);
        return response(res,200,await characterPortraits.saveSource(user.id,match[2],match[1],body));
      }
      // Isolated owner-managed portrait binary. Exact query and same-origin
      // checks apply even to authenticated sessions. Player reads are SQL gated.
      if(bugReports&&/^\/vtt\/bug-reports$/i.test(req.url??'')){
       const token=extractSession(req);
       if(!token)return response(res,401,{error:'Non autenticato'});
       const user=await getSessionUser(token);
       if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
       if(req.method==='POST'){
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        return response(res,201,await bugReports.create(user,await readJson(req,10000)));
       }
       if(req.method==='GET')return response(res,200,await bugReports.list(user));
       throw new HttpProblem(405,'Metodo non consentito');
      }
      if(news&&/^\/vtt\/news(?:\?.*)?$/i.test(req.url??'')){
       if(req.method!=='GET')throw new HttpProblem(405,'Metodo non consentito');
       const token=extractSession(req);
       if(!token)return response(res,401,{error:'Non autenticato'});
       const user=await getSessionUser(token);
       if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
       return response(res,200,await news.list());
      }
      if(userAvatars&&/^\/vtt\/user-avatar\/[0-9a-f-]{36}\/content$/i.test(req.url??'')){
       if(req.method!=='GET')throw new HttpProblem(405,'Metodo non consentito');
       const token=extractSession(req);
       if(!token)return response(res,401,{error:'Non autenticato'});
       const user=await getSessionUser(token);
       if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
       const match=/^\/vtt\/user-avatar\/([0-9a-f-]{36})\/content$/i.exec(req.url);
       const avatar=await userAvatars.read(user.id,match[1]);
       if(avatar.redirect){
        res.writeHead(302,{location:avatar.redirect,'cache-control':'private, no-store',
         'referrer-policy':'no-referrer'});
        return res.end();
       }
       res.writeHead(200,{'content-type':avatar.mimeType,'cache-control':'private, max-age=300',
        'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer'});
       return res.end(avatar.bytes);
      }
       if(characterPortraits&&req.url?.startsWith('/vtt/character-portrait/')){
         const match=/^\/vtt\/character-portrait\/([0-9a-f-]{36})(\/image)?\?campaignId=([0-9a-f-]{36})$/i.exec(req.url);
         if(!match||!['GET','PUT'].includes(req.method)||(match[2]&&req.method!=='GET'))
          throw new HttpProblem(400,'Richiesta ritratto non valida');
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
         if(req.method==='GET'){
          const portrait=await characterPortraits.read(user.id,match[3],match[1]);
          if(!match[2])return response(res,200,portrait);
          if(!['image/png','image/jpeg','image/webp'].includes(portrait.mimeType)||
           typeof portrait.dataBase64!=='string'||portrait.dataBase64.length>699052||
           !/^[A-Za-z0-9+/]+={0,2}$/.test(portrait.dataBase64))
           throw new HttpProblem(500,'Ritratto non valido');
          const bytes=Buffer.from(portrait.dataBase64,'base64');
          if(bytes.length<12||bytes.length>524288)throw new HttpProblem(500,'Ritratto non valido');
          res.writeHead(200,{'content-type':portrait.mimeType,'cache-control':'private, no-store',
           'vary':'Cookie','x-content-type-options':'nosniff','referrer-policy':'no-referrer'});
          return res.end(bytes);
         }
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req,700000);
         return response(res,200,await characterPortraits.save(user.id,match[3],match[1],body));
      }
      // Owner-authorized character assignments; SQL verifies campaign and active membership.
      // This capability is disabled unless the CI-only 028 schema is explicitly enabled.
      if(characterAssignments&&req.method==='GET'&&
         req.url?.startsWith('/vtt/character-assignments?')){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const url=new URL(req.url,origin);
        if(url.pathname!=='/vtt/character-assignments'||
           [...url.searchParams.keys()].join(',')!=='campaignId'||
           url.searchParams.getAll('campaignId').length!==1)
          throw new HttpProblem(400,'Query non valida');
        return response(res,200,await characterAssignments.list(user.id,url.searchParams.get('campaignId')));
      }
      if(characterAssignments&&req.method==='PATCH'&&
         req.url?.startsWith('/vtt/character-assignments/')){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const charId=req.url.slice('/vtt/character-assignments/'.length);
        const body=await readJson(req);
        if(Object.keys(body).sort().join(',')!=='campaignId,playerId')
          throw new HttpProblem(400,'Assegnazione non valida');
        return response(res,200,await characterAssignments.set(user.id,
          body.campaignId,charId,body.playerId));
      }
      if(characterClaims&&req.method==='POST'){
        const match=/^\/vtt\/player-characters\/([0-9a-f-]{36})\/(claim|release)$/i.exec(req.url??'');
        if(match){
          const token=extractSession(req);
          if(!token)return response(res,401,{error:'Non autenticato'});
          const user=await getSessionUser(token);
          if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
          if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
          if(req.headers['transfer-encoding']||(req.headers['content-length']&&req.headers['content-length']!=='0'))
            throw new HttpProblem(400,'Il claim non accetta dati client');
          return response(res,200,await characterClaims[match[2].toLowerCase()](user.id,match[1]));
        }
      }
      if(characterClaims&&req.method==='PUT'){
        const match=/^\/vtt\/player-characters\/([0-9a-f-]{36})$/i.exec(req.url??'');
        if(match){
          const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
          const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
          if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
          const body=await readJson(req);
          return response(res,200,await characterClaims.save(user.id,body.campaignId,match[1],body));
        }
      }
      if(characterClaims&&req.method==='GET'&&req.url?.startsWith('/vtt/player-character-claims?')){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const url=new URL(req.url,origin);
        if(url.pathname!=='/vtt/player-character-claims'||[...url.searchParams.keys()].join(',')!=='campaignId'||url.searchParams.getAll('campaignId').length!==1)
          throw new HttpProblem(400,'Query non valida');
        return response(res,200,await characterClaims.list(user.id,url.searchParams.get('campaignId')));
      }
       if(characterClaims&&req.method==='GET'&&req.url?.startsWith('/vtt/my-character-claims?')){
         const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
         const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
         const url=new URL(req.url,origin);
         if(url.pathname!=='/vtt/my-character-claims'||[...url.searchParams.keys()].join(',')!=='campaignId'||url.searchParams.getAll('campaignId').length!==1)throw new HttpProblem(400,'Query non valida');
         return response(res,200,await characterClaims.playerClaims(user.id,url.searchParams.get('campaignId')));
       }
       if(characterClaims&&req.method==='GET'&&req.url?.startsWith('/vtt/player-character-claim?')){
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const url=new URL(req.url,origin);
        if(url.pathname!=='/vtt/player-character-claim'||[...url.searchParams.keys()].join(',')!=='campaignId'||url.searchParams.getAll('campaignId').length!==1)throw new HttpProblem(400,'Query non valida');
        return response(res,200,await characterClaims.current(user.id,url.searchParams.get('campaignId')));
      }
      if(characterClaims&&req.method==='GET'&&req.url?.startsWith('/vtt/owned-character-claims?')){
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const url=new URL(req.url,origin);
        if(url.pathname!=='/vtt/owned-character-claims'||[...url.searchParams.keys()].join(',')!=='campaignId'||url.searchParams.getAll('campaignId').length!==1)throw new HttpProblem(400,'Query non valida');
        return response(res,200,await characterClaims.owned(user.id,url.searchParams.get('campaignId')));
      }
      // Availability is a GM-only preparatory flag; it never assigns a PG.
      if(characterAvailability&&req.method==='GET'&&
         req.url?.startsWith('/vtt/character-availability?')){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const url=new URL(req.url,origin);
        if(url.pathname!=='/vtt/character-availability'||
           [...url.searchParams.keys()].join(',')!=='campaignId'||
           url.searchParams.getAll('campaignId').length!==1)
          throw new HttpProblem(400,'Query non valida');
        return response(res,200,await characterAvailability.list(user.id,url.searchParams.get('campaignId')));
      }
      if(characterAvailability&&req.method==='PATCH'&&
         req.url?.startsWith('/vtt/character-availability/')){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const charId=req.url.slice('/vtt/character-availability/'.length);
        const body=await readJson(req);
        if(Object.keys(body).sort().join(',')!=='availableForPlayers,campaignId')
          throw new HttpProblem(400,'Dati disponibilità non validi');
        return response(res,200,await characterAvailability.set(user.id,
          body.campaignId,charId,body.availableForPlayers));
      }
      if(logicalCharacters && (req.url==='/vtt/characters'||req.url?.startsWith('/vtt/characters?')) &&
         req.method==='GET'&&!new URL(req.url,origin).searchParams.has('campaignId')){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const url=new URL(req.url,origin);
        if(url.pathname!=='/vtt/characters')
          throw new HttpProblem(400,'Query personaggi non valida');
        const keys=[...url.searchParams.keys()];
        const after=url.searchParams.get('after');
        if(keys.length===0)return response(res,200,await logicalCharacters.list(user.id,null));
        if(keys.length!==1||keys[0]!=='after'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(after||''))
          throw new HttpProblem(400,'Query personaggi non valida');
        return response(res,200,await logicalCharacters.list(user.id,after));
      }
      if(logicalCharacters && req.method==='PATCH' &&
         /^\/vtt\/characters\/[0-9a-f-]{36}\/campaign$/i.test(req.url??'')){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const characterId=/^\/vtt\/characters\/([0-9a-f-]{36})\/campaign$/i.exec(req.url??'')[1];
        const body=await readJson(req);
        if(Object.keys(body).sort().join(',')!=='campaignId'||!(body.campaignId===null||typeof body.campaignId==='string'))
          throw new HttpProblem(400,'Assegnazione non valida');
        return response(res,200,await logicalCharacters.assign(user.id,characterId,body.campaignId));
      }
      if(characters && req.url?.startsWith('/vtt/characters?') && req.method==='GET'){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        const url=new URL(req.url,origin);
        if([...url.searchParams.keys()].some(key=>key!=='campaignId')||url.searchParams.getAll('campaignId').length!==1)
          throw new HttpProblem(400,'Query non valida');
        return response(res,200,await characters.list(user.id,url.searchParams.get('campaignId')));
      }
      if(characters && req.url==='/vtt/characters' && req.method==='POST'){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req);
        if(typeof body.campaignId!=='string'||Object.keys(body).sort().join(',')!=='campaignId,name')
          throw new HttpProblem(400,'Dati personaggio non validi');
        return response(res,201,await characters.create(user.id,body.campaignId,{name:body.name}));
      }
      if(characters && req.url?.startsWith('/vtt/characters/') && req.method==='PUT'){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const characterId=req.url.slice('/vtt/characters/'.length);
        if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(characterId))
          throw new HttpProblem(400,'Personaggio non valido');
        const body=await readJson(req,65536);
        return response(res,200,await characters.save(user.id,body.campaignId,characterId,body));
      }
      if(characters && req.url?.startsWith('/vtt/characters/') && req.method==='DELETE'){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const characterId=req.url.slice('/vtt/characters/'.length);
        if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(characterId))
          throw new HttpProblem(400,'Personaggio non valido');
        const body=await readJson(req);
        if(typeof body.campaignId!=='string'||Object.keys(body).length!==1)
          throw new HttpProblem(400,'Dati cancellazione non validi');
        return response(res,200,await characters.archive(user.id,body.campaignId,characterId));
      }
      // Original custom tabs for Aruba-native PNG and Monster documents.
      if(narrativeEntityNotes&&req.url?.startsWith('/vtt/narrative-entity-notes')&&
       ['GET','POST','PATCH','DELETE'].includes(req.method)){
        const token=extractSession(req);if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method!=='GET'&&req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='GET'){
          const url=new URL(req.url,origin);
          if(url.pathname!=='/vtt/narrative-entity-notes'||
           !['campaignId,entityId,kind','campaignId,entityId,kind,parentId'].includes([...url.searchParams.keys()].sort().join(','))||
           ['campaignId','entityId','kind'].some(key=>url.searchParams.getAll(key).length!==1)||url.searchParams.getAll('parentId').length>1)
            throw new HttpProblem(400,'Query note narrative non valida');
          const args=[user.id,url.searchParams.get('campaignId'),url.searchParams.get('kind'),url.searchParams.get('entityId')];
          const parentId=url.searchParams.get('parentId');
          return response(res,200,parentId===null?await narrativeEntityNotes.list(...args):await narrativeEntityNotes.list(...args,parentId));
        }
        const body=await readJson(req,MAX_NOTE_BODY);
        if(typeof body.campaignId!=='string'||typeof body.kind!=='string'||typeof body.entityId!=='string')
          throw new HttpProblem(400,'Identità nota narrativa non valida');
        const scope=[user.id,body.campaignId,body.kind,body.entityId];
        if(req.method==='POST'){
          if(req.url!=='/vtt/narrative-entity-notes'||
           !['campaignId,entityId,kind,tabName','campaignId,entityId,kind,parentId,tabName'].includes(Object.keys(body).sort().join(',')))
            throw new HttpProblem(400,'Dati creazione nota narrativa non validi');
          return response(res,201,await narrativeEntityNotes.create(...scope,
           body.parentId===undefined?{tabName:body.tabName}:{tabName:body.tabName,parentId:body.parentId}));
        }
        if(req.method==='PATCH'&&req.url?.startsWith('/vtt/narrative-entity-notes/order/')){
          const parentId=req.url.slice('/vtt/narrative-entity-notes/order/'.length);
          if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parentId)||
           Object.keys(body).sort().join(',')!=='campaignId,entityId,kind,tabOrder')
            throw new HttpProblem(400,'Ordine sottoschede narrative non valido');
          return response(res,200,await narrativeEntityNotes.setSubtabOrder(...scope,parentId,body.tabOrder));
        }
        const noteId=req.url?.startsWith('/vtt/narrative-entity-notes/')?req.url.slice('/vtt/narrative-entity-notes/'.length):'';
        if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(noteId))
          throw new HttpProblem(400,'Nota narrativa non valida');
        if(req.method==='PATCH'){
          if(Object.keys(body).sort().join(',')!=='campaignId,content,contentRich,entityId,hidden,kind,position,tabName,visibility')
            throw new HttpProblem(400,'Dati aggiornamento nota narrativa non validi');
          const {campaignId,kind,entityId,...changes}=body;
          return response(res,200,await narrativeEntityNotes.save(user.id,campaignId,kind,entityId,noteId,changes));
        }
        if(Object.keys(body).sort().join(',')!=='campaignId,entityId,kind')throw new HttpProblem(400,'Dati archivio nota narrativa non validi');
        return response(res,200,await narrativeEntityNotes.archive(...scope,noteId));
      }
      // Original character custom tabs: isolated staging-only notes.
      // Exact URL patterns; query cannot smuggle owner or role.
      if(entityNotes && req.url?.startsWith('/vtt/entity-notes') &&
       ['GET','POST','PATCH','DELETE'].includes(req.method)){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method!=='GET' && req.headers.origin!==origin)
          throw new HttpProblem(403,'Origine non consentita');
        if(req.method==='GET'){
          const url=new URL(req.url,origin);
          if(url.pathname!=='/vtt/entity-notes'||
            !['campaignId,characterId','campaignId,characterId,parentId'].includes([...url.searchParams.keys()].sort().join(','))||
            url.searchParams.getAll('campaignId').length!==1||
            url.searchParams.getAll('characterId').length!==1||
            url.searchParams.getAll('parentId').length>1)
            throw new HttpProblem(400,'Query note non valida');
          const campaignId=url.searchParams.get('campaignId');
          const characterId=url.searchParams.get('characterId');
          const parentId=url.searchParams.get('parentId');
          return response(res,200,parentId===null?
            await entityNotes.list(user.id,campaignId,characterId):
            await entityNotes.list(user.id,campaignId,characterId,parentId));
        }
        const body=await readJson(req,MAX_NOTE_BODY);
        if(typeof body.campaignId!=='string'||typeof body.characterId!=='string')
          throw new HttpProblem(400,'Identità nota non valida');
        if(req.method==='POST'){
          if(req.url!=='/vtt/entity-notes'||
             !['campaignId,characterId,tabName','campaignId,characterId,parentId,tabName']
              .includes(Object.keys(body).sort().join(',')))
            throw new HttpProblem(400,'Dati creazione nota non validi');
          return response(res,201,await entityNotes.create(user.id,
            body.campaignId,body.characterId,
            body.parentId===undefined?{tabName:body.tabName}:{tabName:body.tabName,parentId:body.parentId}));
        }
        if(req.method==='PATCH' && req.url?.startsWith('/vtt/entity-notes/order/')){
          const parentId=req.url.slice('/vtt/entity-notes/order/'.length);
          if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parentId))
            throw new HttpProblem(400,'Nota padre non valida');
          if(Object.keys(body).sort().join(',')!=='campaignId,characterId,tabOrder')
            throw new HttpProblem(400,'Ordine sottoschede non valido');
          if(typeof entityNotes.setSubtabOrder!=='function')throw new HttpProblem(503,'Sottoschede non disponibili');
          return response(res,200,await entityNotes.setSubtabOrder(user.id,
            body.campaignId,body.characterId,parentId,body.tabOrder));
        }
        const noteId=req.url?.startsWith('/vtt/entity-notes/')?
          req.url.slice('/vtt/entity-notes/'.length):'';
        if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(noteId))
          throw new HttpProblem(400,'Nota non valida');
        if(req.method==='PATCH'){
          if(Object.keys(body).sort().join(',')!=='campaignId,characterId,content,contentRich,hidden,position,tabName,visibility')
            throw new HttpProblem(400,'Dati aggiornamento nota non validi');
          const {campaignId,characterId,...changes}=body;
          return response(res,200,await entityNotes.save(user.id,campaignId,characterId,noteId,changes));
        }
        if(Object.keys(body).sort().join(',')!=='campaignId,characterId')
          throw new HttpProblem(400,'Dati archivio nota non validi');
        return response(res,200,await entityNotes.archive(user.id,body.campaignId,body.characterId,noteId));
      }
      // Campaign Notes are a distinct model from character custom tabs.
      // Explicit staging-only opt-in. Ownership is derived only from the cookie.
      if(campaignNotes && ['GET','POST','PATCH','DELETE'].includes(req.method) &&
        (req.url?.startsWith('/vtt/campaign-notes?')||
         req.url==='/vtt/campaign-notes'||req.url?.startsWith('/vtt/campaign-notes/'))){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET'){
          const url=new URL(req.url,origin);
          if(url.pathname==='/vtt/campaign-notes/trash'){
            if([...url.searchParams.keys()].sort().join(',')!=='campaignId'||
               url.searchParams.getAll('campaignId').length!==1||
               typeof campaignNotes.listTrash!=='function')
              throw new HttpProblem(400,'Query Cestino non valida');
            return response(res,200,await campaignNotes.listTrash(
              user.id,url.searchParams.get('campaignId')));
          }
          if(url.pathname!=='/vtt/campaign-notes'||
             !['campaignId','campaignId,parentId'].includes([...url.searchParams.keys()].sort().join(','))||
             url.searchParams.getAll('campaignId').length!==1||
             url.searchParams.getAll('parentId').length>1)
            throw new HttpProblem(400,'Query Note non valida');
          return response(res,200,await campaignNotes.listForMember(user.id,
            url.searchParams.get('campaignId'),url.searchParams.get('parentId')));
        }
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req,MAX_NOTE_BODY);
        if(req.method==='POST'){
          if(req.url==='/vtt/campaign-notes/trash/restore-all'){
            if(Object.keys(body).sort().join(',')!=='campaignId,confirmation'||
               body.confirmation!=='RESTORE_ALL_TRASH')
              throw new HttpProblem(400,'Conferma ripristino completo non valida');
            if(typeof campaignNotes.restoreAllTrash!=='function')
              throw new HttpProblem(503,'Ripristino completo non abilitato');
            return response(res,200,await campaignNotes.restoreAllTrash(user.id,body.campaignId));
          }
          if(req.url==='/vtt/campaign-notes/trash/empty'){
            if(Object.keys(body).sort().join(',')!=='campaignId,confirmation'||
               body.confirmation!=='EMPTY_TRASH')
              throw new HttpProblem(400,'Conferma svuotamento Cestino non valida');
            if(typeof campaignNotes.emptyTrash!=='function')
              throw new HttpProblem(503,'Svuotamento Cestino non abilitato');
            return response(res,200,await campaignNotes.emptyTrash(user.id,body.campaignId));
          }
          if(req.url==='/vtt/campaign-notes/trash/restore'){
            if(Object.keys(body).sort().join(',')!=='campaignId,itemId,kind'||
               !['note','folder'].includes(body.kind)||
               typeof campaignNotes.restoreTrash!=='function')
              throw new HttpProblem(400,'Ripristino Cestino non valido');
            return response(res,200,await campaignNotes.restoreTrash(
              user.id,body.campaignId,body.kind,body.itemId));
          }
          if(req.url==='/vtt/campaign-notes/trash/purge'){
            if(Object.keys(body).sort().join(',')!=='campaignId,itemId,kind'||
               !['note','folder'].includes(body.kind)||
               typeof campaignNotes.purgeTrash!=='function')
              throw new HttpProblem(400,'Eliminazione definitiva Cestino non valida');
            return response(res,200,await campaignNotes.purgeTrash(
              user.id,body.campaignId,body.kind,body.itemId));
          }
          if(req.url!=='/vtt/campaign-notes'||
             !['campaignId,parentId,title','campaignId,parentId,scope,title']
             .includes(Object.keys(body).sort().join(',')))
            throw new HttpProblem(400,'Creazione nota non valida');
          return response(res,201,await campaignNotes.create(user.id,body.campaignId,
            body.scope===undefined?
              {title:body.title,parentId:body.parentId}:
              {title:body.title,parentId:body.parentId,scope:body.scope}));
        }
        if(req.method==='PATCH' &&
           req.url?.startsWith('/vtt/campaign-notes/scope/')){
          const scopeId=req.url.slice('/vtt/campaign-notes/scope/'.length);
          if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(scopeId)||
             Object.keys(body).sort().join(',')!=='campaignId,scope'||
             !['gm','shared'].includes(body.scope)||
             typeof campaignNotes.changeScope!=='function')
            throw new HttpProblem(400,'Cambio sezione Nota non valido');
          return response(res,200,await campaignNotes.changeScope(
            user.id,body.campaignId,scopeId,body.scope));
        }
        if(req.method==='PATCH' &&
           req.url?.startsWith('/vtt/campaign-notes/folder/')){
          const movingId=req.url.slice('/vtt/campaign-notes/folder/'.length);
          if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(movingId))
            throw new HttpProblem(400,'Nota non valida');
          if(Object.keys(body).sort().join(',')!=='campaignId,folderId' ||
             typeof campaignNotes.moveToFolder!=='function')
            throw new HttpProblem(400,'Spostamento Nota non valido');
          return response(res,200,await campaignNotes.moveToFolder(
            user.id,body.campaignId,movingId,body.folderId));
        }
        if(req.method==='PATCH' &&
           req.url?.startsWith('/vtt/campaign-notes/icon/')){
          const iconNoteId=req.url.slice('/vtt/campaign-notes/icon/'.length);
          if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(iconNoteId)||
             Object.keys(body).sort().join(',')!=='campaignId,titleIcon'||
             typeof campaignNotes.setTitleIcon!=='function')
            throw new HttpProblem(400,'Icona Nota non valida');
          return response(res,200,await campaignNotes.setTitleIcon(
            user.id,body.campaignId,iconNoteId,body.titleIcon));
        }
        if(req.method==='PATCH' &&
           req.url?.startsWith('/vtt/campaign-notes/order/')){
          const parentNoteId=req.url.slice('/vtt/campaign-notes/order/'.length);
          if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parentNoteId)||
             Object.keys(body).sort().join(',')!=='campaignId,tabOrder'||
             typeof campaignNotes.setSubtabOrder!=='function')
            throw new HttpProblem(400,'Ordine sottoschede non valido');
          return response(res,200,await campaignNotes.setSubtabOrder(
            user.id,body.campaignId,parentNoteId,body.tabOrder));
        }
        const noteId=req.url?.startsWith('/vtt/campaign-notes/')?
          req.url.slice('/vtt/campaign-notes/'.length):'';
        if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(noteId))
          throw new HttpProblem(400,'Nota non valida');
        if(req.method==='PATCH'){
           if(Object.keys(body).sort().join(',')!==(campaignNotes.revisionGuardEnabled?
              'campaignId,contentRich,position,revision,title,visibility':
              'campaignId,contentRich,position,title,visibility'))
             throw new HttpProblem(400,'Aggiornamento nota non valido');
           return response(res,200,await campaignNotes.save(user.id,body.campaignId,noteId,
             {title:body.title,contentRich:body.contentRich,
              position:body.position,visibility:body.visibility,
              ...(campaignNotes.revisionGuardEnabled?{revision:body.revision}:{})}));
        }
        if(Object.keys(body).sort().join(',')!=='campaignId')
          throw new HttpProblem(400,'Archiviazione nota non valida');
        return response(res,200,await campaignNotes.archive(user.id,body.campaignId,noteId));
      }
      // Campaign folder operations: authenticated session, isolated from PG tabs.
      // No client-provided role/owner/scope escalation. Explicit staging-only service.
      if(campaignFolders && ['GET','POST','PATCH','DELETE'].includes(req.method) &&
       (req.url==='/vtt/campaign-note-folders'||
        req.url?.startsWith('/vtt/campaign-note-folders?')||
        req.url?.startsWith('/vtt/campaign-note-folders/'))){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET'){
          const url=new URL(req.url,origin);
          if(url.pathname!=='/vtt/campaign-note-folders'||
           [...url.searchParams.keys()].sort().join(',')!=='campaignId,scope'||
           url.searchParams.getAll('campaignId').length!==1||
           url.searchParams.getAll('scope').length!==1)
            throw new HttpProblem(400,'Query cartelle non valida');
          return response(res,200,await campaignFolders.list(user.id,
           url.searchParams.get('campaignId'),url.searchParams.get('scope')));
        }
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req);
        if(req.method==='POST'){
          if(req.url!=='/vtt/campaign-note-folders'||
           Object.keys(body).sort().join(',')!=='campaignId,name,parentId,scope')
            throw new HttpProblem(400,'Creazione cartella non valida');
          return response(res,201,await campaignFolders.create(user.id,body));
        }
        if(req.method==='PATCH' &&
          req.url?.startsWith('/vtt/campaign-note-folders/presentation/')){
          const presentationId=req.url.slice('/vtt/campaign-note-folders/presentation/'.length);
          if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(presentationId))
            throw new HttpProblem(400,'Cartella non valida');
          if(Object.keys(body).sort().join(',')!=='campaignId,icon,position')
            throw new HttpProblem(400,'Presentazione cartella non valida');
          return response(res,200,await campaignFolders.presentation(user.id,presentationId,body));
        }
        const folderId=req.url?.startsWith('/vtt/campaign-note-folders/')?
          req.url.slice('/vtt/campaign-note-folders/'.length):'';
        if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(folderId))
          throw new HttpProblem(400,'Cartella non valida');
        if(req.method==='DELETE'){
          if(Object.keys(body).sort().join(',')!=='campaignId,cascade'||typeof body.cascade!=='boolean')
            throw new HttpProblem(400,'Archiviazione cartella non valida');
          return response(res,200,await campaignFolders.archive(user.id,folderId,body));
        }
        if(Object.keys(body).sort().join(',')!=='campaignId,name,parentId')
          throw new HttpProblem(400,'Aggiornamento cartella non valido');
        return response(res,200,await campaignFolders.update(user.id,folderId,body));
      }
      // PNG/Monster campaign folders (GM-owned). Exact origin/body checks,
      // cookie-only identity, isolated from Note folders and legacy folders.
      if(campaignEntityFolders && ['GET','POST','PATCH','DELETE'].includes(req.method) &&
       (req.url==='/vtt/campaign-entity-folders'||
        req.url?.startsWith('/vtt/campaign-entity-folders?')||
        req.url?.startsWith('/vtt/campaign-entity-folders/'))){
        const token=extractSession(req);
        if(!token)return response(res,401,{error:'Non autenticato'});
        const user=await getSessionUser(token);
        if(!user)return response(res,401,{error:'Non autenticato'},LOGOUT_COOKIE);
        if(req.method==='GET'){
          const url=new URL(req.url,origin);
          if(url.pathname!=='/vtt/campaign-entity-folders'||
           [...url.searchParams.keys()].sort().join(',')!=='campaignId,entityType'||
           url.searchParams.getAll('campaignId').length!==1||
           url.searchParams.getAll('entityType').length!==1)
            throw new HttpProblem(400,'Query cartelle non valida');
          return response(res,200,await campaignEntityFolders.list(user.id,
           url.searchParams.get('campaignId'),url.searchParams.get('entityType')));
        }
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const body=await readJson(req);
        if(req.method==='POST'){
          if(req.url!=='/vtt/campaign-entity-folders'||
           Object.keys(body).sort().join(',')!=='campaignId,entityType,name,parentId')
            throw new HttpProblem(400,'Creazione cartella non valida');
          return response(res,201,await campaignEntityFolders.create(user.id,body));
        }
        if(req.method==='PATCH'&&
          req.url?.startsWith('/vtt/campaign-entity-folders/presentation/')){
          const presentationId=req.url.slice('/vtt/campaign-entity-folders/presentation/'.length);
          if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(presentationId))
            throw new HttpProblem(400,'Cartella non valida');
          if(Object.keys(body).sort().join(',')!=='campaignId,icon,position')
            throw new HttpProblem(400,'Presentazione cartella non valida');
          return response(res,200,await campaignEntityFolders.presentation(user.id,presentationId,body));
        }
        const folderId=req.url?.startsWith('/vtt/campaign-entity-folders/')?
          req.url.slice('/vtt/campaign-entity-folders/'.length):'';
        if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(folderId))
          throw new HttpProblem(400,'Cartella non valida');
        if(req.method==='DELETE'){
          if(Object.keys(body).sort().join(',')!=='campaignId,cascade'||typeof body.cascade!=='boolean')
            throw new HttpProblem(400,'Eliminazione cartella non valida');
          return response(res,200,await campaignEntityFolders.remove(user.id,folderId,body));
        }
        if(Object.keys(body).sort().join(',')!=='campaignId,name,parentId')
          throw new HttpProblem(400,'Aggiornamento cartella non valido');
        return response(res,200,await campaignEntityFolders.update(user.id,folderId,body));
      }
      // Isolated read-only React pilot. A session is NEVER interpreted as
      // a Supabase token. Campaign data remains unavailable by design.
      if (req.url === '/vtt/bootstrap' && req.method === 'GET') {
        const token = extractSession(req);
        if (!token) return response(res, 401, {error:'Non autenticato'});
        const user = await getSessionUser(token);
        if (!user) return response(res, 401, {error:'Non autenticato'}, LOGOUT_COOKIE);
        const memberships=gameSessionBootstrap ? await gameSessionBootstrap(user) : null;
        if(memberships!==null){
          const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
          if(!Array.isArray(memberships)||memberships.length>100||
            !memberships.every(m=>m&&m.userId===user.id&&uuid.test(m.campaignId??'')&&['gm','player'].includes(m.role))||
            new Set(memberships.map(m=>m.campaignId)).size!==memberships.length)
            throw new Error('Invalid game session memberships');
        }
        return response(res, 200, {
          user,
          ...(memberships ? {campaignMemberships:memberships} : {}),
          backend:'aruba-staging',
          capabilities:{
            ...(accountAdmin?{accountAdmin:{read:true,write:true}}:{}),
            ...(accountProfile?{accountProfile:{read:true,write:true}}:{}),
            campaigns:{read:!!campaigns,write:!!campaigns},
            campaignInvites:{read:!!campaignInvites,write:!!campaignInvites},
            campaignInviteNotifications:{read:!!campaignInviteNotifications,write:!!campaignInviteNotifications},
            chapters:{read:!!chapters,write:!!chapters},
            scenes:{read:!!scenes,write:!!scenes},
            narrativeContent:{read:!!narrativeContent,write:!!narrativeContent},
            equipmentCatalog:{read:!!equipmentCatalog,write:!!equipmentCatalog},
            campaignDocuments:{read:!!campaignDocuments,write:!!campaignDocuments},
            campaignChat:{read:!!campaignChat,write:!!campaignChat},
            diceFormulas:{read:!!diceFormulas,write:!!diceFormulas},
            diceStandardStyles:{read:!!diceStandardStyles,write:!!diceStandardStyles},
            diceLibraryCore:{read:!!diceCore,write:!!diceCore},
            diceFaceImages:{read:!!diceFaceImages,write:!!diceFaceImages},
            visualAssets:{read:!!visualAssets,write:!!visualAssets},
            campaignRoster:{read:!!campaignRoster,write:false},
            characters:{read:!!characters,write:!!characters},
            characterAvailability:{read:!!characterAvailability,write:!!characterAvailability},
            characterAssignments:{read:!!characterAssignments,write:!!characterAssignments},
            playerCharacters:{read:!!playerCharacters,write:false},
            playerSheets:{read:!!playerCharacters?.listMemberSheets,write:false},
            playerClaimedSheet:{read:!!playerCharacters?.readClaimed,write:false},
            characterClaims:{read:!!characterClaims,write:!!characterClaims},
            characterPortraits:{read:!!characterPortraits,write:!!characterPortraits},
            logicalCharacters:{read:!!logicalCharacters,write:!!logicalCharacters},
            ...(logicalCharacters?.catalog?{logicalCharacterCatalog:{read:true,write:true}}:{}),
            ...(logicalCharacters?.catalog?.media?.wizardEnabled?{personalCharacterWizardMedia:{read:true,write:true}}:{}),
            ...(campaigns&&typeof campaigns.remove==='function'?{campaignDelete:{read:false,write:true}}:{}),
            ...(campaigns&&nativeCatalog&&nativeCatalogNotes?{nativeCatalog:{read:true,write:true}}:{}),
            entityNotes:{read:!!entityNotes,write:!!entityNotes},
            narrativeEntityNotes:{read:!!narrativeEntityNotes,write:!!narrativeEntityNotes},
            campaignNotes:{read:!!campaignNotes,write:!!campaignNotes},
            campaignNoteFolders:{read:!!campaignFolders,write:!!campaignFolders},
            campaignEntityFolders:{read:!!campaignEntityFolders,write:!!campaignEntityFolders},
             originalNotesPanel:{read:notesPanelEnabled,write:notesPanelEnabled},
             campaignTrashEmpty:{read:notesPanelEnabled&&typeof campaignNotes?.emptyTrash==='function',write:notesPanelEnabled&&typeof campaignNotes?.emptyTrash==='function'},
             campaignTrashRestoreAll:{read:notesPanelEnabled&&typeof campaignNotes?.restoreAllTrash==='function',write:notesPanelEnabled&&typeof campaignNotes?.restoreAllTrash==='function'},
             campaignTrashPurge:{read:notesPanelEnabled&&typeof campaignNotes?.purgeTrash==='function',write:notesPanelEnabled&&typeof campaignNotes?.purgeTrash==='function'},
             noteImages:{read:notesPanelEnabled&&!!noteImages,write:notesPanelEnabled&&!!noteImages},
             noteImageMap:{read:noteImageMapEnabled,write:noteImageMapEnabled},
            gameSession:memberships!==null,
          },
        });
      }
      if(accountProfile&&req.url==='/vtt/account/profile'&&req.method==='PATCH'){
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const token=extractSession(req);
        const user=token?await getSessionUser(token):null;
        if(!user)return response(res,401,{error:'Non autenticato'});
        const body=await readJson(req,720000);
        if(!body||Object.keys(body).some(key=>!['displayName','avatarBase64'].includes(key)))
          throw new HttpProblem(400,'Profilo non valido');
        await accountProfile.update(user,body);
        const refreshed=await getSessionUser(token);
        return response(res,200,{user:refreshed});
      }
      if(accountProfile&&req.url==='/vtt/account/password'&&req.method==='POST'){
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const token=extractSession(req);
        const user=token?await getSessionUser(token):null;
        if(!user)return response(res,401,{error:'Non autenticato'});
        const body=await readJson(req);
        if(!body||Object.keys(body).sort().join(',')!=='currentPassword,newPassword')
          throw new HttpProblem(400,'Password non valida');
        return response(res,200,await accountProfile.changePassword(user,token,body));
      }
      if(accountAdmin&&req.url==='/vtt/admin/users'&&req.method==='GET'){
        const token=extractSession(req);
        const user=token?await getSessionUser(token):null;
        if(!user)return response(res,401,{error:'Non autenticato'});
        if(user.role!=='admin')return response(res,403,{error:'Operazione amministrativa non consentita'});
        return response(res,200,{users:await accountAdmin.list(user)});
      }
      if(accountAdmin&&/^\/vtt\/admin\/users\/[0-9a-f-]{36}\/impact$/i.test(req.url??'')&&req.method==='GET'){
        const token=extractSession(req);
        const user=token?await getSessionUser(token):null;
        if(!user)return response(res,401,{error:'Non autenticato'});
        if(user.role!=='admin')return response(res,403,{error:'Operazione amministrativa non consentita'});
        return response(res,200,{impact:await accountAdmin.impact(user,req.url.split('/')[4])});
      }
      if(accountAdmin&&/^\/vtt\/admin\/users\/[0-9a-f-]{36}$/i.test(req.url??'')&&req.method==='DELETE'){
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const token=extractSession(req);
        const user=token?await getSessionUser(token):null;
        if(!user)return response(res,401,{error:'Non autenticato'});
        if(user.role!=='admin')return response(res,403,{error:'Operazione amministrativa non consentita'});
        const body=await readJson(req);
        if(!body||Object.keys(body).length!==1||typeof body.confirmName!=='string')
          throw new HttpProblem(400,'Conferma non valida');
        return response(res,200,{deleted:await accountAdmin.remove(user,req.url.split('/')[4],body.confirmName)});
      }
       if(accountAdmin&&/^\/vtt\/admin\/users\/[0-9a-f-]{36}\/role$/i.test(req.url??'')&&req.method==='PATCH'){
        if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
        const token=extractSession(req);
        const user=token?await getSessionUser(token):null;
        if(!user)return response(res,401,{error:'Non autenticato'});
        if(user.role!=='admin')return response(res,403,{error:'Operazione amministrativa non consentita'});
        const body=await readJson(req);
        if(!body||Object.keys(body).length!==1||!['admin','standard'].includes(body.role))
          throw new HttpProblem(400,'Ruolo non valido');
        const target=req.url.split('/')[4];
         return response(res,200,await accountAdmin.setRole(user,target,body.role));
       }
       if(accountAdmin&&/^\/vtt\/admin\/users\/[0-9a-f-]{36}\/block$/i.test(req.url??'')&&req.method==='PATCH'){
         if(req.headers.origin!==origin)throw new HttpProblem(403,'Origine non consentita');
         const token=extractSession(req);
         const user=token?await getSessionUser(token):null;
         if(!user)return response(res,401,{error:'Non autenticato'});
         if(user.role!=='admin')return response(res,403,{error:'Operazione amministrativa non consentita'});
         const body=await readJson(req);
         if(!body||Object.keys(body).length!==1||typeof body.blocked!=='boolean')
           throw new HttpProblem(400,'Stato non valido');
         return response(res,200,await accountAdmin.setBlocked(user,req.url.split('/')[4],body.blocked));
       }
       if (req.url === '/auth/me' && req.method === 'GET') {
        const token = extractSession(req);
        if (!token) return response(res, 401, { error: 'Non autenticato' });
        const user = await getSessionUser(token);
        if (!user) return response(res, 401, { error: 'Non autenticato' }, LOGOUT_COOKIE);
        return response(res, 200, { user });
      }
      if (req.url === '/auth/logout' && req.method === 'POST') {
        if (req.headers.origin !== origin) throw new HttpProblem(403, 'Origine non consentita');
        const token = extractSession(req);
        if (token) await revokeSession(token);
        return response(res, 200, { status: 'ok' }, LOGOUT_COOKIE);
      }
      return response(res, 404, { error: 'Not found' });
    } catch (error) {
      if(error instanceof AccountProfileRejected)return response(res,error.status,{error:error.message});
      if(error instanceof AccountAdminRejected)return response(res,error.status,{error:error.message});
       if(error instanceof CampaignChatRejected)return response(res,error.status,{error:error.message});
      if(error instanceof CustomDieRejected)return response(res,error.status,{error:error.message});
      if(error?.code==='42501'&&['Dice face publication not authorized','Note dice face not authorized'].includes(error.message))
        return response(res,403,{error:'Immagine della faccia non disponibile o non autorizzata.'});
      if(error?.code==='22023'&&['Invalid Note dice face reference','Invalid dice face reference','Too many Note dice faces'].includes(error.message))
        return response(res,400,{error:'Riferimento immagine della faccia non valido.'});
      if(error?.code==='P0001'&&['Custom dice metadata quota reached','Custom dice face storage quota reached'].includes(error.message))
        return response(res,409,{error:'Quota dadi Custom raggiunta.'});
      if (error instanceof CatalogRejected) return response(res,error.status,{error:error.message});
      if (error instanceof VisualAssetRejected) return response(res,error.status,{error:error.message});
      if (error instanceof CampaignDocumentRejected) return response(res,error.status,{error:error.message});
      if (error instanceof EquipmentCatalogRejected) return response(res,error.status,{error:error.message});
      if (error instanceof NarrativeContentRejected) return response(res,error.status,{error:error.message});
      if (error instanceof ChapterRejected) return response(res,error.status,{error:error.message});
       if(error instanceof CampaignNoteRevisionConflict)
         return response(res,409,{error:error.message,code:'NOTE_REVISION_CONFLICT'});
       if (error instanceof CampaignRejected) {
        return response(res,error.status,{error:error.message});
      }
      if (error instanceof SignupRejected) {
        return response(res,error.status,{error:error.message});
      }
      if (error instanceof PasswordActionRejected) {
        return response(res, error.status, { error: error.message });
      }
      if (error instanceof LoginRejected) {
        return response(res, error.status, { error: error.message });
      }
      if (error instanceof HttpProblem) {
        return response(res, error.status, { error: error.message });
      }
      return response(res, 500, { error: 'Errore interno' });
    }
  };
}
