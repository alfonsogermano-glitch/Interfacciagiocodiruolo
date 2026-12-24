import test from 'node:test';
import assert from 'node:assert/strict';
import {probeArubaHostRoom,ARUBA_PLAYER_ROOM_POLL_MS} from '../src/ArubaPlayerRoomProbe.mjs';

const campaign='00000000-0000-4000-8000-000000000001';
class FakeSocket {
 static instances=[];
 constructor(url){this.url=url;this.closed=false;FakeSocket.instances.push(this);}
 close(){if(this.closed)return;this.closed=true;this.onclose?.();}
}
test('player room probe resolves only on a verified player ready frame and closes the probe socket',async()=>{
 FakeSocket.instances=[];
 const pending=probeArubaHostRoom(campaign,{WebSocketCtor:FakeSocket,origin:'https://example.test',timeoutMs:500});
 const socket=FakeSocket.instances.at(-1);
 assert.match(socket.url,/^wss:\/\/example\.test\/vtt\/signaling\?/);
 assert.match(socket.url,/campaignId=/); assert.match(socket.url,/role=player/);
 socket.onmessage({data:JSON.stringify({type:'ready',role:'host',peerId:campaign})});
 socket.onmessage({data:JSON.stringify({type:'ready',role:'player',peerId:'peer-1'})});
 assert.equal(await pending,true);
 assert.equal(socket.closed,true);
});
test('player room probe resolves false when the room is absent and backs off',async()=>{
 FakeSocket.instances=[];
 const pending=probeArubaHostRoom(campaign,{WebSocketCtor:FakeSocket,origin:'https://example.test',timeoutMs:500});
 const socket=FakeSocket.instances.at(-1);
 socket.onclose();
 assert.equal(await pending,false);
 assert.ok(ARUBA_PLAYER_ROOM_POLL_MS>=1000&&ARUBA_PLAYER_ROOM_POLL_MS<=5000);
});
test('player room probe rejects malformed campaign ids without opening a socket',async()=>{
 FakeSocket.instances=[];
 assert.equal(await probeArubaHostRoom('not-a-campaign',{WebSocketCtor:FakeSocket,origin:'https://example.test'}),false);
 assert.equal(FakeSocket.instances.length,0);
});
