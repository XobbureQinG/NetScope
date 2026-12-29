"use strict";
// All motion uses the player's fractional position, including pauses and single steps.
const blue='#255dec',red='#ce3344',green='#00866a',orange='#ba5900',purple='#8245c6'
const colors=[blue,green,purple],shade=n=>colors[(n-1)%3],distance=n=>n===16?'∞ (16)':n
const sourceColor=h=>colors[['A','B','C'].indexOf(h)]
const ttlOf=w=>w?.[4]>>>8
const chip=(label,value,c=blue)=>'<span class="fact">'+label+' <strong style="color:'+c+'">'+value+'</strong></span>'
const meter=(label,n,total,c)=>'<div class="meter"><span>'+label+'</span><i><b style="width:'+100*n/total+'%;background:'+c+'"></b></i><strong>'+n+' B</strong></div>'
const at=([x,y])=>'left:'+x+'%;top:'+y+'%'
function resultOf(e,s){
 if(!e||scene===7)return ''
 if(/丢弃|丢失|交付失败|数据未交付|网络不可达|清空缓冲区/.test(e.action))return 'drop'
 if(s.received)return s.failure?'error':'pass'
 if(/校验通过|数据已交付|收到数据报|重组成功|完整交付/.test(e.action))return 'pass'
 return ''
}
function packetInfo(e,s,result){
 let color=blue,label='IPv4 #'+e.packet
 if(e.type==='ARP'){color=orange;label='ARP '+(s.arp?.操作码===2?'应答':'请求')}
 if(scene===2&&s.flood)label=e.type
 if(scene===0)label='IPv4 · TTL '+ttlOf(s.w)
 if(scene===3)label='TTL '+(e.action.includes('耗尽')?0:ttlOf(s.w))
 if(scene===4&&!s.icmp){
 label=s.done?'完整报文':s.part?'分片 '+s.part+' · '+s.w[1]+' B':v.len+' B'
 if(s.part)color=shade(s.part)
 }
 if(s.icmp){
 let tc=s.icmp[0]
 label=({2048:'Ping 请求',0:'Ping 应答',2816:'TTL 超时',768:'网络不可达',772:'禁止分片'})[tc]
 color=({2048:blue,0:green,2816:orange,768:red,772:purple})[tc]
 if(e.action.includes('耗尽'))label='TTL 0'
 else if(e.to)label+=' · '+ttlOf(s.w)
 }
 if(scene===6){label=e.from+' → '+e.to+' · '+s.metric;color=s.poison?orange:s.metric===16?red:blue}
 if(result==='drop')color=red
 if(result==='pass')color=green
 if(s.phase==='错误注入')color=orange
 return {label,color}
}
function ripPath(s){
 if(!s.r||s.kind!=='stable')return []
 return s.down?['R1-R2','R2-R3','R3-N']:['R1-R3','R2-R3','R3-N']
}
let motion=[],effects=[]
function drawScene(e,s){
 const box=el('canvas'),result=resultOf(e,s),off=scene===2&&v.off?['B','C','D','E'][v.target]:''
 const rip=scene===6,queue=scene===7,activePath=ripPath(s)
 const info=e?packetInfo(e,s,result):{}
 box.className='topo lab'+scene+([1,2,3,6,7].includes(scene)?' multi':'')
 const links=model.links.map(([a,b])=>{
 let broken=s.down&&a==='R1'&&b==='R3',offline=off===a||off===b
 let active=s.flood?b==='S1'&&a!=='A':e&&[a,b].includes(e.from)&&[a,b].includes(e.to)
 let c=broken?red:offline?'#a5aab2':activePath.includes(a+'-'+b)?green:active?info.color:'var(--wire)'
 let [x,y]=pos[a],[u,z]=pos[b]
 return '<line x1="'+x+'%" y1="'+y+'%" x2="'+u+'%" y2="'+z+'%" stroke="'+c+'" stroke-width="'+(active||broken||c===green?4:2)+'" '+(broken||offline?'stroke-dasharray="6 7"':'')+'/>'
 }).join('')
 const nodes=model.nodes.map(a=>{
 let hot=(s.changed?.includes(a)||e?.from===a||e?.to===a),status=a===off?'offline':hot?result||'hot':''
 let badge=''
 if(rip&&s.r?.[a]){
 let [n,h]=s.r[a]
 badge='<small>距离 '+distance(n)+(n===16?'':' · '+(n===1?h:'经 '+h))+'</small>'
 }
 if(queue&&['A','B','C'].includes(a))badge='<small style="color:'+sourceColor(a)+'">'+(s.kind==='cut'?v.rate+' → ':'')+(s.rate??v.rate)+' Mbps</small>'
 if(queue&&a==='R1')badge='<small>等待 '+(s.q?.length||0)+' / '+v.cap+'</small>'
 if(queue&&a==='R2')badge='<small>'+v.out+' Mbps</small>'
 return '<button class="device '+status+'" style="'+at(pos[a])+'" onclick="inspect(\''+a+'\')">'+icon(a)+'<b>'+a+(a===off?' × 离线':'')+'</b>'+badge+'</button>'
 }).join('')
 box.innerHTML='<svg>'+links+'</svg>'+nodes+(s.down?'<b class="break">× 断链</b>':'')
 motion=[];effects=[]
 function fly(from,to,label,color,kind='',id=null,delay=0){
 let p=document.createElement('button')
 p.className='flight '+kind;p.style.setProperty('--ink',color)
 p.textContent=label
 if(kind==='drop'){p.innerHTML='<b class="cross" data-fx="cross">×</b> '+label.replace(/^[✕×] /,'')}
 if(id===null&&!el('packet'))p.id='packet'
 p.onclick=()=>kind==='signal'?drawer('R1 拥塞反馈','<p>达到 '+Math.ceil(.8*v.cap)+' 包的阈值，通知 '+to+' 在下个 5 ms 控制周期降速。</p>'):id===null?inspect('报文'):inspectPacket(id)
 p.onpointerenter=()=>{if(playing&&!hover){hover=true;controls()}}
 p.onpointerleave=()=>{if(hover){hover=false;last=performance.now();controls()}}
 box.appendChild(p);motion.push({p,from,to,kind,delay})
 }
 if(queue&&e){
 if(s.kind==='signal'){
 for(let h of ['A','B','C'])fly('R1',h,'⚠ 降速',orange,'signal')
 }else{
 for(let h of ['A','B','C']){
 let group=s.batch.filter(p=>p.from===h)
 let count=Math.min(group.length,Math.ceil(s.rate/2),3)
 for(let j=0;j<count;j++){
 let item=group[group.length-1-j]
 fly(h,'R1',h+item.id,sourceColor(h),'dot',item.id,j*.22)
 }}
 let out=s.batch.filter(p=>p.end!=null)
 if(out.length)fly('R1','R2','→ #'+out.at(-1).id,green,'dot delivered',out.at(-1).id)
 if(s.drops){let lost=s.batch.find(p=>p.drop);fly('R1','','× 丢弃 '+s.drops,red,'drop',lost.id)}
 }
 }else if(e&&(!rip||s.kind==='ad')&&s.phase!=='empty'&&s.phase!=='timeout'&&e.type!=='AND'){
 let targets=s.flood?[e.to,...['B','C','D','R1'].filter(h=>h!==e.to)]:[e.to]
 for(let h of targets)fly(e.from,h,(result==='pass'?'✓ ':result==='drop'?'✕ ':'✉ ')+info.label,info.color,result||(s.phase==='错误注入'?'warn':''))
 }
 if(scene===0)el('stage').innerHTML=headerStage(e,s)
 if(scene===2)el('stage').innerHTML=chip('当前目标',off?off+' 离线':['B','C','D','E'][v.target],off?red:blue)+chip('A 的 ARP 映射',Object.keys((e?s:carry).cache?.A||{}).length+' 条')+chip('S1 已学习',Object.keys((e?s:carry).table||{}).length+' 个端口')+'<span>换目标保留已学习的表项</span>'
 if(scene===3)el('stage').innerHTML=hopStage(e,s)
 if(scene===4)el('stage').innerHTML=s.icmp?icmpStage(e,s):fragStage(e,s)
 if(scene===5)el('stage').innerHTML=icmpStage(e,s)
 if(rip)el('stage').innerHTML=ripStage(e,s)
 if(queue)el('stage').innerHTML=queueStage(e,s)
 for(let x of document.querySelectorAll('[data-fx]')){
 let frames=effectsFor(x)
 let anim=x.animate(frames,{duration:1000,fill:'both',easing:'ease-in-out'})
 anim.pause();effects.push(anim)
 }
 move()
}
function effectsFor(x){
 switch(x.dataset.fx){
 case 'cross':return [{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)',offset:.28},{clipPath:'inset(0)'}]
 case 'split':return [{gap:'0px',background:'#255dec'},{gap:'12px',background:'transparent'}]
 case 'join':return [{gap:'16px',opacity:1},{gap:'0px',opacity:1,offset:.62},{gap:'0px',opacity:0}]
 case 'slice':return [{transform:'translateY(-12px)',opacity:.35},{transform:'none',opacity:1}]
 case 'merge':return [{letterSpacing:'4px',transform:'scaleX(.82)'},{transform:'none',letterSpacing:'0'}]
 case 'out':return [{opacity:1},{opacity:0,transform:'translateY(22px) rotate(6deg)'}]
 case 'shift':return [{transform:'translateX(-14px)'},{transform:'translateX(0)'}]
 default:return [{opacity:.4,transform:'scale(.85)'},{opacity:1,transform:'scale(1.08)',offset:.45},{transform:'scale(1)',opacity:1}]
 }
}
function move(){
 const box=el('canvas'),w=box.clientWidth,h=box.clientHeight
 if(!w)return
 for(let a of effects)a.currentTime=f*1000
 for(let {p,from,to,kind,delay} of motion){
 let [x,y]=pos[from],u=x*w/100,z=y*h/100,k=f
 let half=p.offsetWidth/2,tx=0,ty=0,opacity=1,angle=0
 if(to){
 if(kind.includes('delivered')){
 let middle=pos.R2
 if(k>.5){[x,y]=middle;to='服务器';k=2*k-1}else k*=2
 u=x*w/100;z=y*h/100
 }
 let dx=pos[to][0]*w/100-u,dy=pos[to][1]*h/100-z
 let pad=Math.min(.49,Math.abs(dx)>90?(half+51)/Math.abs(dx):54/Math.max(1,Math.abs(dy)))
 if(delay){k-=delay;if(k<0)opacity=0}
 if(scene===7&&kind==='dot'){
 let shift=delay/.22
 pad=.19
 k=k*.43+.57-.28*shift
 opacity=1
 }
 let t=pad+(1-2*pad)*Math.max(0,k)
 u+=t*dx;z+=t*dy
 if(scene===3&&Math.abs(dx)<2*(half+61)){
 u=x*w/100+(.38+.24*k)*dx
 z=(Math.max(y,pos[to][1])>60?h-15:15)
 }else if(scene!==6&&Math.abs(dx)<2*(half+61)&&scene!==7){
 u=x*w/100+(.17+.66*k)*dx
 z=(dy===0?y*h/100-68:(Math.min(y,pos[to][1])<40?Math.max(y,pos[to][1])*h/100+68:Math.min(y,pos[to][1])*h/100-68))
 }
 if(scene===6&&Math.abs(dx)<1)u+=110
 if(scene===6&&Math.abs(dx)<1)p.textContent=(dy>0?'↓ ':'↑ ')+p.textContent.replace(/^[✉↓↑] /,'')
 }else{
 let side=x>=65?-1:1
 u+=side*(half+50)
 if(scene===7)z+=65
 if(scene===2&&from==='R1')z-=64
 if(kind==='drop'){
 let fall=Math.max(0,(f-.34)/.66)
 ty=fall*fall*65;angle=fall*32;opacity=1-fall
 }
 if(kind==='pass'){tx=-side*f*(half+45);opacity=1-f}
 if(kind==='drop'&&scene!==7&&f<.28)tx=3*Math.sin(f*75)
 }
 if(scene===7&&kind==='signal')z+=to==='A'?-16:to==='C'?16:0
 if(scene===5&&current()?.action.startsWith('新建')){opacity=Math.min(1,k*2);ty=-(1-opacity)*45}
 p.style.left=Math.max(half+3,Math.min(w-half-3,u))+'px'
 p.style.top=z+'px';p.style.opacity=opacity
 p.style.transform='translate(-50%,-50%) translate('+tx+'px,'+ty+'px) rotate('+angle+'deg)'
 p.style.visibility=opacity<.03?'hidden':'visible'
 }
}
function headerStage(e,s){
 let sent=header(v.len+20,v.mode===3?v.ttl^1:v.ttl,v.id,0,v.src,v.dst,[17,6,1][v.proto])
 let changed=s.byte||s.w&&ttlOf(s.w)!==v.ttl
 let ready=s.phase==='封装完成'||e?.from==='B'
 return chip('传输条件',el('mode').value)+chip('TTL',changed&&!s.byte?v.ttl+' → '+ttlOf(s.w):v.ttl,changed&&!s.byte?orange:blue)+chip('数据首字节',s.byte?'00 → 01':'00',s.byte?orange:blue)+chip('发送校验和',ready?hex(sent[5]):'待计算')+(s.phase==='校验结束'?chip('接收端',checksum(s.w)?'✕ 首部错误，丢弃':s.byte?'✓ 首部通过，数据已变':'✓ 校验通过',checksum(s.w)?red:green):'')
}
function hopStage(e,s){
 let ttl=s.w?ttlOf(s.w):v.ttl,old=ttlOf(e?.before.w)
 if(e?.action.includes('耗尽'))ttl=0
 return chip('当前路径',s.hops?.map(h=>h[0].split(' ')[0]).concat(s.hops.at(-1)[0].split(' ').at(-1)).join(' → ')||'等待发送')+'<b data-fx="pulse">'+chip('TTL',old&&ttl!==old?old+' → '+ttl:ttl,ttl?blue:red)+'</b>'+chip('最长匹配',s.next?'/'+s.best+' 经 '+s.next:'—')
}
function icmpStage(e,s){
 const tc=s.icmp?.[0],reply=tc!==undefined&&tc!==2048,expired=s.failure==='TTL 耗尽'&&!reply
 let old=ttlOf(e?.before.w),ttl=expired?0:s.w?ttlOf(s.w):[64,1,2,64,64][v.mode]
 let verdict=reply?(s.failure||'回送应答'):s.failure||'回送请求'
 let color=reply?(s.failure?orange:green):s.failure?red:blue
 let path=reply?{B:'B → R2 → R1 → A',R2:'R2 → R1 → A',R1:'R1 → A'}[s.src===B?'B':s.src==='10.0.0.2'?'R2':'R1']:'A → R1 → R2 → B'
 return chip(reply?'返回':'请求路径',path,color)+chip(reply?'新报文':'原包',verdict,color)+'<b data-fx="pulse">'+chip('TTL',old&&old!==ttl&&e?.to||expired?old+' → '+ttl:ttl,expired?red:blue)+'</b>'+(tc!==undefined?chip('类型 / 代码',(tc>>8)+' / '+(tc&255),color):'')+
 (v.mode===4||scene===4?chip('DF = 1',(scene===4?v.len:2000)+' B > '+v.m2+' B',red):'')+
 (s.received?'<b class="verdict" style="color:'+color+'">'+(s.failure?'⚠ 原包未交付，收到来自 '+s.src+' 的差错通知':'✓ A 收到应答，往返成功')+'</b>':'')
}
function fragStage(e,s){
 const parts=s.parts||[],phase=s.phase,joined=phase==='joined'
 const whole='<div class="strip" '+(joined?'data-fx="merge"':'')+'><b>首部 20 B</b><span style="flex:1;background:'+(joined?green:blue)+'">数据 '+(v.len-20)+' B</span></div>'
 if(joined&&parts.length>1){
 const layer='<div class="strip mosaic" data-fx="join">'+parts.map(p=>'<em style="flex:'+Math.max(1,p.n)+';background:'+shade(p.no)+'"></em>').join('')+'</div>'
 return '<div class="workbench"><b>B　按偏移拼接 · 完整数据报 '+v.len+' B · ID '+v.id+'</b><div class="joiner">'+whole+layer+'</div></div>'
 }
 if(!phase||joined)return '<div class="workbench"><b>'+(joined?'B　✓ 完整数据报':'A　原始数据报')+'　'+v.len+' B　 ID '+v.id+'</b>'+whole+'</div>'
 if(phase==='compare'||s.failure){
 let max=Math.max(v.len,v.m2)
 return '<div class="workbench"><b>R1 出口判断　'+(v.len<=v.m2?'允许直接转发':v.df?'DF = 1，禁止切分':'超过 MTU，需要分片')+'</b>'+meter('数据报',v.len,max,blue)+meter('出口 MTU',v.m2,max,v.len>v.m2?orange:green)+'</div>'
 }
 if(phase==='empty')return '<strong class="danger">✕ 已释放缓冲区，未交付上层</strong>'
 let cut=phase==='cut',wrap=phase==='wrap'
 let block=(p,show,head,recv=false)=>{
 let missing=recv&&s.lost===p.no
 return '<span class="'+(show?'':'blank')+(missing?' missing':'')+'" style="flex:'+Math.max(1,p.n)+';--tint:'+shade(p.no)+'" '+(cut?'data-fx="slice"':show&&recv&&p.no===s.part?'data-fx="pulse"':'')+' title="偏移 '+p.offset+'，MF '+p.mf+'">'+(head&&show?'<i data-fx="slice">20 B</i>':'')+(show?'#'+p.no+'　'+p.n+' B':missing?'✕ 缺片 '+p.no:recv?'等待 #'+p.no:'已发 #'+p.no)+'</span>'
 }
 const row=content=>'<div class="strip" '+(cut?'data-fx="split"':'')+' style="min-width:'+parts.length*115+'px">'+content+'</div>'
 return '<div class="workbench"><b>R1　'+(cut?'数据切分 · 不含首部':wrap?'封装 · 每片添加 20 B 首部':'待发送区')+'</b>'+row(parts.map(p=>block(p,!s.sent?.includes(p.no),!cut)).join(''))+
 (cut||wrap?'<p>'+parts.slice(0,5).map(p=>'#'+p.no+'　偏移 '+p.offset+' / MF '+p.mf+(wrap?' / 总长 '+(p.n+20)+' B':'')).join('　　 ')+'</p>':'<b>B　按偏移位置写入　'+s.buf.length+' / '+parts.length+(phase==='timeout'?'　⌛ 超时，释放已到分片':'')+'</b><div '+(phase==='timeout'?'data-fx="out"':'')+'>'+row(parts.map(p=>block(p,s.buf.includes(p.no),false,true)).join(''))+'</div>')+'</div>'
}
function ripStage(e,s){
 if(!s.r)return '目标网络 N　172.16.0.0/16　　直连距离 1，每跳加 1，16 表示不可达'
 if(s.kind==='ad'){
 let [path,old,m,c,reason]=s.rows.at(-1)
 return chip('通告',path)+chip('接收方旧值',distance(old))+chip('候选',m===16?'16（不可达）':m+' + 1 = '+c)+chip('判断',reason,c<old?green:orange)+
 (s.poison?'<strong class="warning">经 '+e.to+' 学到的路径，回告 16，本地仍为 '+s.r[e.from][0]+'</strong>':'<span>本轮结束时统一更新</span>')
 }
 if(s.kind==='stable')return '<b class="success">✓ '+(s.down?'重新收敛　R1 → R2 → R3 → N，距离 3':'初次收敛　R1、R2 均经 R3 到达 N，距离 2')+'</b>'
 return s.changed?.length?s.changed.map(a=>'<b data-fx="pulse">'+chip(a,distance(e.before.r[a][0])+' → '+distance(s.r[a][0])+'　下一跳 '+s.r[a][1],s.down&&s.r[a][0]===16?red:green)+'</b>').join(''):'R3 直连目标网络 N，等待邻居交换路由'
}
function queueStage(e,s){
 let q=s.q||[],limit=Math.ceil(v.cap*.8),status=q.length===v.cap?'缓冲已满':q.length>=limit?'拥塞预警':3*(s.rate??v.rate)>v.out?'输入超过出口':'出口容量充足'
 let slots=Array.from({length:v.cap},(_,i)=>{
 let n=q[q.length-1-i],h=s.sources?.[q.length-1-i]
 return n?'<button data-fx="shift" onclick="inspectPacket('+n+')" style="background:'+sourceColor(h)+'" title="主机 '+h+'，包 '+n+'">'+n+'</button>':'<span></span>'
 }).join('')
 let live=s.active?'<button style="background:'+sourceColor(s.inService.from)+'" onclick="inspectPacket('+s.active+')">#'+s.active+'</button>':'空闲'
 return '<div class="workbench"><div class="qhead"><b>R1　FIFO 等待区 '+q.length+' / '+v.cap+'</b>'+chip('输入 → 出口',3*(s.rate??v.rate)+' → '+v.out+' Mbps')+chip('累计丢弃',s.lost||0,s.lost?red:green)+chip('状态',status,q.length===v.cap?red:q.length>=limit?orange:green)+'</div><div class="lane"><b>入队 →</b><div class="slots">'+slots+'</div><b>→ 服务中</b>'+live+'</div><div class="qhead"><span style="color:'+blue+'">■ A</span><span style="color:'+green+'">■ B</span><span style="color:'+purple+'">■ C</span><span>流动信封为批次抽样，格内为包号</span><strong class="warning">'+(!v.feedback?'反馈关闭':s.signal==null?'触发阈值 '+limit+' 包':s.signal.toFixed(2)+' ms 触发 · '+(s.rate===v.rate?'等待控制周期':(5*(1+Math.floor(s.signal/5+1e-8)))+' ms 已减速'))+'</strong></div></div>'
}
function charts(){
 let states=model.events.slice(0,idx+1).map(e=>e.state)
 function plot(label,series,top,ref,c){
 let points=states.map(s=>[s.simTime/v.ms*300,66-series(s)/top*60])
 let path=points.map(([x,y])=>'H'+x+' V'+y).join(' ')
 return '<div><b>'+label+'</b><svg viewBox="0 0 300 78"><path d="M0 6H300 M0 36H300 M0 66H300" stroke="var(--line)"/>'+(ref?'<path d="M0 '+(66-ref/top*60)+'H300" stroke="'+orange+'" stroke-dasharray="4 4"/>':'')+'<path d="M0 '+(label.startsWith('输入')?66-v.rate*3/top*60:66)+' '+path+'" fill="none" stroke="'+c+'" stroke-width="2.5"/></svg><p>0 → '+v.ms+' ms</p></div>'
 }
 return '<div class="plots">'+plot('等待 / 容量 '+v.cap,s=>s.q.length,v.cap,Math.ceil(.8*v.cap),blue)+plot('输入 / 出口 '+v.out+' Mbps',s=>s.rate*3,Math.max(v.out,3*v.rate),v.out,green)+plot('累计丢包 '+(states.at(-1)?.lost||0),s=>s.lost,Math.max(1,states.at(-1)?.lost||0),0,red)+'</div><p>按批次采样，虚线分别表示 80% 阈值与出口容量。完成数按 R1 发出计，后续链路仅示意。</p>'
}
function compareQueue(){
 let rows=[[2,false,'正常'],[6,false,'过载'],[6,true,'反馈']].map(([rate,feedback,name])=>{
 let s=simulate(7,{rate,feedback,out:10,cap:20,ms:100}).events.at(-1).state
 return [name,s.count,s.done,s.q.length,s.lost,s.avg.toFixed(2)]
 })
 drawer('默认场景对照','<p>100 ms，等待容量 20，出口 10 Mbps。三组独立计算。</p>'+table('场景 到达 完成 等待 丢弃 平均等待ms',rows))
}
function decorate(){
 let e=current(),s=e?.state||{}
 if(scene===6){
 document.querySelectorAll('#data table:first-of-type tbody tr').forEach(tr=>tr.classList.toggle('updated',!!s.changed?.includes(tr.cells[0].textContent)))
 if(s.kind==='ad')el('data').querySelector('table:last-child tbody tr:last-child')?.classList.add('updated')
 }
 if(scene===7){
 el('data').querySelector('h2').insertAdjacentHTML('beforeend',btn('默认三组对比','compareQueue()'))
 el('data').querySelector('table').insertAdjacentHTML('afterend',charts())
 }
 if(scene===5&&e)el('data').insertAdjacentHTML('beforeend','<pre class="terminal">模拟 ping '+B+'\n'+(s.received?(s.failure?'来自 '+s.src+' 的差错通知：'+s.failure:'来自 '+B+' 的回复，收到回送应答'):e.action)+'</pre>')
 if(e&&resultOf(e,s)&&(s.w||s.frame))el('stage').insertAdjacentHTML('beforeend',btn('查看报文','inspect(\'报文\')'))
}
window.addEventListener('resize',()=>{if(current())move()})
