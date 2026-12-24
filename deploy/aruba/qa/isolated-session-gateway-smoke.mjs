// Disposable local ingress proof. Never connects to Aruba, DNS or real users.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {connect} from 'node:net';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';

const root=resolve(import.meta.dirname,'..');
const password=randomBytes(18).toString('hex');
const temp=mkdtempSync(join(tmpdir(),'hg-session-ingress-'));
const container='hg-session-ingress-qa-'+process.pid;
let backend=null,started=false;
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']});
try{
 const routes=[];
 backend=createServer((req,res)=>{
  routes.push(`${req.method} ${req.url}`);
  const json=(status,body)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));};
  if(req.url==='/vtt/bootstrap')return json(200,{backend:'isolated-qa',gameSession:true});
  if(req.url==='/vtt/ice-credentials'&&req.method==='POST')return json(200,{turn:'qa-only'});
  if(req.url?.endsWith('/chat/presence-stream')){
   res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store'});
   res.end('event: campaign-changed\ndata: {}\n\n');
   return;
  }
  if(req.method==='PATCH'&&req.url?.startsWith('/vtt/campaigns/'))return json(200,{saved:true});
  return json(404,{error:'No such QA route'});
 });
 backend.on('upgrade',(req,socket)=>{
  routes.push(`UPGRADE ${req.url}`);
  const accept=createHash('sha1').update(req.headers['sec-websocket-key']+
   '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.end('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'+
   `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);
 });
 await new Promise((ok,fail)=>backend.once('error',fail).listen(0,'0.0.0.0',ok));
 const port=backend.address().port;
 mkdirSync(join(temp,'assets'));
 writeFileSync(join(temp,'index.html'),'PRIVATE_SESSION_QA_INDEX');
 writeFileSync(join(temp,'assets','qa.js'),'PRIVATE_SESSION_QA_ASSET');
 const hash=docker('run','--rm','--entrypoint','caddy','caddy:2.10.2-alpine',
  'hash-password','--plaintext',password).trim();
 writeFileSync(join(temp,'auth_trial_hash'),`qa-only ${hash}\n`);
 execFileSync('python',[join(root,'qa','prepare-isolated-session-gateway.py'),
  join(root,'Caddyfile.staging-isolated'),join(temp,'Caddyfile.candidate')],{stdio:'pipe'});
 const config=readFileSync(join(temp,'Caddyfile.candidate'),'utf8')
  .replace('staging.hollowgate.quest {',':8080 {')
  .replace(/^  tls \/origin-cert\/.*\r?\n/m,'')
  .replaceAll('aruba-auth-staging:3000',`host.docker.internal:${port}`);
 writeFileSync(join(temp,'Caddyfile'),config);
 docker('run','-d','--rm','--name',container,'-p','127.0.0.1:18080:8080',
  '-v',`${join(temp,'Caddyfile')}:/etc/caddy/Caddyfile:ro`,
  '-v',`${join(temp,'auth_trial_hash')}:/run/secrets/auth_trial_hash:ro`,
  '-v',`${temp}:/srv/vtt-pilot:ro`,
  'caddy:2.10.2-alpine');
 started=true;
 const base='http://127.0.0.1:18080';
 const auth='Basic '+Buffer.from(`qa-only:${password}`).toString('base64');
 const get=(path,options={})=>fetch(base+path,{...options,headers:{
  authorization:auth,...options.headers}});
 let ready=false;
 for(let i=0;i<30;i++){
  try{const response=await get('/vtt/bootstrap');if(response.status===200){ready=true;break;}}
  catch{}
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 assert.equal(ready,true,'isolated gateway did not become ready');
 assert.equal((await fetch(base+'/vtt/bootstrap')).status,401,'private API gate');
 assert.equal((await fetch(base+'/vtt/assets/qa.js')).status,401,'private static gate');
 const bootstrap=await get('/vtt/bootstrap');
 assert.equal(bootstrap.status,200);
 const csp=bootstrap.headers.get('content-security-policy')??'';
 assert.match(csp,/img-src 'self' blob: data: https:;/,'Session blob/data/HTTPS images must be allowed');
 assert.match(csp,/default-src 'none';/,'Default-deny CSP must remain');
 assert.deepEqual(await bootstrap.json(),{backend:'isolated-qa',gameSession:true});
 assert.equal(await (await get('/vtt/')).text(),'PRIVATE_SESSION_QA_INDEX');
 assert.equal(await (await get('/vtt/assets/qa.js')).text(),'PRIVATE_SESSION_QA_ASSET');
 assert.deepEqual(await (await get('/vtt/ice-credentials',{method:'POST'})).json(),
  {turn:'qa-only'});
 assert.deepEqual(await (await get('/vtt/campaigns/qa',{method:'PATCH'})).json(),
  {saved:true});
 const sse=await get('/vtt/campaigns/qa/chat/presence-stream');
 assert.equal(sse.headers.get('content-type'),'text/event-stream');
 assert.match(await sse.text(),/event: campaign-changed/);
 const websocket=await new Promise((ok,fail)=>{
  const socket=connect(18080,'127.0.0.1');
  socket.once('error',fail);
  socket.on('data',data=>{socket.destroy();ok(data.toString('utf8'));});
  socket.once('connect',()=>{
   socket.write('GET /vtt/signaling HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\n'+
    'Connection: Upgrade\r\nSec-WebSocket-Version: 13\r\n'+
    `Sec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nAuthorization: ${auth}\r\n\r\n`);
  });
 });
 assert.match(websocket,/^HTTP\/1\.1 101 Switching Protocols/);
 assert.ok(routes.includes('UPGRADE /vtt/signaling'));
 assert.equal(routes.some(route=>route.includes('qa.js')||route.includes('/vtt/ ')),false,
  'static files must not be proxied to the API');
 console.log('ISOLATED_SESSION_GATEWAY_SMOKE_PASS: Basic Auth, SPA/static split, API GET/PATCH/POST, SSE and WebSocket upgrade via private Caddy.');
}finally{
 if(started)try{docker('stop',container);}catch{}
 if(backend)await new Promise(resolve=>backend.close(resolve));
 rmSync(temp,{recursive:true,force:true});
}
