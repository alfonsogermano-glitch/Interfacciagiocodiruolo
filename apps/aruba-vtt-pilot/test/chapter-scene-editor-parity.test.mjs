import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const manager=readFileSync(new URL('../src/ArubaOriginalChapterManager.tsx',import.meta.url),'utf8');
const scenesEditor=readFileSync(new URL('../src/ArubaOriginalChapterScenesEditor.tsx',import.meta.url),'utf8');
const adapter=readFileSync(new URL('../src/ArubaChapterEntities.ts',import.meta.url),'utf8');
const originalManager=readFileSync(new URL('../../../src/app/components/gm/ChapterManager.tsx',import.meta.url),'utf8');
const originalScenes=readFileSync(new URL('../../../src/app/components/gm/ChapterScenesEditor.tsx',import.meta.url),'utf8');
const pilot=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');

test('reuses the original ChapterScenesEditor UI and map overview semantics',()=>{
 for(const contract of ['data-chapter-scenes-editor','viewBox="0 0 100 100"','preserveAspectRatio="none"','<rect','<polygon','fillOpacity','vectorEffect="non-scaling-stroke"']){
  assert.ok(originalScenes.includes(contract),`original contract missing ${contract}`);
  assert.ok(scenesEditor.includes(contract),`Aruba scenes editor missing ${contract}`);
 }
 assert.match(scenesEditor,/chapter\.mapMetadata\.previewUrl \?\? chapter\.mapUrl/);
 assert.match(scenesEditor,/grid\.gridVisible/);
});

test('reuses the original ChapterManager panel order and editor labels',()=>{
 for(const contract of ['Nuovo Capitolo','Tipo Capitolo','Capitolo attivo','Già attivo','Mappa generale','Scegli file dal PC','Immagini fino a 50 MB']){
  assert.ok(originalManager.includes(contract),`original contract missing ${contract}`);
  assert.ok(manager.includes(contract),`Aruba ChapterManager missing ${contract}`);
 }
 for(const label of ['Panoramica','Mappa','Contenuti','Scene','Diramazioni'])assert.ok(manager.includes(`'${label}'`));
 for(const label of ['Dettagli','Mappa','Contenuti','Diramazioni'])assert.ok(scenesEditor.includes(`'${label}'`));
 assert.doesNotMatch(manager,/services\/supabase|persistenceOwner|uploadContentAsset/);
 assert.doesNotMatch(scenesEditor,/services\/supabase|from '\.\/useEntityTabs'/);
});

test('routes every Chapter and Scene write through the authenticated Aruba adapter',()=>{
 for(const contract of ['listArubaChapters','listArubaScenes','saveArubaChapter','saveArubaScene','deleteArubaChapter','deleteArubaScene','reorderScenes']){
  assert.ok(adapter.includes(contract),`adapter missing ${contract}`);
 }
 assert.doesNotMatch(adapter,/supabase|localStorage/i);
 assert.match(manager,/import \{[\s\S]*?loadChapters,[\s\S]*?saveChapter as saveChapterToSupabase,[\s\S]*?deleteChapter as deleteChapterFromSupabase[\s\S]*?\} from '\.\/ArubaChapterEntities'/);
});

test('map upload stays in memory and waits for explicit Save',()=>{
 assert.match(manager,/createChapterMapWebp/);
 assert.match(manager,/pendingMapUploadRef\.current = \{ chapterId: targetChapterId, blob, fileName: file\.name \}/);
 assert.match(manager,/Mappa pronta\. Premi Salva modifiche per confermare\./);
 assert.match(manager,/await uploadArubaChapterMap\(\s*fetch\.bind\(window\), campaignId, nextChapter\.id, pendingMap\.blob, pendingMap\.fileName/);
 assert.match(manager,/if \(pendingMap && pendingMap\.chapterId === nextChapter\.id\)/);
 assert.match(manager,/URL\.createObjectURL\(blob\)/);
 assert.match(manager,/URL\.revokeObjectURL/);
 assert.match(manager,/Anteprima mappa del capitolo/);
 assert.match(manager,/Rimuovi mappa/);
 assert.match(manager,/Mappa rimossa dalla bozza\. Premi Salva modifiche per confermare\./);
 assert.match(manager,/data-map-upload-dialog="true"/);
 assert.match(manager,/data-map-upload-dropzone="true"/);
 assert.match(manager,/Carica mappa dal PC/);
 assert.match(manager,/Trascina l'immagine qui/);
 assert.match(manager,/handleMapDrop/);
});

test('mounts the original ChapterManager from the real pilot navigation',()=>{
 assert.match(pilot,/import \{ChapterManager\} from '\.\/ArubaOriginalChapterManager'/);
 assert.match(pilot,/section==='chapters'&&activeCampaign&&activeCampaignOwned&&user\.chaptersEnabled&&user\.scenesEnabled&&\s*<div className="aruba-chapters-page px-6 py-6"><ChapterManager key=\{activeCampaign\.id\} campaignId=\{activeCampaign\.id\}\/><\/div>/);
});
