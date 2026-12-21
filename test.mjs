import test from 'node:test'
import assert from 'node:assert/strict'
import {apps,run,api} from './engine.mjs'
import './build.mjs'
const worker=(await import('./dist/server/index.js')).default
const make=(project,turns)=>({project,task:'case-1',turns})
for(const [id,[cfg]] of Object.entries(apps)){
 test(id+' shared client and live API contract',async()=>{
  for(const [,s] of cfg.samples){
   const d=make(id,[s])
   const res=await worker.fetch(new Request('https://example.org/api/review',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)}))
   assert.equal(res.status,200)
   assert.deepEqual(await res.json(),run(d))
  }
 })
 test(id+' route is runnable',async()=>{
  const html=await (await worker.fetch(new Request('https://example.org/'+id))).text()
  assert.ok(html.includes(cfg.question))
  new Function(html.split('<script>')[1].split('</script>')[0])
 })
 test(id+' limits',()=>{
  for(const turns of [[],[' '],Array(21).fill('x'),['a'.repeat(2001)],['a\n'.repeat(201)],Array(12).fill('x'.repeat(1800))])
   assert.throws(()=>run(make(id,turns)))
 })
}
test('error contract',()=>{
 assert.equal(api('/api/review','POST','{')[0],422)
 assert.equal(api('/api/review','GET','')[0],405)
 assert.equal(api('/api/health','GET','')[1].version,1)
 assert.equal(api('/missing','GET','')[0],404)
 assert.throws(()=>run(make('__proto__',['foo'])))
})
test('multimodal ports report status and stay closed without config',async()=>{
 const f=await worker.fetch(new Request('https://example.org/api/features'))
 assert.equal(f.status,200)
 const j=await f.json()
 assert.equal(j.providers.review,true);assert.equal(j.providers.transcribe,false)
 const t=await worker.fetch(new Request('https://example.org/api/transcribe',{method:'POST',headers:{'content-type':'application/json'},body:'{"audio":"AA==","mime":"audio/mp4"}'}))
 assert.equal(t.status,503);assert.match((await t.json()).error,/未配置/)
 const o=await worker.fetch(new Request('https://example.org/api/ocr',{method:'POST',headers:{'content-type':'application/json'},body:'{}'}))
 assert.equal(o.status,503)
})
if(apps['crm-lead-agent']){
 const check=(...ts)=>run(make('crm-lead-agent',ts))
 const sample=apps['crm-lead-agent'][0].samples[1][1]
 test('conflict resolution',()=>{
  assert.equal(check(sample).items[3].state,'冲突')
  const h=check(sample,'确认预算为12万元')
  assert.equal(h.items.length,10);assert.equal(h.items[3].value,'12万元');assert.match(h.headline,/^S3/)
 })
 test('one customer',()=>assert.throws(()=>check('客户：甲','客户：乙')))
 test('negative correction',()=>assert.match(check('已签约','尚未签约').headline,/^S0/))
 test('same amount',()=>assert.equal(check('预算10万','预算100000元').items[3].state,'有记录'))
 test('uncertain amount',()=>assert.equal(check('预算约10万元').items[3].state,'待核'))
 for(const [v,s] of [['尚未签约',0],['没有下单',0],['如果已签约',0],['需求：加快交付',1],['同意试用',2],['已报价',3],['已提交内部审批',4],['合同已签署',5]])
  test(v,()=>assert.ok(check(v).headline.startsWith('S'+s)))
}
