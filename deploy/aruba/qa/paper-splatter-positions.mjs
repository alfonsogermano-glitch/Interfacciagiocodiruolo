import {writeFileSync} from 'node:fs';
const cards=[];
for(let card=1;card<=4;card++){
 let state=card*13981;
 const random=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296;};
 const positions=[
  [36+random()*30,13,16+random()*5],
  [211+random()*35,10,20+random()*6],
  [10,77+random()*20,14+random()*4],
  [60+random()*45,153,15+random()*4],
  [259+random()*15,148,19+random()*4],
 ];
 cards.push({card,spots:positions.map(([x,y,radius],i)=>({
  x,y,radius,stamp:((i+card)%2?4:0)+(i+card*2)%4,angle:((i*37+card*23)%100)-50,
 }))});
}
writeFileSync('.local/home-paper-comparison/media/splatter-positions.json',JSON.stringify(cards));
console.log('PAPER_SPLATTER_POSITIONS_PRESERVED');
