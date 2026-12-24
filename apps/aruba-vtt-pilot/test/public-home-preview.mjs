// Isolated visual QA: no database, credentials, or live requests.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const root=resolve(import.meta.dirname,'../../..');
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript',
  '.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const path=url.pathname;
 if(path.startsWith('/auth/')||path==='/vtt/bootstrap'){
  res.writeHead(path==='/auth/oauth/providers'?200:401,{'Content-Type':'application/json'});
  return res.end(path==='/auth/oauth/providers'?'{"providers":[]}':'{"error":"Non autenticato"}');
 }
 let file;
 if(path==='/paper-comparison')file=resolve(root,'.local/home-paper-comparison/index.html');
 else if(path==='/preview.css')file=resolve(root,'.local/home-paper-comparison/preview.css');
 else if(path==='/preview/paper-decorations.mjs')file=resolve(root,'deploy/aruba/qa/paper-decorations-preview.mjs');
  else if(path==='/vtt/assets/hg-paper139-decorations.mjs')file=resolve(root,'apps/aruba-auth-web/paper-decorations.mjs');
  else if(path==='/vtt/assets/hg-paper140-decorations.mjs')file=resolve(root,'apps/aruba-auth-web/paper-decorations.mjs');
  else if(path==='/vtt/assets/hg-paper141-decorations.mjs')file=resolve(root,'apps/aruba-auth-web/paper-decorations.mjs');
  else if(path==='/vtt/assets/hg-paper139-cards.css')file=resolve(root,'apps/aruba-auth-web/paper-cards.css');
  else if(path==='/vtt/assets/hg-paper141-cards.css')file=resolve(root,'apps/aruba-auth-web/paper-cards.css');
  else if(/^\/vtt\/assets\/hg-paper139-vintage-[a-z-]+\.jpg$/.test(path))
   file=resolve(root,'apps/aruba-auth-web/assets/paper-139',path.split('/').pop().replace('hg-paper139-',''));
   else if(/^\/vtt\/assets\/hg-paper139-(?:paper-torn|blood-(?:0[1568]|monster(?:-0[123])?)|ink-0[12]|paperclip|fingerprint|coffee-ring|polaroid-original)\.png$/.test(path))
   file=resolve(root,'apps/aruba-auth-web/assets/paper-139',path.split('/').pop().replace('hg-paper139-',''));
 else if(/^\/(?:media|preview-media)\/(?:paper-(?:rings|torn)\.png|(?:ink|blood)-splash\.svg|card-splashes-[1-4]\.svg|blood-(?:0[1-9]|10)\.png|ink-0[12]\.png|paperclip\.png|fingerprint\.png|coffee-ring\.png)$/.test(path))
  file=resolve(root,'.local/home-paper-comparison/media',path.split('/').pop());
 else if(['/','/login','/signup'].includes(path))file=resolve(root,'apps/aruba-auth-web/index.trial.html');
 else if(['/auth-ui/app.mjs','/auth-ui/flow.mjs','/auth-ui/styles.css'].includes(path))
  file=resolve(root,'apps/aruba-auth-web',path.split('/').pop());
 else if(path==='/vtt/'||path==='/vtt')file=resolve(root,'deploy/aruba/dist/vtt-pilot/index.html');
 else if(/^\/vtt\/assets\/title-(?:main|sub)-gold-138\.png$/.test(path))
  file=resolve(root,'deploy/aruba/production/title-media-138',path.split('/').pop());
 else if(/^\/vtt\/assets\/[\w.-]+$/.test(path))
  file=resolve(root,'deploy/aruba/dist/vtt-pilot/assets',path.split('/').pop());
 else if(/^\/(?:vtt\/)?(?:[\w.-]+\.(?:png|svg|ico)|eye-anim\/[\w.-]+\.webp)$/.test(path))
  file=resolve(root,'public',path.replace(/^\/(?:vtt\/)?/,''));
 else{res.writeHead(404);return res.end();}
 try{
  let bytes=await readFile(file);
  if(file.endsWith('index.trial.html')){
   bytes=Buffer.from(bytes.toString().replace('<head>','<head><meta name="hollowgate-preview" content="static-only">'));
   const paper=url.searchParams.get('paper');
   if(['rings','torn'].includes(paper)){
    const style=paper==='torn'?'<style>'+await readFile(resolve(root,'deploy/aruba/qa/home-paper-b-preview.css'),'utf8')+'</style>':`<style>
     .feature-grid{gap:20px}
     .feature-grid article,.feature-grid article:hover{aspect-ratio:1.28;min-height:0;border:0;border-radius:0;box-shadow:none;background:url('/preview-media/paper-${paper}.png') center/100% 100% no-repeat;padding:${paper==='rings'?'25% 12% 13%':'15% 11% 13% 18%'};display:flex;flex-direction:column;justify-content:center;gap:6px;filter:drop-shadow(0 8px 12px #0009)}
     .feature-grid h2{color:#302014;font:700 19px/1.15 Georgia,serif;margin:0 0 8px}
     .feature-grid p{color:#3e2e1f;font-size:14px;line-height:1.4}
     .feature-icon{color:#674119;width:26px;height:26px;flex:0 0 26px}
     @media(max-width:580px){.feature-grid{grid-template-columns:1fr;max-width:320px}.landing-logo{min-height:180px}.landing-content{grid-template-rows:auto minmax(200px,1fr) auto}.feature-grid article{min-height:220px}}
    </style>`;
    bytes=Buffer.from(bytes.toString().replace('</head>',style+'</head>'));
    if(paper==='torn'){
     bytes=Buffer.from(bytes.toString().replace('</body>',`<script type="module">
      import '/auth-ui/app.mjs?v=138';
      import {decoratePaperCards} from '/preview/paper-decorations.mjs';
      decoratePaperCards({cards:[...document.querySelectorAll('.feature-grid article')]});
      history.replaceState(null,'','/?paper=torn');
     </script></body>`));
    }
   }
  }
  res.writeHead(200,{'Content-Type':types[extname(file)]??'application/octet-stream','Cache-Control':'no-store'});
  res.end(bytes);
 }catch{res.writeHead(404);res.end();}
}).listen(5138,'127.0.0.1',()=>console.log('ISOLATED_PUBLIC_HOME_QA http://127.0.0.1:5138'));
