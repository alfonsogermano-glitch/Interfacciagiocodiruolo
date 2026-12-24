import test from 'node:test';
import assert from 'node:assert/strict';
import {ADMIN_USER_ORDERS,sortAdminUsers} from '../src/admin-users-sort.mjs';
const users=[
 {id:'a',displayName:'Zeno',registeredAt:'2026-01-02T00:00:00Z'},
 {id:'b',displayName:'àlvaro',registeredAt:'2026-03-01T00:00:00Z'},
 {id:'c',displayName:'Bruno',registeredAt:'2026-02-01T00:00:00Z'},
];
test('admin user list sorts by name A-Z, Z-A and registration date',()=>{
 assert.deepEqual(ADMIN_USER_ORDERS.map(([id])=>id),['name-asc','name-desc','registered-asc','registered-desc']);
 assert.deepEqual(sortAdminUsers(users,'name-asc').map(u=>u.displayName),['àlvaro','Bruno','Zeno']);
 assert.deepEqual(sortAdminUsers(users,'name-desc').map(u=>u.displayName),['Zeno','Bruno','àlvaro']);
 assert.deepEqual(sortAdminUsers(users,'registered-asc').map(u=>u.displayName),['Zeno','Bruno','àlvaro']);
 assert.deepEqual(sortAdminUsers(users,'registered-desc').map(u=>u.displayName),['àlvaro','Bruno','Zeno']);
});
test('sorting never mutates the fetched list and falls back to A-Z',()=>{
 const snapshot=structuredClone(users);
 assert.deepEqual(sortAdminUsers(users,'unknown').map(u=>u.id),['b','c','a']);
 assert.deepEqual(users,snapshot);
 assert.deepEqual(sortAdminUsers([
  {...users[0],id:'z',displayName:'Same'},
  {...users[0],id:'y',displayName:'same'},
 ],'name-asc').map(u=>u.id),['y','z']);
});
