import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const out='.local/home-paper-comparison';
mkdirSync(out,{recursive:true});
const source=readFileSync('apps/aruba-auth-web/index.trial.html','utf8');
const cards=source.match(/<article>[\s\S]*?<\/article>/g);
if(cards?.length!==4)throw Error('Expected the four original home cards');
const css=`
*{box-sizing:border-box}body{margin:0;background:#070706;color:#e3c991;font:16px/1.5 system-ui,sans-serif}
main{max-width:1440px;margin:auto;padding:40px 32px 64px}h1{font:36px Georgia,serif;margin:0 0 8px}
.intro{color:#aaa397;margin:0 0 28px}.variant{margin:34px 0 44px}.variant-header{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px}
h2{font:25px Georgia,serif;margin:0}.variant-header a{color:#e3c991;border:1px solid #6f582b;border-radius:30px;padding:8px 18px;text-decoration:none}
.cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:22px}
.cards article{position:relative;aspect-ratio:1.28;display:flex;align-items:flex-start;justify-content:center;flex-direction:column;gap:7px;padding:25% 12% 13%;background:url('media/paper-rings.png') center/100% 100% no-repeat;filter:drop-shadow(0 10px 14px #000b);color:#322215}
.torn article{aspect-ratio:1.34;background-image:url('media/paper-torn.png');padding:15% 11% 13% 18%}
.feature-icon{width:26px;height:26px;fill:currentColor;color:#674119;flex:0 0 26px}
.cards h2{font:700 19px/1.15 Georgia,serif;color:#302014;margin:0 0 9px}
.cards p{font-size:14px;line-height:1.4;margin:0;color:#3e2e1f}
.note{border-top:1px solid #3c3320;padding-top:22px;color:#aaa397;font-size:14px}
@media(max-width:1000px){.cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:520px){main{padding:24px 18px}.cards{grid-template-columns:1fr;max-width:340px;margin:auto}.variant-header{align-items:flex-start;flex-direction:column}}
`;
writeFileSync(`${out}/preview.css`,css);
writeFileSync(`${out}/index.html`,`<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hollowgate · Confronto pergamene</title><link rel="stylesheet" href="preview.css"><main>
<h1>Due prove per le schede della home</h1><p class="intro">Stessi testi e icone originali · Nessuna modifica al sito online</p>
<section class="variant"><div class="variant-header"><h2>A · Pergamena con anelli metallici</h2><a href="http://localhost:5138/?paper=rings">Vedi nella home completa</a></div><div class="cards rings">${cards.join('')}</div></section>
<section class="variant"><div class="variant-header"><h2>B · Pergamena con bordo strappato</h2><a href="http://localhost:5138/?paper=torn">Vedi nella home completa</a></div><div class="cards torn">${cards.join('')}</div></section>
<p class="note">Il bianco esterno delle immagini è stato rimosso per integrarle sul nero. Il testo è scuro per restare leggibile sulla pergamena.</p></main></html>`);
console.log('PAPER_COMPARISON_READY '+out+'/index.html');
