import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-restore-126-v2');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-news-restore-126',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const live={
 index:'f332d856e8c0431ebbcf9bb5becf2f02e65a6ab237670430491bc2eed3ac6e3c',
 'auth-http':'4c3df93ac41eec02d48af722ee7280112d670fa8028c1bd82776afbcfaafa176',
 'campaign-chat-service':'66e301ab1da0ff44be6fb37352eccacad3435d8d7d538484b82213368f6b70bd',
 'campaign-service':'7f332bb9ce58bfa41a5d2778c6ed4d79151386087993eb7b3a1649510d5e04e3',
};
const stale={
 index:'11f9d0511194161f306b7aba10444c79f90c1c3aee56e0208706828c0df01fb5',
 'auth-http':'10f3402206df7acd19753c7b427d23d79989ddf920208644c5e62a7a6943e0c0',
 'campaign-chat-service':'e526b668d89983aa8627919092c66f05c68aa52d54a2100e88a5ec4a1a662fa9',
};
for(const [from,to] of [['release-news-126.sh','release-news-126-v2.sh'],['rehearse-news-126.sh','rehearse-news-126-v2.sh']]){
 let text=readFileSync(resolve(out,from),'utf8');
 for(const [name,hash] of Object.entries(stale)){
  if(!text.includes(hash))throw Error('Guard stale '+name);
  text=text.replaceAll(hash,live[name]);
 }
 text=text.replaceAll('20261209-news-restore-126','20261209-news-restore-126-v2')
  .replaceAll('hg-news-restore-126','hg-news-restore-126-v2')
  .replaceAll('/releases/.news-restore-126.','/releases/.news-restore-126-v2.')
  .replaceAll('release-news-126.sh','release-news-126-v2.sh')
  .replaceAll('rehearse-news-126.sh','rehearse-news-126-v2.sh')
  .replaceAll('NEWS_RESTORE_126','NEWS_RESTORE_126_V2');
 writeFileSync(resolve(out,to),text);unlinkSync(resolve(out,from));
 paths.splice(paths.indexOf(from),1,to);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('NEWS_RESTORE_126_V2_READY');
