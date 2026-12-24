import {readFileSync,writeFileSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-bug-mail-135-v2');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-bug-mail-135',out,{recursive:true,
 filter:source=>!source.endsWith('release-bug-mail-135.sh')});
let release=readFileSync('.local/hg-bug-mail-135/release-bug-mail-135.sh','utf8');
const old='docker run --rm --network none --entrypoint node "$IMAGE" --test /app/test/bug-report-service.test.mjs /app/test/transactional-mail.test.mjs > "$BACKUP/mail-tests.log" 2>&1';
if(!release.includes(old))throw Error('Test command contract changed');
release=release.replace(old,()=>`for test_file in bug-report-service.test.mjs transactional-mail.test.mjs;do
 docker run --rm --network none --entrypoint node "$IMAGE" --test "/app/test/$test_file" >> "$BACKUP/mail-tests.log" 2>&1
done`);
release=release.replaceAll('bug-mail-135','bug-mail-135-v2').replaceAll('BUG_MAIL_135','BUG_MAIL_135_V2');
// Keep the already uploaded rehearsal name: its contents are unchanged.
release=release.replaceAll('rehearse-bug-mail-135-v2.sh','rehearse-bug-mail-135.sh');
// Never reuse the previous release's secret target.
release=release.replaceAll('resend-bug-reports-135.key','resend-bug-reports-135-v2.key')
 .replaceAll('bug-report-resend-135','bug-report-resend-135-v2');
writeFileSync(resolve(out,'release-bug-mail-135-v2.sh'),release);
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
console.log('BUG_MAIL_135_V2_BUNDLE_READY');
