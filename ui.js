"use strict";
const $=s=>document.querySelector(s),el=id=>$('#'+id),btn=(s,fn,c='')=>'<button class="'+c+'" onclick="'+fn+'">'+s+'</button>'
const glyph=d=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+d+'"/></svg>'
const labIcons=["M3 6h18v12H3zM3 10h18M8 10v8M12 14h5","M8 3h8v6H8zM12 9v4M5 16v-3h14v3M2 16h6v5H2zM16 16h6v5h-6z","M3 4h8v7H3zM13 13h8v7h-8zM14 6h5v4M10 18H5v-4","M3 7h17l-4-4M20 7l-4 4M21 17H4l4-4M4 17l4 4","M12 2 2 7l10 5 10-5zM2 12l10 5 10-5M2 17l10 5 10-5","M2 12h5l3-8 4 16 3-8h5","M3 10h5v5H3zM16 3h5v5h-5zM16 16h5v5h-5zM8 12l8-7M8 13l8 6M19 8v8","M3 3v17h18M6 14l5-6 4 4 6-8"].map(glyph)
function setTheme(light){
 document.documentElement.classList.toggle('light',light)
 el('theme').innerHTML=glyph(light?'M21 13A9 9 0 1 1 11 3a8 8 0 0 0 10 10Z':'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1')+(light?'深色':'浅色')
 el('theme').title='切换到'+(light?'深色':'浅色')+'主题'
}
let lightMode=false
try{lightMode=localStorage.getItem('netscope-theme')==='light'}catch{}
setTheme(lightMode)
el('theme').onclick=()=>{
 setTheme(lightMode=!lightMode)
 try{localStorage.setItem('netscope-theme',lightMode?'light':'dark')}catch{}
}
const specs=[
{src:['源地址',A],dst:['目的地址','192.168.1.20'],len:['数据 B',1000,0,1480],ttl:['TTL',64,1,255],id:['标识',1,0,65535],proto:['上层协议',['UDP','TCP','ICMP']],mode:['传输条件',['正常发送','传输中 TTL 翻转','传输中数据翻转','发送前 TTL 翻转']]},
{mode:['实验模式',['等长划分','A → B 同网','A → C 跨网','A → C 错误掩码']],net:['原网络','192.168.1.0'],p:['原前缀',24,0,30],q:['目标前缀',26,0,30],num:['子网数',4,1,2**30],slide:['目标前缀滑块',26,0,30]},
{target:['目标',['B','C','D','E'],1],off:['目标离线',false]},
{target:['目的主机',['B','C']],ttl:['TTL',64,1,255]},
{len:['总长 B',4000,20,65535],m1:['MTU 1',4500,68,65535],m2:['MTU 2',1500,68,65535],m3:['MTU 3',1500,68,65535],id:['标识',100,0,65535],df:['DF',false],order:['交付顺序',['顺序','末片优先']],loss:['丢片号 · 0 无',0,0,256]},
{mode:['ICMP 场景',['Ping 连通性测试','R1 超时（TTL 1）','R2 超时（TTL 2）','目的网络不可达','报文过大且禁止分片']],m2:['R1 出口 MTU',1500,68,1999]},
{mode:['拓扑预设',['正常收敛','稳定后断开 R1–R3']]},
{rate:['每台 Mbps',6,1,100],out:['出口 Mbps',10,1,100],cap:['等待容量',20,1,200],ms:['时长 ms',100,1,1000],feedback:['启用反馈',true]}]
let learned={},scene=0,model,v,idx=-1,f=0,playing=false,hover=false,last=0,raf=0,binary=false,page=0,routes=[],carry={},host='A',pos={}
const current=()=>model?.events[idx]
function fields(){
 $('form').innerHTML=Object.entries(specs[scene]).map(([k,[label,d,min,max]])=>{
 let select=Array.isArray(d),type=typeof d==='boolean'?'checkbox':typeof d==='string'?'text':k==='slide'?'range':'number'
 return '<label>'+label+(select?'<select id="'+k+'">'+d.map((o,j)=>'<option '+(min===j?'selected':'')+'>'+o+'</option>').join('')+'</select>':'<input id="'+k+'" type="'+type+'" '+(type==='checkbox'?d?'checked':'':'value="'+d+'"')+(max!==undefined?' min="'+min+'" max="'+max+'"':'')+'>')+'</label>'}).join('')
 if(scene===2)$('form').insertAdjacentHTML('beforeend',btn('清空 ARP','clearOne(0)')+btn('清空 MAC','clearOne(1)'))
 if(scene===3){$('form').insertAdjacentHTML('beforeend','<div id="routes"></div>');drawRoutes()}
 if(scene===7)$('form').insertAdjacentHTML('beforeend',['正常','过载','反馈'].map((s,j)=>btn(s,'preset('+j+')')).join(''))
}
function preset(j){el('rate').value=j?6:2;el('feedback').checked=j===2;prepare()}
function drawRoutes(){
 el('routes').innerHTML=routes.map((r,j)=>{
 return '<div class="route"><input type="checkbox" aria-label="启用路由 '+(j+1)+'" '+(r.on?'checked':'')+'><input type="text" aria-label="目标网络"><span>/</span><input aria-label="前缀" type="number" min="0" max="32"><select aria-label="下一跳"><option>R2</option><option>R3</option></select><code></code>'+btn('×','editRoute('+j+')')+'</div>'
 }).join('')+btn('＋ 静态路由','editRoute(-1)')
 routes.forEach((r,j)=>{let [net,p,hop]=r.text.split(/[ /]/),c=el('routes').children[j].children;c[1].value=net;c[3].value=p;c[4].value=hop})
}
function editRoute(j){if(j<0)routes.push({on:true,text:'192.168.3.0/24 R2'});else routes.splice(j,1);drawRoutes();prepare()}
function openLab(i){
 
 scene=i;carry=learned;host='A';routes=routes0.map(text=>({text,on:true}));binary=false
 $('nav').innerHTML=names.map((s,j)=>btn(labIcons[j]+'<span>'+s+'</span><b>0'+(j+1)+'</b>','openLab('+j+')',j===i?'active':'')).join('')
 $('nav').querySelectorAll('button').forEach((b,j)=>{b.title=names[j];b.setAttribute('aria-label','0'+(j+1)+' '+names[j]);if(i===j)b.setAttribute('aria-current','page')})
 $('h1').innerHTML='<b>EXP-0'+(i+1)+'</b>'+names[i];fields();prepare()
}
// Only a completed transmission can replace learned tables. Replay reads its own snapshots.
function clearOne(j){
 learned={cache:j?learned.cache:{},table:j?{}:learned.table}
 prepare()
}
function syncSubnet(k){
 let p=el('p').valueAsNumber,q=el('q').valueAsNumber
 if(k==='num'){
 let n=el('num').valueAsNumber
 if(!Number.isInteger(Math.log2(n))||p+Math.log2(n)>30)return
 q=p+Math.log2(n);el('q').value=q
 }
 if(k==='slide'){q=+el('slide').value;el('q').value=q}
 if(k!=='num'){
 let valid=Number.isInteger(q)&&Number.isInteger(p)&&q>=p&&p>=0&&q<=30
 el('num').placeholder='—';el('num').value=valid?2**(q-p):''
 }
 if(Number.isInteger(q))el('slide').value=q
}
$('form').oninput=e=>{
 if(scene===1&&['num','q','p','slide'].includes(e.target.id))syncSubnet(e.target.id)
 prepare()
}
function read(){
 let obj=scene===2?{...learned}:scene===3?{len:1000}:scene===6?{limit:8}:{}
 if(scene===5)el('m2').parentElement.style.display=el('mode').selectedIndex===4?'':'none'
 for(let [k,[label,d,min,max]] of Object.entries(specs[scene])){
 let x=el(k)
 if(scene===5&&k==='m2'&&obj.mode!==4){obj.m2=1500;continue}
 if(scene===1&&k!=='mode'){x.parentNode.hidden=!!obj.mode;x.parentNode.style.display=obj.mode?'none':'';if(obj.mode)continue}
 obj[k]=Array.isArray(d)?x.selectedIndex:typeof d==='boolean'?x.checked:typeof d==='string'?x.value.trim():x.valueAsNumber
 if(scene===1&&k==='p')check(Number.isInteger(obj.p)&&obj.p>=0&&obj.p<=30,'p','请填写原前缀，普通局域网支持 /0 至 /30')
 if(scene===1&&k==='q'){
 check(Number.isInteger(obj.q),'q','请填写整数目标前缀')
 check(obj.q>=obj.p,'q','目标前缀不能小于原前缀 /'+obj.p+'，请输入 /'+obj.p+' 至 /30')
 check(obj.q<=30,'q','普通局域网不支持 /31 和 /32，请将目标前缀设为 /30 或更小')
 }
 if(scene===1&&k==='num')check(Number.isInteger(Math.log2(obj.num))&&obj.num>=1&&obj.num<=2**(30-obj.p),'num','子网数必须是 2 的整数次幂，如 1、2、4，当前最多 '+2**(30-obj.p)+' 个')
 if(max!==undefined)check(Number.isInteger(obj[k])&&obj[k]>=min&&obj[k]<=max,k,label+' 请输入 '+min+' 至 '+max+' 的整数')
 }
 if(scene===1&&!obj.mode)check(Number.isInteger(Math.log2(obj.num))&&obj.num===2**(obj.q-obj.p),'num','子网数须为 2 的幂，目标前缀须在原前缀至 /30 之间')
 if(scene===3){
 routes.forEach((r,j)=>{let c=el('routes').children[j].children;r.on=c[0].checked;r.text=c[1].value.trim()+'/'+c[3].value+' '+c[4].value;c[5].textContent=c[4].value==='R2'?'10.0.0.2':'10.0.0.6'})
 obj.routes=routes
 }
 if(scene===4){let skip=obj.df||obj.len<=obj.m2;el('loss').disabled=skip;if(skip)el('loss').value=obj.loss=0}
 return obj
}
function prepare(){
 pause();closeDrawer();idx=-1;f=0;page=0;hover=false;model=null;carry=learned;el('err').textContent=''
 document.querySelectorAll('.bad').forEach(x=>x.classList.remove('bad'))
 lock(false)
 try{v=read();model=simulate(scene,v)}
 catch(e){if(!e.key)throw e;el(e.key).classList.add('bad');el('err').textContent=e.message}
 el('note').textContent=(model?.note||'')+(scene===3?' · 固定总长 1000 B':'')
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
 if(hover){last=t;raf=requestAnimationFrame(tick);return}
 f=Math.min(1,f+Math.max(0,t-last)*parseFloat(el('speed').value)/current().duration)
 last=t;move()
 if(f>=1){
 if(idx===model.events.length-1){pause();controls();return}
 idx++;f=0;page=0;render()}
 raf=requestAnimationFrame(tick)
}
function controls(){
 let n=model?.events.length||0,done=idx===n-1&&f===1
 if(scene===2&&done){
 let {cache,table}=current().state
 learned={cache,table}
 }
 el('again').hidden=scene!==2||!done
 el('play').textContent=scene===2&&done?'▶ 再次发送':playing?'Ⅱ 暂停':done?'↻ 重播':idx===-1?'▶ 开始':'▶ 继续'
 el('status').className=!model?'invalid':hover||(!playing&&!done&&idx>=0)?'paused':''
 el('status').textContent=!model?'参数有误':hover?'悬停暂停':playing?'播放中':done?'已结束':idx<0?'准备就绪':'已暂停'
 el('prev').disabled=idx<0;el('next').disabled=!model||done;el('play').disabled=!model
 el('counter').textContent=(idx+1)+' / '+n;$('progress').max=n||1;$('progress').value=idx+1
 lock(idx>=0&&!done||playing)
}
el('again').onclick=toggle;el('play').onclick=()=>{if(scene===2&&!playing&&idx===model.events.length-1&&f===1)prepare();toggle()};el('prev').onclick=()=>jump(idx-1);el('next').onclick=()=>jump(idx>=0&&f<1?idx:idx+1)
el('stop').textContent='停止并编辑';el('stop').onclick=prepare;el('reset').onclick=()=>{if(scene===2)learned={};prepare()}
function icon(a){
 let router=a.startsWith('R'),sw=a.startsWith('S')
 const id='surface-'+a
 const shell='url(#'+id+')'
 const art=router?
 '<path d="M9 24v20a36 15 0 0 0 72 0V24" fill="#102c5e" stroke="#6398f9" stroke-width="1.5"/><path d="M10 38a36 15 0 0 0 70 0" fill="none" stroke="#3d66ad"/><ellipse cx="45" cy="24" rx="36" ry="16" fill="'+shell+'" stroke="#86ccff" stroke-width="2"/><path stroke="white" stroke-width="2.6" fill="none" d="M27 17l36 14m0-6v6h-10M27 23v-6h10m26 0L27 31m10 0H27v-6m26-8h10v6"/><path stroke="#5cfff1" stroke-width="3" stroke-dasharray="3 3" d="M44 54h14"/>':
 sw?'<g stroke="#77afff" stroke-width="1.5"><path fill="'+shell+'" d="M4 31l18-15h63L69 31Z"/><path fill="#102f58" d="M4 31h65v21H4z"/><path fill="#24468c" d="M69 31l16-15v21L69 52Z"/></g><path stroke="#62f6de" stroke-width="7" stroke-dasharray="6 4" d="M10 41h55"/>':
 a==='N'?'<rect x="5" y="12" width="80" height="46" rx="12" fill="#0b605d" stroke="#50efda" stroke-width="2"/><text x="45" y="40" fill="white" text-anchor="middle">LAN</text>':
 '<path fill="#224972" stroke="#8cc5ff" stroke-width="1.5" d="M38 49h14l3 11h10l3 4H22l3-4h10z"/><rect x="5" y="3" width="80" height="51" rx="6" fill="#0c213b" stroke="#7bdfff" stroke-width="2"/><rect x="10" y="8" width="70" height="39" rx="2" fill="'+shell+'"/><path fill="#fff" opacity=".1" d="M10 47V8h58L32 47z"/><path stroke="white" stroke-width="3" fill="none" d="M30 19l9 8-9 8m13 0h15"/><circle cx="74" cy="50.5" r="1.6" fill="#4ffedd"/>'
 return '<svg viewBox="0 0 90 70" aria-hidden="true"><defs><linearGradient id="'+id+'" x2="1" y2="1"><stop stop-color="'+(router?'#527aff':'#009fbf')+'"/><stop offset="1" stop-color="#133479"/></linearGradient></defs>'+art+'</svg>'
}
function layout(){
 let coords=scene===2?[[9,22],[9,78],[53,19],[53,81],[31,50],[70,50],[92,50]]:scene===3?[[8,48],[25,48],[44,23],[44,75],[63,48],[85,23],[85,75]]:scene===6?[[12,50],[46,76],[46,23],[86,23]]:scene===7?[[9,18],[9,50],[9,82],[43,50],[66,50],[89,50]]:scene===1?[[8,50],[25,50],[42,22],[57,55],[74,55],[91,55]]:null
 pos=Object.fromEntries(model.nodes.map((a,j)=>[a,coords?.[j]||[15+70*j/(model.nodes.length-1),50]]))
}
function canvas(){
 let e=current(),s=e?.state||{}
 motion=[];effects=[]
 el('stage').innerHTML='';el('canvas').className=''
 if(!model){el('canvas').innerHTML='<div class="blocks">请修正上方标记的参数</div>';return}
 if(!model.nodes.length){
 let q=s.q??v.p
 el('canvas').innerHTML='<div class="blocks"><code>'+[v.p,q-v.p,32-q].map((n,j)=>'<b style="color:'+['#20467e','#1667ff','#9baacc'][j]+'">'+ip(v.net).toString(2).padStart(32,'0').slice([0,v.p,q][j],[v.p,q,32][j])+'</b>').join('')+'</code><div class="bar">'+divide(v.net,v.p,q,page).rows.map(r=>'<span style="flex:1">'+r[1]+'<br>/'+q+'</span>').join('')+'</div>掩码 '+addr(mask(q))+' · '+2**(q-v.p)+' 个子网</div>';return}
 layout()
 drawScene(e,s)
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
 let e=current(),s=e?.state||(scene===2?carry:{}),t='',title=['IPv4 首部 · 32 bit','子网计算','地址学习','路由决策','分片与接收缓冲区','ICMP 报文','到网络 N 的距离向量','出口队列'][scene],extra=''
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
 t='<p>'+A+' → '+B+' · UDP · ID '+v.id+'</p>'+table('片号 原始字节 数据B 偏移 MF 缓冲状态',parts.map(p=>[p.no,p.n?p.start+'–'+(p.start+p.n-1):'空',p.n,p.offset,p.mf,s.done?'已交付':s.buf.includes(p.no)?'已到达':p.no===s.lost?'丢失':s.done===false?'已清空':p.no===s.part?'处理中':'等待']))}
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
 controls();canvas();panel();if(model)decorate()
 document.querySelectorAll('[data-link]').forEach(x=>{let e=current(),[a,b]=x.dataset.link.split('-');x.className=e?.state.down&&a==='R1'&&b==='R3'?'cut':(e?.state.flood?b==='S1'&&a!=='A':e&&[a,b].includes(e.from)&&[a,b].includes(e.to))?'live':''})
 let e=current()
 el('action').innerHTML=e?'<b>STEP '+String(idx+1).padStart(2,'0')+'</b>'+e.action:'选择参数后，点击开始或下一步'
 el('history').innerHTML='<h2>事件记录 <span class="tag">'+(idx+1)+'</span></h2><div id="log">'+(e?model.events.slice(0,idx+1).map((a,j)=>btn('<code>'+String(j+1).padStart(2,'0')+'</code>'+a.action,'jump('+j+')',j===idx?'selected':'')).join(''):'<p>运行后可点击记录回到对应步骤。</p>')+'</div>'
 el('log').scrollTop=el('log').scrollHeight
}
function closeDrawer(){el('drawer').hidden=true;document.body.classList.remove('open');if(current())move()}
function drawer(title,t){
 pause();controls();el('drawer').hidden=false;document.body.classList.add('open')
 el('drawer').innerHTML='<h2>'+title+btn('关闭 ×','closeDrawer()')+'</h2>'+t;move()
}
function inspectPacket(id){
 let a=model.events.slice(0,idx+1).flatMap(e=>e.state.batch||[]).filter(p=>p.id===id),p=a.at(-1)
 if(current().state.active===id)p=current().state.inService
 if(p)drawer('数据包 #'+id,'<pre>源主机 '+a[0].from+'\n到达 '+p.in.toFixed(3)+' ms\n开始服务 '+(p.start?.toFixed(3)??'—')+'\n完成 '+(p.end?.toFixed(3)??'—')+(p.drop?'\n队列已满，丢弃':'')+'</pre>')
}
function inspect(a){
 let e=current(),s=e?.state||(scene===2?carry:{})
 if(scene===7&&a==='报文'&&s.batch?.length)return inspectPacket(e.packet)
 let t=(model.ips[a]||'')+'<p>'+(e?'步骤 '+e.id+' · '+e.action:'等待运行')+'</p>'
 if(a==='报文'){
 t+='<pre>'+e.type+' #'+e.packet+' · EXP-0'+(scene+1)+'\n'+e.from+(e.to?' → '+e.to:'')+'</pre>'
 if(s.w)t+='<p>IPv4 首部 · 十六进制</p><pre>'+words(s.w)+'\nTTL '+(s.w[4]>>8)+' · 总长 '+s.w[1]+' B\n校验和 '+hex(s.w[5])+'</pre>'
 if(s.frame)t+='<pre>'+kv(s.frame)+'\n'+kv(s.arp)+'</pre>'
 if(s.icmp)t+='<pre>ICMP\n'+words(s.icmp)+'</pre>'
 if(scene===4&&s.done)t+='<p>完整数据报 · ID '+v.id+' · MF 0 · 偏移 0</p>'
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
