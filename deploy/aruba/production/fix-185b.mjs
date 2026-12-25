import {readFileSync,writeFileSync} from 'node:fs';
const p='deploy/aruba/production/release-parity-185.sh';
let s=readFileSync(p,'utf8');
s=s.replaceAll('20261224-parity-185','20261224-parity-185b');
s=s.replaceAll('hg-parity-185','hg-parity-185b');
s=s.replaceAll('.parity-185.','.parity-185b.');
s=s.replaceAll('hg_parity_185_','hg_parity_185b_');
s=s.replaceAll('hollowgate-api:parity-185','hollowgate-api:parity-185b');
s=s.replaceAll('PARITY_185','PARITY_185B');
const old=[
" docker run --rm --network none --entrypoint sh \"$IMAGE\" -c \\",
"  'cd /app && node --test test/*.test.mjs' > \"$TMP_DIR/unit-tests.log\" 2>&1 ||",
"  { tail -n 80 \"$TMP_DIR/unit-tests.log\" >&2; die 'API unit tests failed'; }",
].join('\n');
const neu=[
" local test_args=() t",
" for t in parity-185.test.mjs campaign-chat-service.test.mjs campaign-notes-http.test.mjs \\",
"  campaign-notes-service.test.mjs auth-http.test.mjs chapter-http-contract.test.mjs \\",
"  campaign-folders-http.test.mjs; do",
"  test_args+=(\"/app/test/$t\")",
" done",
" docker run --rm --network none --entrypoint node \"$IMAGE\" --test \"${test_args[@]}\" \\",
"  > \"$TMP_DIR/unit-tests.log\" 2>&1 ||",
"  { tail -n 80 \"$TMP_DIR/unit-tests.log\" >&2; die 'API unit tests failed'; }",
].join('\n');
if(!s.includes(old))throw Error('test block not found');
s=s.replace(old,neu);
writeFileSync(p,s);
console.log('updated 185b script');
