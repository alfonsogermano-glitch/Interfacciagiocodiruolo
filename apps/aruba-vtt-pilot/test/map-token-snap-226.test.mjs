import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {snapTokenToSessionGrid, snapToSessionGrid} from '../../../src/app/components/session/mapGridSnap.ts';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const grid={
 visible:true,type:'square',opacity:0.4,snap:true,squareSnapMode:'half-step',
 distance:5,unit:'Metri',cellSize:100,originX:0,originY:0,
};

test('1-cell tokens snap their center to cell centers even in half-step mode',()=>{
 for(let x=-140;x<=340;x+=17){
  for(let y=-95;y<=305;y+=23){
   const snapped=snapTokenToSessionGrid({x,y},grid,100);
   assert.equal(((snapped.x%100)+100)%100,0,`x=${snapped.x} from ${x}`);
   assert.equal(((snapped.y%100)+100)%100,0,`y=${snapped.y} from ${y}`);
   // center = top-left + 50 is always at 50 + k*100 (cell center), never at a grid line.
   assert.equal((((snapped.x+50)%100)+100)%100,50);
   assert.equal((((snapped.y+50)%100)+100)%100,50);
  }
 }
 assert.deepEqual(snapTokenToSessionGrid({x:10,y:10},grid,100),{x:0,y:0});
 assert.deepEqual(snapTokenToSessionGrid({x:60,y:60},grid,100),{x:100,y:100});
});

test('token snap respects calibrated grid origin',()=>{
 const calibrated={...grid,originX:30,originY:10};
 const snapped=snapTokenToSessionGrid({x:35,y:15},calibrated,100);
 assert.deepEqual(snapped,{x:30,y:10});
 const again=snapTokenToSessionGrid({x:snapped.x+123,y:snapped.y-67},calibrated,100);
 assert.equal((((again.x-30)%100)+100)%100,0);
 assert.equal((((again.y-10)%100)+100)%100,0);
});

test('2-cell and 3-cell tokens align their footprint bounds to grid lines',()=>{
 // 2x2 token: center on grid intersections, bounds exactly on cell borders.
 for(const raw of [{x:10,y:10},{x:140,y:160},{x:260,y:-40}]){
  const s2=snapTokenToSessionGrid(raw,grid,200);
  assert.equal(s2.x%100,0);
  assert.equal(s2.y%100,0);
  assert.equal((s2.x+100)%100,0);
 }
 // 3x3 token: center in a cell center, bounds still on cell borders.
 for(const raw of [{x:10,y:10},{x:140,y:160}]){
  const s3=snapTokenToSessionGrid(raw,grid,300);
  assert.equal(s3.x%100,0);
  assert.equal(s3.y%100,0);
 }
});

test('token snap is a no-op with snap disabled and delegates hex grids to center snapping',()=>{
 const off={...grid,snap:false};
 assert.deepEqual(snapTokenToSessionGrid({x:12,y:34},off,100),{x:12,y:34});
 const hex={...grid,type:'hex-flat'};
 assert.deepEqual(
  snapTokenToSessionGrid({x:12,y:34},hex,100),
  snapToSessionGrid({x:12,y:34},hex,{width:100,height:100}),
 );
});

test('MapViewport snaps dropped and dragged tokens through snapTokenToSessionGrid',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/snapTokenToSessionGrid\(rawPosition, gridSettings, size\)/);
 assert.match(viewport,/const position = snapTokenToSessionGrid\(\s*\{\s*x: origin\.x \+ \(event\.clientX - gesture\.startX\) \/ view\.scale,\s*y: origin\.y \+ \(event\.clientY - gesture\.startY\) \/ view\.scale,\s*\},\s*gridSettings,\s*size,\s*\)/);
 assert.doesNotMatch(viewport,/snapToSessionGrid\(rawPosition/);
 const snap=read('../../../src/app/components/session/mapGridSnap.ts');
 assert.match(snap,/export function snapTokenToSessionGrid/);
 assert.match(snap,/centerOffset = footprint % 2 === 0 \? 0 : cell \/ 2/);
});
