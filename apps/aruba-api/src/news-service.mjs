const TEXT=(v)=>typeof v==='string'&&v.length<=20000;
const IMAGE=(v)=>typeof v==='string'&&/^https:\/\//.test(v)&&v.length<=4000;
export function createNewsService({pool}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 return {
  async list(){
   const {rows}=await pool.query('SELECT * FROM hollowgate_vtt.list_news_posts()');
   return {posts:rows.map(row=>{
    const content=Array.isArray(row.content)?row.content.filter(block=>
     block&&((block.type==='text'&&TEXT(block.text))||(block.type==='image'&&IMAGE(block.url))))
     .map(block=>block.type==='text'?{type:'text',text:block.text}:{type:'image',url:block.url}):[];
    return {id:row.id,title:String(row.title).slice(0,500),content,
     createdAt:new Date(row.created_at).toISOString()};
   })};
  },
 };
}
