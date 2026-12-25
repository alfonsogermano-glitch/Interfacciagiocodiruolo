import {readFileSync,writeFileSync} from 'node:fs';
let s=readFileSync('deploy/aruba/production/release-session-parity-172.sh','utf8');
s=s.replaceAll('session-parity-172','session-parity-173').replaceAll('SESSION_PARITY_172','SESSION_PARITY_173').replaceAll('hg_session_parity_172','hg_session_parity_173');
s=s.replace(' signaling-session-coordinator.test.mjs\n','');
if(s.includes('172'))throw Error('release 172 remains');
if(s.includes('signaling-session-coordinator.test.mjs'))throw Error('removed test remains in release');
writeFileSync('deploy/aruba/production/release-session-parity-173.sh',s);

let p=readFileSync('deploy/aruba/production/package-session-parity-172.mjs','utf8');
p=p.replaceAll('session-parity-172','session-parity-173').replaceAll('SESSION_PARITY_172','SESSION_PARITY_173');
p=p.replace(",'signaling-session-coordinator.test.mjs'",'');
if(p.includes('172'))throw Error('package 172 remains: '+p.match(/.{0,20}172.{0,20}/));
if(p.includes('signaling-session-coordinator.test.mjs'))throw Error('removed test remains in package');
writeFileSync('deploy/aruba/production/package-session-parity-173.mjs',p);
console.log('generated 173');
