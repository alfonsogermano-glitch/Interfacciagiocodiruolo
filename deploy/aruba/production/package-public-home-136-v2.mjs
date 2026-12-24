import {readFileSync,writeFileSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-public-home-136-v2');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-public-home-136',out,{recursive:true,
 filter:source=>!source.endsWith('release-public-home-136.sh')});
const sha=x=>createHash('sha256').update(x).digest('hex');
let script=readFileSync('.local/hg-public-home-136/release-public-home-136.sh','utf8')
 .replaceAll('public-home-136','public-home-136-v2')
 .replaceAll('PUBLIC_HOME_136','PUBLIC_HOME_136_V2');
const old="public_hash(){ curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' \"$1\" | sha256sum | cut -d' ' -f1; }";
if(!script.includes(old))throw Error('Public verification contract changed');
script=script.replace(old,()=>`# Request headers alone do not bypass Cloudflare's four-hour static cache.
# Each verification has a unique cache key. Preflight must never prime the
# candidate's browser URL with old CSS/JS.
public_hash(){
 local url=$1 separator='?'
 [[ $url != *'?'* ]] || separator='&'
 curl -fsS --retry 3 --retry-delay 1 --max-time 30 -H 'Cache-Control: no-cache' \\
  "\${url}\${separator}hg_release_check=$(date +%s%N)-$RANDOM" | sha256sum | cut -d' ' -f1
}`);
writeFileSync(resolve(out,'release-public-home-136-v2.sh'),script);
cpSync('apps/aruba-auth-web/index.trial.html',resolve(out,'auth/index.trial.html'));
const manifest=readFileSync(resolve(out,'FILES'),'utf8').trim().split('\n').map(line=>{
 const [old,,path,url]=line.split(' ');
 return `${old} ${sha(readFileSync(resolve(out,path)))} ${path} ${url.replace('v=136','v=136-v2')}\n`;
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
console.log('PUBLIC_HOME_136_V2_READY');
