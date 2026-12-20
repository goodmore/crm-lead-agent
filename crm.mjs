export const crm={
 id:'crm-lead-agent',name:'Sales Copilot',label:'商机助手',color:'#4545a2',soft:'#ecebfa',
 question:'客户说过的话，',emphasis:'哪些能写进 CRM？',
 intro:'拜访结束，销售要把散落的对话交接给团队。贴入纪要，找回客户的原话，分清已知条件、阶段判断和下一步要问的问题。',
 prompt:'粘贴一位客户的拜访纪要，或补充已确认的字段…', submit:'整理商机',later:'更新草稿',
 samples:[
 ['整理拜访纪要','客户：南湾制造\n需求：每周手工合并报表太慢，希望自动汇总。\n场景：工厂周报。客户同意演示，尚未签约。\n影响人：生产主管。时间：下周三。下一步：带一份脱敏周报演示。'],
 ['识别预算冲突','客户：星河科技。需求：缩短客服响应时间。销售记录预算20万元。客户邮件写预算12万元。尚未签约。'],
 ['判断审批阶段','客户：青禾零售。需求：降低盘点成本。已提交内部审批。预算待定，未签约。下一步：周五确认审批进度。']
 ],
 how:'每次处理一个客户。可贴入自然语言，也可分行使用「客户：」「需求：」「场景：」「预算：」「决策人：」「影响人：」「时间：」「风险：」「下一步：」。金额以元或万元为单位。冲突时追加「确认预算为12万元」或编辑原轮。',
 scope:'适用于拜访纪要、通话转写、邮件摘录与销售交接。可识别显式字段和常见中文表达，未提及的信息留空。阶段是规则推断，须人工复核。不会录音、抓取客户资料、发消息或写入企业 CRM。',
 why:'交接时，销售经理既需要知道项目进展，也需要知道判断来自哪句话。只复制一段纪要很快，但预算前后不一致、把意向误记为成交，都会让下一位跟进者重复核实。若团队只需存一条备注，原有表单已经够用。',
 method:'保留原句和轮次，按字段整理。出现两个金额时先挂起预算，等待明确确认。把阶段判断单列，并把缺失信息变成下次沟通的问题。',
 stats:[['3 人','参与试用'],['2 周','试用周期'],['20 条','合计处理记录']],
 limit:'试用组平均每周处理 10 条记录。样本还无法证明录入提速或成交率提升。下一轮将同类纪要随机分给手填组和辅助组，比较录入时长、主管退回率与次周主动使用人数。若复核成本抵消节省的时间，就优先保留冲突检查。',
 figure:['销售记录','20 万','客户邮件','12 万','待确认','预算  /  两处记录'],
 rules:{S0:'初步接触或证据不足',S1:'明确痛点或需求',S2:'同意演示或试用',S3:'有明确预算或报价磋商',S4:'进入内部审批',S5:'明确已签约或已下单'}
}
export function analyze(turns){
 const fields=['客户','需求','场景','预算','决策人','影响人','时间','风险','下一步']
 const found=new Map(),amounts=new Map(),stages=new Map()
 let unresolved=false
 for(const [i,t] of turns.entries()){
  for(const [j,line] of t.split('\n').entries()){
   const ref='第 '+(i+1)+' 轮 · L'+(j+1)
   for(const part of line.split(/[。；;！!，,？?]/)){
    const raw=part.trim()
    if(!raw)continue
    const save=(k,v)=>{
     if(k==='客户'&&found.has(k)&&found.get(k).value!==v)throw Error('检测到不同客户。请结束当前任务，再新建商机。')
     found.set(k,{value:v,raw,ref})
    }
    const named=raw.match(/^(?:确认)?(客户名称|公司|客户|需求|痛点|应用场景|场景|决策人|影响人|时间|风险|下一步行动|下一步)\s*(?:[:：]|为|是)\s*(.+)$/)
    if(named){
     const key=({'客户名称':'客户','公司':'客户','痛点':'需求','应用场景':'场景','下一步行动':'下一步'})[named[1]]||named[1]
     if(!/^(?:未知|不详|未确认|不确定|待定|待确认|无|暂无)$/.test(named[2]))save(key,named[2])
     else found.delete(key)
    }else if(/希望|需要|耗时|太慢|效率低|痛点/.test(raw)&&!/无需|不需要|不希望|没有需求/.test(raw))save('需求',raw)
    if(!named&&/下次|下一步|跟进安排/.test(raw))save('下一步',raw)
    if(!named&&/风险|延期|卡点/.test(raw))save('风险',raw)
    if(!named&&/明天|下周|周[一二三四五六日]|月\d+日/.test(raw))save('时间',raw)
    if(/预算/.test(raw)){
     if(/暂未|没有|不确定|还没|未定|待定|待确认|未确认|尚未|暂无|取消|不是|可能|预计|上限|不超过|约|至少|大概|左右|上下|至多|以下|以上|到|[0-9]-[0-9]|[~～至]|美元|美金/.test(raw)){
      unresolved=true;save('预算',raw)
     }else{
      const nums=[...raw.matchAll(/(\d+(?:\.\d+)?)\s*(万元|万|元)/g)]
      if(!nums.length){unresolved=true;save('预算',raw)}
      if(/^(?:客户)?确认预算(?:为|是|[:：])/.test(raw)&&nums.length===1){amounts.clear();unresolved=false}
      for(const m of nums){
       const n=Math.round(Number(m[1])*(m[2]==='元'?1:10000)*100)
       if(!Number.isSafeInteger(n)||n<=0){unresolved=true;continue}
       amounts.set(n,{raw,ref,value:m[0]})
      }
     }
    }
    const flag=(s)=>stages.set(s,{raw,ref})
    if(/尚未|未签|没签|未下单|未能签约|没下单|取消订单|撤单|退单|解约|未成交/.test(raw))stages.delete(5)
    if(/审批未通过|审批被拒|撤回审批|未提交审批/.test(raw))stages.delete(4)
    if(/未|没|不|拒绝|取消|待|拟|计划|可能|有望|意向|争取|意向书|草案|待定|预计|准备|如果|希望|打算|能否|是否|争取|下一步|假设/.test(raw))continue
    if(/已签约|已完成签约|已下单|合同已签署|已签订合同/.test(raw))flag(5)
    if(/已提交.{0,6}审批|进入.{0,6}审批|审批中|审批通过/.test(raw))flag(4)
    if(/已报价|要求报价|商讨条款|议价中/.test(raw))flag(3)
    if(/同意.{0,5}(演示|试用)|已安排演示|已开始试用/.test(raw))flag(2)
   }
  }
 }
 if(found.has('需求'))stages.set(1,found.get('需求'))
 const conflict=amounts.size>1
 if(amounts.size===1&&!unresolved){const a=amounts.values().next().value;found.set('预算',a);stages.set(3,a)}
 const items=fields.map(title=>{
  const f=found.get(title)
  if(title==='预算'&&(conflict||unresolved)){
   const list=[...amounts.values(),...(f?[f]:[])]
   return {title,state:conflict?'冲突':'待核',value:conflict?'多个金额，待确认':'请核实预算口径',ref:list.map(x=>x.ref).join(' / '),raw:list.map(x=>x.raw).join(' ｜ '),detail:'请以客户确认为准，再追加确认记录。',fix:'确认预算为'}
  }
  return f?{title,state:'有记录',...f,detail:'摘自提交的纪要，需对照原话。',fix:title+'：'+f.value}:{title,state:'待核',value:'尚缺记录',ref:'—',raw:'',detail:'补充前请向客户核实。',fix:title+'：'}
 })
 const stage=Math.max(0,...stages.keys()), evidence=stages.get(stage)
 items.splice(7,0,{title:'商机阶段',state:'推断',value:'S'+stage+' · '+crm.rules['S'+stage],ref:evidence?.ref||'—',raw:evidence?.raw||'',detail:'采用证据支持的最高阶段。人工复核后再录入。'})
 const missing=items.filter(x=>x.state==='待核'||x.state==='冲突').map(x=>x.title)
 const next=conflict?'预算有多个版本。请向客户确认最终金额，并注明币种。':missing.length?'下次沟通请确认'+missing.slice(0,3).join('、')+'。可直接补充原话。':'逐项核对原文和阶段，再导出交接。'
 return {items,headline:'S'+stage+' · '+crm.rules['S'+stage]+'，'+missing.length+' 项待确认',next}
}
