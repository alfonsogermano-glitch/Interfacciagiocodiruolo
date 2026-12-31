import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Holding the middle mouse button pans the view and follows the pointer',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // Capture handler starts a view pan for button 1 and keeps it separate from tool gestures.
 assert.match(viewport,/const viewPan = event\.button === 1;/);
 assert.match(viewport,/if \(event\.button === 1\) \{[\s\S]*?beginPan\(event\);[\s\S]*?event\.stopPropagation\(\);[\s\S]*?return;[\s\S]*?\}/);
 assert.match(viewport,/if \(viewPan\) attachMiddlePanWindowListeners\(event\.pointerId\);/);
 // Native window listeners keep tracking movement and release even outside the map/without capture.
 assert.match(viewport,/const attachMiddlePanWindowListeners = \(pointerId: number\) => \{[\s\S]*?window\.addEventListener\('pointermove', handlePointerMove, true\)[\s\S]*?window\.addEventListener\('pointerup', handlePointerEnd, true\)[\s\S]*?window\.addEventListener\('pointercancel', handlePointerEnd, true\)[\s\S]*?window\.addEventListener\('mousemove', handleMouseMove, true\)[\s\S]*?window\.addEventListener\('mouseup', handleMouseUp, true\)[\s\S]*?window\.addEventListener\('blur', handleBlur\)/);
 // Browser autoscroll is suppressed on the compatibility mousedown as well.
 assert.match(viewport,/onMouseDownCapture=\{\(event\) => \{[\s\S]*?if \(event\.button === 1\) \{[\s\S]*?event\.preventDefault\(\);[\s\S]*?event\.stopPropagation\(\);[\s\S]*?\}[\s\S]*?\}\}/);
 // Losing pointer capture must not kill an active middle-button pan; window listeners finish it.
 assert.match(viewport,/onLostPointerCapture=\{\(event\) => \{[\s\S]*?if \(middlePanCleanupRef\.current\) return;[\s\S]*?if \(panRef\.current && panRef\.current\.pointerId !== event\.pointerId\) return;/);
 assert.match(viewport,/const queuePanPoint = \(pan: PanGesture, clientX: number, clientY: number\) => \{[\s\S]*?window\.requestAnimationFrame\(\(\) => \{[\s\S]*?applyPanPoint\(currentPan, point\.clientX, point\.clientY\)/);
 assert.match(viewport,/const finishPanAt = \(pan: PanGesture, clientX: number, clientY: number, captureElement\?: Element \| null\) => \{[\s\S]*?applyPanPoint\(pan, clientX, clientY\);[\s\S]*?panRef\.current = null;[\s\S]*?middlePanCleanupRef\.current\?\.\(\);[\s\S]*?if \(pan\.target === 'map'\) onMapPlacementChange\?\.\(placementRef\.current\);[\s\S]*?setPanning\(false\);/);
});
