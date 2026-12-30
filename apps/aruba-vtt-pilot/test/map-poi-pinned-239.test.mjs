import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('PDI pinned keeps the full GM menu, pin indicator and in-place toggle',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.doesNotMatch(viewport,/if \(poi\.pinned\)\s*return/);
 assert.doesNotMatch(viewport,/PDI fissato/);
 assert.match(viewport,/poi\.pinned \? 'Rimuovi fissaggio' : 'Fissa PDI'/);
 assert.match(viewport,/onPoiChange\?\.\(poi\.id, \{ pinned: !poi\.pinned, locked: false \}\)/);
 // The pin toggle neither closes the menu nor collapses its panel.
 assert.match(viewport,/iconAction\(poi\.pinned \? 'Rimuovi fissaggio' : 'Fissa PDI'[\s\S]*false, false, true, poi\.pinned\)/);
 assert.match(viewport,/poi\.locked && <Lock data-static-icon className="h-4 w-4 text-amber-300" \/>\}\s*\{poi\.pinned && <Pin data-static-icon className="h-4 w-4 text-amber-300" \/>\}\s*<button type="button" aria-label="Sposta menu PDI"/);
});

test('PDI lock and pin are mutually exclusive and the color tooltip is Colore PDI',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/onPoiChange\?\.\(poi\.id, \{ locked: !poi\.locked, \.\.\.\(!poi\.locked \? \{ pinned: false \} : \{\}\) \}\)/);
 assert.match(viewport,/<TooltipContent side="top">Colore PDI<\/TooltipContent>/);
 const workspace=read('../../../src/app/components/session/SessionWorkspace.tsx');
 assert.match(workspace,/update\.locked === true\s*\?\s*\{ \.\.\.update, pinned: false \}\s*:\s*update\.pinned === true\s*\?\s*\{ \.\.\.update, locked: false \}\s*:\s*update/);
});

test('Pinned PDI stays fixed for dragging/players but remains editable by the GM',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/const canMovePoi = \(poi: SessionMapPoi\) => !poi\.pinned && !poi\.locked;/);
 assert.match(viewport,/const canControlPoi = \(poi: SessionMapPoi\) => isOwner \|\| \(!poi\.pinned && !poi\.locked && !!mapUserId && poi\.createdByProfileId === mapUserId\);/);
 assert.match(viewport,/const canOpenPoiMenu = \(poi: SessionMapPoi\) => isOwner \|\| \(!poi\.pinned && !!mapUserId && poi\.createdByProfileId === mapUserId\);/);
 const workspace=read('../../../src/app/components/session/SessionWorkspace.tsx');
 const poiFns=workspace.slice(workspace.indexOf('const changeMapPoi'), workspace.indexOf('const addMapDrawing'));
 // Dragging still ignores pinned POIs.
 assert.match(workspace,/poi\.id === poiId && !poi\.pinned/);
 // GM updates, duplication, paste and deletion are not blocked by pinned.
 assert.doesNotMatch(poiFns,/!poi\.pinned \|\|\s*\(Object\.keys\(update\)\.length === 1 && update\.pinned === false\)/);
 assert.doesNotMatch(poiFns,/filter\(\(poi\) => poi\.id !== poiId \|\| poi\.pinned\)/);
 assert.doesNotMatch(poiFns,/if \(!persistedSource \|\| persistedSource\.pinned\) return;/);
 assert.doesNotMatch(poiFns,/if \(!source \|\| source\.pinned\) return;/);
 assert.match(poiFns,/if \(!source\) return;/);
 // Player requests still cannot control/update/move/delete pinned POIs.
 assert.match(workspace,/!poi\.locked &&\s*!poi\.pinned/);
 assert.match(workspace,/poi\.createdByProfileId === payload\.actorProfileId &&\s*!poi\.locked &&\s*!poi\.pinned/);
});
