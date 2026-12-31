import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Holding the middle mouse button pans the view and follows the pointer',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // Capture handler starts a view pan for the middle/extranumerary button
 // (button 1, side buttons > 2 or the 4/8/16 buttons bitmask).
 assert.match(viewport,/const isMiddleMouseEvent = \(event: \{ button: number; buttons\?: number \}\) =>\s*event\.button === 1 \|\| event\.button > 2 \|\| \(\(\(event\.buttons \?\? 0\) & \(4 \| 8 \| 16\)\) !== 0\);/);
 assert.match(viewport,/if \(event\.button === 1 \|\| event\.button > 2 \|\| \(\(\(event\.buttons \?\? 0\) & \(4 \| 8 \| 16\)\) !== 0\)\) \{\s*beginPan\(event\);\s*event\.stopPropagation\(\);\s*return;\s*\}/);
 assert.match(viewport,/if \(viewPan\) \{\s*startMiddlePanAt\(event\.clientX, event\.clientY, event\.pointerId, event\.currentTarget\);\s*return;\s*\}/);
 // Native window listeners keep tracking movement and release even outside the map/without capture.
 assert.match(viewport,/const attachMiddlePanWindowListeners = \(pointerId: number \| null\) => \{[\s\S]*?window\.addEventListener\('pointermove', handlePointerMove, true\)[\s\S]*?window\.addEventListener\('pointerup', handlePointerEnd, true\)[\s\S]*?window\.addEventListener\('mousemove', handleMouseMove, true\)[\s\S]*?window\.addEventListener\('mouseup', handleMouseUp, true\)[\s\S]*?window\.addEventListener\('blur', handleBlur\)/);
 // Mousemove during the drag always queues the pan; a missing buttons bit cannot stop it.
 assert.match(viewport,/const handleMouseMove = \(moveEvent: MouseEvent\) => \{[\s\S]*?if \(!middlePanMatches\(pan, pointerId\)\) return;[\s\S]*?queuePanPoint\(pan, moveEvent\.clientX, moveEvent\.clientY\);/);
 // Middle-button pan must not change the active map tool or close the TopBar panels.
 assert.match(viewport, /const beginNativeMiddlePan = \(event: PointerEvent \| MouseEvent, pointerId: number \| null\) => \{[\s\S]*?event\.preventDefault\(\);[\s\S]*?event\.stopPropagation\(\);[\s\S]*?startMiddlePanRef\.current\(event\.clientX, event\.clientY, pointerId/);
 assert.doesNotMatch(viewport, /setActiveSessionMapTool\('move'\)/);
 // Native window capture listeners start the middle pan before any React/child handler
 // and suppress autoscroll for the actual mouse/pointer event stream.
 assert.match(viewport,/window\.addEventListener\('pointerdown', onPointerDown, true\);[\s\S]*?window\.addEventListener\('mousedown', onMouseDown, true\);/);
 assert.match(viewport,/const beginNativeMiddlePan = \(event: PointerEvent \| MouseEvent, pointerId: number \| null\) => \{[\s\S]*?event\.preventDefault\(\);[\s\S]*?event\.stopPropagation\(\);[\s\S]*?startMiddlePanRef\.current\(event\.clientX, event\.clientY, pointerId/);
 // Driver/tool del mouse che riporta solo un pulsante extra o il bitmask durante il movimento.
 assert.match(viewport,/const onPointerMoveRescue = \(event: PointerEvent\) => \{[\s\S]*?if \(!insideViewport\(event\.target\) \|\| panRef\.current \|\| !extraButtons\(event\.buttons\)\) return;[\s\S]*?startMiddlePanRef\.current\(event\.clientX, event\.clientY, event\.pointerId, viewportRef\.current\);/);
 assert.match(viewport,/const onMouseMoveRescue = \(event: MouseEvent\) => \{[\s\S]*?if \(!insideViewport\(event\.target\) \|\| panRef\.current \|\| !extraButtons\(event\.buttons\)\) return;[\s\S]*?startMiddlePanRef\.current\(event\.clientX, event\.clientY, null, null\);/);
 assert.match(viewport,/window\.addEventListener\('pointermove', onPointerMoveRescue, true\);[\s\S]*?window\.addEventListener\('mousemove', onMouseMoveRescue, true\);/);
 // Browser autoscroll is suppressed on the compatibility mousedown too, with a mouse-event fallback pan.
 assert.match(viewport,/onMouseDownCapture=\{\(event\) => \{[\s\S]*?if \(event\.button === 1 \|\| event\.button > 2 \|\| \(\(\(event\.buttons \?\? 0\) & \(4 \| 8 \| 16\)\) !== 0\)\) \{[\s\S]*?event\.preventDefault\(\);[\s\S]*?event\.stopPropagation\(\);[\s\S]*?if \(!panRef\.current\) \{[\s\S]*?startMiddlePanAt\(event\.clientX, event\.clientY, null, null\);[\s\S]*?\}[\s\S]*?\}[\s\S]*?\}\}/);
 // Losing pointer capture must not kill an active middle-button pan; window listeners finish it.
 assert.match(viewport,/onLostPointerCapture=\{\(event\) => \{[\s\S]*?if \(middlePanCleanupRef\.current\) return;[\s\S]*?if \(panRef\.current && panRef\.current\.pointerId !== event\.pointerId\) return;/);
 assert.match(viewport,/const queuePanPoint = \(pan: PanGesture, clientX: number, clientY: number\) => \{[\s\S]*?window\.requestAnimationFrame\(\(\) => \{[\s\S]*?applyPanPoint\(currentPan, point\.clientX, point\.clientY\)/);
 assert.match(viewport,/const finishPanAt = \(pan: PanGesture, clientX: number, clientY: number, captureElement\?: Element \| null\) => \{[\s\S]*?applyPanPoint\(pan, clientX, clientY\);[\s\S]*?panRef\.current = null;[\s\S]*?middlePanCleanupRef\.current\?\.\(\);[\s\S]*?if \(pan\.target === 'map'\) onMapPlacementChange\?\.\(placementRef\.current\);[\s\S]*?setPanning\(false\);/);
});
