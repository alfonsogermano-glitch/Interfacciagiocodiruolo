import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
const home=readFileSync(new URL('../src/ArubaCampaignHome.tsx',import.meta.url),'utf8');

test('Gestione campagna opens the original chapters dashboard for the active owned campaign',()=>{
 assert.match(main,/activeCampaignOwned&&gmMenu\.some\(item=>item\.id===section\)\?/);
 assert.doesNotMatch(main,/section==='campaigns'\)\?<ArubaGmSectionSidebar/);
 assert.match(main,/onGoToManagement=\{\(\)=>\{setSessionPanel\(null\);closeSessionCharacter\(\);setSection\('chapters'\);\}\}/);
 assert.doesNotMatch(home,/onOpenChapters/);
});

test('the original ChapterManager mounts inside the real pilot navigation and stays GM-only',()=>{
 assert.match(main,/import \{ChapterManager\} from '\.\/ArubaOriginalChapterManager'/);
 assert.match(main,/section==='chapters'&&activeCampaign&&activeCampaignOwned&&user\.chaptersEnabled&&user\.scenesEnabled&&\s*<div className="aruba-chapters-page px-6 py-6"><ChapterManager key=\{activeCampaign\.id\} campaignId=\{activeCampaign\.id\}\/><\/div>/);
 const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
 assert.match(css,/\.workspace \.main-workspace-row>\.content:has\(\.aruba-chapters-page\)\{padding:0;max-width:none;margin:0\}/);
});
test('Gestione campagna can return to the classic campaign screen from the GM sidebar',()=>{
 const sidebar=readFileSync(new URL('../../../src/app/layout/GmSectionSidebar.tsx',import.meta.url),'utf8');
 assert.match(sidebar,/aria-label="Torna alla campagna"/);
 assert.match(sidebar,/ArrowLeftIcon/);
 assert.match(main,/onGoBack=\{\(\)=>\{setSessionPanel\(null\);closeSessionCharacter\(\);setEntityDetail\(null\);setSection\('session'\);\}\}/);
});
test('GM starts directly in the original map workspace while the player needs a verified channel',()=>{
 assert.match(main,/if\(!active&&activeCampaignOwned\)\{[\s\S]*?setSection\('map'\);/);
 assert.match(main,/ownerSessionWorkspaceActive=section==='map'&&activeCampaignOwned&&user\.campaignDocumentsEnabled/);
 assert.match(main,/section==='map'&&activeCampaign&&!activeCampaignOwned&&user\.gameSessionEnabled&&liveCampaignId===activeCampaign\.id&&liveChannelReady&&/);
});
test('Aruba desktop map matches the original left chapter tree and fills the workspace',()=>{
 const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
 assert.match(css,/\.aruba-original-session-workspace > \.grid:has\(> aside\)\{[\s\S]*?grid-template-columns:max-content 1fr/);
 assert.match(css,/\.aruba-original-session-workspace > \.grid > aside\{[\s\S]*?grid-column:1;grid-row:1;width:var\(--session-tree-width\)/);
 assert.match(css,/\.aruba-original-session-workspace > \.grid:has\(> aside\) > main\{grid-column:2;grid-row:1/);
 assert.match(css,/\.content:has\(\.aruba-original-session-workspace\)\{[\s\S]*?padding:0/);
});
test('GM owner publication does not display a false lost-connection banner',()=>{
 const workspace=readFileSync(new URL('../../../src/app/components/session/SessionWorkspace.tsx',import.meta.url),'utf8');
 assert.match(workspace,/const publicationReady = channelReady \|\| \(isOwner && allowOwnerPublicationWithoutChannel\)/);
 assert.match(workspace,/if \(publicationReady\) \{[\s\S]*?setConnectionLost\(false\)/);
});
