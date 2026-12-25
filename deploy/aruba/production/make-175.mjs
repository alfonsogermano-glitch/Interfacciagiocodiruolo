import {readFileSync,writeFileSync} from 'node:fs';

const rename=s=>s
 .replaceAll('session-parity-174','session-parity-175')
 .replaceAll('SESSION_PARITY_174','SESSION_PARITY_175')
 .replaceAll('hg_session_parity_174','hg_session_parity_175');

let s=readFileSync('deploy/aruba/production/release-session-parity-174.sh','utf8');
const replaceOnce=(from,to)=>{
 if(!s.includes(from))throw Error('Missing block: '+from.slice(0,100));
 s=s.replace(from,to);
};

replaceOnce(
` local flag val
 for flag in AUTH_VTT_SIGNALING_ENABLED AUTH_VTT_GAME_SESSION_ENABLED AUTH_VTT_TURN_ENABLED; do
  [[ $(docker exec "$API" printenv "$flag") == false ]] || die "$flag baseline differs"
 done
 val=$(docker exec "$API" sh -c 'printenv AUTH_VTT_CAMPAIGN_NOTE_REVISIONS_ENABLED || true')
 [[ -z $val || $val == false ]] || die 'Note revision flag baseline differs'
 for flag in AUTH_VTT_CHAPTERS_ENABLED AUTH_VTT_CAMPAIGN_NOTES_ENABLED AUTH_VTT_CAMPAIGN_NOTE_FOLDERS_ENABLED; do`,
` local flag
 for flag in AUTH_VTT_SIGNALING_ENABLED AUTH_VTT_GAME_SESSION_ENABLED AUTH_VTT_TURN_ENABLED; do
  [[ $(docker exec "$API" printenv "$flag") == false ]] || die "$flag baseline differs"
 done
 for flag in AUTH_VTT_CHAPTERS_ENABLED AUTH_VTT_CAMPAIGN_NOTES_ENABLED AUTH_VTT_CAMPAIGN_NOTE_FOLDERS_ENABLED; do`);

replaceOnce(
`candidate_env = dict(env)
candidate_env.update({
    'AUTH_VTT_SIGNALING_ENABLED': 'true',
    'AUTH_VTT_GAME_SESSION_ENABLED': 'true',
    'AUTH_VTT_TURN_ENABLED': 'true',
    'AUTH_VTT_CAMPAIGN_NOTE_REVISIONS_ENABLED': 'true',
    'TURN_URLS': turn_urls,
    'TURN_SHARED_SECRET_FILE': '/run/secrets/turn_shared_secret',
})
emit('rollback.yaml', baseline_tag, env, False)
emit('candidate.yaml', image, candidate_env, True)`,
`candidate_env = dict(env)
candidate_env.update({
    'AUTH_VTT_SIGNALING_ENABLED': 'true',
    'AUTH_VTT_GAME_SESSION_ENABLED': 'true',
    'AUTH_VTT_TURN_ENABLED': 'true',
    'AUTH_VTT_CAMPAIGN_NOTE_REVISIONS_ENABLED': 'true',
    'TURN_URLS': turn_urls,
    'TURN_SHARED_SECRET_FILE': '/run/secrets/turn_shared_secret',
})
rollback_env = dict(env)
rollback_env.update({
    'AUTH_VTT_SIGNALING_ENABLED': 'false',
    'AUTH_VTT_GAME_SESSION_ENABLED': 'false',
    'AUTH_VTT_TURN_ENABLED': 'false',
    'AUTH_VTT_CAMPAIGN_NOTE_REVISIONS_ENABLED': 'false',
})
emit('rollback.yaml', baseline_tag, rollback_env, False)
emit('candidate.yaml', image, candidate_env, True)`);

s=rename(s);
for(const token of ['session-parity-174','SESSION_PARITY_174','hg_session_parity_174'])
 if(s.includes(token))throw Error('release 175 still contains '+token);
writeFileSync('deploy/aruba/production/release-session-parity-175.sh',s);

let p=rename(readFileSync('deploy/aruba/production/package-session-parity-174.mjs','utf8'));
for(const token of ['session-parity-174','SESSION_PARITY_174','hg_session_parity_174'])
 if(p.includes(token))throw Error('package 175 still contains '+token);
writeFileSync('deploy/aruba/production/package-session-parity-175.mjs',p);
console.log('generated 175 scripts');
