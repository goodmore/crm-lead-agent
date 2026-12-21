import {createServer} from 'node:http'
import worker from './dist/server/index.js'
createServer(async(req,res)=>{
 try{
  const request=new Request(new URL(req.url,'http://localhost'),{method:req.method,headers:req.headers,...(req.method==='POST'?{body:req,duplex:'half'}:{})})
  const response=await worker.fetch(request,process.env)
  res.writeHead(response.status,Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
 }catch{res.writeHead(400);res.end('Invalid request')}
}).listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1')
