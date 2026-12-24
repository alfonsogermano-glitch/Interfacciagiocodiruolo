export function choosePaperDecorations(count,random=Math.random){
 if(!Number.isInteger(count)||count<1)return [];
  const bloodFiles=['blood-monster-01.png','blood-monster-02.png','blood-monster-03.png'];
 const inkFiles=['ink-01.png','ink-02.png'];
 const pick=list=>list[Math.min(list.length-1,Math.floor(random()*list.length))];
 const shuffled=list=>{
  const copy=[...list];
  for(let i=copy.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1));
   [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
 };
 // At most one special object per card, with one of each on the home page.
  const slots=shuffled(Array.from({length:count},(_,i)=>i));
  const bloodOrder=shuffled(bloodFiles);
 const assignment=new Map();
 shuffled(['coffee','paperclip','fingerprint','polaroid']).forEach((special,i)=>{
  if(i<slots.length)assignment.set(slots[i],special);
 });
  return Array.from({length:count},(_,card)=>{
   // Assign each decoration its own quadrant before varying the position.
   // This also keeps an object special away from the three stains.
   const zones=shuffled([
    {x:26,y:25},{x:74,y:25},{x:26,y:75},{x:74,y:75},
   ]);
   const special=assignment.get(card);
   const point=zone=>({x:zone.x+(random()-.5)*12,y:zone.y+(random()-.5)*12});
   const specialZone=special==='polaroid'
    ?zones.splice(zones.findIndex(zone=>zone.x===26&&zone.y===75),1)[0]
    :special?zones.pop():null;
   const specialPoint=special==='polaroid'
    ?{x:19+random()*3,y:69+random()*2}
    :specialZone?point(specialZone):null;
   // Keep the 2 ink + 1 blood scheme and random designs.
   const marks=Array.from({length:3},(_,i)=>{
    const ink=i<2;
    const position=point(zones.pop());
    return {
      file:ink?pick(inkFiles):bloodOrder[card%bloodOrder.length],...position,
      width:ink?55+random()*30:70+random()*15,
      rotation:random()*300-150,opacity:ink?.74:.4,
    };
   });
   // Exactly one special object for this card, if it was assigned one.
   const keepsakes=[];
   if(special==='paperclip')keepsakes.push({
    file:'paperclip.png',...specialPoint,
    width:78+random()*22,rotation:random()*40-20,opacity:.92,
   });
  if(special==='fingerprint')keepsakes.push({
   file:'fingerprint.png',...specialPoint,
   width:29+random()*8,rotation:random()*360,opacity:.52,
  });
  if(special==='polaroid')keepsakes.push({
   file:'polaroid',photo:pick(['vintage-interior.jpg','vintage-abandoned-house.jpg','vintage-phantom.jpg']),
   ...specialPoint,width:58+random()*4,rotation:random()*12-6,opacity:1,
  });
   return {marks,coffee:special==='coffee'?{
    file:'coffee-ring.png',...specialPoint,
    width:106+random()*24,rotation:random()*360,opacity:.32,
   }:null,keepsakes};
 });
}
export function decoratePaperCards({cards,random=Math.random,assetBase='/vtt/assets/hg-paper139-'}){
 const choices=choosePaperDecorations(cards.length,random);
 const kindClass=file=>file==='coffee-ring.png'?'paper-stamp paper-coffee':
  file==='paperclip.png'?'paper-keepsake paper-clip':
  file==='fingerprint.png'?'paper-keepsake paper-print':'paper-stamp';
 cards.forEach((card,i)=>{
  card.querySelector('.paper-marks')?.remove();
  const layer=card.ownerDocument.createElement('span');
  layer.className='paper-marks';layer.setAttribute('aria-hidden','true');
  const choice=choices[i];
 for(const mark of [...choice.marks,...(choice.coffee?[choice.coffee]:[]),...choice.keepsakes]){
   if(mark.file==='polaroid'){
    const frame=card.ownerDocument.createElement('span');
    frame.className='paper-keepsake paper-polaroid';
    const photo=card.ownerDocument.createElement('img');
    photo.src=assetBase+mark.photo;photo.alt='';photo.draggable=false;
    frame.append(photo);
    Object.assign(frame.style,{left:mark.x+'%',top:mark.y+'%',width:mark.width+'px',
     transform:`translate(-50%,-50%) rotate(${mark.rotation}deg)`});
    layer.append(frame);
    continue;
   }
   const image=card.ownerDocument.createElement('img');
   image.className=kindClass(mark.file);
   image.src=assetBase+mark.file;image.alt='';image.draggable=false;
   Object.assign(image.style,{left:mark.x+'%',top:mark.y+'%',width:mark.width+'px',
    opacity:String(mark.opacity),transform:`translate(-50%,-50%) rotate(${mark.rotation}deg)`});
   layer.append(image);
  }
  card.prepend(layer);
 });
 return choices;
}
