import {crm,analyze} from './crm.mjs'
export const apps = {'crm-lead-agent':[crm,analyze]}
export function run(data){
 const {project,task,turns}=data||{}
 if(!Object.hasOwn(apps,project)||typeof task!=='string'||!/^[\w-]{1,64}$/.test(task))throw Error('项目或任务标识无效')
 if(!Array.isArray(turns)||!turns.length||turns.length>20||turns.some(x=>typeof x!=='string'||!x.trim()))throw Error('每次任务请提交 1 至 20 轮非空文本')
 const all=turns.join('\n')
 if(all.length>20000||all.split('\n').length>200||all.split('\n').some(x=>x.length>2000))throw Error('任务上限为 2 万字符、200 行，单行最多 2000 字符')
 return {task,project,revision:turns.length,...apps[project][1](turns)}
}
export function api(path,method,body){
 if(path==='/api/health')return [200,{version:1,projects:Object.keys(apps)}]
 if(path==='/api/capabilities')return [200,Object.values(apps).map(([a])=>a)]
 if(path!=='/api/review')return [404,{error:'接口不存在'}]
 if(method!=='POST')return [405,{error:'请用 POST 提交任务'}]
 if(body.length>100000)return [413,{error:'请求体过大'}]
 try{return [200,run(JSON.parse(body))]}catch(e){return [422,{error:e instanceof SyntaxError?'JSON 格式无效':e.message}]}
}
