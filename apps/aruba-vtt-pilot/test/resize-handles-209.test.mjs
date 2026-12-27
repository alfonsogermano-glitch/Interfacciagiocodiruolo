import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Schede panel/sidebar resize handles show a 1px accent line on hover like the original site',()=>{
 const css=read('../src/styles.css');
 assert.match(css,/\.aruba-session-panel-resize::after,\.aruba-session-sidebar-resize::after\{content:'';position:absolute;top:0;bottom:0;left:50%;width:1px;transform:translateX\(-50%\);pointer-events:none;transition:background-color \.15s\}/);
 assert.match(css,/\.aruba-session-panel-resize:hover,\.aruba-session-panel-resize:focus-visible,\.aruba-session-sidebar-resize:hover,\.aruba-session-sidebar-resize:focus-visible\{background:transparent;outline:none\}/);
 assert.match(css,/\.aruba-session-panel-resize:hover::after,\.aruba-session-panel-resize:focus-visible::after,\.aruba-session-sidebar-resize:hover::after,\.aruba-session-sidebar-resize:focus-visible::after\{background:var\(--dash-accent\)\}/);
});
