const $=id=>document.getElementById(id)
const el=(tag,txt='',cls='')=>{const n=document.createElement(tag);n.textContent=txt;n.className=cls;return n}
const btn=(label,fn,cls)=>{const b=el('button',label,cls);b.onclick=fn;return b}
const cfg=apps[project][0],draft=$('draft')
let historyLog=[],view=-1,editing=-1,busy=null,task=crypto.randomUUID(),fileSeq=0
const modal=document.querySelector('dialog')
function ask(title,body,buttons){
 $('dt').textContent=title;$('desc').textContent=body
 $('actions').replaceChildren(...buttons.map(([t,fn,c])=>btn(t,()=>{modal.close();fn()},c)),btn('返回',()=>modal.close()))
 modal.showModal()
}
const note=t=>$('status').textContent=t
function draw(){
 const [a,b,c,d,e,f]=cfg.figure
 $('figure').innerHTML='<svg viewBox="0 0 390 270" role="img" aria-label="示例 '+f+'"><defs><pattern id="grid" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" fill="currentColor" opacity=".17"/></pattern></defs><rect width="390" height="270" fill="url(#grid)"/><circle cx="201" cy="137" r="119" fill="var(--soft)" opacity=".7"/><g transform="rotate(-6 188 130)"><rect x="55" y="32" width="201" height="190" rx="10" stroke="currentColor" fill="white"/><path d="M74 59h14m-7 -7v14M74 81h161M74 163h161M74 182h110M74 197h86" stroke="currentColor" opacity=".42"/><text x="101" y="64" font-size="12" fill="currentColor">'+f+'</text><text x="74" y="107" font-size="13">'+a+'</text><text x="74" y="144" font-size="31" font-weight="600">'+b+'</text></g><path d="M178 132 Q217 132 217 162" fill="none" stroke="currentColor" stroke-dasharray="3 3"/><rect x="195" y="115" width="166" height="119" rx="13" fill="currentColor"/><g fill="white"><text x="212" y="140" font-size="13">'+c+'</text><text x="212" y="177" font-size="32" font-weight="600">'+d+'</text><text x="212" y="214" font-size="15">'+e+'</text><path d="M331 138l4 4 9-10" fill="none" stroke="white" stroke-width="2"/></g><text x="304" y="58" fill="currentColor" font-size="12">示例</text></svg>'
 cfg.stats.forEach(([n,t])=>{const v=el('div',t);v.prepend(el('strong',n));$('stats').append(v)})
 Object.entries(cfg.rules).forEach(([k,v])=>$('rules').append(el('b',k),el('span',v)))
 $('example').textContent=cfg.samples[0][1]
 cfg.samples.forEach(([t,v])=>$('samples').append(btn(t+' ↗',()=>fill(v))))
}
function fill(s){
 if(busy)return
 const put=()=>{draft.value=s;draft.oninput();draft.focus();note('')}
 if(draft.value.trim()&&draft.value!==s)ask('替换当前输入？','尚未提交的文本将被替换。',[['替换',put,'primary']]);else put()
}
draft.oninput=()=>{$('clear').hidden=!draft.value;draft.style.height='auto';draft.style.height=Math.min(330,draft.scrollHeight+3)+'px'}
function mode(){
 $('reset').hidden=editing<0
 $('label').textContent=editing>=0?'修订第 '+(editing+1)+' 轮的原始输入':historyLog.length?'继续补充 · 基于最新版本 V'+historyLog.length:'提交材料'
 $('send').textContent=busy?'停止':editing>=0?'重算 ↑':(historyLog.length?cfg.later:cfg.submit)+' ↑'
 for(const k of ['attach','reset','clear','local','help'])$(k).disabled=!!busy
 draft.disabled=!!busy
}
function render(){
 const exists=historyLog.length>0
 $('hero').hidden=$('samples').hidden=exists
 $('session').hidden=!exists
 mode()
 $('output').replaceChildren();$('versions').replaceChildren()
 if(!exists)return
 $('ref').textContent='#'+task.slice(0,6)
 historyLog.forEach((h,i)=>$('versions').append(btn('V'+(i+1),()=>{view=i;render()},i===view?'active':'')))
 const h=historyLog[view],out=$('output')
 out.append(el('small',h.where+' · '+(view===historyLog.length-1?'当前版本':'历史版本 · 新补充将接在最新版后')))
 h.turns.forEach((t,i)=>{
  const block=el('details');block.append(el('summary','第 '+(i+1)+' 轮　'+t.slice(0,45)+(t.length>45?'…':'')),el('pre',t))
  if(view===historyLog.length-1)block.append(btn('修订这轮输入',()=>{if(busy)return;const go=()=>{editing=i;draft.value='';fill(t);mode()};if(draft.value)ask('开始修订？','将替换尚未提交的输入。',[['继续',go]]);else go()}))
  out.append(block)
 })
 out.append(el('h2',h.result.headline))
 for(const row of h.result.items){
  const block=el('details'),title=el('summary','','entry')
  title.append(el('span',row.state,'tag'+(['待核','差异','冲突'].includes(row.state)?' warn':'')),el('b',row.title),el('span',row.value,'value'))
  block.append(title,el('p',row.detail))
  if(row.raw)block.append(el('blockquote',row.ref+'\n'+row.raw))
  if(row.fix&&view===historyLog.length-1)block.append(btn('补充到输入框',()=>{if(editing>=0)note('请先完成或取消修订');else fill(row.fix)}))
  out.append(block)
 }
 out.append(el('p',h.result.next,'next'))
 draft.placeholder='追加材料，或展开上方条目查看原文并修订…'
}
function stop(){
 if(busy){busy.abort();busy=null;mode();note('已停止，本轮未保存。')}
}
async function send(){
 if(busy){stop();return}
 if(historyLog.length>=40){note("已到 40 个版本上限，请先导出并结束任务。");return}
 if(!draft.value.trim()){note('请先输入材料，或选择一条示例。');draft.focus();return}
 const turns=[...(historyLog.at(-1)?.turns||[])]
 if(editing>=0)turns[editing]=draft.value;else turns.push(draft.value)
 const payload={project,task,turns}
 const controller=busy=new AbortController()
 mode();note('正在核对材料…')
 const timer=setTimeout(()=>controller.abort(),12000)
 try{
  const local=$('local').checked
  let result
  if(local)result=run(payload)
  else{
   const r=await fetch('/api/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal})
   result=await r.json()
   if(!r.ok)throw Error(result.error||'接口暂不可用')
   if(result.task!==task||result.project!==project||result.revision!==turns.length||!Array.isArray(result.items))throw Error('响应与当前任务不一致，请重试')
  }
  if(busy!==controller)return
  historyLog.push({version:historyLog.length+1,turns,result,where:local?'本机计算':'接口计算'})
  view=historyLog.length-1;editing=-1;draft.value='';draft.oninput();note('');render()
  $('session').scrollIntoView()
 }catch(e){if(busy===controller)note(controller.signal.aborted?'请求超时，输入已保留。可重试或改用本机处理。':e instanceof TypeError||e instanceof SyntaxError?'服务不可用。请重试或勾选本机处理。':e.message)}
 finally{clearTimeout(timer);if(controller===busy){busy=null;mode()}}
}
function download(csv=false){
 const h=historyLog[view]
 if(!h)return
 const quote=x=>{let v=String(x??'');if(/^\s*[=+@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'}
 const data=csv?'\uFEFF'+[['项目','状态','结果','说明','位置','材料'],...h.result.items.map(x=>[x.title,x.state,x.value,x.detail,x.ref,x.raw])].map(line=>line.map(quote).join(',')).join('\r\n'):JSON.stringify({task,project,history:historyLog},null,2)
 const a=el('a');a.href=URL.createObjectURL(new Blob([data],{type:csv?'text/csv':'application/json'}));a.download=project+'-'+task.slice(0,6)+(csv?'-v'+(view+1)+'.csv':'.json');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function end(){
 stop();fileSeq++;task=crypto.randomUUID();historyLog=[];editing=view=-1;draft.value='';draft.placeholder=cfg.prompt;draft.oninput();$('local').checked=true;$('ref').textContent='';render();note('已清空本次任务。');window.scrollTo(0,0)
}
$('send').onclick=send
$('clear').onclick=()=>{draft.value='';draft.oninput();note('')}
$('reset').onclick=()=>{editing=-1;$('clear').click();mode()}
$('leave').onclick=()=>{stop();ask('结束并清空任务？','当前页面的所有版本和未提交内容将被清除。导出仅包含已提交的材料。',[['导出全部并退出',()=>{download();end()},'primary'],['直接清空',end]])}
$('export').onclick=()=>ask('导出核对记录','文件包含原文，请妥善保管。',[['当前版本 CSV',()=>download(true)],['全部版本 JSON',()=>download()]])
$('local').onchange=()=>note($('local').checked?'仅在本机计算。':'提交后会将所有轮次的原文发往本站接口。请先脱敏。')
$('help').onclick=()=>ask('输入格式',cfg.how,[['查看全部规则',()=>$('guide').scrollIntoView()]])
$('attach').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 if(file.size>80000||!/\.(txt|csv|tsv|md)$/i.test(file.name))return note('请选择不超过 80 KB 的纯文本文件。')
 const seq=++fileSeq
 try{const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
 if(seq===fileSeq){if(text.length>20000||!text.trim())note('文件为空或超过 2 万字符。');else fill(text)}}
 catch{note('请将文件另存为 UTF-8 文本。')}
}
draft.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();send()}}
window.onbeforeunload=e=>{if(historyLog.length||draft.value.trim()){e.preventDefault();e.returnValue=true}}
draw();mode()
