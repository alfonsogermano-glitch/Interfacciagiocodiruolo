import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {patchPersonalAttachmentsIndex} from '../../../deploy/aruba/production/patch-personal-attachments-index.mjs';
test('candidate index patch preserves inherited features and changes only explicit attachment startup',()=>{
 const current=readFileSync(new URL('../src/index.mjs',import.meta.url),'utf8');
 const base=current.replace("import {configurePersonalCampaignAttachments} from './personal-campaign-attachment-service.mjs';\n",'')
  .replace(/    if\(logicalCharacters\?\.catalog\)logicalCharacters\.personalAttachments=await configurePersonalCampaignAttachments\(\{\n      pool,characters,playerCharacters,characterAssignments,characterPortraits,\n    \}\);\n/,'');
 const candidate=patchPersonalAttachmentsIndex(base);
 assert.equal(candidate,current);
 assert.throws(()=>patchPersonalAttachmentsIndex(candidate),/already installed/);
 assert.throws(()=>patchPersonalAttachmentsIndex(base.replace('const turnFlag=','const unknownFlag=')),/contract differs/);
 const crlf=base.replace(/\n/g,'\r\n');
 assert.equal(patchPersonalAttachmentsIndex(crlf).replace(/\r\n/g,'\n'),current);
});
