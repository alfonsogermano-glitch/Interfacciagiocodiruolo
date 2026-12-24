import test from 'node:test';
import assert from 'node:assert/strict';
import {formatBytes,userOverview} from '../src/user-overview.mjs';
test('server media sizes use binary units with Italian formatting',()=>{
 assert.equal(formatBytes(0),'0 B');
 assert.equal(formatBytes(512),'512 B');
 assert.equal(formatBytes(1536),'1,5 KB');
 assert.equal(formatBytes(1572864),'1,5 MB');
 assert.equal(formatBytes(5*1024**3),'5 GB');
 assert.equal(formatBytes(undefined),'0 B');
});
test('the overview distinguishes active players and GMs from an empty signup',()=>{
 const active={campaigns:2,joinedCampaigns:1,characters:3,npcs:4,monsters:2,storageBytes:1572864};
 assert.deepEqual(userOverview(active),
  ['2 campagne','1 da giocatore','3 PG','4 PNG','2 mostri','Spazio 1,5 MB']);
 assert.deepEqual(userOverview({campaigns:1,joinedCampaigns:0,characters:1,npcs:0,monsters:0,storageBytes:0}),
   ['1 campagna','1 PG','0 PNG','0 mostri','Spazio 0 B']);
});
