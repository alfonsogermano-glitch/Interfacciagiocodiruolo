import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
test('home hero shows the account portrait, otherwise the first name initial',()=>{
 assert.match(main,/\{user\.avatarUrl\?<img src=\{user\.avatarUrl\}[^>]*className="h-full w-full rounded-\[15px\] object-cover"\/>:/);
 assert.match(main,/<span className="home-hero-initial">\{\(user\.displayName\.trim\(\)\.split\(\/\\s\+\/\)\[0\]\|\|'\?'\)\.charAt\(0\)\.toUpperCase\(\)\}<\/span>/);
 assert.doesNotMatch(main,/<span className="home-hero-icon"[^>]*><GhostIcon/);
 assert.match(css,/\.home-hero-initial\{/);
});
