/** Dependency-free, browser-side heuristics for extracting editable map geometry. */

export interface AnalysisPoint {
  /** Coordinates in the map placement's local coordinate system. */
  x: number;
  y: number;
}

export interface NormalizedPoint {
  /** Coordinates in the inclusive 0..1 image/map space. */
  x: number;
  y: number;
}

export interface MapPlacement {
  width: number;
  height: number;
}

export interface AnalysisSegment {
  start: AnalysisPoint;
  end: AnalysisPoint;
  normalizedStart: NormalizedPoint;
  normalizedEnd: NormalizedPoint;
  confidence: number;
  source: 'local' | 'ai';
  kind: 'wall' | 'door' | 'window';
}

export interface AnalysisRegion {
  polygon: AnalysisPoint[];
  normalizedPolygon: NormalizedPoint[];
  classification: 'interior' | 'exterior';
  confidence: number;
  source: 'local' | 'ai';
}

export interface BattleMapAnalysis {
  engine?: 'gemini' | 'semantic-local' | 'heuristic';
  imageSize: { width: number; height: number };
  analysisSize: { width: number; height: number };
  regions: AnalysisRegion[];
  blockers: AnalysisSegment[];
  candidateOpenings: AnalysisSegment[];
}

export interface BattleMapAnalysisOptions {
  maxDimension?: number;
  gridSize?: number;
  maxBlockers?: number;
  maxRegions?: number;
  maxOpenings?: number;
  edgePercentile?: number;
  onProgress?: (progress: number, stage: string) => void;
}

export type RoomFillRaster = {
  width: number;
  height: number;
  labL: Float32Array;
  labA: Float32Array;
  labB: Float32Array;
  edge: Float32Array;
  edgeHigh: number;
};

const roomFillCache = new Map<string, Promise<RoomFillRaster>>();
const ROOM_FILL_MAX_DIMENSION = 1024;
const ROOM_FILL_PALETTE_SIZE = 6;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const key = (x: number, y: number) => `${x},${y}`;
const yieldToBrowser = () => new Promise<void>(resolve => setTimeout(resolve, 0));
const reportProgress = async (options: BattleMapAnalysisOptions, progress: number, stage: string) => {
  options.onProgress?.(progress, stage);
  await new Promise<void>(resolve => setTimeout(resolve, 0));
};

function quantile(values: number[], fraction: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * fraction)))] || 0;
}

function rgbToLab(red: number, green: number, blue: number, targetL: Float32Array, targetA: Float32Array, targetB: Float32Array, index: number) {
  let r = red / 255;
  let g = green / 255;
  let b = blue / 255;
  r = r > 0.04045 ? ((r + 0.055) / 1.055) ** 2.4 : r / 12.92;
  g = g > 0.04045 ? ((g + 0.055) / 1.055) ** 2.4 : g / 12.92;
  b = b > 0.04045 ? ((b + 0.055) / 1.055) ** 2.4 : b / 12.92;
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (value: number) => value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116;
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  targetL[index] = 116 * fy - 16;
  targetA[index] = 500 * (fx - fy);
  targetB[index] = 200 * (fy - fz);
}

function blurChannel(source: Float32Array, width: number, height: number, radius = 1): Float32Array {
  const horizontal = new Float32Array(source.length);
  const result = new Float32Array(source.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let count = 0;
      for (let dx = -radius; dx <= radius; dx++) {
        const xx = x + dx;
        if (xx < 0 || xx >= width) continue;
        sum += source[y * width + xx];
        count++;
      }
      horizontal[y * width + x] = sum / count;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let count = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        sum += horizontal[yy * width + x];
        count++;
      }
      result[y * width + x] = sum / count;
    }
  }
  return result;
}

/** Build color/Lab/edge features used by the assisted room fill. Exported for tests. */
export function createRoomFillRaster(colors: Uint8ClampedArray, width: number, height: number): RoomFillRaster {
  const length = width * height;
  const rawR = new Float32Array(length);
  const rawG = new Float32Array(length);
  const rawB = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    rawR[i] = colors[i * 4];
    rawG[i] = colors[i * 4 + 1];
    rawB[i] = colors[i * 4 + 2];
  }
  // A tiny 3x3 blur removes single-pixel grout/speckle noise without erasing walls.
  const red = blurChannel(rawR, width, height);
  const green = blurChannel(rawG, width, height);
  const blue = blurChannel(rawB, width, height);
  const labL = new Float32Array(length);
  const labA = new Float32Array(length);
  const labB = new Float32Array(length);
  for (let i = 0; i < length; i++) rgbToLab(red[i], green[i], blue[i], labL, labA, labB, i);
  const edge = new Float32Array(length);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const gx = (-labL[i - width - 1] + labL[i - width + 1] - 2 * labL[i - 1] + 2 * labL[i + 1] - labL[i + width - 1] + labL[i + width + 1]) / 4;
      const gy = (-labL[i - width - 1] - 2 * labL[i - width] - labL[i - width + 1] + labL[i + width - 1] + 2 * labL[i + width] + labL[i + width + 1]) / 4;
      const delta = (j: number) => Math.hypot(labL[i] - labL[j], labA[i] - labA[j], labB[i] - labB[j]);
      const colorEdge = Math.max(delta(i - 1), delta(i + 1), delta(i - width), delta(i + width));
      edge[i] = Math.max(Math.hypot(gx, gy), colorEdge * 0.75);
    }
  }
  const edgeHigh = percentile(edge, 0.93);
  return { width, height, labL, labA, labB, edge, edgeHigh };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Unable to load battle map image: ${url}`));
    image.src = url;
  });
}

async function prepareRoomFillImage(imageUrl: string): Promise<RoomFillRaster> {
  const cached = roomFillCache.get(imageUrl);
  if (cached) return cached;
  const pending = loadImage(imageUrl).then(async (image) => {
    const scale = Math.min(1, ROOM_FILL_MAX_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(32, Math.round(image.naturalWidth * scale));
    const height = Math.max(32, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas 2D is unavailable.');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, width, height);
    await yieldToBrowser();
    return createRoomFillRaster(context.getImageData(0, 0, width, height).data, width, height);
  }).catch((error) => { roomFillCache.delete(imageUrl); throw error; });
  roomFillCache.set(imageUrl, pending);
  return pending;
}

/** Warm the image cache when the assisted fill tool is selected. */
export async function preloadRoomFillImage(imageUrl: string): Promise<void> {
  await prepareRoomFillImage(imageUrl);
}

function simplifyPolygon(points: AnalysisPoint[], tolerance: number): AnalysisPoint[] {
  if (points.length <= 4) return points;
  const distance = (point: AnalysisPoint, start: AnalysisPoint, end: AnalysisPoint) => {
    const lengthSquared = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
    if (!lengthSquared) return Math.hypot(point.x - start.x, point.y - start.y);
    const t = clamp(((point.x - start.x) * (end.x - start.x) + (point.y - start.y) * (end.y - start.y)) / lengthSquared, 0, 1);
    return Math.hypot(point.x - (start.x + t * (end.x - start.x)), point.y - (start.y + t * (end.y - start.y)));
  };
  const reduce = (source: AnalysisPoint[]): AnalysisPoint[] => {
    let maximum = 0;
    let split = 0;
    for (let i = 1; i < source.length - 1; i++) {
      const current = distance(source[i], source[0], source[source.length - 1]);
      if (current > maximum) { maximum = current; split = i; }
    }
    if (maximum <= tolerance) return [source[0], source[source.length - 1]];
    return [...reduce(source.slice(0, split + 1)).slice(0, -1), ...reduce(source.slice(split))];
  };
  const anchor = points.reduce((best, point, index) => point.x < points[best].x || point.x === points[best].x && point.y < points[best].y ? index : best, 0);
  const closed = [...points.slice(anchor), ...points.slice(0, anchor), points[anchor]];
  return reduce(closed).slice(0, -1);
}

function makeIntegral(mask: Uint8Array, width: number, height: number) {
  const integral = new Uint32Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += mask[y * width + x];
      integral[(y + 1) * (width + 1) + x + 1] = integral[y * (width + 1) + x + 1] + row;
    }
  }
  return integral;
}

function boxMorph(mask: Uint8Array, width: number, height: number, radius: number, mode: 'dilate' | 'erode'): Uint8Array {
  if (radius <= 0) return mask;
  const integral = makeIntegral(mask, width, height);
  const result = new Uint8Array(mask.length);
  const stride = width + 1;
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const sum = integral[(y1 + 1) * stride + x1 + 1] - integral[y0 * stride + x1 + 1] - integral[(y1 + 1) * stride + x0] + integral[y0 * stride + x0];
      result[y * width + x] = mode === 'dilate'
        ? (sum > 0 ? 1 : 0)
        : (sum === (x1 - x0 + 1) * (y1 - y0 + 1) ? 1 : 0);
    }
  }
  return result;
}

function floodRoomCells(barrier: Uint8Array, width: number, height: number, seedX: number, seedY: number): number[] | null {
  const length = width * height;
  let openedSeed = -1;
  const maxSearch = Math.min(32, Math.max(width, height));
  for (let search = 0; search <= maxSearch && openedSeed < 0; search++) {
    for (let dy = -search; dy <= search && openedSeed < 0; dy++) {
      for (let dx = -search; dx <= search; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== search) continue;
        const x = seedX + dx;
        const y = seedY + dy;
        if (x >= 0 && y >= 0 && x < width && y < height && !barrier[y * width + x]) { openedSeed = y * width + x; break; }
      }
    }
  }
  if (openedSeed < 0) return null;
  const visited = new Uint8Array(length);
  const queue = new Int32Array(length);
  const cells: number[] = [];
  let head = 0;
  let tail = 1;
  let touchesBoundary = false;
  queue[0] = openedSeed;
  visited[openedSeed] = 1;
  while (head < tail) {
    const cell = queue[head++];
    cells.push(cell);
    const x = cell % width;
    const y = Math.floor(cell / width);
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) touchesBoundary = true;
    for (const next of [cell - 1, cell + 1, cell - width, cell + width]) {
      if (next < 0 || next >= length || visited[next] || barrier[next]) continue;
      const nx = next % width;
      if (Math.abs(nx - x) > 1) continue;
      visited[next] = 1;
      queue[tail++] = next;
    }
  }
  if (touchesBoundary) return null;
  const minCells = Math.max(80, Math.round(length * 0.0004));
  if (cells.length < minCells || cells.length > length * 0.68) return null;
  return cells;
}

/** Detect the enclosed room around a pixel in a prepared raster. Exported for tests. */
export function detectRoomPolygonInRaster(raster: RoomFillRaster, seedXInput: number, seedYInput: number): AnalysisPoint[] | null {
  const { width, height, labL, labA, labB, edge, edgeHigh } = raster;
  const length = width * height;
  const seedX = clamp(Math.floor(seedXInput), 0, width - 1);
  const seedY = clamp(Math.floor(seedYInput), 0, height - 1);
  // Local palette: sample a disk around the click, ignoring strong wall edges.
  const sampleRadius = Math.max(10, Math.round(Math.min(width, height) * 0.03));
  const samplesL: number[] = [];
  const samplesA: number[] = [];
  const samplesB: number[] = [];
  const diskEdges: number[] = [];
  const allL: number[] = [];
  const allA: number[] = [];
  const allB: number[] = [];
  for (let dy = -sampleRadius; dy <= sampleRadius; dy += 2) {
    for (let dx = -sampleRadius; dx <= sampleRadius; dx += 2) {
      if (dx * dx + dy * dy > sampleRadius * sampleRadius) continue;
      const x = seedX + dx;
      const y = seedY + dy;
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const i = y * width + x;
      allL.push(labL[i]); allA.push(labA[i]); allB.push(labB[i]);
      diskEdges.push(edge[i]);
      if (edge[i] <= edgeHigh * 0.75) { samplesL.push(labL[i]); samplesA.push(labA[i]); samplesB.push(labB[i]); }
    }
  }
  const sL = samplesL.length >= 12 ? samplesL : allL;
  const sA = samplesL.length >= 12 ? samplesA : allA;
  const sB = samplesL.length >= 12 ? samplesB : allB;
  const paletteSize = Math.min(ROOM_FILL_PALETTE_SIZE, Math.max(1, sL.length));
  // Initialize centers from the dominant quantized color bins.
  const bins = new Map<string, { count: number; l: number; a: number; b: number }>();
  for (let i = 0; i < sL.length; i++) {
    const binKey = `${Math.round(sL[i] / 8)},${Math.round(sA[i] / 8)},${Math.round(sB[i] / 8)}`;
    const bin = bins.get(binKey) ?? { count: 0, l: 0, a: 0, b: 0 };
    bin.count++; bin.l += sL[i]; bin.a += sA[i]; bin.b += sB[i];
    bins.set(binKey, bin);
  }
  const centers: Array<[number, number, number]> = [];
  for (const bin of [...bins.values()].sort((first, second) => second.count - first.count)) {
    const center: [number, number, number] = [bin.l / bin.count, bin.a / bin.count, bin.b / bin.count];
    if (centers.every(existing => Math.hypot(existing[0] - center[0], existing[1] - center[1], existing[2] - center[2]) > 9)) centers.push(center);
    if (centers.length >= paletteSize) break;
  }
  while (centers.length < paletteSize) {
    let bestIndex = 0;
    let bestDistance = -1;
    for (let i = 0; i < sL.length; i++) {
      const nearest = centers.length ? Math.min(...centers.map(center => Math.hypot(center[0] - sL[i], center[1] - sA[i], center[2] - sB[i]))) : 0;
      if (nearest > bestDistance) { bestDistance = nearest; bestIndex = i; }
    }
    centers.push([sL[bestIndex], sA[bestIndex], sB[bestIndex]]);
    if (centers.length >= sL.length) break;
  }
  for (let iteration = 0; iteration < 3; iteration++) {
    const totals = centers.map(() => ({ l: 0, a: 0, b: 0, count: 0 }));
    for (let i = 0; i < sL.length; i++) {
      let nearest = 0;
      let best = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const distance = Math.hypot(centers[c][0] - sL[i], centers[c][1] - sA[i], centers[c][2] - sB[i]);
        if (distance < best) { best = distance; nearest = c; }
      }
      totals[nearest].l += sL[i]; totals[nearest].a += sA[i]; totals[nearest].b += sB[i]; totals[nearest].count++;
    }
    totals.forEach((total, index) => {
      if (total.count > 0) centers[index] = [total.l / total.count, total.a / total.count, total.b / total.count];
    });
  }
  const sampleDistances: number[] = [];
  for (let i = 0; i < sL.length; i++) {
    let best = Infinity;
    for (const center of centers) best = Math.min(best, Math.hypot(center[0] - sL[i], center[1] - sA[i], center[2] - sB[i]));
    sampleDistances.push(best);
  }
  const tolerance = clamp(quantile(sampleDistances, 0.9) * 1.5 + 10, 16, 42);
  const floorEdge = quantile(diskEdges, 0.9);
  const wallEdgeThreshold = Math.max(edgeHigh, floorEdge * 1.5 + 10);
  const barrier = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    let best = Infinity;
    for (const center of centers) {
      const distance = Math.hypot(center[0] - labL[i], center[1] - labA[i], center[2] - labB[i]);
      if (distance < best) best = distance;
    }
    barrier[i] = best > tolerance || edge[i] > wallEdgeThreshold ? 1 : 0;
  }
  // Remove thin floor lines/grout from the barrier (opening radius 1), then
  // seal door-width gaps with increasing closing radii until the room is enclosed.
  const openedBarrier = boxMorph(boxMorph(barrier, width, height, 1, 'erode'), width, height, 1, 'dilate');
  const baseRadius = Math.max(2, Math.round(Math.max(width, height) * 0.006));
  const radii = [...new Set([baseRadius, Math.round(baseRadius * 1.6), Math.round(baseRadius * 2.2)])];
  for (const radius of radii) {
    const closedBarrier = boxMorph(boxMorph(openedBarrier, width, height, radius, 'dilate'), width, height, radius, 'erode');
    const cells = floodRoomCells(closedBarrier, width, height, seedX, seedY);
    if (!cells) continue;
    const traced = tracePolygon(cells, width);
    const simplified = simplifyPolygon(traced, Math.max(1.2, Math.min(width, height) * 0.0022));
    if (simplified.length >= 3) return simplified;
  }
  return null;
}

/** Find the enclosed area containing a clicked map point. Returns null for exterior or implausibly large regions. */
export async function detectRoomAtPoint(imageUrl: string, placement: MapPlacement, point: AnalysisPoint, excludedPolygons: AnalysisPoint[][] = []): Promise<AnalysisPoint[] | null> {
  void excludedPolygons; // Existing fog collisions are trimmed by the viewport after detection.
  const prepared = await prepareRoomFillImage(imageUrl);
  const seedX = clamp(Math.floor(point.x / placement.width * prepared.width), 0, prepared.width - 1);
  const seedY = clamp(Math.floor(point.y / placement.height * prepared.height), 0, prepared.height - 1);
  await yieldToBrowser();
  const polygon = detectRoomPolygonInRaster(prepared, seedX, seedY);
  if (!polygon) return null;
  return polygon.map(vertex => ({
    x: vertex.x / prepared.width * placement.width,
    y: vertex.y / prepared.height * placement.height,
  }));
}
type PixelSegment = { x1: number; y1: number; x2: number; y2: number; score: number };
type Edge = { ax: number; ay: number; bx: number; by: number };

function percentile(values: Float32Array, fraction: number): number {
  const sample: number[] = [];
  const stride = Math.max(1, Math.floor(values.length / 16384));
  for (let i = 0; i < values.length; i += stride) sample.push(values[i]);
  sample.sort((a, b) => a - b);
  return sample[Math.floor((sample.length - 1) * clamp(fraction, 0.5, 0.99))] || 0;
}

function sobel(gray: Float32Array, width: number, height: number) {
  const horizontal = new Float32Array(width * height);
  const vertical = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const gx = -gray[i - width - 1] + gray[i - width + 1] - 2 * gray[i - 1] + 2 * gray[i + 1]
        - gray[i + width - 1] + gray[i + width + 1];
      const gy = -gray[i - width - 1] - 2 * gray[i - width] - gray[i - width + 1]
        + gray[i + width - 1] + 2 * gray[i + width] + gray[i + width + 1];
      vertical[i] = Math.abs(gx);
      horizontal[i] = Math.abs(gy);
    }
  }
  return { horizontal, vertical };
}

function collectRuns(
  strength: Float32Array,
  width: number,
  height: number,
  threshold: number,
  horizontal: boolean,
): PixelSegment[] {
  const lines: PixelSegment[] = [];
  const major = horizontal ? height : width;
  const minor = horizontal ? width : height;
  // Short high-contrast runs are usually furniture, floor patterns or text.
  const minRun = Math.max(8, Math.round(minor * 0.06));
  const maxGap = Math.max(3, Math.round(minor * 0.018));
  for (let a = 1; a < major - 1; a++) {
    let start = -1;
    let sum = 0;
    let strongPixels = 0;
    let lastStrong = -1;
    for (let b = 1; b <= minor + maxGap; b++) {
      const value = b < minor - 1 ? strength[horizontal ? a * width + b : b * width + a] : 0;
      if (value >= threshold) {
        if (start < 0) start = b;
        sum += value;
        strongPixels += 1;
        lastStrong = b;
      } else if (start >= 0 && b - lastStrong > maxGap) {
        const length = lastStrong - start + 1;
        const density = strongPixels / length;
        if (length >= minRun && density >= 0.32) {
          lines.push(horizontal
            ? { x1: start, y1: a, x2: lastStrong, y2: a, score: (sum / strongPixels) * density }
            : { x1: a, y1: start, x2: a, y2: lastStrong, score: (sum / strongPixels) * density });
        }
        start = -1;
        sum = 0;
        strongPixels = 0;
        lastStrong = -1;
      }
    }
  }
  return lines;
}

function mergeRuns(runs: PixelSegment[], horizontal: boolean, tolerance = 2): PixelSegment[] {
  const sorted = [...runs].sort((a, b) => {
    const ap = horizontal ? a.y1 : a.x1;
    const bp = horizontal ? b.y1 : b.x1;
    return ap - bp || (horizontal ? a.x1 - b.x1 : a.y1 - b.y1);
  });
  const result: PixelSegment[] = [];
  for (const run of sorted) {
    const previous = result[result.length - 1];
    const sameLine = previous && Math.abs((horizontal ? previous.y1 - run.y1 : previous.x1 - run.x1)) <= tolerance;
    const previousEnd = previous && (horizontal ? previous.x2 : previous.y2);
    const runStart = horizontal ? run.x1 : run.y1;
    if (previous && sameLine && runStart <= previousEnd + tolerance) {
      if (horizontal) previous.x2 = Math.max(previous.x2, run.x2);
      else previous.y2 = Math.max(previous.y2, run.y2);
      previous.score = Math.max(previous.score, run.score);
    } else result.push({ ...run });
  }
  return result;
}

function findOpenings(runs: PixelSegment[], horizontal: boolean, maxGap: number): PixelSegment[] {
  const openings: PixelSegment[] = [];
  const sorted = [...runs].sort((a, b) => (horizontal ? a.y1 - b.y1 || a.x1 - b.x1 : a.x1 - b.x1 || a.y1 - b.y1));
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1];
    const b = sorted[i];
    const parallelDistance = Math.abs(horizontal ? a.y1 - b.y1 : a.x1 - b.x1);
    const gapStart = horizontal ? a.x2 : a.y2;
    const gapEnd = horizontal ? b.x1 : b.y1;
    const gap = gapEnd - gapStart;
    if (parallelDistance <= 2 && gap >= 3 && gap <= maxGap) {
      openings.push(horizontal
        ? { x1: gapStart, y1: (a.y1 + b.y1) / 2, x2: gapEnd, y2: (a.y1 + b.y1) / 2, score: Math.min(a.score, b.score) }
        : { x1: (a.x1 + b.x1) / 2, y1: gapStart, x2: (a.x1 + b.x1) / 2, y2: gapEnd, score: Math.min(a.score, b.score) });
    }
  }
  return openings;
}

function crossesWall(a: AnalysisPoint, b: AnalysisPoint, walls: PixelSegment[], sx: number, sy: number): boolean {
  const p1 = { x: a.x * sx, y: a.y * sy };
  const p2 = { x: b.x * sx, y: b.y * sy };
  return walls.some(wall => segmentsIntersect(p1, p2, { x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 }));
}

function tracePolygon(cells: number[], columns: number): AnalysisPoint[] {
  const edges: Edge[] = [];
  const occupied = new Set(cells);
  for (const cell of cells) {
    const x = cell % columns;
    const y = Math.floor(cell / columns);
    if (!occupied.has(cell - columns)) edges.push({ ax: x, ay: y, bx: x + 1, by: y });
    if (!occupied.has(cell + 1) || x === columns - 1) edges.push({ ax: x + 1, ay: y, bx: x + 1, by: y + 1 });
    if (!occupied.has(cell + columns)) edges.push({ ax: x + 1, ay: y + 1, bx: x, by: y + 1 });
    if (!occupied.has(cell - 1) || x === 0) edges.push({ ax: x, ay: y + 1, bx: x, by: y });
  }
  const byStart = new Map<string, Edge[]>();
  for (const edge of edges) {
    const list = byStart.get(key(edge.ax, edge.ay)) || [];
    list.push(edge);
    byStart.set(key(edge.ax, edge.ay), list);
  }
  let current = edges[0];
  const polygon: AnalysisPoint[] = [];
  const used = new Set<Edge>();
  while (current && !used.has(current)) {
    used.add(current);
    polygon.push({ x: current.ax, y: current.ay });
    current = (byStart.get(key(current.bx, current.by)) || []).find(edge => !used.has(edge)) as Edge;
  }
  return polygon.filter((point, i, all) => {
    const previous = all[(i + all.length - 1) % all.length];
    const next = all[(i + 1) % all.length];
    return (point.x - previous.x) * (next.y - point.y) !== (point.y - previous.y) * (next.x - point.x);
  });
}

function makeSegment(segment: PixelSegment, width: number, height: number, placement: MapPlacement, threshold: number, kind: AnalysisSegment['kind']): AnalysisSegment {
  const normalizedStart = { x: segment.x1 / width, y: segment.y1 / height };
  const normalizedEnd = { x: segment.x2 / width, y: segment.y2 / height };
  return {
    start: { x: normalizedStart.x * placement.width, y: normalizedStart.y * placement.height },
    end: { x: normalizedEnd.x * placement.width, y: normalizedEnd.y * placement.height },
    normalizedStart,
    normalizedEnd,
    confidence: clamp(segment.score / Math.max(threshold * 2, 1), 0.25, 1),
    source: 'local',
    kind,
  };
}

/** Analyze an image using canvas APIs. A CORS-enabled URL is required for remote images. */
export async function analyzeBattleMap(imageUrl: string, placement: MapPlacement, options: BattleMapAnalysisOptions = {}): Promise<BattleMapAnalysis> {
  if (!imageUrl || !Number.isFinite(placement.width) || !Number.isFinite(placement.height) || placement.width <= 0 || placement.height <= 0) {
    throw new Error('A valid image URL and positive map placement dimensions are required.');
  }
  await reportProgress(options, 4, 'Caricamento immagine');
  const image = await loadImage(imageUrl);
  await reportProgress(options, 12, 'Preparazione immagine');
  const maxDimension = clamp(Math.round(options.maxDimension ?? 512), 64, 512);
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(2, Math.round(image.naturalWidth * scale));
  const height = Math.max(2, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas 2D is unavailable.');
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  await reportProgress(options, 24, 'Analisi dei contrasti');
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = pixels[i * 4] * 0.299 + pixels[i * 4 + 1] * 0.587 + pixels[i * 4 + 2] * 0.114;
  const gradients = sobel(gray, width, height);
  await reportProgress(options, 42, 'Ricerca dei bordi strutturali');
  const edgePercentile = options.edgePercentile ?? 0.9;
  const hThreshold = Math.max(32, percentile(gradients.horizontal, edgePercentile));
  const vThreshold = Math.max(32, percentile(gradients.vertical, edgePercentile));
  const horizontal = mergeRuns(collectRuns(gradients.horizontal, width, height, hThreshold, true), true);
  const vertical = mergeRuns(collectRuns(gradients.vertical, width, height, vThreshold, false), false);
  await reportProgress(options, 64, 'Ricostruzione dei muri');
  const minimumWallLength = Math.max(width, height) * 0.035;
  const walls = [...horizontal, ...vertical]
    .filter(wall => Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1) >= minimumWallLength)
    .sort((a, b) => b.score - a.score || a.y1 - b.y1 || a.x1 - b.x1);
  const maxBlockers = clamp(Math.round(options.maxBlockers ?? 250), 1, 500);
  const blockers = walls.slice(0, maxBlockers).map(wall => makeSegment(wall, width, height, placement, wall.x1 === wall.x2 ? vThreshold : hThreshold, 'wall'));

  const openingPixels = [
    ...findOpenings(horizontal, true, Math.max(8, width * 0.08)),
    ...findOpenings(vertical, false, Math.max(8, height * 0.08)),
  ].sort((a, b) => b.score - a.score || a.y1 - b.y1 || a.x1 - b.x1);
  const maxOpenings = clamp(Math.round(options.maxOpenings ?? 100), 0, 300);
  const candidateOpenings = openingPixels.slice(0, maxOpenings).map(opening => {
    const length = Math.hypot(opening.x2 - opening.x1, opening.y2 - opening.y1);
    const kind = length <= Math.max(width, height) * 0.035 ? 'door' : 'window';
    return makeSegment(opening, width, height, placement, opening.x1 === opening.x2 ? vThreshold : hThreshold, kind);
  });
  await reportProgress(options, 76, 'Separazione degli ambienti');

  const gridTarget = clamp(Math.round(options.gridSize ?? 48), 12, 96);
  const columns = Math.max(4, Math.round(gridTarget * width / Math.max(width, height)));
  const rows = Math.max(4, Math.round(gridTarget * height / Math.max(width, height)));
  const visited = new Uint8Array(columns * rows);
  const regions: AnalysisRegion[] = [];
  const cellW = width / columns;
  const cellH = height / rows;
  for (let seed = 0; seed < visited.length; seed++) {
    if (visited[seed]) continue;
    const queue = [seed];
    const cells: number[] = [];
    visited[seed] = 1;
    let boundary = false;
    for (let q = 0; q < queue.length; q++) {
      const cell = queue[q];
      cells.push(cell);
      const x = cell % columns;
      const y = Math.floor(cell / columns);
      if (x === 0 || y === 0 || x === columns - 1 || y === rows - 1) boundary = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= columns || ny >= rows) continue;
        const next = ny * columns + nx;
        if (visited[next]) continue;
        const a = { x: (x + 0.5) * cellW, y: (y + 0.5) * cellH };
        const b = { x: (nx + 0.5) * cellW, y: (ny + 0.5) * cellH };
        if (!crossesWall(a, b, walls, 1, 1)) {
          visited[next] = 1;
          queue.push(next);
        }
      }
    }
    if (cells.length < 2) continue;
    const gridPolygon = tracePolygon(cells, columns);
    if (gridPolygon.length < 3) continue;
    const normalizedPolygon = gridPolygon.map(point => ({ x: point.x / columns, y: point.y / rows }));
    regions.push({
      normalizedPolygon,
      polygon: normalizedPolygon.map(point => ({ x: point.x * placement.width, y: point.y * placement.height })),
      classification: boundary ? 'exterior' : 'interior',
      confidence: clamp(0.45 + Math.min(cells.length / 50, 0.3) + (boundary ? 0 : 0.15), 0, 0.9),
      source: 'local',
    });
  }
  regions.sort((a, b) => (a.classification === b.classification ? b.polygon.length - a.polygon.length : a.classification === 'interior' ? -1 : 1));
  await reportProgress(options, 100, 'Analisi completata');
  return {
    engine: 'heuristic',
    imageSize: { width: image.naturalWidth, height: image.naturalHeight },
    analysisSize: { width, height },
    blockers,
    candidateOpenings,
    regions: regions.slice(0, clamp(Math.round(options.maxRegions ?? 100), 1, 300)),
  };
}

export function segmentsIntersect(a: AnalysisPoint, b: AnalysisPoint, c: AnalysisPoint, d: AnalysisPoint, epsilon = 1e-9): boolean {
  const cross = (p: AnalysisPoint, q: AnalysisPoint, r: AnalysisPoint) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const abC = cross(a, b, c);
  const abD = cross(a, b, d);
  const cdA = cross(c, d, a);
  const cdB = cross(c, d, b);
  if (((abC > epsilon && abD < -epsilon) || (abC < -epsilon && abD > epsilon)) && ((cdA > epsilon && cdB < -epsilon) || (cdA < -epsilon && cdB > epsilon))) return true;
  const on = (p: AnalysisPoint, q: AnalysisPoint, r: AnalysisPoint) => Math.abs(cross(p, q, r)) <= epsilon && r.x >= Math.min(p.x, q.x) - epsilon && r.x <= Math.max(p.x, q.x) + epsilon && r.y >= Math.min(p.y, q.y) - epsilon && r.y <= Math.max(p.y, q.y) + epsilon;
  return on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b);
}

export function isLineOfSightBlocked(from: AnalysisPoint, to: AnalysisPoint, blockers: Pick<AnalysisSegment, 'start' | 'end'>[]): boolean {
  return blockers.some(blocker => segmentsIntersect(from, to, blocker.start, blocker.end));
}

export function filterSegmentsNearCircle(origin: AnalysisPoint, radius: number, blockers: Pick<AnalysisSegment, 'start' | 'end'>[]) {
  if (!Number.isFinite(radius)) return blockers;
  return blockers.filter(blocker => {
    const minX = Math.min(blocker.start.x, blocker.end.x);
    const maxX = Math.max(blocker.start.x, blocker.end.x);
    const minY = Math.min(blocker.start.y, blocker.end.y);
    const maxY = Math.max(blocker.start.y, blocker.end.y);
    return maxX >= origin.x - radius && minX <= origin.x + radius && maxY >= origin.y - radius && minY <= origin.y + radius;
  });
}

/** Cast deterministic rays toward blocker endpoints and return the nearest-hit visibility polygon. */
export function computeVisibilityPolygon(origin: AnalysisPoint, blockers: Pick<AnalysisSegment, 'start' | 'end'>[], bounds: { width: number; height: number }, maxPoints = 512, maxDistance = Infinity, direction = 0, fieldOfView = Math.PI * 2): AnalysisPoint[] {
  const boundary = [
    { start: { x: 0, y: 0 }, end: { x: bounds.width, y: 0 } },
    { start: { x: bounds.width, y: 0 }, end: { x: bounds.width, y: bounds.height } },
    { start: { x: bounds.width, y: bounds.height }, end: { x: 0, y: bounds.height } },
    { start: { x: 0, y: bounds.height }, end: { x: 0, y: 0 } },
  ];
  const segments = [...blockers, ...boundary];
  const endpointAngles = segments.flatMap(segment => [segment.start, segment.end]).flatMap(point => {
    const angle = Math.atan2(point.y - origin.y, point.x - origin.x);
    return [angle - 1e-5, angle, angle + 1e-5];
  });
  const cone = fieldOfView < Math.PI * 2 - 1e-6;
  const halfFieldOfView = clamp(fieldOfView / 2, 1e-4, Math.PI);
  const relativeAngle = (angle: number) => Math.atan2(Math.sin(angle - direction), Math.cos(angle - direction));
  const radialAngles = Number.isFinite(maxDistance) ? Array.from({ length: 96 }, (_, index) => cone ? direction - halfFieldOfView + index * fieldOfView / 95 : -Math.PI + index * Math.PI * 2 / 96) : [];
  const coneBoundaryAngles = cone ? [direction - halfFieldOfView, direction + halfFieldOfView] : [];
  const allAngles = [...endpointAngles, ...radialAngles, ...coneBoundaryAngles]
    .filter(angle => !cone || Math.abs(relativeAngle(angle)) <= halfFieldOfView + 1e-5)
    .sort((a, b) => cone ? relativeAngle(a) - relativeAngle(b) : a - b)
    .filter((angle, index, values) => index === 0 || Math.abs(relativeAngle(angle) - relativeAngle(values[index - 1])) > 1e-8);
  const limit = clamp(maxPoints, 3, 2048);
  // Never take the first N sorted angles: that removes one side of the circle
  // and produces a large triangular visibility wedge. Sample the whole range.
  const angles = allAngles.length <= limit ? allAngles : Array.from({ length: limit }, (_, index) => allAngles[Math.floor(index * allAngles.length / limit)]);
  const visiblePoints = angles.map(angle => {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let distance = Infinity;
    for (const segment of segments) {
      const sx = segment.end.x - segment.start.x;
      const sy = segment.end.y - segment.start.y;
      const denominator = dx * sy - dy * sx;
      if (Math.abs(denominator) < 1e-9) continue;
      const ox = segment.start.x - origin.x;
      const oy = segment.start.y - origin.y;
      const rayDistance = (ox * sy - oy * sx) / denominator;
      const alongSegment = (ox * dy - oy * dx) / denominator;
      if (rayDistance >= 0 && alongSegment >= 0 && alongSegment <= 1) distance = Math.min(distance, rayDistance);
    }
    distance = Math.min(distance, maxDistance);
    return { x: origin.x + dx * distance, y: origin.y + dy * distance };
  }).filter(point => Number.isFinite(point.x) && Number.isFinite(point.y));
  return cone ? [origin, ...visiblePoints] : visiblePoints;
}
