// Pure byte parser shared by API validation and browser pre-decode limits.
// No SVG/HTML, animations, filesystem paths or image-library dependency.
export function readNoteRaster(input,mime,{allowMetadata=false}={}){
 const b=input instanceof Uint8Array?input:new Uint8Array(input);
 const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
 const ascii=(p,n)=>String.fromCharCode(...b.subarray(p,p+n));
 const fail=()=>{throw Error('Immagine statica PNG, JPEG o WebP non valida');};
 let width=0,height=0;
 if(mime==='image/png'){
  if(b.length<45||![137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)||ascii(12,4)!=='IHDR'||view.getUint32(8)!==13)fail();
  width=view.getUint32(16);height=view.getUint32(20);
  let pos=8,ended=false,hasPixels=false;
  while(pos+12<=b.length){
   const size=view.getUint32(pos),type=ascii(pos+4,4);
   if(size>b.length-pos-12)fail();
   if(['acTL','fcTL','fdAT'].includes(type)||
    (!allowMetadata&&['eXIf','tEXt','zTXt','iTXt'].includes(type)))fail();
   if(type==='IDAT'&&size>0)hasPixels=true;
   pos+=size+12;
   if(type==='IEND'){if(size!==0)fail();ended=true;break;}
  }
  if(!ended||!hasPixels||pos!==b.length)fail();
 }else if(mime==='image/webp'){
  if(b.length<30||ascii(0,4)!=='RIFF'||ascii(8,4)!=='WEBP'||view.getUint32(4,true)+8!==b.length)fail();
  let pos=12,frames=0;
  while(pos+8<=b.length){
   const type=ascii(pos,4),size=view.getUint32(pos+4,true),p=pos+8;
   if(size>b.length-p)fail();
   if(['ANIM','ANMF'].includes(type)||(!allowMetadata&&['EXIF','XMP '].includes(type)))fail();
   if(type==='VP8X'){
    if(size<10||(b[p]&2))fail();
    width=1+b[p+4]+(b[p+5]<<8)+(b[p+6]<<16);
    height=1+b[p+7]+(b[p+8]<<8)+(b[p+9]<<16);
   }else if(type==='VP8 '){
    if(size<10||b[p+3]!==0x9d||b[p+4]!==1||b[p+5]!==0x2a)fail();
    const w=view.getUint16(p+6,true)&0x3fff,h=view.getUint16(p+8,true)&0x3fff;
    if(width&&(width!==w||height!==h))fail();
    width=w;height=h;frames++;
   }else if(type==='VP8L'){
    if(size<5||b[p]!==0x2f)fail();
    const bits=view.getUint32(p+1,true),w=1+(bits&0x3fff),h=1+((bits>>>14)&0x3fff);
    if(width&&(width!==w||height!==h))fail();
    width=w;height=h;frames++;
   }
   pos=p+size+(size%2);
  }
  if(pos!==b.length||frames!==1)fail();
 }else if(mime==='image/jpeg'){
  if(b.length<12||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)fail();
  let pos=2;
  while(pos+4<=b.length){
   if(b[pos++]!==255)fail();
   while(b[pos]===255)pos++;
   const type=b[pos++];
   if(type===0xda||type===0xd9)break;
   const size=view.getUint16(pos);
   if(size<2||size>b.length-pos)fail();
   if(type===0xe1&&!allowMetadata)fail(); // Optimization removes EXIF/XMP.
   if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(type)){
    if(size<8)fail();height=view.getUint16(pos+3);width=view.getUint16(pos+5);
   }
   pos+=size;
  }
 }else fail();
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)fail();
 return {width,height};
}
