import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Token selezionati con Selezione mostrano la manina (aperta/chiusa), gli altri restano col mirino',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const tokenSelected = selectedTokenIds\.has\(token\.id\);/);
 assert.match(viewport,/calibrationActive \|\| \(activeTool === 'select' && selectionArmed && !tokenSelected\) \? 'cursor-crosshair' : !canMoveToken\(token\) \? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'/);
});

test('Disegni selezionati con Selezione usano la manina; gli altri restano col mirino o pointer',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const drawingSelected = selectedDrawingIds\.has\(drawing\.id\);/);
 assert.match(viewport,/const drawingCursorClass = [\s\S]*\? 'cursor-pointer'[\s\S]*activeTool === 'select' && selectionArmed && !drawingSelected[\s\S]*\? 'cursor-crosshair'[\s\S]*canMoveDrawing\(drawing\)[\s\S]*\? 'cursor-grab active:cursor-grabbing'[\s\S]*: 'cursor-pointer';/);
 assert.match(viewport,/drawingGraphic\(rendered, interactive,[\s\S]*drawingCursorClass\)/);
 const noteImage=read('../../../src/app/components/session/MapNoteImageGraphic.tsx');
 assert.match(noteImage,/cursorClass='cursor-pointer'/);
 assert.match(noteImage,/interactive\?`pointer-events-auto \$\{cursorClass\}`\.trim\(\):undefined/);
});
