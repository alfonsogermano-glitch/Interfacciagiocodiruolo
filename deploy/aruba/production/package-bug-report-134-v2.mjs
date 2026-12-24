import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-bug-report-134-v2');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-bug-report-134',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const live={index:'8f05708061bf4c87d2001706eda7fd164e3b0de06a04c38d15599400718d2083',
 'auth-http':'20a7fae2ecf1cd6e2ef4b64a0d0bc24ed73cff8e7a7c28912302a76c72705234',
 'campaign-chat-service':'66e301ab1da0ff44be6fb37352eccacad3435d8d7d538484b82213368f6b70bd',
 'campaign-service':'7f332bb9ce58bfa41a5d2778c6ed4d79151386087993eb7b3a1649510d5e04e3',
 'visual-asset-service':'90c32692fad2d0bfec91176a6652391b112d2818cf6d8acd2418c889987c301d',
 'session-repository':'a6847591d9755ab4e65460ade4373fa5f7ad11b0fca3feedc36eadfb25129c9f',
 'campaign-roster-service':'43ecf1cc32ad52dc84587b926a97a6b12152595962e4664bb0459a48efa1d925',
 'character-claim-service':'f0dc7d58e944a774d1c7f6b40038b8881ca412d13cd54b55a4647e0819aa6576'};
const from='rehearse-bug-report-134.sh',to='rehearse-bug-report-134-v2.sh';
let text=readFileSync(resolve(out,from),'utf8');
for(const [name,hash] of Object.entries(live)){
 const re=new RegExp(`(sha256sum /app/src/${name.replaceAll('-','\\-')}\\.mjs \\| cut -d' ' -f1\\) == )[0-9a-f]{64}`);
 if(re.test(text))text=text.replace(re,(_,prefix)=>prefix+hash);
}
text=text.replaceAll('20261209-bug-report-134','20261209-bug-report-134-v2').replaceAll('BUG_REPORT_134','BUG_REPORT_134_V2');
writeFileSync(resolve(out,to),text);unlinkSync(resolve(out,from));
paths.splice(paths.indexOf(from),1,to);
const rf='release-bug-report-134.sh',rt='release-bug-report-134-v2.sh';
let release=readFileSync(resolve(out,rf),'utf8')
 .replaceAll('20261209-bug-report-134','20261209-bug-report-134-v2')
 .replaceAll('hg-bug-report-134','hg-bug-report-134-v2')
 .replaceAll('/releases/.bug-report-134.','/releases/.bug-report-134-v2.')
 .replaceAll('release-bug-report-134.sh','release-bug-report-134-v2.sh')
 .replaceAll('rehearse-bug-report-134.sh','rehearse-bug-report-134-v2.sh')
 .replaceAll('BUG_REPORT_134','BUG_REPORT_134_V2');
writeFileSync(resolve(out,rt),release);unlinkSync(resolve(out,rf));
paths.splice(paths.indexOf(rf),1,rt);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('BUG_REPORT_134_V2_READY');
