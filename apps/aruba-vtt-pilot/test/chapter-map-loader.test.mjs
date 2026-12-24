import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../../../src/app/components/session/useCachedMapAsset.ts',import.meta.url),'utf8');
test('private chapter maps use cookie authentication without persistent cache or insecure fallback',()=>{
 assert.match(source,/const privateMap = \/\^\\\/vtt\\\/campaigns/);
 assert.match(source,/const cache = !privateMap && 'caches' in window/);
 assert.match(source,/credentials: privateMap \? 'same-origin' : 'omit'/);
 assert.match(source,/cache: privateMap \? 'no-store' : 'default'/);
 assert.match(source,/if \(privateMap\) throw error/);
 assert.ok(source.indexOf('const privateMap =')<source.indexOf('try {'),
  'privateMap must remain in scope for the fetch failure handler');
});
