import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
test('both campaign surfaces use the same menu without fabricating backend actions',()=>{
 const menu=read('ArubaCampaignMenu.tsx');
 for(const label of ['Impostazioni Campagna','Gestione campagna','Duplica Campagna','Seleziona nuovo Game Master','Esporta le note','Cancella campagna'])
  assert.ok(menu.includes(label),label);
 assert.match(menu,/DropdownMenuItem disabled=\{!deletion\.enabled\}/);
 assert.match(menu,/className="destructive-action"/);
 const players=readFileSync(new URL('../../../src/app/components/gm/PlayerCharacters.tsx',import.meta.url),'utf8');
 assert.match(players,/hover:text-red-300/);
 assert.match(players,/group-hover:text-red-300/);
 assert.match(menu,/Non disponibile su Aruba/);
 assert.match(read('ArubaCampaignHome.tsx'),/<ArubaCampaignMenu/);
 assert.match(read('ArubaCampaignsPage.tsx'),/<ArubaCampaignMenu/);
});
test('campaign logo editing persists a square crop through the authorized transport',()=>{
 const branding=read('ArubaCampaignBranding.tsx');
 assert.match(branding,/const LOGO_ASPECT=1/);
 assert.match(branding,/uploadCropped=\{uploadCropped\}/);
 assert.match(branding,/onPickFromCollection=\{openCollection\}/);
 assert.match(branding,/visual-asset-collection/);
 assert.match(branding,/pickedImageUrl\?\?sourceState\?\.sourceUrl\?\?\(deletedAny\?undefined:existingImageUrl/);
 assert.match(branding,/setDeletedAny\(true\)/);
 assert.doesNotMatch(branding,/if\(updated\)onUpdated\(updated\);\s*onClose\(\);/);
 assert.match(branding,/campaignName=\{campaignName\}/);
 assert.match(branding,/setCampaignBranding\(fetch,/);
 assert.doesNotMatch(branding,/fetch\.bind\(window\)/);
});
test('failed cover saves surface the transport status instead of a generic message',()=>{
 const client=read('client.mjs');
 assert.match(client,/Impossibile aggiornare l'immagine della campagna \(HTTP \$\{response\.status\}\)/);
 const core=readFileSync(new URL('../../../src/app/components/shared/ImageCropCore.tsx',import.meta.url),'utf8');
 assert.match(core,/setError\(err instanceof Error \? err\.message : 'Caricamento non riuscito\. Riprova\.'\)/);
});
test('collection highlight belongs to the tile and survives hovering its controls',()=>{
 const collection=read('ArubaImageCollection.tsx');
 assert.match(collection,/<div key=\{image\.id\} className="aruba-collection-tile relative">/);
 assert.match(collection,/<Trash2 size=\{18\}\/>/);
 assert.match(collection,/<TooltipContent style=\{\{color:'var\(--dash-danger-menu,#f87171\)'\}\}>Elimina immagine/);
 const css=read('styles.css');
 assert.match(css,/\.aruba-collection-tile\{border:2px solid/);
 assert.match(css,/\.aruba-collection-tile:hover,\.aruba-collection-tile:focus-within\{[^}]*border-color:var\(--dash-accent\)/);
 assert.match(css,/box-shadow:0 0 22px 7px color-mix\(in srgb,var\(--dash-accent\) 20%,transparent\)/);
 assert.match(collection,/className="block aspect-square w-full overflow-hidden rounded-\[11px\]"/);
 assert.match(collection,/<img[^>]+className="block h-full w-full object-cover"/);
});
test('session rail tooltips use the in-app palette component instead of native titles',()=>{
 const rail=read('ArubaSessionRightRail.tsx');
 assert.match(rail,/import \{Tooltip,TooltipContent,TooltipTrigger\}/);
 assert.match(rail,/<Tooltip key=\{id\}><TooltipTrigger asChild>/);
 assert.match(rail,/<TooltipContent side="left">/);
 assert.doesNotMatch(rail,/\btitle=\{/);
});
