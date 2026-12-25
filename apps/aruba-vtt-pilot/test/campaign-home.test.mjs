import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('campaign home reuses original presentation and only Aruba transports',()=>{
 const home=read('../src/ArubaCampaignHome.tsx');
 const main=read('../src/main.tsx');
 assert.match(home,/<CampaignBannerDisplay campaign=\{bannerCampaign\} size="full"/);
 // No empty spacer above the GM card: it sits directly under the banner actions.
 assert.doesNotMatch(home,/<div className="h-8"\/>/);
 // PNG uses the new icon set (Phosphor), not the old lucide ghost.
  assert.match(home,/import \{[^}]*\bIdentificationBadgeIcon\b[^}]*\} from '@phosphor-icons\/react'/);
 assert.match(home,/<IdentificationBadgeIcon className="h-3\.5 w-3\.5"\/> PNG/);
 assert.match(home,/<FolderSectionHeader icon=\{IdentificationBadgeIcon\} label="PNG"/);
 assert.doesNotMatch(home,/\bGhost\b/);
 assert.doesNotMatch(home,/lucide-react|GhostIcon/);
 // Categories are visually separated only when two are visible.
 assert.match(home,/data-campaign-category-divider/);
  assert.match(home,/\{showPg&&showNpcs&&categoryDivider\}/);
  assert.match(home,/\{showNpcs&&showMonsters&&categoryDivider\}/);
 assert.match(home,/<FolderSectionHeader/);
 assert.match(home,/<EntityCard/);
 assert.match(home,/<ArubaPortraitEntityCard/);
 assert.match(main,/<ArubaCampaignHome campaign=\{activeCampaign\}/);
 assert.doesNotMatch(home,/supabase|localStorage|indexedDB/i);
 assert.match(home,/validateOwnedCampaignPlayerSnapshot\(roster,characters,campaign.ownerId/);
 assert.doesNotMatch(home,/\.catch\(\(\)=>\[\]|\.catch\(\(\)=>fallback/);
 assert.match(home,/viewer\.charactersEnabled\?listCharacterDrafts/);
 assert.match(home,/viewer\.narrativeContentEnabled&&isOwner\?listArubaNarrativeContent/);
 for(const file of ['../src/styles.css','../src/legacy-wizard.css']){
  assert.match(read(file),/@source "\.\/ArubaCampaignHome\.tsx"/);
 }
});

test('session start, invites and branding require server capabilities',()=>{
 const home=read('../src/ArubaCampaignHome.tsx');
 assert.match(home,/disabled=\{!sessionEnabled\}/);
 assert.match(home,/onClick=\{onToggleSession\}/);
 assert.match(home,/sessionActive\?'Termina':'Avvia sessione'/);
 assert.match(home,/disabled=\{!inviteEnabled\}/);
 assert.match(home,/onClick=\{onInvite\}/);
 assert.match(home,/aria-label="Modifica immagine di copertina"/);
 assert.match(home,/disabled=\{!brandingEnabled\}/);
 assert.match(home,/onClick=\{\(\)=>onBrandingOpen\('cover'\)\}/);
 assert.match(home,/<Pencil className="h-\[18px\] w-\[18px\]"\/>/);
 assert.doesNotMatch(home,/ImageSun/);
 // Native browser tooltips are replaced by the palette-aware in-app one.
 assert.equal([...home.matchAll(/\btitle=\{/g)].length,0);
 assert.doesNotMatch(home,/Copertina campagna non ancora migrata su Aruba/);
 assert.match(home,/onManage=\{onGoToManagement\}/);
 assert.match(home,/onEdit=\{onEditCampaign\}/);
});

test('campaign home re-reads authorized PG, PNG and monster snapshots on committed changes',()=>{
 const home=read('../src/ArubaCampaignHome.tsx');
 assert.match(home,/subscribeCampaignPresence\(campaign\.id,\(\)=>\{\}, \{onChange:refresh\}\)/);
 assert.doesNotMatch(home,/setInterval/);
 assert.match(home,/document\.visibilityState==='visible'/);
 assert.match(home,/window\.addEventListener\('focus',refresh\)/);
 assert.match(home,/document\.addEventListener\('visibilitychange',refresh\)/);
 assert.match(home,/unsubscribe\(\)/);
 assert.match(home,/claimRevision,refreshRevision\]/);
 assert.match(home,/listCharacterDrafts\(fetch,campaign\.id,campaign\.ownerId\)/);
 assert.match(home,/listArubaNarrativeContent\(fetch,campaign\.id,'npcs'\)/);
 assert.match(home,/listArubaNarrativeContent\(fetch,campaign\.id,'monsters'\)/);
 assert.match(home,/if\(!active\)return/);
});
