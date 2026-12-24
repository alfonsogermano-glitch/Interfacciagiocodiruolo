import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
const topbar=readFileSync(new URL('../../../src/app/layout/TopBar.tsx',import.meta.url),'utf8');
const dialog=readFileSync(new URL('../src/AccountNoticeDialog.tsx',import.meta.url),'utf8');
test('news and bug remain Aruba-owned; settings open the actual settings dialog',()=>{
 assert.match(main,/import \{AccountNoticeDialog,type AccountNoticeKind\}/);
 assert.match(main,/function openAccountSettings\(\)\{setSettingsDraft\(savedSettings\);setSettingsOpen\(true\);\}/);
 assert.match(main,/\{settingsOpen&&<ArubaAccountSettings user=\{user\}/);
 assert.match(main,/onReportBug=\{\(\)=>setBugOpen\(true\)\}/);
 assert.match(main,/\{bugOpen&&<ArubaBugReportDialog/);
 assert.match(main,/\{accountNotice&&<AccountNoticeDialog kind=\{accountNotice\}/);
 assert.match(main,/onOpenNews=\{\(\)=>window\.location\.assign\('\/news'\)\}/);
 assert.match(topbar,/window\.open\('\/news', '_blank'\)/); // item still exists; handler is Aruba-owned
 for(const kind of ['news','bug'])assert.ok(dialog.includes(`'${kind}'`));
 assert.match(dialog,/role="alertdialog"|role="dialog"/);
 assert.match(dialog,/Ho capito/);
});
