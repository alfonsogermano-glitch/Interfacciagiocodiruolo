import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Light and vision polygons work even when mapPlacement has no stored width/height',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // The map surface size is measured from the DOM so visibility polygons exist
 // before/without an explicit "Adatta mappa" placement.
 assert.match(viewport,/const \[mapElementSize, setMapElementSize\] = useState<\{ width: number; height: number \} \| null>\(null\);/);
 assert.match(viewport,/new ResizeObserver\(measure\)[\s\S]*observer\.observe\(element\)/);
 assert.match(viewport,/const mapBounds = useMemo\(\(\) => \{[\s\S]*?placement\.width && placement\.width > 0[\s\S]*?mapElementSize\?\.width \?\? placementElementRef\.current\?\.offsetWidth[\s\S]*?placement\.height && placement\.height > 0[\s\S]*?mapElementSize\?\.height \?\? placementElementRef\.current\?\.offsetHeight/);
 assert.match(viewport,/const distanceToWorld = \(distance: number\) => \{[\s\S]*?gridSettings\.cellSize > 0 \? gridSettings\.cellSize : DEFAULT_SESSION_GRID\.cellSize[\s\S]*?gridSettings\.distance > 0 \? gridSettings\.distance : DEFAULT_SESSION_GRID\.distance/);
 assert.match(viewport,/const publicLightEffects = useMemo\([^\n]*mapBounds[^\n]*publicLightSources\]\);/);
 assert.match(viewport,/const privateVisionEffects = useMemo\([^\n]*mapBounds[^\n]*privateVisionSources\]\);/);
});

test('Dashed light/vision outlines and fog masks both consume the computed effects',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 assert.match(viewport,/data-session-map-range-overlay[\s\S]*publicLightEffects\.filter\(item => item\.source\.outlineVisible\)[\s\S]*privateVisionEffects\.filter\(item => item\.source\.outlineVisible\)/);
 assert.match(viewport,/session-fog-outline-[\s\S]*privateVisionPolygons[\s\S]*publicLightPolygons/);
 assert.match(viewport,/showAsPlayer && <g clipPath=\{`url\(#session-fog-shape-[\s\S]*?privateVisionPolygons[\s\S]*?showAsPlayer && <g clipPath=\{`url\(#session-fog-shape-[\s\S]*?publicLightEffects/);
 assert.match(viewport,/const lightPolygons = publicLightEffects[\s\S]*?const visionPolygons = privateVisionPolygons[\s\S]*?fog\.persistence === 'volatile'[\s\S]*?updates\[fog\.id\] = \{ exploredAreas, lightExploredAreas \}[\s\S]*?onFogExplorationChange\(pending\)/);
});
