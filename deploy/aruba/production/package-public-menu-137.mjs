import {readFileSync,writeFileSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-public-menu-137');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-public-home-136-v3',out,{recursive:true,
 filter:source=>!source.endsWith('release-public-home-136-v3.sh')&&!source.includes('__pycache__')});
const sha=x=>createHash('sha256').update(x).digest('hex');
let script=readFileSync('.local/hg-public-home-136-v3/release-public-home-136-v3.sh','utf8')
 .replaceAll('public-home-136-v3','public-menu-137')
 .replaceAll('PUBLIC_HOME_136_V3','PUBLIC_MENU_137');
writeFileSync(resolve(out,'release-public-menu-137.sh'),script);
for(const name of ['verify-public-home-html.py','test-public-home-html.py'])
 cpSync(`deploy/aruba/production/${name}`,resolve(out,name));
for(const name of ['index.trial.html','styles.css','app.mjs'])
 cpSync(`apps/aruba-auth-web/${name}`,resolve(out,'auth',name));
const manifest=readFileSync(resolve(out,'FILES'),'utf8').trim().split('\n').map(line=>{
 const [,old,path,url]=line.split(' ');
 return `${old} ${sha(readFileSync(resolve(out,path)))} ${path} ${url.replace('v=136-v3','v=137')}\n`;
}).join('');
writeFileSync(resolve(out,'FILES'),manifest);
// The previous HTML may already be email-obfuscated: use the same strict
// normalization for preflight and rollback, never a broad content check.
const exact=' [[ $(public_hash "$BASE$url") == "$old" ]] || die "Public baseline changed: $path"';
if(!script.includes(exact))throw Error('Preflight contract changed');
script=script.replace(exact,()=>` if [[ $path == auth/index.trial.html ]];then
  evidence=$(mktemp -d /opt/hollowgate/backups/public-menu-137-preflight.XXXXXX)
  curl -fsS --max-time 30 -o "$evidence/home.html" "$BASE/?hg_release_check=$(date +%s%N)-$RANDOM"
  python3 "$ROOT/verify-public-home-html.py" "$(destination "$path")" "$evidence/home.html" || die 'Public HTML baseline changed'
 else
  [[ $(public_hash "$BASE$url") == "$old" ]] || die "Public baseline changed: $path"
 fi`);
const rollback='  [[ $(public_hash "$BASE$url") == "$old" ]] || die "Rollback public mismatch: $path"';
if(!script.includes(rollback))throw Error('Rollback contract changed');
script=script.replace(rollback,()=>`  if [[ $path == auth/index.trial.html ]];then
   curl -fsS --max-time 30 -o "$BACKUP/rollback-home.html" "$BASE/?hg_release_check=$(date +%s%N)-$RANDOM"
   python3 "$ROOT/verify-public-home-html.py" "$BACKUP/$path" "$BACKUP/rollback-home.html" || die 'Rollback HTML mismatch'
  else
   [[ $(public_hash "$BASE$url") == "$old" ]] || die "Rollback public mismatch: $path"
  fi`);
writeFileSync(resolve(out,'release-public-menu-137.sh'),script);
const files=[];
function walk(dir,base=''){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const name=base+entry.name;
  if(entry.isDirectory())walk(resolve(dir,entry.name),name+'/');
  else if(name!=='SHA256SUMS')files.push(name);
 }
}
walk(out);
writeFileSync(resolve(out,'SHA256SUMS'),files.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('PUBLIC_MENU_137_READY');
