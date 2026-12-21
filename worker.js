export default {async fetch(request,env){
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
   const limit=['/api/transcribe','/api/ocr'].includes(path)?2500000:100000
   if(reader)while(true){
    const {value,done}=await reader.read()
    if(done)break
    size+=value.length
    if(size>limit){await reader.cancel();return json({error:'请求体过大'},413)}
    body+=decoder.decode(value,{stream:true})
   }
   body+=decoder.decode()
  }
  if(path==='/api/features'&&request.method==='GET')return json({providers:{review:true,transcribe:!!env?.DV_ASR_URL,ocr:!!env?.DV_OCR_URL},limits:{audioMB:2,imageMB:2}})
  if(path==='/api/transcribe'||path==='/api/ocr'){
   const kind=path==='/api/transcribe'?'语音转写':'图片识别'
   const url=path==='/api/transcribe'?env?.DV_ASR_URL:env?.DV_OCR_URL
   const key=path==='/api/transcribe'?env?.DV_ASR_KEY:env?.DV_OCR_KEY
   if(!url)return json({error:'未配置'+kind+'服务（服务端设置 '+(path==='/api/transcribe'?'DV_ASR_URL':'DV_OCR_URL')+'）'},503)
   let input
   try{input=JSON.parse(body)}catch{return json({error:'JSON 无效'},422)}
   const field=path==='/api/transcribe'?'audio':'image'
   const data=input?.[field]
   if(typeof data!=='string'||!data||data.length>2400000)return json({error:'请提交 2 MB 以内的 base64 '+(field==='audio'?'音频':'图片')},422)
   try{
    const res=await fetch(url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify({[field]:data,mime:input.mime||''}),signal:AbortSignal.timeout(20000)})
    if(!res.ok)throw Error()
    const out=await res.json()
    if(typeof out.text!=='string')throw Error()
    return json({text:out.text.slice(0,20000),via:kind+'接口'})
   }catch{return json({error:kind+'服务暂不可用，可改用手动文本'},502)}
  }
  const [code,payload]=api(path,request.method,body)
  return json(payload,code)
 }
 if(!Object.hasOwn(pages,path))return new Response('Not found',{status:404})
 return new Response(pages[path],{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
}}
