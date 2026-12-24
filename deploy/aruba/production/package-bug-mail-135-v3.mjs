import {readFileSync,writeFileSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-bug-mail-135-v3');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-bug-mail-135-v2',out,{recursive:true,
 filter:source=>!source.endsWith('release-bug-mail-135-v2.sh')});
let release=readFileSync('.local/hg-bug-mail-135-v2/release-bug-mail-135-v2.sh','utf8')
 .replaceAll('bug-mail-135-v2','bug-mail-135-v3')
 .replaceAll('BUG_MAIL_135_V2','BUG_MAIL_135_V3')
 .replaceAll('resend-bug-reports-135-v2.key','resend-bug-reports-135-v3.key')
 .replaceAll('bug-report-resend-135-v2','bug-report-resend-135-v3');
writeFileSync(resolve(out,'release-bug-mail-135-v3.sh'),release);
// COPY --chmod applies to directories too: test directories need traversal.
// Only non-secret test code is copied here.
writeFileSync(resolve(out,'api-overlay/Dockerfile'),
 'ARG HG_BASE_IMAGE\nFROM ${HG_BASE_IMAGE}\nCOPY --chmod=0644 src/ /app/src/\nCOPY --chmod=0755 test/ /app/test/\n');
const files=[];
function walk(dir,base=''){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const name=base+entry.name;
  if(entry.isDirectory())walk(resolve(dir,entry.name),name+'/');
  else if(name!=='SHA256SUMS')files.push(name);
 }
}
walk(out);
const sha=x=>createHash('sha256').update(x).digest('hex');
writeFileSync(resolve(out,'SHA256SUMS'),files.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('BUG_MAIL_135_V3_BUNDLE_READY');
