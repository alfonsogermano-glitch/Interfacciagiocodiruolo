import test from 'node:test';
import assert from 'node:assert/strict';
import {choosePaperDecorations} from '../../aruba-auth-web/paper-decorations.mjs';
import {readFileSync} from 'node:fs';
test('each card carries one distinct special object: coffee, paperclip, fingerprint or polaroid',()=>{
 const first=choosePaperDecorations(4,()=>.1);
 const second=choosePaperDecorations(4,()=>.9);
 const specialsOf=cards=>cards.flatMap((card,i)=>[
  ...(card.coffee?[{kind:'coffee',card:i}]:[]),
  ...card.keepsakes.map(k=>({kind:k.file,card:i})),
 ]);
  for(const cards of [first,second]){
   assert.equal(new Set(cards.flatMap(card=>card.marks.filter(mark=>mark.file.startsWith('blood')).map(mark=>mark.file))).size,3);
  const specials=specialsOf(cards);
  assert.equal(specials.length,4);
  assert.equal(new Set(specials.map(s=>s.card)).size,4);
  assert.deepEqual(specials.map(s=>s.kind).sort(),['coffee','fingerprint.png','paperclip.png','polaroid']);
  assert.equal(cards.filter(c=>!c.coffee&&c.keepsakes.length===0).length,0);
  assert.ok(specialsOf(cards).some(s=>s.kind==='polaroid'));
 }
 const coffee=cards=>cards.find(c=>c.coffee).coffee;
 assert.notEqual(coffee(first).x,coffee(second).x);
 assert.notEqual(coffee(first).rotation,coffee(second).rotation);
 for(const card of first){
  assert.equal(card.marks.length,3);
  assert.equal(card.marks.filter(m=>m.file.startsWith('blood')).length,1);
  assert.equal(card.marks.filter(m=>m.file.startsWith('ink')).length,2);
  for(const mark of card.marks){
   assert.ok(mark.x>=12&&mark.x<=88);
   assert.ok(mark.y>=12&&mark.y<=88);
   assert.ok(mark.rotation>=-150&&mark.rotation<=150);
  }
  for(const mark of card.marks.filter(m=>m.file.startsWith('blood'))){
    assert.equal(mark.opacity,.4);
    assert.ok(['blood-monster-01.png','blood-monster-02.png','blood-monster-03.png'].includes(mark.file));
    assert.ok(mark.width>=70&&mark.width<=85);
  }
  for(const mark of card.marks.filter(m=>m.file.startsWith('ink'))){
   assert.equal(mark.opacity,.74);
   assert.ok(['ink-01.png','ink-02.png'].includes(mark.file));
  }
 }
});
test('specials never stack on the same card, even with fewer cards',()=>{
 for(let count=1;count<=7;count++){
  for(let run=0;run<20;run++){
   const cards=choosePaperDecorations(count,Math.random);
   const occupied=cards.flatMap((card,i)=>[
    ...(card.coffee?[i]:[]),
    ...card.keepsakes.map(()=>i),
   ]);
   assert.equal(new Set(occupied).size,occupied.length);
   assert.equal(occupied.length,Math.min(count,4));
   for(const card of cards) assert.ok(card.keepsakes.length<=1);
  }
 }
 for(const keepsake of choosePaperDecorations(4,Math.random).flatMap(c=>c.keepsakes)){
  assert.ok(keepsake.x>0&&keepsake.x<100&&keepsake.y>0&&keepsake.y<100);
  assert.ok(keepsake.width>0&&keepsake.opacity>0);
  if(keepsake.file==='fingerprint.png')assert.ok(keepsake.width>=29&&keepsake.width<=37);
  if(keepsake.file==='polaroid')assert.ok(['vintage-interior.jpg','vintage-abandoned-house.jpg','vintage-phantom.jpg'].includes(keepsake.photo));
 }
});
test('designs and positions change between openings while keeping 2 ink + 1 blood',()=>{
 const seeded=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const opening=()=>choosePaperDecorations(6,seeded(7)).map(c=>c.marks.map(m=>[m.file,m.x,m.y]));
 const later=()=>choosePaperDecorations(6,seeded(42)).map(c=>c.marks.map(m=>[m.file,m.x,m.y]));
 assert.notDeepEqual(opening(),later());
 for(const card of choosePaperDecorations(20,seeded(3))){
  assert.equal(card.marks.filter(m=>m.file.startsWith('ink')).length,2);
  assert.equal(card.marks.filter(m=>m.file.startsWith('blood')).length,1);
  assert.ok(card.keepsakes.length<=1);
  assert.ok(!(card.coffee&&card.keepsakes.length));
  for(let a=0;a<card.marks.length;a++)for(let b=a+1;b<card.marks.length;b++){
   const distance=Math.hypot(card.marks[a].x-card.marks[b].x,card.marks[a].y-card.marks[b].y);
   assert.ok(distance>=26,`marks ${a} and ${b} overlap (${distance})`);
  }
 }
});
test('all four decorations occupy separate zones, including the special object',()=>{
 const seeded=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let seed=0;seed<200;seed++){
  for(const card of choosePaperDecorations(4,seeded(seed))){
   const objects=[...card.marks,...card.keepsakes,...(card.coffee?[card.coffee]:[])];
   const zones=objects.map(o=>`${o.x<50?'L':'R'}${o.y<50?'T':'B'}`);
   assert.equal(new Set(zones).size,objects.length);
   for(let a=0;a<objects.length;a++)for(let b=a+1;b<objects.length;b++){
    assert.ok(Math.hypot(objects[a].x-objects[b].x,objects[a].y-objects[b].y)>=36);
   }
  }
 }
});
test('empty card list is safe',()=>assert.deepEqual(choosePaperDecorations(0),[]));
test('approved paper cards use bold descriptions and retain hover glow',()=>{
 const css=readFileSync(new URL('../../aruba-auth-web/paper-cards.css',import.meta.url),'utf8');
 assert.match(css,/\.feature-grid p\{[^}]*font-weight:700/);
 assert.match(css,/translate3d\(0,-6px,0\)/);
 assert.match(css,/drop-shadow\(0 0 8px #c9a04eaa\)/);
 assert.match(css,/prefers-reduced-motion/);
 assert.match(css,/-webkit-text-stroke:1px #f4e3ba;paint-order:stroke fill/);
});
