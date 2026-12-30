import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {snapTokenToSessionGrid, snapToSessionGrid} from '../../../src/app/components/session/mapGridSnap.ts';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const grid={
 visible:true,type:'square',opacity:0.4,snap:true,squareSnapMode:'half-step',
 distance:5,unit:'Metri',cellSize:100,originX:0,originY:0,
};

test('half-step tokens snap their center to the half-cell grid (vertices, centers, edge midpoints)',()=>{
 // raw top-left (37,63), token 100 -> center (87,113) -> nearest 50px point (100,100) -> top-left (50,50)
 assert.deepEqual(snapTokenToSessionGrid({x:37,y:63},grid,100),{x:50,y:50});
 for(let x=-140;x<=340;x+=17){
  for(let y=-95;y<=305;y+=23){
   const snapped=snapTokenToSessionGrid({x,y},grid,100);
   assert.equal((((snapped.x+50)%50)+50)%50,0,`center x on half-step lattice from ${x}`);
   assert.equal((((snapped.y+50)%50)+50)%50,0,`center y on half-step lattice from ${y}`);
  }
 }
});

test('cell-center tokens snap their center to cell centers respecting calibrated origin',()=>{
 const mode={...grid,squareSnapMode:'cell-center'};
 assert.deepEqual(snapTokenToSessionGrid({x:37,y:63},mode,100),{x:0,y:100});
 const calibrated={...mode,originX:30,originY:10};
 // center (35+50=85, 15+50=65) -> cell center (30+50=80, 10+50=60) -> top-left (30,10)
 assert.deepEqual(snapTokenToSessionGrid({x:35,y:15},calibrated,100),{x:30,y:10});
 for(let x=-120;x<=340;x+=23){
  for(let y=-80;y<=300;y+=19){
   const snapped=snapTokenToSessionGrid({x,y},calibrated,100);
   assert.equal((((snapped.x-30)%100)+100)%100,0);
   assert.equal((((snapped.y-10)%100)+100)%100,0);
  }
 }
});

test('multi-cell tokens also use their center as the snap reference in both modes',()=>{
 const center={...grid,squareSnapMode:'cell-center'};
 // 2x2 token, center (60,60) snaps to cell center (50,50) -> top-left (-50,-50)
 assert.deepEqual(snapTokenToSessionGrid({x:-40,y:-40},center,200),{x:-50,y:-50});
 // same token in half-step: center (60,60) snaps to (50,50) -> top-left (-50,-50);
 // center (90,90) snaps to (100,100) -> top-left (0,0)
 assert.deepEqual(snapTokenToSessionGrid({x:-10,y:-10},grid,200),{x:0,y:0});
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
 assert.match(snap,/squareSnapMode === 'cell-center' \? cell : cell \/ 2/);
 assert.match(snap,/squareSnapMode === 'cell-center' \? cell \/ 2 : 0/);
});
