import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Drawing pinned keeps the full GM menu, pin indicator and in-place toggle',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.doesNotMatch(viewport,/if \(drawing\.pinned\)\s*return/);
 assert.doesNotMatch(viewport,/Figura fissata|Testo fissato/);
 assert.match(viewport,/aria-label=\{drawing\.pinned \? 'Rimuovi fissaggio' : `Fissa \$\{drawingTypeLabel\}`\}/);
 assert.match(viewport,/onClick=\{\(\) => \{\s*updateTargets\(\{ pinned: !drawing\.pinned, locked: false \}\);\s*setDrawingTooltip\(null\);\s*\}\}/);
 assert.match(viewport,/<TooltipContent side="top">\{drawing\.pinned \? 'Rimuovi fissaggio' : `Fissa \$\{drawingTypeLabel\}`\}<\/TooltipContent>/);
 assert.match(viewport,/drawing\.locked && <Lock data-static-icon className="h-4 w-4 text-amber-300" \/>\}\{drawing\.pinned && <Pin data-static-icon className="h-4 w-4 text-amber-300" \/>\}<button type="button" aria-label="Sposta menu figure"/);
});

test('Drawing lock and pin are mutually exclusive in menu and workspace',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/onClick=\{\(\) => updateTargets\(\{ locked: !drawing\.locked, \.\.\.\(!drawing\.locked \? \{ pinned: false \} : \{\}\) \}\)\}/);
 const workspace=read('../../../src/app/components/session/SessionWorkspace.tsx');
 assert.match(workspace,/const updateMapDrawing = [\s\S]*?update\.locked === true\s*\?\s*\{ \.\.\.update, pinned: false \}\s*:\s*update\.pinned === true\s*\?\s*\{ \.\.\.update, locked: false \}\s*:\s*update/);
 assert.match(workspace,/const updateMapDrawingsBatch = [\s\S]*?update\.locked === true\s*\?\s*\{ \.\.\.update, pinned: false \}\s*:\s*update\.pinned === true\s*\?\s*\{ \.\.\.update, locked: false \}\s*:\s*update/);
});

test('Drawing tooltips use requested labels',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/drawing\.visible === false \? 'Mostra ai giocatori' : 'Nascondi ai giocatori'/);
 assert.match(viewport,/aria-label="Dimensione e rotazione"[\s\S]*?<TooltipContent side="top">Dimensione e rotazione<\/TooltipContent>/);
 assert.match(viewport,/aria-label=\{`Duplica \$\{drawingTypeLabel\}`\}[\s\S]*?<TooltipContent side="top">\{`Duplica \$\{drawingTypeLabel\}`\}<\/TooltipContent>/);
 assert.match(viewport,/aria-label=\{`Copia \$\{drawingTypeLabel\}`\}[\s\S]*?<TooltipContent side="top">\{`Copia \$\{drawingTypeLabel\}`\}<\/TooltipContent>/);
 assert.match(viewport,/iconAction\('Dimensione e rotazione', <Maximize2 data-static-icon className="h-5 w-5" \/>, \(\) => \{ setTransformPoiId\(poi\.id\); setPoiMenu\(null\); \}\)/);
 assert.doesNotMatch(viewport,/aria-label="Resize"/);
 assert.doesNotMatch(viewport,/iconAction\('Ridimensiona PDI'/);
});

test('Pinned drawing stays fixed for dragging but remains editable by the GM',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const canMoveDrawing = \(drawing: SessionMapDrawing\) => drawing\.pinned !== true && drawing\.locked !== true;/);
 assert.match(viewport,/const canEditDrawing = \(drawing: SessionMapDrawing\) => isOwner \|\| \(drawing\.pinned !== true && drawing\.locked !== true && !!mapUserId && drawing\.createdByProfileId === mapUserId\);/);
 assert.match(viewport,/const canControlDrawing = \(drawing: SessionMapDrawing\) => isOwner \|\| \(drawing\.pinned !== true && drawing\.locked !== true && !!mapUserId && drawing\.createdByProfileId === mapUserId\);/);
 const workspace=read('../../../src/app/components/session/SessionWorkspace.tsx');
 const drawingFns=workspace.slice(workspace.indexOf('const updateMapDrawing ='), workspace.indexOf('const moveMapDrawingLayer'));
 // Dragging still ignores pinned drawings.
 assert.match(workspace,/positions\[item\.id\] && !item\.pinned/);
 // GM updates, transforms, duplication and deletion are not blocked by pinned.
 assert.doesNotMatch(drawingFns,/!item\.pinned \|\|\s*\(Object\.keys\(update\)\.length === 1 && update\.pinned === false\)/);
 assert.doesNotMatch(drawingFns,/selected\.has\(item\.id\) && !item\.pinned/);
 assert.doesNotMatch(drawingFns,/updates\[item\.id\] && !item\.pinned/);
 assert.doesNotMatch(drawingFns,/item\.id !== id \|\| item\.pinned/);
 assert.doesNotMatch(drawingFns,/if \(!source \|\| source\.pinned\) return;/);
 assert.doesNotMatch(drawingFns,/!selected\.has\(item\.id\) \|\| item\.pinned/);
 assert.doesNotMatch(drawingFns,/selected\.has\(item\.id\) && !item\.pinned/);
 assert.match(drawingFns,/if \(!source\) return;/);
});
