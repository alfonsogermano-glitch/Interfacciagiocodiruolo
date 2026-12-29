import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,statSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('EmbossedLabel is a dynamic HTML-text Dymo label with deterministic scissor-cut angles',()=>{
 const src=read('../../../src/app/components/shared/EmbossedLabel.tsx');
 assert.match(src,/tone = 'black'/);
 assert.match(src,/data-embossed-label/);
 assert.match(src,/function cutAngles\(seed: string\)/);
 assert.match(src,/embossed-label-text/);
 assert.match(src,/sm: \{ base: 11, min: 9 \},\s*md: \{ base: 13, min: 10 \},\s*lg: \{ base: 16, min: 12 \}/);
 assert.match(src,/natural > available \+ 0\.5/);
 assert.match(src,/Math\.max\(min, Math\.min\(base, scaled\)\)/);
 assert.match(src,/ResizeObserver/);
 assert.match(src,/interactive = false/);
 const css=read('../../../src/styles/embossed-label.css');
 assert.match(css,/@font-face[\s\S]*Impact Label Reversed/);
 assert.match(css,/clip-path: polygon\(/);
 assert.match(css,/\.embossed-label-wrap \{[\s\S]*cursor: default/);
 assert.match(css,/\.embossed-label-wrap--interactive:hover[\s\S]*var\(--label-glow\)/);
 assert.doesNotMatch(css,/\.embossed-label-wrap:hover/);
 assert.match(css,/color: #fff/);
});

test('Ruleset red, campaign blue, invite code yellow, other tags black',()=>{
 const ruleset=read('../../../src/app/components/shared/RulesetTag.tsx');
 assert.match(ruleset,/<EmbossedLabel tone="red" size="md">\{ruleset\.name\}<\/EmbossedLabel>/);
 const page=read('../../../src/app/components/gm/MyCharactersPage.tsx');
 assert.match(page,/<EmbossedLabel tone="red" size="md">Custom<\/EmbossedLabel>/);
 assert.match(page,/<EmbossedLabel tone="blue" size="sm" title=\{campaignInfo\.name\}>/);
 assert.match(page,/<EmbossedLabel tone="blue" size="sm" title=\{label\}>/);
 assert.match(page,/<EmbossedLabel tone="blue" size="sm" title=\{item\.campaignItem\.campaignName\}>/);
 assert.match(page,/<EmbossedLabel tone="black" size="sm">Nessuna campagna<\/EmbossedLabel>/);
 const camp=read('../../../src/app/components/gm/CampaignsPage.tsx');
 assert.match(camp,/<EmbossedLabel tone="yellow" size="sm" interactive title=\{`Codice invito \$\{campaign\.inviteCode\}`\}>\{campaign\.inviteCode\}<\/EmbossedLabel>/);
 assert.match(camp,/<EmbossedLabel tone="black" size="sm">Partecipi<\/EmbossedLabel>/);
 const ac=read('../src/ArubaCampaignsPage.tsx');
 assert.match(ac,/<EmbossedLabel tone="yellow" size="sm" interactive>Codice invito<\/EmbossedLabel>/);
 assert.match(ac,/<EmbossedLabel tone="black" size="sm">Partecipi<\/EmbossedLabel>/);
 const invite=read('../src/ArubaCampaignInvites.tsx');
 assert.match(invite,/<EmbossedLabel tone="yellow" size="sm" className="select-all" title=\{invite\.code\}>/);
 const home=read('../src/ArubaCampaignHome.tsx');
 assert.match(home,/<EmbossedLabel tone="red" size="md">Custom<\/EmbossedLabel>/);
 assert.match(home,/<EmbossedLabel tone="black" size="sm">GM<\/EmbossedLabel>/);
 assert.match(home,/<EmbossedLabel tone="black" size="sm">Nessun personaggio<\/EmbossedLabel>/);
});

test('Impact Label font files and licence are bundled and stylesheets import the label CSS',()=>{
 for(const name of ['Impact Label Reversed.ttf','Impact Label.ttf','Impact Label Licence.txt']){
  const url=new URL('../../../src/assets/fonts/'+name,import.meta.url);
  assert.ok(existsSync(url),name+' missing');
  assert.ok(statSync(url).size>1000,name+' empty');
 }
 const licence=read('../../../src/assets/fonts/Impact Label Licence.txt');
 assert.match(licence,/free to use in any and all of your personal and commercial work/i);
 assert.match(read('../src/styles.css'),/@import "\.\.\/\.\.\/\.\.\/src\/styles\/embossed-label\.css"/);
 assert.match(read('../../../src/styles/index.css'),/@import '\.\/embossed-label\.css'/);
});

test('EntityCard gives tags the same available width on every card variant, even with wide corner actions',()=>{
 const card=read('../../../src/app/components/session/shared/EntityCard.tsx');
 assert.doesNotMatch(card,/max-\[600px\]:pr-2' : ''\} \$\{cornerActionWide \? 'pr-20' : 'pr-9'\}/);
 assert.match(card,/min-w-0 \$\{cornerActionWide \? 'pr-20' : cornerAction \? 'pr-9' : ''\}/);
 assert.match(card,/<div className="mt-auto flex flex-col gap-1\.5 pt-2">/);
 assert.match(card,/<div className="flex min-w-0 flex-col" onClick=\{e => e\.stopPropagation\(\)\}>/);
});
