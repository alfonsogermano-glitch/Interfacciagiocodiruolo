import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('legacy Aruba base CSS no longer dims every disabled button',()=>{
 const css=read('../src/styles.css');
 assert.doesNotMatch(css,/button:disabled\{cursor:not-allowed;opacity:\.45\}/);
 assert.match(css,/button:disabled\{cursor:not-allowed\}/);
});

test('StarRating uses Phosphor weight semantics for filled and empty stars',()=>{
 const view=read('../../../src/app/components/session/shared/EntityDetailView.tsx');
 const star=view.slice(view.indexOf('function StarRating'),view.indexOf('interface EntityDetailViewProps'));
 assert.match(star,/weight=\{filled \? 'fill' : 'regular'\}/);
 assert.match(star,/color=\{filled \? '#eab308' : 'var\(--dash-border-soft\)'\}/);
 assert.doesNotMatch(star,/fill=\{filled/);
 assert.doesNotMatch(star,/strokeWidth=/);
});
