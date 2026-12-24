import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-realtime-proxy-rehearsal-85-v2');
const source=resolve('.local/hg-realtime-auth-rehearsal-85');
if(existsSync(out))throw Error('Immutable proxy rehearsal exists');
cpSync(source,out,{recursive:true});
writeFileSync(resolve(out,'clone-http.mjs'),readFileSync('deploy/aruba/qa/realtime85-clone-http.mjs'));
let script=readFileSync(resolve(out,'rehearse-realtime-auth-85.sh'),'utf8');
const replace=(before,after)=>{
 if(!script.includes(before))throw Error('Rehearsal contract changed: '+before);
 script=script.replace(before,()=>after);
};
replace('qa_created=0','qa_created=0\nproxy_created=0\nPROXY=hg_realtime85_proxy_$$');
replace(' if ((qa_created));then',' if ((proxy_created));then docker rm -f "$PROXY" >/dev/null || true;fi\n if ((qa_created));then');
replace('-e API_BIND_HOST=127.0.0.1','-e API_BIND_HOST=0.0.0.0');
const marker='docker exec -i "$QA" node --input-type=module < "$ROOT/clone-http.mjs"';
replace(marker,`CADDY_IMAGE=$(docker inspect -f '{{.Image}}' hollowgate-staging-edge-caddy-1)
cat > "$EVIDENCE/qa.Caddyfile" <<CADDY
:8080 {
 encode zstd gzip
 reverse_proxy $QA:3000
}
CADDY
docker run -d --name "$PROXY" --network hollowgate-db \\
 --mount "type=bind,src=$EVIDENCE/qa.Caddyfile,dst=/etc/caddy/Caddyfile,readonly" \\
 "$CADDY_IMAGE" > "$EVIDENCE/proxy-container-id"
proxy_created=1
docker exec "$PROXY" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile \\
 > "$EVIDENCE/proxy-validation.log" 2>&1
docker exec -i -e QA_STREAM_ROOT="http://$PROXY:8080" "$QA" node --input-type=module < "$ROOT/clone-http.mjs"`);
writeFileSync(resolve(out,'rehearse-realtime-proxy-85.sh'),script);
if(!script.includes('PROXY=hg_realtime85_proxy_$$'))throw Error('PID expansion contract changed');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(line=>line.slice(66));
paths.push('rehearse-realtime-proxy-85.sh');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log('REALTIME85_PROXY_REHEARSAL_READY');
