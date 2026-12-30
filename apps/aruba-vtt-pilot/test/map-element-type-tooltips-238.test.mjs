import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Tooltips use the element type name for lock, pin and delete icons',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // Token
 assert.match(viewport,/token\.locked \? 'Sblocca token' : 'Blocca token'/);
 assert.match(viewport,/token\.pinned \? 'Rimuovi fissaggio' : 'Fissa token'/);
 assert.match(viewport,/batch \? `Elimina \$\{targetIds\.length\} token` : 'Elimina token'/);
 // PDI
 assert.match(viewport,/poi\.locked \? 'Sblocca PDI' : 'Blocca PDI'/);
 assert.match(viewport,/poi\.pinned \? 'Rimuovi fissaggio' : 'Fissa PDI'/);
 assert.match(viewport,/iconAction\('Elimina PDI'/);
 // Drawings: type name is figura / testo, with plural for batch delete
 assert.match(viewport,/const drawingTypeLabel = drawing\.kind === 'text' \? 'testo' : 'figura';/);
 assert.match(viewport,/const drawingTypePlural = targetDrawings\.every\(\(item\) => item\.kind === 'text'\) \? 'testi' : 'figure';/);
 assert.match(viewport,/drawing\.locked \? `Sblocca \$\{drawingTypeLabel\}` : `Blocca \$\{drawingTypeLabel\}`/);
 assert.match(viewport,/drawing\.pinned \? 'Rimuovi fissaggio' : `Fissa \$\{drawingTypeLabel\}`/);
 assert.match(viewport,/aria-label=\{targetIds\.length > 1 \? `Elimina \$\{targetIds\.length\} \$\{drawingTypePlural\}` : `Elimina \$\{drawingTypeLabel\}`\}/);
 // Old hardcoded wording is gone
 assert.doesNotMatch(viewport,/Blocca per i Giocatori/);
 assert.doesNotMatch(viewport,/Fissa l'elemento/);
});
