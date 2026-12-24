import {writeFileSync,mkdirSync} from 'node:fs';
const out='.local/home-paper-comparison/media';
mkdirSync(out,{recursive:true});
// Fixed seeds: irregular artwork without changing positions on every page load.
function splash(seed,color){
 let state=seed;
 const random=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296;};
 const points=[];
 for(let i=0;i<32;i++){
  const a=i/32*Math.PI*2,r=9+random()*15;
  points.push(`${(50+Math.cos(a)*r).toFixed(2)},${(43+Math.sin(a)*r*.8).toFixed(2)}`);
 }
 const drops=[];
 for(let i=0;i<20;i++){
  const a=random()*Math.PI*2,r=24+random()*23;
  drops.push(`<ellipse cx="${(50+Math.cos(a)*r).toFixed(2)}" cy="${(43+Math.sin(a)*r*.8).toFixed(2)}" rx="${(0.7+random()*2.2).toFixed(2)}" ry="${(0.6+random()*1.7).toFixed(2)}"/>`);
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 86"><g fill="${color}"><polygon points="${points.join(' ')}"/>${drops.join('')}</g></svg>`;
}
writeFileSync(`${out}/ink-splash.svg`,splash(41,'#211b17'));
writeFileSync(`${out}/blood-splash.svg`,splash(718,'#681b13'));
for(let card=1;card<=4;card++){
 let state=card*13981;
 const random=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296;};
 const spots=[
  [36+random()*30,13,16+random()*5],
  [211+random()*35,10,20+random()*6],
  [10,77+random()*20,14+random()*4],
  [60+random()*45,153,15+random()*4],
  [259+random()*15,148,19+random()*4],
 ];
 const shapes=spots.map(([cx,cy,r],index)=>{
  const color=(index+card)%2?'#800e08':'#181411';
  const points=[];
  for(let i=0;i<18;i++){
   const angle=i/18*Math.PI*2;
   const radius=r*(.45+random()*.8);
   points.push([cx+Math.cos(angle)*radius,cy+Math.sin(angle)*radius*.75]);
  }
  const middle=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
  const first=middle(points.at(-1),points[0]);
  let d=`M${first.join(',')}`;
  for(let i=0;i<points.length;i++){
   const next=middle(points[i],points[(i+1)%points.length]);
   d+=`Q${points[i].join(',')} ${next.join(',')}`;
  }
  d+='Z';
  const drops=[];
  for(let i=0;i<18;i++){
   const angle=random()*Math.PI*2,distance=r*(.8+random()*.8);
   drops.push(`<ellipse cx="${cx+Math.cos(angle)*distance}" cy="${cy+Math.sin(angle)*distance*.65}" rx="${.7+random()*2.4}" ry="${.6+random()*2}"/>`);
  }
  return `<g fill="${color}"><path d="${d}"/>${drops.join('')}</g>`;
 });
 writeFileSync(`${out}/card-splashes-${card}.svg`,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 162" preserveAspectRatio="none">${shapes.join('')}</svg>`);
}
console.log('PAPER_SPLASHES_READY');
