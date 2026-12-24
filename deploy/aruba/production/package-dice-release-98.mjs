import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
const out=resolve('.local/hg-dice-release-98');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-dice-rehearsal-98',out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(line=>line.slice(66));
const write=(path,data)=>{
 mkdirSync(dirname(resolve(out,path)),{recursive:true});writeFileSync(resolve(out,path),data);
 if(!paths.includes(path))paths.push(path);
};
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
write('vtt/index.html',index);
const build='deploy/aruba/dist/vtt-pilot/assets';
const available=new Set(readdirSync(build));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(match=>match[1]);
const reachable=new Set();
while(pending.length){
 const name=pending.pop();
 if(reachable.has(name)||!available.has(name))continue;
 reachable.add(name);
 const bytes=readFileSync(`${build}/${name}`);
 for(const match of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))
  if(available.has(match[1]))pending.push(match[1]);
 write(`vtt/assets/${name}`,bytes);
}
if(reachable.size<2)throw Error('Asset closure empty');
let script=readFileSync('.local/hg-chat-release-91/release-chat-91.sh','utf8');
const replace=(before,after)=>{
 if(!script.includes(before))throw Error('Release contract changed: '+before);
 script=script.replace(before,()=>after);
};
replace('== hollowgate-api:claimed-87','== hollowgate-api:chat-realtime-91');
replace('OLD=3e2abd987990be95c7335b522b3203c3d09542457f9153b1546ff57fbb926136',
 'OLD=cfb6f1d7cf1d04a36916cb8e7ae0212c7634753d6d23b600fcd3c596991df2d8');
replace('NEW=4ca9ccd5bee6a6e0178e25e32a5ed1375dd310488ec9d052d7988ac094d5428a',
 `NEW=${sha(index)}`);
replace('IMAGE=hollowgate-api:chat-realtime-91','IMAGE=hollowgate-api:dice-sync-98');
replace('BASELINE=hollowgate-api:chat-realtime-91-baseline','BASELINE=hollowgate-api:dice-sync-98-baseline');
replace('BACKUP=/opt/hollowgate/backups/20261207-chat-realtime-91',
 'BACKUP=/opt/hollowgate/backups/20261207-dice-sync-98');
replace("to_regprocedure('hollowgate_vtt.notify_chat_change()')",
 "to_regprocedure('hollowgate_vtt.start_campaign_dice(uuid,uuid,uuid,jsonb)')");
replace('bash "$ROOT/rehearse-chat-91.sh" --rehearse','bash "$ROOT/rehearse-dice-98.sh" --rehearse');
replace('"$ROOT/061_vtt_chat_change_events.sql"','"$ROOT/062_vtt_dice_start_events.sql"');
for(const name of ['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus']){
 const old=sha(readFileSync(`.local/hg-claimed-release-87/api-overlay/src/${name}.mjs`));
 const live=sha(readFileSync(`.local/hg-chat-release-91/api-overlay/src/${name}.mjs`));
 replace(`== ${old}`,`== ${live}`);
}
script=script.replaceAll('CHAT91','DICE98').replaceAll('.chat91','.dice98')
 .replaceAll('additive SQL 061 retained','additive SQL 062 retained')
 .replaceAll('Live two-session acceptance required: public/private chat, reactions, deletes, roll history and reconnect.',
 'Live two-session acceptance required: simultaneous 3D starts, delayed results, hidden-tab resume and reconnect.');
// The bundle is copied once to a root-owned immutable release during preflight.
// Applying from the home copy after this point must fail, not overwrite it.
const anchor='exec 9>/run/lock/hollowgate-functional-ui.lock';
replace(anchor,`CANONICAL=/opt/hollowgate/releases/hg-dice-sync-98
if [[ "$ROOT" != "$CANONICAL" ]];then
 [[ ! -e "$CANONICAL" ]] || die 'immutable release already exists'
 local_stage=$(mktemp -d /opt/hollowgate/releases/.dice-sync-98.XXXXXX)
 cp -a "$ROOT/." "$local_stage/"
 chown -R root:root "$local_stage"
 find "$local_stage" -type d -exec chmod 700 {} +
 find "$local_stage" -type f -exec chmod 600 {} +
 (cd "$local_stage" && sha256sum --quiet --check SHA256SUMS) || die 'immutable copy mismatch'
 mv -T "$local_stage" "$CANONICAL"
 exec bash "$CANONICAL/release-dice-98.sh" "$@"
fi
${anchor}`);
write('release-dice-98.sh',script);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`DICE98_RELEASE_READY index=${sha(index)} assets=${reachable.size} manifest=${sha(readFileSync(resolve(out,'SHA256SUMS')))}`);
