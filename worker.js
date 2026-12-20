export default {async fetch(request){
 const path=new URL(request.url).pathname.replace(/\/+$/,'')||'/'
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
 if(path.startsWith('/api/')){
  const json=(obj,status)=>Response.json(obj,{status,headers})
  let body=''
  if(request.method==='POST'){
   if(!/^application\/json\b/i.test(request.headers.get('content-type')||''))return json({error:'需要 JSON'},415)
   const reader=request.body?.getReader()
   let size=0
   const decoder=new TextDecoder()
   if(reader)while(true){
    const {value,done}=await reader.read()
    if(done)break
    size+=value.length
    if(size>100000){await reader.cancel();return json({error:'请求体过大'},413)}
    body+=decoder.decode(value,{stream:true})
   }
   body+=decoder.decode()
  }
  const [code,payload]=api(path,request.method,body)
  return json(payload,code)
 }
 if(!Object.hasOwn(pages,path))return new Response('Not found',{status:404})
 return new Response(pages[path],{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
}}
