import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const html=read('../../aruba-auth-web/index.trial.html');
const css=read('../../aruba-auth-web/styles.css');
const app=read('../../aruba-auth-web/app.mjs');
const main=read('../src/main.tsx');
test('public home has native dropdown news and mail contact, not footer news',()=>{
 assert.match(html,/<details class="landing-more"[^>]*>[\s\S]*?<summary[^>]*>Scopri di più<\/summary>[\s\S]*?<a href="\/news"><svg[\s\S]*?<span>News e Novità<\/span><\/a>[\s\S]*?<\/details>/);
 assert.equal((html.match(/href="\/news"/g)||[]).length,1);
 assert.match(html,/<footer[^>]*>.*<a href="mailto:admin@hollowgate.quest">Germanò Alfonso<\/a>/);
 assert.match(css,/background-image:url\('\/vtt\/footer-pattern.png'\)/);
 assert.match(css,/\.landing-actions \.landing-more>summary\{display:block/);
});
test('public bug contact needs no session and dropdown matches button width',()=>{
 assert.match(html,/<a href="mailto:bugs@hollowgate.quest\?subject=[^"]+"><svg[\s\S]*?<span>Segnala un bug<\/span>/);
 assert.match(css,/\.landing-more-menu\{[^}]*width:100%/);
 assert.match(css,/\.landing-more>summary\{[^}]*width:100%/);
 assert.match(css,/\.landing-menu-icon\{[^}]*fill:currentColor/);
});
test('original title images move together and have a restrained gold glow',()=>{
 assert.match(css,/\.landing-titles\{[^}]*transform:translateY\(var\(--landing-title-offset,0px\)\)/);
 assert.match(app,/const offset=Math.max\(0,\(below-above\)\/2\)/);
  assert.match(css,/\.landing-titles img\{filter:drop-shadow\(0 0 7px #c9a04ed9\) drop-shadow\(0 0 26px #c9a04e99\)/);
 assert.match(html,/src="\/vtt\/assets\/title-main-gold-138.png"/);
 assert.match(html,/src="\/vtt\/assets\/title-sub-gold-138.png"/);
});
test('unauthenticated VTT returns to official home without intermediate gate',()=>{
 assert.match(main,/if\(status.state==='unauthorized'\)window.location.replace\('\/'\)/);
 assert.match(main,/if\(status.state==='loading'\|\|status.state==='unauthorized'\)return null/);
 assert.doesNotMatch(main,/Il varco è chiuso|Vai al login/);
 assert.match(main,/await logoutPilot\(fetcher\);window.location.assign\('\/'\)/);
});
test('dropdown closes outside and on Escape, restoring keyboard focus',()=>{
 const handlers={};let focused=false;
 const details={open:true,contains:target=>target==='inside',
  querySelector:()=>({focus:()=>{focused=true;}})};
 const source=app.slice(app.indexOf("const landingMore="),app.indexOf('const forms='));
 vm.runInNewContext(source,{$:()=>details,document:{
  addEventListener:(name,fn)=>{handlers[name]=fn;}}});
 handlers.click({target:'inside'});assert.equal(details.open,true);
 handlers.click({target:'outside'});assert.equal(details.open,false);
 details.open=true;handlers.keydown({key:'Escape'});
 assert.equal(details.open,false);assert.equal(focused,true);
});
