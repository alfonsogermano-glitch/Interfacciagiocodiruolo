import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomFillRaster, detectRoomPolygonInRaster } from '../../../src/lib/battleMapAnalysis.ts';
import { readFileSync as readSource } from 'node:fs';
const analysisSource = readSource(new URL('../../../src/lib/battleMapAnalysis.ts', import.meta.url), 'utf8');
const viewportSource = readSource(new URL('../../../src/app/components/session/MapViewport.tsx', import.meta.url), 'utf8');

test('Room fill falls back to rendered map dimensions when placement width/height are missing', () => {
  assert.match(viewportSource, /const roomMapWidth = placement\.width && placement\.width > 0\s*\? placement\.width\s*: mapElementSize\?\.width \?\? placementElementRef\.current\?\.offsetWidth \?\? 0;/);
  assert.match(viewportSource, /detectRoomAtPoint\(backgroundUrl, \{ width: roomMapWidth, height: roomMapHeight \}, probe, excludedPolygons\)/);
  assert.match(analysisSource, /const placementWidth = Number\.isFinite\(placement\.width\) && placement\.width > 0 \? placement\.width : prepared\.width;/);
  assert.match(analysisSource, /const placementHeight = Number\.isFinite\(placement\.height\) && placement\.height > 0 \? placement\.height : prepared\.height;/);
});

function buildSyntheticMap(width, height, doorGap = false) {
  const colors = new Uint8ClampedArray(width * height * 4);
  const inRoom = (x, y) => (x >= 50 && x <= 250 && y >= 50 && y <= 150) || (x >= 50 && x <= 150 && y >= 50 && y <= 250);
  const inDoorGap = (x, y) => doorGap && x >= 244 && x <= 257 && y >= 94 && y <= 99;
  const nearBoundary = (x, y) => {
    for (let dy = -5; dy <= 5; dy += 1) for (let dx = -5; dx <= 5; dx += 1) {
      if (Math.abs(dx) + Math.abs(dy) > 6) continue;
      if (!inRoom(x + dx, y + dy)) return true;
    }
    return false;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const noise = ((x * 73 + y * 151) % 17) - 8;
      let r, g, b;
      if (inRoom(x, y) || inDoorGap(x, y)) {
        const grout = (x % 24 === 0 || y % 24 === 0) ? -10 : 0;
        r = 178 + noise + grout; g = 160 + noise + grout; b = 132 + noise + grout;
        if (!inDoorGap(x, y) && nearBoundary(x, y)) { r = 44; g = 35; b = 28; }
      } else {
        r = 88 + noise; g = 96 + noise; b = 84 + noise;
        if (!inDoorGap(x, y) && nearBoundary(x, y)) { r = 44; g = 35; b = 28; }
      }
      colors[i] = r; colors[i + 1] = g; colors[i + 2] = b; colors[i + 3] = 255;
    }
  }
  return colors;
}

function area(points) {
  return Math.abs(points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0) / 2);
}
function contains(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i]; const b = points[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y || 1e-9) + a.x) inside = !inside;
  }
  return inside;
}

test('Room fill follows an L-shaped room instead of returning a rectangle or leaking outside', () => {
  const width = 320, height = 320;
  const colors = buildSyntheticMap(width, height);
  const raster = createRoomFillRaster(colors, width, height);
  const polygon = detectRoomPolygonInRaster(raster, 100, 100);
  assert.ok(polygon, 'room polygon should be detected');
  // L-shaped floor area is 200x100 + 100x100 = 30000 px² (minus a thin wall border).
  const detectedArea = area(polygon);
  assert.ok(detectedArea > 24000 && detectedArea < 33000, `unexpected room area ${detectedArea}`);
  assert.equal(contains(polygon, 100, 100), true);
  assert.equal(contains(polygon, 220, 100), true);
  assert.equal(contains(polygon, 100, 220), true);
  // The missing quadrant of the bounding rectangle must stay outside the room.
  assert.equal(contains(polygon, 220, 220), false);
  assert.ok(polygon.length <= 24, `expected a simplified room outline, got ${polygon.length} vertices`);
});

test('Room fill seals a narrow doorway gap and still returns the enclosed room', () => {
  const width = 320, height = 320;
  const colors = buildSyntheticMap(width, height, true);
  const raster = createRoomFillRaster(colors, width, height);
  const polygon = detectRoomPolygonInRaster(raster, 100, 100);
  assert.ok(polygon, 'room polygon should still be detected with a doorway gap');
  const detectedArea = area(polygon);
  assert.ok(detectedArea > 23000 && detectedArea < 33000, `unexpected room area ${detectedArea}`);
  assert.equal(contains(polygon, 100, 100), true);
  assert.equal(contains(polygon, 220, 220), false);
});
