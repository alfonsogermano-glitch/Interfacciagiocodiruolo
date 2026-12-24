import {useEffect,useState} from 'react';
import {NewspaperIcon} from '@phosphor-icons/react';

type Block={type:'text';text:string}|{type:'image';url:string};
type Post={id:string;title:string;content:Block[];createdAt:string};
const date=(iso:string)=>{
 try{return new Date(iso).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'});}
 catch{return '';}
};

export function ArubaNewsPage({onClose}:{onClose:()=>void}){
 const [posts,setPosts]=useState<Post[]|null>(null);
 const [error,setError]=useState<string|null>(null);
 const [zoom,setZoom]=useState<string|null>(null);
 useEffect(()=>{
  let alive=true;
  fetch('/vtt/news',{credentials:'same-origin',cache:'no-store'}).then(async response=>{
   if(!response.ok)throw Error(`News non disponibili (HTTP ${response.status})`);
   const data=await response.json();
   if(alive)setPosts(Array.isArray(data.posts)?data.posts:[]);
  }).catch(e=>{if(alive)setError(e instanceof Error?e.message:'Caricamento non riuscito');});
  return()=>{alive=false;};
 },[]);
 return <div className="fixed inset-0 z-[1200] overflow-y-auto bg-[var(--dash-bg)] px-6 py-10 text-[var(--dash-text)]">
  <section className="mx-auto max-w-[680px]">
   <button type="button" onClick={onClose}
    className="border-0 bg-transparent p-0 text-sm font-semibold text-[var(--dash-accent)]">
    ← Torna a Hollow Gate
   </button>
   <h1 className="mt-6 flex items-center gap-2 font-serif text-3xl font-bold">
    <NewspaperIcon className="h-7 w-7 text-[var(--dash-accent)]" aria-hidden="true"/>News e Novità
   </h1>
   {error&&<p role="alert" className="mt-6 text-sm text-[var(--dash-danger-text)]">{error}</p>}
   {!error&&posts===null&&<p role="status" className="mt-6 text-[var(--dash-muted)]">Caricamento…</p>}
   {posts&&posts.length===0&&<p className="py-8 text-center text-[var(--dash-muted)]">Nessuna novità pubblicata ancora.</p>}
   <div className="mt-8 flex flex-col gap-10">
    {posts?.map(post=><article key={post.id} className="border-b border-[var(--dash-border-soft)] pb-8">
     <div className="text-xs text-[var(--dash-accent)]">{date(post.createdAt)}</div>
     <h2 className="mt-1 text-lg font-semibold">{post.title}</h2>
     <div className="mt-3 space-y-3">
      {post.content.map((block,index)=>block.type==='text'
       ?<p key={index} className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--dash-muted)]">{block.text}</p>
       :<img key={index} src={block.url} alt="" onClick={()=>setZoom(block.url)}
        className="w-full cursor-zoom-in rounded-lg" aria-label="Ingrandisci immagine"/>)}
     </div>
    </article>)}
   </div>
  </section>
  {zoom&&<div onClick={()=>setZoom(null)}
   className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/90 p-8 cursor-zoom-out">
   <img src={zoom} alt="" className="max-h-full max-w-full rounded-lg object-contain"/>
  </div>}
 </div>;
}
