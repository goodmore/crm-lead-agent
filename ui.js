const $=id=>document.getElementById(id)
const el=(tag,txt='',cls='')=>{const n=document.createElement(tag);n.textContent=txt;n.className=cls;return n}
const btn=(label,fn,cls)=>{const b=el('button',label,cls);b.onclick=fn;return b}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const cfg=apps[project][0],draft=$('draft')
let historyLog=[],view=-1,editing=-1,busy=null,task=crypto.randomUUID(),fileSeq=0
let media=null,audioObj=null
let apiState={review:true,transcribe:false,ocr:false}
const modal=document.querySelector('dialog')
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
function ask(title,body,buttons){
 $('dt').textContent=title;$('desc').textContent=body
 $('actions').replaceChildren(...buttons.map(([t,fn,c])=>btn(t,()=>{modal.close();fn()},c)),btn('返回',()=>modal.close()))
 modal.showModal()
}
const note=t=>$('status').textContent=t

/* ---------- 案例库：来源、载入、演示 ---------- */
const CASES=[
 {id:'c1',kind:'试用脱敏',short:'南湾制造',title:'周报合并太慢 · 标准纪要',src:'试用组记录（客户名已替换）',href:'',
  text:'客户：南湾制造\n需求：每周手工合并报表太慢，希望自动汇总。\n场景：工厂周报。客户同意演示，尚未签约。\n影响人：生产主管。时间：下周三。下一步：带一份脱敏周报演示。',
  look:'6 个字段有记录；阶段落在 S2「同意演示或试用」；预算、决策人留空待核。'},
 {id:'c2',kind:'试用脱敏',short:'星河科技',title:'两处金额冲突 · 预算挂起',src:'试用组记录（客户名已替换）',href:'',
  text:'客户：星河科技。需求：缩短客服响应时间。销售记录预算20万元。客户邮件写预算12万元。尚未签约。',
  look:'预算标红「冲突」，不替用户挑数字；卡片给出追问「确认预算为…」。'},
 {id:'c3',kind:'试用脱敏',short:'青禾零售',title:'内部审批 · 预算待定',src:'试用组记录（客户名已替换）',href:'',
  text:'客户：青禾零售。需求：降低盘点成本。已提交内部审批。预算待定，未签约。下一步：周五确认审批进度。',
  look:'阶段推断 S4「进入内部审批」，预算待定 → 待核，等人工复核。'},
 {id:'c4',kind:'公开公告改写',short:'罗田询价',title:'公开询价 · 预算 109 万',src:'中国政府采购网 · 罗田县秋粮抗逆防灾项目公告（2026-12-08）',href:'https://www.ccgp.gov.cn/cggg/dfgg/xjgg/202612/t20261208_27839885.htm',
  text:'客户：罗田县农业农村局本级\n需求：完成全县 20.87 万亩次秋粮作业叶面喷施抗逆农资，按作物与生育期分类施策。\n预算：109 万元\n时间：12 月 14 日 9:30 前提交响应文件\n下一步：在湖北政府采购平台报名并下载询价文件。',
  look:'改写为「字段：值」后，109 万落到元 → S3；时间识别到 12 月 14 日。'},
 {id:'c5',kind:'公开公告改写',short:'叙永提灌站',title:'采购意向 · 预算带小数',src:'中国政府采购网 · 叙永县马岭镇 2026 年应急抗旱新(改)建提灌站项目采购意向（2026-09-03）',href:'http://cgyx.ccgp.gov.cn/cgyx/pub/proJ/details?projId=c16c8832-6174-4ed1-be8f-c5d32d170bad',
  text:'客户：叙永县马岭镇人民政府\n需求：采购水利管道及管件，用于提灌站输水引水作业，保障输水运行安全可靠。\n预算：43.606427 万元\n时间：预计 2026 年 10 月采购\n下一步：跟进正式采购公告并准备资质材料。',
  look:'小数金额 43.606427 万也能读到元；采购意向同样被记成 S3，需人工降级。'},
 {id:'c6',kind:'对抗样例',short:'中文数字',title:'「二十万」· 规则读不出',src:'人工构造，用来试规则的下限',href:'',
  text:'客户：清远纺织厂\n需求：减少排班人工。\n预算：二十万元。\n下一步：等对方确认预算口径。',
  look:'预算只认阿拉伯数字 → 挂起「待核」；这是规则版的能力边界。'}
]

/* ---------- 能力边界：现在 / 不受限 / 硬边界 ---------- */
const CAPS=[
 {stage:'输入',nowTag:'文本 / 附件',now:'一段话或一份纪要；语音只留波形、图片只作附件，转写和 OCR 要人来补。',open:'会议录音、电话、视频自动转写；跨天多轮对话按发言人拆开；截图里的表格直接读成字段。',line:'不偷偷录：录音、截图先征得在场人同意。'},
 {stage:'理解',nowTag:'正则 + 关键词',now:'只认中文显式写法（「预算：12 万」）和常见口语；中文数字、括号单位会漏。',open:'语义消歧、跨轮指代（「他们审批走完了」）、中英混说、口头约数还原。',line:'凡是推断出来的，必须能回指原句；指不到只能标「待核」。'},
 {stage:'外部数据',nowTag:'不联网',now:'不查工商、招投标、年报，也不读历史 CRM；客户画像靠销售自己写。',open:'自动补客户工商信息、历史商机、同行业报价区间；识别「这家去年招过标」。',line:'只引用可追溯来源；查不到就留空，不用模型记忆补。'},
 {stage:'动作',nowTag:'只出卡片',now:'输出卡片，导出 JSON / CSV；不写系统、不发消息。',open:'经确认后写入 CRM / 飞书 / 企微，自动建跟进任务、生成待办与提醒。',line:'写入前必须有人点确认；不替销售改阶段。'},
 {stage:'判断',nowTag:'规则推断',now:'S0–S5 取「证据支持的最高等级」，阶段永远标「推断」，等人工复核。',open:'结合互动频次、决策人参与度、竞品是否出现等信号，给出下一步建议与风险提示。',line:'结论不做成「成交概率 87%」；可以给依据，不给假精确。'},
 {stage:'记忆',nowTag:'不建档',now:'单次任务，刷新即清空；每次都要重新贴材料。',open:'跨会话记住客户偏好、上次争议、谁承诺过什么；团队共享一份上下文。',line:'可导出、可删除、默认不训练；个人信息最小化。'}
]
const HARD=[
 ['不替人拍板','阶段、成交、报价这些要签字的事，只给依据和追问，决定权留在人手里。'],
 ['不编事实','每个字段都要能回到原话；回不去就写「待核」，宁可空着。'],
 ['不越权、不留痕','没有权限体系就不写企业系统；不录音、不建档、不拿去训练。']
]

/* ---------- 压力测试台：用真实 analyze() 跑 8 条边界输入 ---------- */
const LAB=[
 {t:'完整纪要（基线）',verdict:'通过',turns:['客户：南湾制造\n需求：每周手工合并报表太慢，希望自动汇总。\n场景：工厂周报。客户同意演示，尚未签约。\n影响人：生产主管。时间：下周三。下一步：带一份脱敏周报演示。'],note:'7 项有记录，阶段 S2；预算、决策人留空待核。'},
 {t:'两处金额冲突',verdict:'通过',turns:['客户：星河科技。需求：缩短客服响应时间。销售记录预算20万元。客户邮件写预算12万元。尚未签约。'],note:'两个金额都找到 → 预算挂起「冲突」，不替用户挑一个；追加一句确认即可解开。'},
 {t:'跨轮补一句确认',verdict:'通过',turns:['客户：星河科技。需求：缩短客服响应时间。销售记录预算20万元。客户邮件写预算12万元。尚未签约。','确认预算为12万元。'],note:'第二轮说清后，冲突清掉、预算落到 12 万元、阶段升到 S3。'},
 {t:'中文数字「二十万」',verdict:'受限',turns:['客户：清远纺织厂\n需求：减少排班人工。\n预算：二十万元。\n下一步：等对方确认预算口径。'],note:'只认阿拉伯数字；「二十万元」会被当成口径不明 → 待核。补「预算：20 万元」即可过。'},
 {t:'公告原文：括号单位',verdict:'受限',turns:['客户：罗田县农业农村局本级。罗田县秋粮抗逆防灾项目公告，预算金额：109.000000(万元)。'],note:'「109.000000(万元)」被括号断开，数字读不到 → 待核；这是公开公告的常见写法。'},
 {t:'公告原文：单位前置',verdict:'受限',turns:['客户：木垒县博斯坦乡人民政府。需求：购置大型铲车 4 辆，带推雪设施。预算金额（元）：1800000，最高限价（元）：1800000。'],note:'「预算金额（元）：1800000」单位写在前面、数字不带单位 → 待核；同一公告的概览栏写作「￥180.000000万元」时就读得出。'},
 {t:'否定句别误判',verdict:'通过',turns:['客户：青禾零售。需求：降低盘点成本。客户明确不需要演示，尚未签约。下一步：下周再确认是否演示。'],note:'「不需要演示」「是否演示」都没被当成同意，阶段停在 S1。'},
 {t:'两个客户混在一起',verdict:'通过',turns:['客户：南湾制造。需求：周报自动汇总。\n客户：星河科技。需求：缩短客服响应时间。'],note:'直接报错拦截，要求另起商机，避免把两家客户写进同一份草稿。'}
]

/* ---------- 侧边栏：工具调用与接口 ---------- */
const TOOL_PREVIEW=[
 {name:'read_message',label:'读取消息',hint:'文本 / 语音 / 图片 / 文件'},
 {name:'extract_fields',label:'字段抽取',hint:'客户 · 需求 · 预算 · 时间…'},
 {name:'check_budget',label:'预算冲突',hint:'多个金额先挂起'},
 {name:'infer_stage',label:'阶段推断',hint:'S0–S5 取证据最高级'},
 {name:'render_cards',label:'生成式卡片',hint:'证据强度 · 原句 · 追问'}
]
const APIS=[
 {k:'review',name:'本地规则引擎',path:'POST /api/review'},
 {k:'transcribe',name:'语音转写 ASR',path:'POST /api/transcribe'},
 {k:'ocr',name:'图片 OCR',path:'POST /api/ocr'}
]
function renderApis(){
 const box=$('apis');if(!box)return
 box.innerHTML=APIS.map(a=>{
  const on=a.k==='review'||apiState[a.k]
  return '<div class="api '+(on?'on':'off')+'"><i></i><span class="aname">'+a.name+'</span><code>'+a.path+'</code><em>'+(on?(a.k==='review'?'就绪':'已接通'):'未配置')+'</em></div>'
 }).join('')
 $('agApi').textContent=(1+(apiState.transcribe?1:0)+(apiState.ocr?1:0))+' / 3 就绪'
}
async function loadApis(){
 try{const r=await fetch('/api/features',{signal:AbortSignal.timeout(4000)});if(!r.ok)throw 0;const d=await r.json();apiState={review:true,transcribe:!!d.providers?.transcribe,ocr:!!d.providers?.ocr}}
 catch{apiState={review:true,transcribe:false,ocr:false}}
 renderApis()
}
function toolHTML(list,idx,phase){
 return list.map((s,i)=>{
  const st=i<idx?'done':i>idx?'idle':phase
  const skip=s.state==='skip'
  const glyph=st==='done'?(skip?'–':'✓'):st==='running'?'◐':'·'
  const out=st==='idle'?'等待调用':esc(s.out||s.hint||'')
  return '<li class="tool '+st+(skip&&st!=='idle'?' skip':'')+'"><span class="tico">'+glyph+'</span><div class="tbody"><div class="trow"><code>'+s.name+'</code><b>'+s.label+'</b></div><p>'+out+'</p></div></li>'
 }).join('')
}
function renderTools(steps){
 const box=$('tools');if(!box)return
 if(!steps){
  box.innerHTML=toolHTML(TOOL_PREVIEW,0,'idle')
  $('agTools').textContent='待命'
  return
 }
 box.innerHTML=toolHTML(steps,steps.length,'done')
 $('agTools').textContent=steps.length+' 次调用'
}
async function playTools(steps,signal){
 const box=$('tools');if(!box)return
 if(reduced()){box.innerHTML=toolHTML(steps,steps.length,'done');$('agTools').textContent=steps.length+' 次调用';return}
 for(let i=0;i<steps.length;i++){
  if(signal.aborted)return
  $('agMsg').textContent='正在调用 '+steps[i].name+'（'+steps[i].label+'）…'
  box.innerHTML=toolHTML(steps,i,'running')
  $('agTools').textContent=(i+1)+' / '+steps.length
  await sleep(125)
  if(signal.aborted)return
  box.innerHTML=toolHTML(steps,i+1,'done')
  await sleep(65)
 }
 $('agTools').textContent=steps.length+' 次调用'
}
function buildSteps(result,turns,runMedia){
 const items=result.items
 const fields=items.filter(x=>x.title!=='商机阶段')
 const filled=fields.filter(x=>x.state==='有记录').length
 const missing=items.filter(x=>['待核','冲突'].includes(x.state))
 const conflict=items.find(x=>x.title==='预算'&&x.state==='冲突')
 const stage=items.find(x=>x.title==='商机阶段')
 const last=turns.at(-1)||''
 const steps=[]
 const src=runMedia?(runMedia.kind==='audio'?'🎤 语音 '+fmtDur(runMedia.duration)+' · ':'▧ 图片 · '):''
 steps.push({name:'read_message',label:'读取消息',out:src+'第 '+turns.length+' 轮 · '+last.length+' 字符'})
 if(runMedia&&runMedia.kind==='audio')steps.push({name:'transcribe_audio',label:'语音转写',state:'skip',out:apiState.transcribe?'已配置 ASR，可自动转写':'未配置 ASR · 使用手动转写'})
 if(runMedia&&runMedia.kind==='image')steps.push({name:'ocr_image',label:'图片识别',state:'skip',out:apiState.ocr?'已配置 OCR，可自动识别':'未配置 OCR · 手填图中文字'})
 steps.push({name:'extract_fields',label:'字段抽取',out:'10 项 · '+filled+' 项有记录'})
 steps.push({name:'check_budget',label:'预算冲突',out:conflict?'冲突 · 多个金额待确认':'未见冲突'})
 steps.push({name:'infer_stage',label:'阶段推断',out:stage?stage.value:'—'})
 steps.push({name:'render_cards',label:'生成式卡片',out:'10 张卡片 · '+missing.length+' 条追问'})
 return steps
}
const FIELD_ORDER=['客户','需求','场景','预算','决策人','影响人','时间','风险','下一步','商机阶段']
function renderFields(h){
 const box=$('fields');if(!box)return
 box.replaceChildren()
 const byTitle=new Map((h?.result?.items||[]).map((x,i)=>[x.title,{x,i}]))
 FIELD_ORDER.forEach(title=>{
  const ref=byTitle.get(title)
  const chip=el('button','','fchip '+(ref?ref.x.state:'none'))
  chip.type='button'
  const val=ref?String(ref.x.value).replace(/^S(\d) · .*/,'S$1'):'—'
  chip.innerHTML='<span class="fname">'+title+'</span><span class="fval">'+esc(val)+'</span>'
  chip.title=title+'：'+(ref?ref.x.value:'未抽取')
  if(ref){
   chip.onclick=()=>{
    const cards=[...document.querySelectorAll('#output details.fcard')]
    const c=cards[ref.i];if(!c)return
    c.open=true;c.classList.add('flash')
    c.scrollIntoView({block:'center',behavior:reduced()?'auto':'smooth'})
    setTimeout(()=>c.classList.remove('flash'),1000)
   }
  }
  box.append(chip)
 })
 $('agFields').textContent=h?h.result.items.length+' 项 · '+h.result.items.filter(x=>x.state==='有记录').length+' 有记录':'待抽取'
}

/* ---------- 语音与图片附件 ---------- */
const fmtDur=s=>{s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function peaksOf(buf,count=44){
 const ch=buf.getChannelData(0),out=[],step=Math.max(1,Math.floor(ch.length/count));let max=.0001
 for(let i=0;i<count;i++){let p=0,st=i*step,inc=Math.max(1,Math.floor(step/60));for(let k=0;k<step;k+=inc)p=Math.max(p,Math.abs(ch[st+k]||0));out.push(p);max=Math.max(max,p)}
 return out.map(v=>Math.max(.1,Math.round(v/max*100)/100))
}
function audioInfo(url){
 const Ctx=window.AudioContext||window.webkitAudioContext
 const fakePeaks=()=>Array.from({length:44},(_,i)=>Math.round((.25+.7*Math.abs(Math.sin(i/3.1)))*100)/100)
 if(!Ctx)return Promise.resolve({duration:0,peaks:fakePeaks()})
 return fetch(url).then(r=>r.arrayBuffer()).then(data=>{
  const ctx=new Ctx()
  return new Promise((ok,no)=>ctx.decodeAudioData(data,b=>{const info={duration:b.duration,peaks:peaksOf(b)};try{ctx.close()}catch{}ok(info)},no))
 }).catch(()=>new Promise(ok=>{const a=new Audio();a.preload='metadata';a.onloadedmetadata=()=>ok({duration:a.duration||0,peaks:fakePeaks()});a.onerror=()=>ok({duration:0,peaks:fakePeaks()});a.src=url}))
}
function setMmState(id,txt,on){const n=$(id);if(n){n.textContent=txt;n.classList.toggle('on',!!on)}}
function renderMedia(){
 const box=$('media');if(!box)return
 box.replaceChildren()
 if(!media){box.hidden=true;return}
 box.hidden=false
 if(audioObj){try{audioObj.pause()}catch{};audioObj=null}
 if(media.kind==='audio'){
  const card=el('div','','mcard')
  card.innerHTML='<button class="mplay" id="mplay" aria-label="播放或暂停">▶</button><div class="wave" id="mwave">'+media.peaks.map(p=>'<i style="height:'+Math.max(8,Math.round(p*100))+'%"></i>').join('')+'</div><b>'+fmtDur(media.duration)+'</b><span class="mname">'+esc(media.name)+'</span><button class="mx" id="mx" aria-label="移除语音">✕</button>'
  box.append(card)
  $('mplay').onclick=()=>{
   if(!audioObj){audioObj=new Audio(media.url);audioObj.onended=()=>{card.classList.remove('playing');const p=$('mplay');if(p)p.textContent='▶'}}
   if(audioObj.paused){audioObj.play().then(()=>{card.classList.add('playing');$('mplay').textContent='❚❚'}).catch(()=>note('这个浏览器暂时无法播放该音频，转写文字不受影响。'))}
   else{audioObj.pause();card.classList.remove('playing');$('mplay').textContent='▶'}
  }
  $('mx').onclick=()=>clearMedia()
 }else{
  const card=el('div','','mcard img')
  card.innerHTML='<img class="mthumb" alt="" src="'+media.url+'"><div class="minfo"><b>'+esc(media.name)+'</b><small>已附加图片 · 公开版不跑 OCR，请把图中文字贴进下方</small></div><button class="mx" id="mx" aria-label="移除图片">✕</button>'
  box.append(card)
  $('mx').onclick=()=>clearMedia()
 }
}
function clearMedia(){
 if(audioObj){try{audioObj.pause()}catch{};audioObj=null}
 if(media&&media.url&&media.url.startsWith('blob:'))URL.revokeObjectURL(media.url)
 media=null
 const box=$('media');if(box){box.hidden=true;box.replaceChildren()}
 setMmState('mmVoiceSt','未附加',false);setMmState('mmImgSt','未附加',false)
 draft.placeholder=historyLog.length?'追加材料，或展开上方条目查看原文并修订…':cfg.prompt
}
function setAudio(name,url,info){
 if(media&&media.url!==url&&media.url.startsWith('blob:'))URL.revokeObjectURL(media.url)
 media={kind:'audio',name:name,url:url,duration:info.duration||0,peaks:info.peaks}
 renderMedia()
 setMmState('mmVoiceSt',fmtDur(media.duration)+' 已附加',true);setMmState('mmImgSt','未附加',false)
}
async function useVoiceSample(){
 if(busy)return
 const go=async()=>{
  note('正在读取示例语音…')
  const info=await audioInfo(VOICE_SAMPLE)
  setAudio('星河科技_拜访语音.m4a',VOICE_SAMPLE,info)
  draft.value=cfg.samples[1][1];draft.oninput();draft.focus()
  note('示例语音是本地合成的演示音频，转写稿已填入；可直接点「整理商机」。')
 }
 if(draft.value.trim()&&draft.value!==cfg.samples[1][1])ask('使用示例语音？','当前输入将被示例语音的转写稿替换。',[['替换',go,'primary']]);else go()
}

/* ---------- 主视觉 ---------- */
function heroFigure(){
 const hs=[6,10,7,16,22,12,9,18,26,15,8,12,20,28,17,10,13,22,30,19,11,8,15,24,16,9,14,21,13,7,10,17,12,6]
 const bars=hs.map((h,i)=>'<rect x="'+(18+i*11.7).toFixed(1)+'" y="'+(58-h)+'" width="6" height="'+h+'" rx="3" fill="'+(i<22?'#1d49ff':'#9fb0c6')+'"/>').join('')
 return '<svg viewBox="0 0 430 320" role="img" aria-label="一条语音转写出的原句与两个预算金额的冲突">'
  +'<text x="18" y="20" font-family="ui-monospace,Menlo,monospace" font-size="10.5" fill="#54626f" letter-spacing="1">VOICE NOTE　原始转写</text>'
  +'<text x="416" y="20" text-anchor="end" font-family="ui-monospace,Menlo,monospace" font-size="10.5" fill="#54626f">00:11 / 00:11</text>'
  +bars
  +'<path d="M18 70H416" stroke="#8fa0b3" stroke-width="1.2"/>'
  +'<path d="M287 26V74" stroke="#ff4a25" stroke-width="1.6"/><circle cx="287" cy="26" r="4.5" fill="#ff4a25"/>'
  +'<g transform="rotate(-2 140 145)"><rect x="20" y="102" width="252" height="96" rx="10" fill="#0f161e"/><rect x="14" y="96" width="252" height="96" rx="10" fill="#fcfdff" stroke="#0f161e" stroke-width="2"/>'
  +'<text x="30" y="119" font-family="ui-monospace,Menlo,monospace" font-size="10" fill="#54626f">第 1 轮 · 语音 0:11 · L2</text>'
  +'<text x="30" y="148" font-size="15.5" font-weight="700" fill="#0f161e">客户邮件写预算 12 万元。</text>'
  +'<text x="30" y="174" font-size="12" font-weight="700" fill="#ff4a25">→ 预算 冲突 · 两个金额</text></g>'
  +'<g transform="rotate(3 323 223)"><rect x="238" y="170" width="182" height="118" rx="12" fill="#0f161e"/><rect x="232" y="164" width="182" height="118" rx="12" fill="#1d49ff" stroke="#0f161e" stroke-width="2"/>'
  +'<text x="250" y="190" font-family="ui-monospace,Menlo,monospace" font-size="11" fill="#ffffff" opacity=".72">销售记录</text>'
  +'<text x="250" y="236" font-size="34" font-weight="800" fill="#ffffff" letter-spacing="-1">20 万</text>'
  +'<text x="250" y="260" font-size="12" fill="#ffffff" opacity=".8">客户邮件 12 万</text></g>'
  +'<g transform="rotate(-11 338 172)"><circle cx="338" cy="172" r="32" fill="#e7ecf4" stroke="#ff4a25" stroke-width="3"/><circle cx="338" cy="172" r="26" fill="none" stroke="#ff4a25" stroke-width="1.2"/>'
  +'<text x="338" y="170" text-anchor="middle" font-size="16" font-weight="800" fill="#ff4a25">冲突</text>'
  +'<text x="338" y="186" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-size="8.5" fill="#ff4a25">待确认</text></g>'
  +'</svg>'
}
function draw(){
 $('figure').innerHTML=heroFigure()
 cfg.stats.forEach(([n,t])=>{const v=el('div',t);v.prepend(el('strong',n));$('stats').append(v)})
 Object.entries(cfg.rules).forEach(([k,v])=>$('rules').append(el('b',k),el('span',v)))
 $('example').textContent=cfg.samples[0][1]
 renderCases()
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
 for(const k of ['reset','clear','local','help','mmVoice','mmImg','mmFile','mmSample']){const n=$(k);if(n)n.disabled=!!busy}
 draft.disabled=!!busy
}
function renderBot(h){
 const box=$('bot');if(!box)return
 box.replaceChildren()
 if(!h){box.hidden=true;return}
 box.hidden=false
 const turn=h.turns.at(-1)||''
 const last=view===historyLog.length-1
 const u=el('div','','msg user')
 const whoLabel='我 · '+(h.media&&h.media.idx===h.turns.length-1?h.media.tag:'')+'飞书消息'
 u.append(el('span',whoLabel,'who'),el('p',turn.length>80?turn.slice(0,80)+'…':turn))
 const b=el('div','','msg bot')
 const head=el('div','','msghead')
 head.append(el('span','◆','avatar'),el('b','人机交接 · 商机助手'),el('small','生成式 UI 卡片','muted'))
 b.append(head,el('p',h.result.headline+'。'+h.result.next))
 const miss=h.result.items.filter(x=>['待核','冲突'].includes(x.state)).slice(0,3)
 if(miss.length&&last){
  const chips=el('div','','chips')
  miss.forEach(x=>chips.append(btn(x.title==='预算'?'确认预算为…':'补 '+x.title+'：',()=>{
   if(editing>=0)return note('请先完成或取消修订。')
   draft.value=x.title==='预算'?'确认预算为':' '+x.title+'：';draft.oninput();draft.focus();note('已填入开头，接着写完整就行。')
  })))
  b.append(el('small','补一句就能重算：'),chips)
 }
 box.append(u,b)
}
function render(){
 const exists=historyLog.length>0
 $('hero').hidden=$('samples').hidden=exists
 $('session').hidden=!exists
 mode()
 $('output').replaceChildren();$('versions').replaceChildren()
 if(!exists){
  renderBot(null);renderFields(null);renderTools(null)
  $('agState').textContent='待命';$('agDot').classList.remove('live')
  $('agMsg').textContent='把拜访纪要、语音或截图交给右侧。每一步工具调用和字段去向，我会记在这里。'
  return
 }
 $('ref').textContent='#'+task.slice(0,6)
 historyLog.forEach((h,i)=>$('versions').append(btn('V'+(i+1),()=>{view=i;render()},i===view?'active':'')))
 const h=historyLog[view],out=$('output')
 out.append(el('small',h.where+' · '+(view===historyLog.length-1?'当前版本':'历史版本 · 新补充将接在最新版后')))
 h.turns.forEach((t,i)=>{
  const src=h.media&&h.media.idx===i?h.media.tag:''
  const block=el('details');block.append(el('summary','第 '+(i+1)+' 轮　'+src+t.slice(0,45)+(t.length>45?'…':'')),el('pre',t))
  if(view===historyLog.length-1)block.append(btn('修订这轮输入',()=>{if(busy)return;const go=()=>{editing=i;draft.value='';fill(t);mode()};if(draft.value)ask('开始修订？','将替换尚未提交的输入。',[['继续',go]]);else go()}))
  out.append(block)
 })
 out.append(el('h2',h.result.headline))
 const strength={'有记录':3,'推断':2,'冲突':2,'待核':1}
 for(const row of h.result.items){
  const block=el('details','','fcard '+row.state),title=el('summary','','entry')
  const warn=['待核','差异','冲突'].includes(row.state)
  title.append(el('span',row.state,'tag'+(warn?' warn':'')),el('b',row.title),el('span',row.value,'value'))
  const n=strength[row.state]||1,ev=el('span','','ev')
  ev.title='证据强度：'+({3:'原文直述',2:'规则推断',1:'待核实'}[n])
  for(let k=0;k<3;k++)ev.append(el('i','',k<n?'on':''))
  title.append(ev)
  block.append(title,el('p',row.detail))
  if(row.raw)block.append(el('blockquote',row.ref+'\n'+row.raw))
  if(row.fix&&view===historyLog.length-1)block.append(btn('补充到输入框',()=>{if(editing>=0)note('请先完成或取消修订');else fill(row.fix)}))
  out.append(block)
 }
 out.append(el('p',h.result.next,'next'))
 renderBot(h);renderFields(h);renderTools(h.steps)
 $('agState').textContent='已完成 · 本机规则'
 $('agDot').classList.remove('live')
 $('agMsg').textContent=h.result.headline+'。'+h.result.next
 draft.placeholder='追加材料，或展开上方条目查看原文并修订…'
}
function stop(){
 if(busy){busy.abort();busy=null;$('agState').textContent='已停止';$('agDot').classList.remove('live');mode();note('已停止，本轮未保存。')}
}
async function send(){
 if(busy){stop();return}
 if(historyLog.length>=40){note("已到 40 个版本上限，请先导出并结束任务。");return}
 if(!draft.value.trim()){note('请先输入材料，或选择一条示例。');draft.focus();return}
 const turns=[...(historyLog.at(-1)?.turns||[])]
 if(editing>=0)turns[editing]=draft.value;else turns.push(draft.value)
 const payload={project,task,turns}
 const runMedia=media?{kind:media.kind,duration:media.duration}:null
 const controller=busy=new AbortController()
 mode();note('正在调用工具…')
 $('agState').textContent='运行中';$('agDot').classList.add('live')
 const timer=setTimeout(()=>controller.abort(),12000)
 try{
  const local=$('local').checked
  let result
  if(local)result=run(payload)
  else{
   const r=await fetch('/api/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal})
   result=await r.json()
   if(!r.ok)throw Error(result.error||'接口暂不可用')
   if(result.task!==task||result.project!==project||result.revision!==turns.length||!Array.isArray(result.items))throw Error('响应与当前任务不一致，重试或切换本机处理')
  }
  if(busy!==controller)return
  const steps=buildSteps(result,turns,runMedia)
  await playTools(steps,controller.signal)
  if(busy!==controller)return
  const mediaTag=media?(media.kind==='audio'?'🎤 语音 '+fmtDur(media.duration)+' · ':'▧ 图片 · '):''
  const srcIdx=(!editing&&mediaTag)?turns.length-1:-1
  const entry={version:historyLog.length+1,turns,result,where:local?'本机计算':'接口计算',steps,media:srcIdx>=0?{tag:mediaTag,idx:srcIdx}:null}
  historyLog.push(entry)
  view=historyLog.length-1;editing=-1;draft.value='';draft.oninput();note('');clearMedia();render()
  $('session').scrollIntoView()
  return entry
 }catch(e){
  if(busy===controller){
   $('agState').textContent='待命';$('agDot').classList.remove('live');renderTools(null)
   note(controller.signal.aborted?'请求超时，输入已保留。可重试或改用本机处理。':e instanceof TypeError||e instanceof SyntaxError?'服务不可用。请重试或勾选本机处理。':e.message)
  }
  return null
 }finally{clearTimeout(timer);if(controller===busy){busy=null;mode()}}
}
function download(csv=false){
 const h=historyLog[view]
 if(!h)return
 const quote=x=>{let v=String(x??'');if(/^\s*[=+@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'}
 const data=csv?'\uFEFF'+[['项目','状态','结果','说明','位置','材料'],...h.result.items.map(x=>[x.title,x.state,x.value,x.detail,x.ref,x.raw])].map(line=>line.map(quote).join(',')).join('\r\n'):JSON.stringify({task,project,history:historyLog},null,2)
 const a=el('a');a.href=URL.createObjectURL(new Blob([data],{type:csv?'text/csv':'application/json'}));a.download=project+'-'+task.slice(0,6)+(csv?'-v'+(view+1)+'.csv':'.json');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function end(){
 stop();clearMedia();fileSeq++;task=crypto.randomUUID();historyLog=[];editing=view=-1;draft.value='';draft.placeholder=cfg.prompt;draft.oninput();$('local').checked=true;$('ref').textContent='';setMmState('mmFileSt','未附加',false);render();note('已清空本次任务。');window.scrollTo(0,0)
}
$('send').onclick=send
$('clear').onclick=()=>{draft.value='';draft.oninput();note('')}
$('reset').onclick=()=>{editing=-1;$('clear').click();mode()}
$('leave').onclick=()=>{stop();ask('结束并清空任务？','当前页面的所有版本和未提交内容将被清除。导出仅包含已提交的材料。',[['导出全部并退出',()=>{download();end()},'primary'],['直接清空',end]])}
$('export').onclick=()=>ask('导出核对记录','文件包含原文，请妥善保管。',[['当前版本 CSV',()=>download(true)],['全部版本 JSON',()=>download()]])
$('local').onchange=()=>note($('local').checked?'仅在本机计算。':'提交后会将所有轮次的原文发往本站接口。请先脱敏。')
$('help').onclick=()=>ask('输入格式',cfg.how,[['查看全部规则',()=>$('guide').scrollIntoView()]])
$('mmVoice').onclick=()=>$('voiceFile').click()
$('mmImg').onclick=()=>$('imgFile').click()
$('mmFile').onclick=()=>$('file').click()
$('mmSample').onclick=()=>useVoiceSample()
$('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 if(file.size>80000||!/\.(txt|csv|tsv|md)$/i.test(file.name))return note('请选择不超过 80 KB 的纯文本文件。')
 const seq=++fileSeq
 try{const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
 if(seq===fileSeq){if(text.length>20000||!text.trim())note('文件为空或超过 2 万字符。');else{fill(text);setMmState('mmFileSt',file.name.slice(0,14),true)}}}
 catch{note('请将文件另存为 UTF-8 文本。')}
}
$('voiceFile').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f||busy)return
 if(f.size>20*1024*1024)return note('音频请控制在 20 MB 以内。')
 if(media&&media.kind==='image')clearMedia()
 note('正在读取语音波形…')
 const url=URL.createObjectURL(f)
 const info=await audioInfo(url)
 setAudio(f.name,url,info)
 draft.focus()
 note('已附加语音 '+fmtDur(media.duration)+'。公开版不连语音服务：把转写稿贴入下方，再点「整理商机」。')
}
$('imgFile').onchange=e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f||busy)return
 if(!/^image\//.test(f.type))return note('请选择图片文件（表格截图、白板照等）。')
 if(media)clearMedia()
 media={kind:'image',name:f.name,url:URL.createObjectURL(f)}
 renderMedia();draft.focus()
 setMmState('mmImgSt','已附加',true);setMmState('mmVoiceSt','未附加',false)
 note('已附加图片。公开版不跑 OCR：请把图中文字贴进下方输入框。')
}
/* ---------- 案例库、能力边界与自动演示 ---------- */
function renderCases(){
 const grid=$('caseGrid')
 if(grid){
  grid.innerHTML=CASES.map(c=>{
   const k=c.kind==='公开公告改写'?'pub':c.kind==='对抗样例'?'adv':''
   return '<article class="casecard'+(k==='adv'?' adv':'')+'"><div class="cchead"><span class="ctag '+k+'">'+c.kind+'</span><span class="cshort">'+c.short+'</span></div><h4>'+c.title+'</h4><pre class="ctext">'+esc(c.text)+'</pre><p class="clook">看点：'+esc(c.look)+'</p><p class="csrc">来源：'+(c.href?'<a href="'+c.href+'" target="_blank" rel="noopener">'+esc(c.src)+' ↗</a>':esc(c.src))+'</p><div class="cacts"><button data-load="'+c.id+'">载入输入框</button><button class="primary" data-run="'+c.id+'">▶ 演示它</button></div></article>'
  }).join('')
  grid.onclick=e=>{
   const b=e.target.closest('button');if(!b||busy||demoRunning)return
   if(b.dataset.load){const c=CASES.find(x=>x.id===b.dataset.load);if(c)fill(c.text)}
   if(b.dataset.run)runCase(b.dataset.run)
  }
 }
 const s=$('samples')
 if(s){
  s.replaceChildren(el('span','试试案例'))
  CASES.forEach(c=>s.append(btn(c.short+' ↗',()=>fill(c.text))))
  const d=btn('▶ 自动演示','')
  d.className='demo';d.title='3 个案例连播：南湾制造 → 罗田询价 → 星河科技'
  d.onclick=()=>demoAll()
  s.append(d)
 }
}
function renderCap(){
 const box=$('capGrid')
 if(box)box.innerHTML=CAPS.map(c=>'<div class="caprow"><div class="capstage"><b>'+c.stage+'</b><small>'+c.nowTag+'</small></div><div class="capcol"><b>现在</b>'+c.now+'</div><div class="capcol open"><b>如果不受限</b>'+c.open+'</div><div class="capcol line"><b>硬边界</b>'+c.line+'</div></div>').join('')
 const h=$('hardLines')
 if(h)h.innerHTML=HARD.map(x=>'<div class="hardline"><b>'+x[0]+'</b><span>'+x[1]+'</span></div>').join('')
}
function renderLab(){
 const box=$('labGrid');if(!box)return
 let pass=0,lim=0
 box.innerHTML=LAB.map((x,i)=>{
  let line=''
  try{
   const r=analyze(x.turns),b=r.items.find(y=>y.title==='预算')
   line=r.headline+' ｜ 预算：'+b.state+' · '+b.value
  }catch(e){line='已拦截：'+e.message}
  const ok=x.verdict==='通过';ok?pass++:lim++
  return '<div class="labcard"><div class="labhead"><b>'+(i+1)+' · '+x.t+'</b><span class="vd '+(ok?'ok':'lim')+'">'+x.verdict+'</span></div><pre>'+esc(x.turns.join('\n— 下一轮 —\n'))+'</pre><div class="labout">实测：'+esc(line)+'</div><p class="labnote">'+esc(x.note)+'</p></div>'
 }).join('')
 $('labSummary').textContent='8 条样例：规则能独立处理 '+pass+' 条；'+lim+' 条需要更强的解析（格式归一化 / 语义理解），现在会保守挂起，不会猜。'
}
let demoRunning=false,demoAbort=false
function demoBar(txt){
 const b=$('demoBar');if(!b)return
 if(!txt){b.hidden=true;return}
 b.hidden=false;$('demoStep').textContent=txt
}
async function runCase(id){
 const c=CASES.find(x=>x.id===id)
 if(!c||busy)return
 if(historyLog.length||draft.value.trim())end()
 draft.value=c.text;draft.oninput();note('已载入案例：'+c.title)
 $('desk').scrollIntoView({block:'start',behavior:reduced()?'auto':'smooth'})
 await sleep(reduced()?0:200)
 return await send()
}
async function demoAll(){
 if(busy||demoRunning)return
 demoRunning=true;demoAbort=false
 const seq=['c1','c4','c2']
 for(let i=0;i<seq.length;i++){
  if(demoAbort)break
  const c=CASES.find(x=>x.id===seq[i])
  demoBar('演示 '+(i+1)+' / '+seq.length+' · '+c.title)
  await runCase(seq[i])
  if(!historyLog.length)break
  if(i<seq.length-1)await sleep(2600)
 }
 demoBar('');demoRunning=false;demoAbort=false
}
$('demoAll').onclick=()=>demoAll()
$('demoStop').onclick=()=>{demoAbort=true;if(busy)stop();demoBar('')}

draft.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();send()}}
window.onbeforeunload=e=>{if(historyLog.length||draft.value.trim()){e.preventDefault();e.returnValue=true}}
draw();renderCap();renderLab();mode();renderTools(null);renderFields(null);renderApis();loadApis()
const VOICE_SAMPLE='data:audio/mp4;base64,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bWUAAAAAaVR1blNNUEIAAACEZGF0YQAAAAEAAAAAIDAwMDAwMDAwIDAwMDAwODQwIDAwMDAwMzc1IDAwMDAwMDAwMDAwM0RDNEIgMDAwMDAwMDAgMDAwMDAwMDAgMDAwMDAwMDAgMDAwMDAwMDAgMDAwMDAwMDAgMDAwMDAwMDAgMDAwMDAwMDAgMDAwMDAwMDAAAAheZnJlZQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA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'
