import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Light and vision dashed outlines use a dark halo for contrast on any background',()=>{
 const viewport=read('../../../src/app/components/session/MapViewport.tsx');
 // Each light/vision effect is drawn twice with the same dash pattern: first a wider
 // dark halo, then the colored dashed outline on top (same technique as map texts).
 assert.match(viewport,/publicLightEffects\.filter\(item => item\.source\.outlineVisible\)\.map[\s\S]*?stroke="#0f172a" strokeWidth=\{3\.4\} strokeDasharray=\{dash\} strokeLinecap="round"[\s\S]*?stroke="#fbbf24" strokeWidth=\{1\.2\} strokeDasharray=\{dash\}/);
 assert.match(viewport,/privateVisionEffects\.filter\(item => item\.source\.outlineVisible\)\.map[\s\S]*?stroke="#0f172a" strokeWidth=\{3\.4\} strokeDasharray=\{dash\} strokeLinecap="round"[\s\S]*?stroke="#38bdf8" strokeWidth=\{1\.2\} strokeDasharray=\{dash\}/);
 // Both polygon (cone) and circle shapes get the halo.
 assert.match(viewport,/const polygonPoints = points\.map\(point => `\$\{view\.x \+ point\.x \* view\.scale\},\$\{view\.y \+ point\.y \* view\.scale\}`\)\.join\(' '\);[\s\S]*?<polygon points=\{polygonPoints\} fill="none" stroke="#0f172a"/);
 assert.match(viewport,/const r = distanceToWorld\(source\.radius\) \* view\.scale;[\s\S]*?<circle cx=\{cx\} cy=\{cy\} r=\{r\} fill="none" stroke="#0f172a"/);
 // Dashes scale with zoom, but at close zoom the dash and especially the gap are
 // capped so the outline stays dense instead of becoming too sparse.
 assert.match(viewport,/const dash = `\$\{Math\.min\(8, 4 \* view\.scale\)\} \$\{Math\.min\(4, 4 \* view\.scale\)\}`;/);
 assert.doesNotMatch(viewport,/const dash = `\$\{4 \* view\.scale\} \$\{4 \* view\.scale\}`;/);
});
