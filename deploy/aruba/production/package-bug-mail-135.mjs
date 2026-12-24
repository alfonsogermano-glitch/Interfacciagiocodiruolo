import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-bug-mail-135');
if(existsSync(out))throw Error('Immutable release exists');
const prior=resolve('.local/hg-bug-report-134-v2');
const sha=x=>createHash('sha256').update(x).digest('hex');
mkdirSync(out,{recursive:true});
mkdirSync(resolve(out,'api-overlay/src'),{recursive:true});
mkdirSync(resolve(out,'api-overlay/test'),{recursive:true});
for(const name of ['index.mjs','bug-report-service.mjs'])
 cpSync(`apps/aruba-api/src/${name}`,resolve(out,'api-overlay/src',name));
for(const name of ['bug-report-service.test.mjs','transactional-mail.test.mjs'])
 cpSync(`apps/aruba-api/test/${name}`,resolve(out,'api-overlay/test',name));
writeFileSync(resolve(out,'api-overlay/Dockerfile'),
 'ARG HG_BASE_IMAGE\nFROM ${HG_BASE_IMAGE}\nCOPY --chmod=0644 src/ /app/src/\nCOPY --chmod=0644 test/ /app/test/\n');
const baseline=['index.mjs','auth-http.mjs','bug-report-service.mjs'].map(name=>
 `${sha(readFileSync(resolve(prior,'api-overlay/src',name)))} ${name}\n`).join('');
writeFileSync(resolve(out,'BASELINE'),baseline);
cpSync('deploy/aruba/production/release-bug-mail-135.sh',resolve(out,'release-bug-mail-135.sh'));
let rehearsal=readFileSync(resolve(prior,'rehearse-bug-report-134-v2.sh'),'utf8');
rehearsal=rehearsal.replaceAll('hollowgate-api:news-restore-126','hollowgate-api:bug-report-134')
 .replace('ID="$(date -u +%Y%m%dT%H%M%SZ)-roster119-$"','ID="$(date -u +%Y%m%dT%H%M%SZ)-bugmail135-$$"');
for(const name of ['index','auth-http']){
 const expected=sha(readFileSync(resolve(prior,`api-overlay/src/${name}.mjs`)));
 const pattern=new RegExp(`(sha256sum /app/src/${name}\\.mjs \\| cut -d' ' -f1\\) == )[0-9a-f]{64}`);
 if(!pattern.test(rehearsal))throw Error('Missing baseline '+name);
 rehearsal=rehearsal.replace(pattern,(_,prefix)=>prefix+expected);
}
rehearsal=rehearsal.split('\n').filter(line=>!line.includes('< "$ROOT/072_vtt_bug_reports.sql"')).join('\n');
rehearsal=rehearsal.replace('-e PGDATABASE="$CLONE"','-e AUTH_BUG_REPORT_EMAIL_ENABLED=false -e PGDATABASE="$CLONE"');
writeFileSync(resolve(out,'rehearse-bug-mail-135.sh'),rehearsal);
for(const name of readdirSync(prior)){
 if((name.endsWith('.mjs')||name.endsWith('.sql'))&&!name.startsWith('072_'))
  cpSync(resolve(prior,name),resolve(out,name));
}
const files=[];
function walk(dir,base=''){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const name=base+entry.name;
  if(entry.isDirectory())walk(resolve(dir,entry.name),name+'/');
  else files.push(name);
 }
}
walk(out);
writeFileSync(resolve(out,'SHA256SUMS'),files.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('BUG_MAIL_135_BUNDLE_READY');
