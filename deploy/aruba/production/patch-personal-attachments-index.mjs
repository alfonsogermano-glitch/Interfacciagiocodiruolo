// Build-time patch of the INHERITED live index. Preserve unrelated local/live
// features instead of replacing that entry point with a dirty checkout.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
export function patchPersonalAttachmentsIndex(source){
 if(source.includes('configurePersonalCampaignAttachments'))throw Error('Attachment startup already installed');
 const imports=/^(import \{createCharacterService\} from '\.\/character-service\.mjs';)(\r?\n)/gm;
 const turn=/^([ \t]*)const turnFlag=process\.env\.AUTH_VTT_TURN_ENABLED;(\r?\n)/gm;
 if([...source.matchAll(imports)].length!==1||[...source.matchAll(turn)].length!==1)
  throw Error('Inherited index startup contract differs; refuse to patch');
 let result=source.replace(imports,(_,line,eol)=>line+eol+
  "import {configurePersonalCampaignAttachments} from './personal-campaign-attachment-service.mjs';"+eol);
 result=result.replace(turn,(match,indent,eol)=>[
  indent+'if(logicalCharacters?.catalog)logicalCharacters.personalAttachments=await configurePersonalCampaignAttachments({',
  indent+'  pool,characters,playerCharacters,characterAssignments,characterPortraits,',
  indent+'});','',
 ].join(eol)+match);
 return result;
}
if(process.argv[2]==='--apply'){
 const file='/app/src/index.mjs',before=readFileSync(file,'utf8'),after=patchPersonalAttachmentsIndex(before);
 const hash=text=>createHash('sha256').update(text).digest('hex');
 writeFileSync(file,after);
 writeFileSync('/app/personal-attachments-index-proof.json',JSON.stringify({before:hash(before),after:hash(after)})+'\n');
}
