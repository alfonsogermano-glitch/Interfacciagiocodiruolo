import {readFileSync,writeFileSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-public-home-136-v3');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-public-home-136-v2',out,{recursive:true,
 filter:source=>!source.endsWith('release-public-home-136-v2.sh')});
const sha=x=>createHash('sha256').update(x).digest('hex');
let script=readFileSync('.local/hg-public-home-136-v2/release-public-home-136-v2.sh','utf8')
 .replaceAll('public-home-136-v2','public-home-136-v3')
 .replaceAll('PUBLIC_HOME_136_V2','PUBLIC_HOME_136_V3');
const old=' [[ $(public_hash "$BASE$url") == "$new" ]] || die "Public file mismatch: $path"';
if(!script.includes(old))throw Error('Postflight contract changed');
script=script.replace(old,()=>` [[ $(hash "$(destination "$path")") == "$new" ]] || die "Installed file mismatch: $path"
 if [[ $path == auth/index.trial.html ]];then
  # Retain exact edge evidence before a possible rollback.
  curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' \\
   -D "$BACKUP/public-home.headers" -o "$BACKUP/public-home.html" \\
   "$BASE/?hg_release_check=$(date +%s%N)-$RANDOM"
  python3 "$ROOT/verify-public-home-html.py" "$ROOT/$path" "$BACKUP/public-home.html" ||
   die 'Unexpected home HTML; inspect public-home.html and public-home.headers in backup'
 else
  [[ $(public_hash "$BASE$url") == "$new" ]] || die "Public file mismatch: $path"
 fi`);
script=script.replace("echo PUBLIC_HOME_136_V3_PREFLIGHT_OK",()=>`python3 "$ROOT/test-public-home-html.py"
echo PUBLIC_HOME_136_V3_PREFLIGHT_OK`);
writeFileSync(resolve(out,'release-public-home-136-v3.sh'),script);
for(const name of ['verify-public-home-html.py','test-public-home-html.py'])
 cpSync(`deploy/aruba/production/${name}`,resolve(out,name));
cpSync('apps/aruba-auth-web/index.trial.html',resolve(out,'auth/index.trial.html'));
const manifest=readFileSync(resolve(out,'FILES'),'utf8').trim().split('\n').map(line=>{
 const [old,,path,url]=line.split(' ');
 return `${old} ${sha(readFileSync(resolve(out,path)))} ${path} ${url.replace('v=136-v2','v=136-v3')}\n`;
}).join('');
writeFileSync(resolve(out,'FILES'),manifest);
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
console.log('PUBLIC_HOME_136_V3_READY');
