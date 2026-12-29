"use strict";
const $=s=>document.querySelector(s),el=id=>$('#'+id),btn=(s,fn,c='')=>'<button class="'+c+'" onclick="'+fn+'">'+s+'</button>'
const specs=[
{src:['源地址',A],dst:['目的地址','192.168.1.20'],len:['数据 B',1000,0,1480],ttl:['TTL',64,1,255],id:['标识',1,0,65535],proto:['上层协议',['UDP','TCP','ICMP']],mode:['传输条件',['正常发送','传输中 TTL 翻转','传输中数据翻转','发送前 TTL 翻转']]},
{mode:['实验模式',['等长划分','A → B 同网','A → C 跨网','A → C 错误掩码']],net:['原网络','192.168.1.0'],p:['原前缀',24,0,30],q:['目标前缀',26,0,30],num:['子网数',4,1,2**30],slide:['目标前缀滑块',26,0,30]},
{target:['目标',['B','C','D','E'],1],off:['目标离线',false],warm:['预置 ARP',false],known:['预置 MAC',false]},
{target:['目的主机',['B','C']],ttl:['TTL',64,1,255],len:['总长 B',1000,20,1500]},
{len:['总长 B',4000,20,65535],m1:['MTU 1',4500,68,65535],m2:['MTU 2',1500,68,65535],m3:['MTU 3',1500,68,65535],id:['标识',100,0,65535],df:['DF',false],order:['交付顺序',['顺序','末片优先']],loss:['丢片号 · 0 无',0,0,256]},
{mode:['ICMP 场景',['回送请求','TTL = 1','TTL = 2','R1 无路由','DF 禁止分片']],m2:['R1 出口 MTU',1500,68,1999]},
{mode:['拓扑预设',['正常收敛','稳定后断开 R1–R3']],limit:['轮次上限',8,1,20]},
{rate:['每台 Mbps',6,1,100],out:['出口 Mbps',10,1,100],cap:['等待容量',20,1,200],ms:['时长 ms',100,1,1000],feedback:['启用反馈',true]}]
let scene=0,model,v,idx=-1,f=0,playing=false,hover=false,last=0,raf=0,binary=false,page=0,routes=[],carry={},host='A',pos={}
const current=()=>model?.events[idx]
function fields(){
 $('form').innerHTML=Object.entries(specs[scene]).map(([k,[label,d,min,max]])=>{
 let select=Array.isArray(d),type=typeof d==='boolean'?'checkbox':typeof d==='string'?'text':k==='slide'?'range':'number'
 return '<label>'+label+(select?'<select id="'+k+'">'+d.map((o,j)=>'<option '+(min===j?'selected':'')+'>'+o+'</option>').join('')+'</select>':'<input id="'+k+'" type="'+type+'" '+(type==='checkbox'?d?'checked':'':'value="'+d+'"')+(max!==undefined?' min="'+min+'" max="'+max+'"':'')+'>')+'</label>'}).join('')
 if(scene===2)$('form').insertAdjacentHTML('beforeend',btn('再次发送','resend()')+btn('清空 ARP','clearOne(0)')+btn('清空 MAC','clearOne(1)'))
 if(scene===3){$('form').insertAdjacentHTML('beforeend','<div id="routes"></div>');drawRoutes()}
 if(scene===7)$('form').insertAdjacentHTML('beforeend',['正常','过载','反馈'].map((s,j)=>btn(s,'preset('+j+')')).join(''))
}
function preset(j){el('rate').value=j?6:2;el('feedback').checked=j===2;prepare()}
function drawRoutes(){
 el('routes').innerHTML=routes.map((r,j)=>'<input aria-label="启用路由 '+j+'" type="checkbox" '+(r.on?'checked':'')+'><input aria-label="路由 '+j+'" type="text">'+btn('×','editRoute('+j+')')).join('')+btn('＋ 静态路由','editRoute(-1)')
 routes.forEach((r,j)=>el('routes').children[j*3+1].value=r.text)
}
function editRoute(j){if(j<0)routes.push({on:true,text:'192.168.3.0/24 R2'});else routes.splice(j,1);drawRoutes();prepare()}
function openLab(i){
 scene=i;carry={};host='A';routes=routes0.map(text=>({text,on:true}));binary=false
 $('nav').innerHTML=names.map((s,j)=>btn('<b>0'+(j+1)+'</b>'+s,'openLab('+j+')',j===i?'active':'')).join('')
 $('h1').innerHTML='<b>EXP-0'+(i+1)+'</b>'+names[i];fields();prepare()
}
function clearOne(j){
 let s=current()?.state||model?.events[0].state
 if(!s)return
 carry={cache:j?s.cache:{},table:j?{}:s.table};el(j?'known':'warm').checked=false;prepare()
}
function resend(){let s=current()?.state;if(!s){toggle();return}if(s){carry={cache:s.cache,table:s.table};prepare();toggle()}}
$('form').oninput=e=>{
 let k=e.target.id
 if(scene===1){
 let p=+el('p').value,q=+el('q').value
 if(k==='num')q=p+Math.log2(+el('num').value)
 if(k==='slide')q=+el('slide').value
 if(k==='p'&&q<p)q=p
 if(Number.isInteger(q)&&q<=30&&q>=0){if(k!=='q'&&!(k==='p'&&!el('q').value))el('q').value=q;el('slide').value=q;if(k!=='num')el('num').value=2**(q-p)}
 }
 if(scene===2){if(k==='warm')delete carry.cache;if(k==='known')delete carry.table}
 prepare()
}
function read(){
 let obj={...carry}
 for(let [k,[label,d,min,max]] of Object.entries(specs[scene])){
 let x=el(k)
 if(scene===1&&k!=='mode'){x.parentNode.hidden=!!obj.mode;x.parentNode.style.display=obj.mode?'none':'';if(obj.mode)continue}
 obj[k]=Array.isArray(d)?x.selectedIndex:typeof d==='boolean'?x.checked:typeof d==='string'?x.value.trim():x.valueAsNumber
 if(max!==undefined)check(Number.isInteger(obj[k])&&obj[k]>=min&&obj[k]<=max,k,label+' 请输入 '+min+' 至 '+max+' 的整数')
 }
 if(scene===1&&!obj.mode)check(Number.isInteger(Math.log2(obj.num))&&obj.num===2**(obj.q-obj.p),'num','子网数须为 2 的幂，目标前缀须在原前缀至 /30 之间')
 if(scene===3){routes.forEach((r,j)=>{r.on=el('routes').children[j*3].checked;r.text=el('routes').children[j*3+1].value});obj.routes=routes}
 if(scene===4){let skip=obj.df||obj.len<=obj.m2;el('loss').disabled=skip;if(skip)el('loss').value=obj.loss=0}
 return obj
}
function prepare(){
 pause();closeDrawer();idx=-1;f=0;page=0;hover=false;model=null;el('err').textContent=''
 document.querySelectorAll('.bad').forEach(x=>x.classList.remove('bad'))
 lock(false)
 try{v=read();model=simulate(scene,v)}
 catch(e){if(!e.key)throw e;el(e.key).classList.add('bad');el('err').textContent=e.message}
 el('note').textContent=model?.note||''
 el('logic').innerHTML=model?model.links.map(([a,b],j)=>'<span data-link="'+a+'-'+b+'">'+a+' ─ '+(scene===4?[v.m1,v.m2,v.m3][j]+' B ─ ':scene===2&&b==='S1'?'P'+(j+1)+' ─ ':'')+b+'</span>').join('')+Object.entries(model.ips).map(([a,x])=>'<span><b>'+a+'</b> '+x+'</span>').join(''):''
 render()
}
function lock(yes){document.querySelectorAll('form input,form select,form button').forEach(x=>x.disabled=yes||x.id==='loss'&&(el('df').checked||+el('len').value<=+el('m2').value))}
function pause(){cancelAnimationFrame(raf);playing=false;hover=false}
function jump(j){pause();closeDrawer();idx=j;f=j<0?0:1;page=0;render()}
function toggle(){
 if(!model)return
 if(playing){pause();controls();return}
 closeDrawer()
 if(idx<0||f>=1){idx=idx===model.events.length-1?0:idx+1;f=0;page=0;render()}
 playing=true;last=performance.now();controls();raf=requestAnimationFrame(tick)
}
function tick(t){
 if(!playing)return
 if(!hover)f=Math.min(1,f+Math.max(0,t-last)*parseFloat(el('speed').value)/current().duration)
 last=t;move()
 if(f>=1){
 if(idx===model.events.length-1){pause();controls();return}
 idx++;f=0;page=0;render()}
 raf=requestAnimationFrame(tick)
}
function controls(){
 let n=model?.events.length||0,done=idx===n-1&&f===1
 el('play').textContent=playing?'Ⅱ 暂停':done?'↻ 重播':idx===-1?'▶ 开始':'▶ 继续'
 el('status').textContent=!model?'参数有误':hover?'悬停暂停':playing?'● 播放中':done?'已结束':idx<0?'准备就绪':'已暂停'
 el('prev').disabled=idx<0;el('next').disabled=!model||done;el('play').disabled=!model
 el('counter').textContent=(idx+1)+' / '+n;$('progress').max=n||1;$('progress').value=idx+1
 lock(idx>=0&&!done||playing)
}
el('play').onclick=toggle;el('prev').onclick=()=>jump(idx-1);el('next').onclick=()=>jump(idx>=0&&f<1?idx:idx+1)
el('stop').textContent='停止并编辑';el('stop').onclick=prepare;el('reset').onclick=()=>{carry={};prepare()}
function icon(a){
 let router=a.startsWith('R'),sw=a.startsWith('S')
 return '<svg viewBox="0 0 90 70">'+(router?'<path fill="#214cac" d="M9 24v21a36 15 0 0 0 72 0V24"/><ellipse cx="45" cy="24" rx="36" ry="16" fill="#4987fa"/><path stroke="white" stroke-width="3" fill="none" d="M27 17l36 14m0-6v6h-10M27 23v-6h10m26 0L27 31m10 0H27v-6m26-8h10v6"/>':sw?'<path fill="#4886db" d="M4 31l18-15h63L69 31"/><path fill="#153c7b" d="M4 31h65v21H4z"/><path fill="#2660b6" d="M69 31l16-15v21L69 52"/><path stroke="#8cf3dc" stroke-width="7" stroke-dasharray="6 4" d="M10 41h55"/>':a==='N'?'<rect x="5" y="12" width="80" height="46" rx="16" fill="#0b957f"/><text x="45" y="40" fill="white" text-anchor="middle">LAN</text>':'<path fill="#738eb7" d="M38 49h14l3 10h11v5H24v-5h11z"/><rect x="5" y="3" width="80" height="51" rx="6" fill="#203c65"/><rect x="10" y="8" width="70" height="39" rx="2" fill="#4484fa"/><path fill="#79c7ff" d="M10 47V8h58L32 47z"/><path stroke="white" stroke-width="3" fill="none" d="M30 19l9 8-9 8m13 0h15"/>')+'</svg>'
}
function layout(){
 let coords=scene===2?[[12,23],[12,75],[34,23],[34,75],[52,49],[70,49],[89,49]]:scene===3?[[8,48],[25,48],[44,23],[44,75],[63,48],[85,23],[85,75]]:scene===6?[[14,48],[42,75],[42,23],[83,23]]:scene===7?[[10,21],[10,76],[28,48],[48,48],[68,48],[88,48]]:scene===1?[[8,50],[25,50],[42,22],[57,55],[74,55],[91,55]]:null
 pos=Object.fromEntries(model.nodes.map((a,j)=>[a,coords?.[j]||[15+70*j/(model.nodes.length-1),50]]))
}
function canvas(){
 let e=current(),s=e?.state||{}
 if(!model){el('canvas').innerHTML='<div class="blocks">请修正上方标记的参数</div>';return}
 if(!model.nodes.length){
 let q=s.q??v.p
 el('canvas').innerHTML='<div class="blocks"><code>'+[v.p,q-v.p,32-q].map((n,j)=>'<b style="color:'+['#20467e','#1667ff','#9baacc'][j]+'">'+ip(v.net).toString(2).padStart(32,'0').slice([0,v.p,q][j],[v.p,q,32][j])+'</b>').join('')+'</code><div class="bar">'+divide(v.net,v.p,q,page).rows.map(r=>'<span style="flex:1">'+r[1]+'<br>/'+q+'</span>').join('')+'</div>掩码 '+addr(mask(q))+' · '+2**(q-v.p)+' 个子网</div>';return}
 layout()
 let lines=model.links.map(([a,b])=>{
 let active=s.flood?b==='S1'&&a!=='A':e&&[a,b].includes(e.from)&&[a,b].includes(e.to),down=s.down&&a==='R1'&&b==='R3'
 return '<line x1="'+pos[a][0]+'%" y1="'+pos[a][1]+'%" x2="'+pos[b][0]+'%" y2="'+pos[b][1]+'%" stroke="'+(down?'#db5656':active?'#3677f6':'#a9bfdb')+'" stroke-width="'+(active?4:2)+'" '+(down?'stroke-dasharray="5 8"':'')+'/>'}).join('')
 el('canvas').innerHTML='<svg>'+lines+'</svg>'+model.nodes.map(a=>'<button class="device '+(e?.from===a||e?.to===a?'hot':'')+'" style="left:'+pos[a][0]+'%;top:'+pos[a][1]+'%" onclick="inspect(\''+a+'\')">'+icon(a)+a+'</button>').join('')+(s.flood?['B','C','D','R1'].filter(h=>h!==e.to).map(h=>'<button class="copy" data-end="'+h+'" onclick="inspect(\'报文\')">✉ '+e.type+'</button>').join(''):'')+(e?'<button id="packet" data-type="'+e.type+'">✉ '+e.type+' #'+e.packet+'</button>':'<div style="position:absolute;bottom:9px;right:5px" class="tag">仿真拓扑</div>')
 for(let p of document.querySelectorAll('#packet,.copy')){p.onmouseenter=()=>{if(playing){hover=true;controls()}};p.onmouseleave=()=>{hover=false;controls()};p.onclick=()=>inspect('报文');move()}
}
function move(){
 let e=current();for(let p of document.querySelectorAll('#packet,.copy')){
 let [x,y]=pos[e.from],[u,z]=pos[p.dataset.end||e.to]||[x,y],pad=Math.min(.44,8/Math.max(1,Math.abs(x-u))),k=e.to ? pad+(1-2*pad)*f : 0
 p.style.left=(x+(u-x)*k)+'%';p.style.top=(e.to?y+(z-y)*k:y>50?y-28:y+28)+'%'}
}
const table=(cols,rows)=>'<table><thead><tr>'+cols.split(' ').map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr class="changed">'+r.map(t=>'<td>'+t+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const words=w=>w.map(x=>hex(x)).join(' '),kv=obj=>Object.entries(obj||{}).map(([a,b])=>a+'　'+b).join('\n')
function ipv4(s){
 let w=s.w||header(v.len+20,v.ttl,v.id,0,v.src,v.dst,[17,6,1][v.proto])
 if(!s.w)w[5]=0
 let j=s.word??-1,format=x=>binary?x.toString(2).padStart(16,'0'):hex(x)
 let fields=[[4,'版本 4'],[4,'IHL 5'],[8,'服务 0'],[16,'总长度 '+w[1]],[16,'标识 '+w[2]],[3,'标志'],[13,'片偏移 0'],[8,'TTL '+(w[4]>>8)],[8,'协议 '+(w[4]&255)],[16,'首部校验和 '+hex(w[5])],[32,'源地址 '+v.src],[32,'目的地址 '+v.dst]]
 let n=0
 let html='<div class="bits">'+fields.map(([size,t])=>{let a=n;n+=size;return '<div style="grid-column:span '+size+'" class="'+(j*16<n&&(j+1)*16>a?'on':'')+'">'+t+'</div>'}).join('')+'</div>'
 let bytes=w.map((x,i)=>'<span class="'+(i===j?'on':'')+'">'+format(x).replace(binary?/(.{8})/:/(..)/,'$1 ')+'</span>').join('　')
 html+='<p>原始字节 · 数据首字节 '+hex(s.byte||0,2)+'</p><code>'+bytes+'</code>'
 if(j>=0&&s.phase.includes('求和')){
 let a=sum(w.slice(0,j)),raw=a+w[j]
 html+='<p>第 '+(j+1)+' 组 · '+s.phase+'</p><code>'+format(a)+' + '+format(w[j])+' = '+format(raw)+'　→　'+format(raw&65535)+' + '+(raw>>>16)+' = '+format(sum(w.slice(0,j+1)))+'</code>'}
 if(s.phase==='封装完成'||s.phase==='校验结束')html+='<p>'+s.phase+' · '+(s.phase==='封装完成'?'按位取反 '+format(65535-w[5])+' → '+format(w[5]):'反码和 '+format(sum(w)))+'</p>'
 return html
}
function flipPage(d){page+=d;canvas();panel()}
function panel(){
 let e=current(),s=e?.state||{},t='',title=['IPv4 首部 · 32 bit','子网计算','地址学习','路由决策','分片与接收缓冲区','ICMP 报文','到网络 N 的距离向量','出口队列'][scene],extra=''
 if(!model){el('data').innerHTML='请检查参数';return}
 if(!scene){t=ipv4(s);extra=btn(binary?'切换十六进制':'切换二进制','binary=!binary;panel()')}
 if(scene===1){
 if(v.mode)t=table('地址 掩码 按位与结果',s.rows||[])+(s.rows||[]).map(r=>'<pre>'+r.map((x,k)=>['  ','& ','= '][k]+ip(x).toString(2).padStart(32,'0').match(/.{8}/g).join(' ')).join('\n')+'</pre>').join('')
 else{let q=s.q??v.p,d=divide(v.net,v.p,q,page)
 t=table('序号 网络 首个主机 末个主机 广播',d.rows)
 extra='<span>'+(page?btn('上一页','flipPage(-1)'):'')+' '+(page+1)+' / '+Math.ceil(d.total/8)+' '+(page*8+8<d.total?btn('下一页','flipPage(1)'):'')+'</span>'}}
 if(scene===2){
 extra='ARP 请求 '+(s.requests||0)+' 次'
 t='<div class="tiles">'+['A','B','C','D','R1','R','E'].map(h=>btn(h==='R'?'R1 右':h,'host=\''+h+'\';panel()',h===host?'on':'')).join('')+'</div><p>'+host+' · ARP 缓存</p>'+table('IP MAC',Object.entries(s.cache?.[host]||{}))+'<p>S1 · MAC 地址表</p>'+table('MAC 端口',Object.entries(s.table||{}))}
 if(scene===3){
 t=table('目标前缀 掩码 出口邻居 下一跳 判断',s.rows||[])+'<p>逐跳转发 · '+(s.next?'当前最长 /'+s.best+' 经 '+s.next:'未选择')+'</p>'+table('链路 TTL 校验和 源MAC 目的MAC 定位',(s.hops||[]).map(row=>[...row.slice(0,-1),btn('查看','jump('+(row.at(-1)-1)+')')]))}
 if(scene===4){
 let parts=s.parts||[]
 t='<p>'+A+' → '+B+' · UDP · ID '+v.id+'</p><div class="bar">'+parts.map(p=>'<span style="flex:'+Math.max(1,p.n)+'" class="'+(s.buf.includes(p.no)?'ok':s.lost===p.no?'lost':'')+'">#'+p.no+' · '+p.n+' B</span>').join('')+'</div>'+table('片号 原始字节 数据B 偏移 MF 缓冲状态',parts.map(p=>[p.no,p.n?p.start+'–'+(p.start+p.n-1):'空',p.n,p.offset,p.mf,s.buf.includes(p.no)?'已到达':p.no===s.lost?'丢失':s.done===false?'已清空':p.no===s.part?'处理中':'等待']))}
 if(scene===5&&s.icmp){
 let [tc,cs,x,y]=s.icmp
 t=table('源 目的 类型 代码 校验和',[[s.src,s.dst,tc>>8,tc&255,hex(cs)]])+(s.ref?.length?'<p>原首部及前 8 字节'+(y?' · MTU '+y:'')+'</p><code>'+words(s.ref)+'</code>':'<p>标识 '+x+'　序号 '+y+'</p>')}
 if(scene===6)t=table('路由器 度量 下一跳',Object.entries(s.r||{}).map(([k,a])=>[k,...a]))+table('通告 旧值 通告值 候选 选择',s.rows||[])
 if(scene===7){
 t=table('输入Mbps 到达 完成 服务中 等待 丢弃 丢包率 平均等待ms',[[3*(s.rate??v.rate),s.count||0,s.done||0,+!!s.active,s.q?.length||0,s.lost||0,((s.lost||0)*100/(s.count||1)).toFixed(1)+'%',(s.avg||0).toFixed(3)]])
 t+='<p>服务中 '+(s.active?btn('#'+s.active,'inspectPacket('+s.active+')'):'—')+' · 等待 '+(s.q?.length||0)+' / '+v.cap+' · '+(s.signal!=null?'反馈触发于 '+s.signal.toFixed(2)+' ms':'未触发反馈')+'</p><div class="tiles">'+(s.q||[]).map(n=>btn('#'+n,'inspectPacket('+n+')')).join('')+'</div><p>本批次到达与完成记录</p><div class="tiles">'+(s.batch||[]).map(p=>btn('#'+p.id+(p.drop?' 丢弃':p.end?' 完成':' 到达'),'inspectPacket('+p.id+')')).join('')+'</div>'}
 el('data').innerHTML='<h2>'+title+' '+extra+'</h2>'+(t||'<p>开始后查看报文字段</p>')
}
function render(){
 controls();canvas();panel()
 document.querySelectorAll('[data-link]').forEach(x=>{let e=current(),[a,b]=x.dataset.link.split('-');x.className=e?.state.down&&a==='R1'&&b==='R3'?'cut':(e?.state.flood?b==='S1'&&a!=='A':e&&[a,b].includes(e.from)&&[a,b].includes(e.to))?'live':''})
 let e=current()
 el('action').innerHTML=e?'<b>STEP '+String(idx+1).padStart(2,'0')+'</b>'+e.action:'选择参数后，点击开始或下一步'
 el('history').innerHTML='<h2>事件记录 <span class="tag">'+(idx+1)+'</span></h2><div id="log">'+(e?model.events.slice(0,idx+1).map((a,j)=>btn('<code>'+String(j+1).padStart(2,'0')+'</code>'+a.action,'jump('+j+')',j===idx?'selected':'')).join(''):'<p>运行后可点击记录回到对应步骤。</p>')+'</div>'
 el('log').scrollTop=el('log').scrollHeight
}
function closeDrawer(){el('drawer').hidden=true;document.body.classList.remove('open')}
function drawer(title,t){
 pause();controls();el('drawer').hidden=false;document.body.classList.add('open')
 el('drawer').innerHTML='<h2>'+title+btn('关闭 ×','closeDrawer()')+'</h2>'+t
}
function inspectPacket(id){
 let a=model.events.slice(0,idx+1).flatMap(e=>e.state.batch||[]).filter(p=>p.id===id),p=a.at(-1)
 if(current().state.active===id)p=current().state.inService
 if(p)drawer('数据包 #'+id,'<pre>源主机 '+a[0].from+'\n到达 '+p.in.toFixed(3)+' ms\n开始服务 '+(p.start?.toFixed(3)??'—')+'\n完成 '+(p.end?.toFixed(3)??'—')+(p.drop?'\n队列已满，丢弃':'')+'</pre>')
}
function inspect(a){
 let e=current(),s=e?.state||{}
 if(scene===7&&a==='报文'&&s.batch?.length)return inspectPacket(e.packet)
 let t=(model.ips[a]||'')+'<p>'+(e?'步骤 '+e.id+' · '+e.action:'等待运行')+'</p>'
 if(a==='报文'){
 t+='<pre>'+e.type+' #'+e.packet+' · EXP-0'+(scene+1)+'\n'+e.from+(e.to?' → '+e.to:'')+'</pre>'
 if(s.w)t+='<p>IPv4 首部 · 十六进制</p><pre>'+words(s.w)+'\nTTL '+(s.w[4]>>8)+' · 总长 '+s.w[1]+' B\n校验和 '+hex(s.w[5])+'</pre>'
 if(s.frame)t+='<pre>'+kv(s.frame)+'\n'+kv(s.arp)+'</pre>'
 if(s.icmp)t+='<pre>ICMP\n'+words(s.icmp)+'</pre>'
 if(scene===4&&s.part){let p=s.parts[s.part-1];t+='<pre>分片 #'+p.no+' · ID '+v.id+'\n偏移 '+p.offset+' · MF '+p.mf+'\n源 '+A+' → '+B+'</pre>'}
 if(scene===6&&s.metric!=null)t+='<pre>命令 2 · 版本 2 · 保留 0\n地址族 2 · 路由标记 0\n目的 172.16.0.0/16\n掩码 255.255.0.0\n下一跳 0.0.0.0 · 度量 '+s.metric+'</pre>'
 if(scene===3&&s.hops){let h=s.hops.at(-1),old=s.hops.at(-2);if(old)t+='<pre>TTL '+old[1]+' → '+h[1]+'\n校验和 '+old[2]+' → '+h[2]+'\n上一跳帧 '+old[3]+' → '+old[4]+'</pre>';t+='<pre>'+s.src+' → '+s.dst+'\n'+h[3]+' → '+h[4]+'\n'+(s.next?'最长匹配 /'+s.best+' 经 '+s.next:'等待选路')+'</pre>'}
 }else{
 if(!scene)t+='<pre>'+(a==='A'?(idx<0?'待构造':s.phase==='构造'||s.phase==='发送端求和'?'构造与求和':'已封装'):(e?.from==='B'?s.phase:'等待接收'))+'</pre>'
 if(scene===2&&a!=='S1')t+='<p>MAC '+mac(['A','B','C','D','R1','E'].indexOf(a)+1)+(a==='R1'?' · 右接口 '+mac(7):'')+'</p>'
 if(scene===2)t+='<pre>'+(a==='S1'?kv(s.table):'ARP 缓存\n'+kv(s.cache?.[a])+(a==='R1'?'\n右接口\n'+kv(s.cache?.R):''))+'</pre>'
 if(scene===3&&a.startsWith('R')){
 let j=Number(a[1]),nets=[[],['192.168.1.1/24','10.0.0.1/30','10.0.0.5/30'],['10.0.0.2/30','10.0.0.9/30'],['10.0.0.6/30','10.0.0.13/30'],['10.0.0.10/30','10.0.0.14/30','192.168.2.1/24','192.168.3.1/24']][j]
 let rows=[[],routes.map(r=>r.text+(r.on?'':' 停用')),['192.168.1.0/24 → 10.0.0.1','192.168.2.0/24 → 10.0.0.10','192.168.3.0/24 → 10.0.0.10'],['192.168.1.0/24 → 10.0.0.5','192.168.2.0/24 → 10.0.0.14','192.168.3.0/24 → 10.0.0.14'],['192.168.1.0/24 → 10.0.0.9']][j]
 let peers=[[A,'10.0.0.1'],['10.0.0.1','10.0.0.2'],['10.0.0.5','10.0.0.6'],['10.0.0.9','10.0.0.10'],['10.0.0.13','10.0.0.14'],['192.168.2.1',B],['192.168.3.1',C]]
 t+='<pre>直连接口\n'+nets.join('\n')+'\n静态路由\n'+rows.join('\n')+'\nARP 缓存\n'+model.links.map((l,k)=>l.includes(a)?peers[k][1-l.indexOf(a)]+' '+mac(2*k+2-l.indexOf(a)):'').filter(Boolean).join('\n')+'\n转发记录\n'+(s.hops||[]).filter(h=>h[0].startsWith(a)).map(h=>h.slice(0,3).join(' ')).join('\n')+'</pre>'
 if(j===1)t+=table('前缀 判断',(s.rows||[]).map(r=>[r[0],r[4]]))}
 if(scene===4&&a==='B')t+='<p>已缓存片号 '+(s.buf?.join('、')||'无')+'</p>'
 if(scene===7&&a==='R1')t+='<p>等待 '+(s.q?.length||0)+' 包，已丢弃 '+(s.lost||0)+' 包</p>'
 if(s.r?.[a])t+='<p>度量 / 下一跳 '+s.r[a].join(' / ')+'</p>'
 }
 drawer(a,t)
}
document.onkeydown=e=>{if(e.key==='Escape')closeDrawer()}
openLab(0)
