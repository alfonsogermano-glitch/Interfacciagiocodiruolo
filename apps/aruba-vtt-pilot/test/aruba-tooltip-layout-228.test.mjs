import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('ArubaTooltip renders no DOM wrapper around triggers (matches Radix Tooltip.Root)',()=>{
 const tooltip=read('../src/ArubaTooltip.tsx');
 assert.doesNotMatch(tooltip,/aruba-tooltip-root/);
 assert.doesNotMatch(tooltip,/<span ref=\{rootRef\}/);
 assert.match(tooltip,/return <Context\.Provider value=\{\{visible,show,hide,triggerRef\}\}>\{children\}<\/Context\.Provider>/);
 assert.match(tooltip,/cloneElement\(child,\{/);
 assert.match(tooltip,/context\?\.show\(event\.currentTarget\)/);
 assert.match(tooltip,/context\.triggerRef\.current\?\.getBoundingClientRect\(\)/);
 assert.doesNotMatch(read('../src/legacy-wizard.css'),/\.aruba-tooltip-root/);
});

test('Absolute map triggers (tokens/POIs) stay direct children of their map layer',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 const tokensStart=viewport.indexOf('data-session-map-tokens');
 const tokenSection=viewport.slice(tokensStart,tokensStart+6500);
 assert.match(tokenSection,/<Tooltip>\s*<TooltipTrigger asChild>\s*<button[\s\S]*?style=\{\{[\s\S]*?transform: `translate3d\(\$\{position\.x\}px, \$\{position\.y\}px, 0\)`/);
 const poisStart=viewport.indexOf('data-session-map-pois');
 const poiSection=viewport.slice(poisStart,poisStart+3500);
 assert.match(poiSection,/<Tooltip key=\{poi\.id\}[\s\S]*?<TooltipTrigger asChild>\s*<button[\s\S]*?transform: `translate3d\(\$\{position\.x - size \/ 2\}px, \$\{position\.y - size \/ 2\}px, 0\)`/);
});
