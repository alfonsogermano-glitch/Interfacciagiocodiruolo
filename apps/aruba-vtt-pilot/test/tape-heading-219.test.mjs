import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('All ten masking-tape strips are bundled as transparent RGBA PNGs',()=>{
 const dir=new URL('../src/assets/tape-strips/',import.meta.url);
 const ratios=[];
 for(let i=1;i<=10;i++){
  const name='tape-'+String(i).padStart(2,'0')+'.png';
  const buf=readFileSync(new URL(name,dir));
  assert.equal(buf.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name+' is not a PNG');
  const width=buf.readUInt32BE(16),height=buf.readUInt32BE(20),colorType=buf[25];
  assert.equal(colorType,6,name+' must be RGBA');
  assert.ok(width>150&&height>90&&height<120,name+' unexpected size');
  ratios.push(width/height);
 }
 assert.equal(ratios.length,10);
 const src=read('../../../src/app/components/shared/TapeHeading.tsx');
 for(let i=1;i<=10;i++)assert.match(src,new RegExp(`tape-${String(i).padStart(2,'0')}\\.png`));
 assert.match(src,/export function pickTapeForRatio/);
 assert.match(src,/Math\.abs\(Math\.log\(tape\.ratio \/ ratio\)\)/);
 assert.match(src,/ResizeObserver/);
 assert.match(src,/--tape-heading-image/);
 assert.match(src,/data-tape-strip=/);
});

test('Tape heading CSS stretches the chosen strip and keeps the current typography',()=>{
 const css=read('../../../src/styles/tape-heading.css');
 assert.match(css,/\.tape-heading \{[\s\S]*background-image: var\(--tape-heading-image\)/);
 assert.match(css,/background-size: 100% 100%/);
 assert.match(css,/color: #111111 !important/);
 assert.doesNotMatch(css.slice(css.indexOf('.tape-heading {'),css.indexOf('.tape-heading--block')),/\bmargin:\s*0/);
 assert.match(css,/\.tape-heading--title \{[\s\S]*padding: 0\.22em 1\.12em 0\.38em 1\.16em/);
 assert.match(css,/\.tape-heading--icon-title \{[\s\S]*padding: 0\.34em 1\.12em 0\.26em 1\.16em/);
 assert.match(css,/\.tape-heading--home \{[\s\S]*padding: 0\.34em 1\.12em 0\.26em 1\.16em/);
 assert.match(css,/\.tape-heading--home \.tape-heading-text,\s*\.tape-heading--icon-title \.tape-heading-text \{\s*text-transform: uppercase;\s*transform: translateY\(-0\.08em\)/);
 assert.match(read('../src/styles.css'),/\.aruba-campaigns-page h2:not\(\.tape-heading\)\{[^}]*color:var\(--dash-text-strong\)\}/);
 assert.match(css,/\.tape-heading--block/);
 assert.match(css,/\.tape-heading--title/);
 assert.match(css,/\.tape-heading--home \{[\s\S]*margin: 0 0 16px/);
 assert.match(read('../src/styles.css'),/\.home-content>\.home-section--titled\{margin-top:28px\}/);
 assert.match(read('../src/styles.css'),/@import "\.\.\/\.\.\/\.\.\/src\/styles\/tape-heading\.css"/);
 assert.match(read('../../../src/styles/index.css'),/@import '\.\/tape-heading\.css'/);
});

test('Home removes the Azioni rapide heading and icon, and uses a tape heading for Campagne recenti',()=>{
 const main=read('../src/main.tsx');
 assert.doesNotMatch(main,/<h2[^>]*>\s*Azioni rapide\s*<\/h2>/);
 assert.doesNotMatch(main,/LightningIcon/);
 assert.match(main,/<section className="home-section" aria-label="Azioni rapide">/);
 assert.match(main,/<section className="home-section home-section--titled" aria-labelledby="home-recent-title">/);
 assert.match(main,/<TapeHeading as="h2" id="home-recent-title" className="tape-heading--home" icon=\{<ScrollIcon[^>]*\/>\}>Campagne recenti<\/TapeHeading>/);
 const home=read('../../../src/app/home/HomeScreen.tsx');
 assert.doesNotMatch(home,/<h2[^>]*>\s*Azioni rapide\s*<\/h2>/);
 assert.doesNotMatch(home,/\bZap\b/);
 assert.match(home,/<TapeHeading as="h2" className="tape-heading--block tape-heading--icon-title text-xl font-semibold tracking-wide" icon=\{<Scroll className="h-5 w-5" \/>\}>[\s\S]*Campagne recenti/);
});

test('Catalog and campaign section titles use the shared tape heading',()=>{
 const page=read('../../../src/app/components/gm/MyCharactersPage.tsx');
 assert.match(page,/<section aria-label="In Campagna" className="space-y-4">/);
 assert.match(page,/<section aria-label="Non in Campagna" className="space-y-4">/);
 assert.match(page,/<TapeHeading as="div" icon=\{<Scroll size=\{16\} weight="duotone" aria-hidden="true" \/>\} className="tape-heading--block text-sm font-semibold uppercase tracking-wide">In Campagna<\/TapeHeading>/);
 assert.match(page,/<TapeHeading as="div" icon=\{<BlankScrollIcon size=\{16\} \/>\} className="tape-heading--block text-sm font-semibold uppercase tracking-wide">Non in Campagna<\/TapeHeading>/);
 const blank=read('../../../src/app/components/shared/BlankScrollIcon.tsx');
 assert.match(blank,/M232,192a32,32/);
 assert.doesNotMatch(blank,/M96,104a8,8/);
 assert.doesNotMatch(blank,/h64a8,8/);
 assert.match(page,/<div className="mb-4 border-t border-\[var\(--dash-border-soft\)\] pt-5">/);
 assert.match(page,/<TapeHeading as="h2" className="tape-heading--block text-sm font-semibold uppercase tracking-wide" icon=\{<UserCog className="h-4 w-4" \/>\}>[\s\S]*Precompilati da richiedere/);
 const folder=read('../../../src/app/components/shared/FolderSectionHeader.tsx');
 assert.match(folder,/<TapeHeading as="h2" icon=\{<Icon className="h-4 w-4" \/>\} className="text-sm font-semibold uppercase tracking-wide">/);
 assert.doesNotMatch(folder,/<h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-\[var\(--dash-muted\)\]">/);
 const arubaCampaigns=read('../src/ArubaCampaignsPage.tsx');
 assert.match(arubaCampaigns,/<TapeHeading as="h2" className="tape-heading--title text-xl font-semibold tracking-wide">Campagne<\/TapeHeading>/);
 const campaigns=read('../../../src/app/components/gm/CampaignsPage.tsx');
 assert.match(campaigns,/<TapeHeading as="h2" className="tape-heading--title text-xl font-semibold tracking-wide">Campagne<\/TapeHeading>/);
});
