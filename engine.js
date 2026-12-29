"use strict";
const names=['IPv4 数据报构造与校验','等长子网划分','ARP 与 MAC 自学习','逐跳转发与前缀匹配','IP 分片与重组','ICMP 差错与回送','RIPv2 路由更新','拥塞反馈']
const hex=(x,n=4)=>x.toString(16).toUpperCase().padStart(n,'0')
function check(ok,k,msg){if(!ok)throw Object.assign(new Error(msg),{key:k})}
function ip(s,k='net'){
 const a=s.split('.')
 check(a.length===4&&a.every(x=>/^(0|[1-9]\d{0,2})$/.test(x)&&+x<256),k,'请输入有效 IPv4 地址')
 return a.reduce((v,x)=>v*256+Number(x),0)
}
const addr=n=>[24,16,8,0].map(i=>n>>>i&255).join('.'),mask=n=>(2**32-2**(32-n))>>>0,network=(x,n)=>(x&mask(n))>>>0
function sum(words){return words.reduce((a,b)=>{let x=a+b;return (x&65535)+(x>>>16)},0)}
const checksum=w=>65535-sum(w)
const A='192.168.1.10', B='192.168.2.20',C='192.168.3.30'
function header(len,ttl=64,id=1,flags=0,src=A,dst=B,proto=17){
 let w=[0x4500,len,id,flags,ttl*256+proto,0,...[ip(src),ip(dst)].flatMap(x=>[x>>>16,x&65535])]
 w[5]=checksum(w);return w
}
const mac=i=>'02:00:00:00:00:'+hex(i,2)
function divide(net,p,q,page=0){
 let x=ip(net);check(network(x,p)===x,'net','原网络应为 '+addr(network(x,p)))
 check(q>=p&&q<=30,'q','目标前缀须 ≥ 原前缀，普通 LAN 不支持 /31、/32')
 let total=2**(q-p),size=2**(32-q),rows=[]
 for(let i=page*8;i<Math.min(total,page*8+8);i++){
 let a=x+i*size;rows.push([i+1,addr(a),addr(a+1),addr(a+size-2),addr(a+size-1)])}
 return {total,size,rows}
}
function fragments(len,mtu){
 let a=[],left=len-20,start=0
 do{let n=left<=mtu-20?left:Math.floor((mtu-20)/8)*8
 check(n>0||left===0,'m2','MTU 太小')
 a.push({no:a.length+1,start,n,offset:start/8,mf:+(left>n)})
 left-=n;start+=n}while(left)
 return a
}
const routes0=['192.168.2.20/32 R3','192.168.2.0/24 R2','192.168.0.0/16 R3','0.0.0.0/0 R2']
function parseRoute(s){
 let m=/^(\S+)\/(\d{1,2})\s+(R[23])$/.exec(s.trim())
 check(m&&+m[2]<=32,'routes','格式示例 192.168.2.0/24 R2，下一跳仅 R2 或 R3')
 let x=ip(m[1],'routes'),p=+m[2]
 check(network(x,p)===x,'routes','网络地址应为 '+addr(network(x,p)))
 return [x,p,m[3]]
}
function simulate(i,v){
 let events=[],time=0,state={},nodes=[],links=[],ips={},note=''
 function emit(action,from,to='',type='IPv4',data={},packet='1',duration=to?2300:1350){
 let before=state;state={...state,...structuredClone(data)}
 events.push({id:events.length+1,time,duration,action,from,to,type,packet,task:'EXP-0'+(i+1),before,state});time+=duration}
 function path(list){nodes=list;links=list.slice(1).map((b,j)=>[list[j],b])}
 path(['A','R1','R2','B']);ips={A,R1:'192.168.1.1 / 10.0.0.1',R2:'10.0.0.2 / 192.168.2.1',B}
 if(i===0){
 let {src,dst,ttl,len,id,proto,mode}=v
 let x=ip(src,'src'),y=ip(dst,'dst')
 check(x%256>0&&x%256<255&&x>>>24<224&&(x>>>24)!==0&&(x>>>24)!==127,'src','请输入普通单播主机地址')
 check(x!==y&&y%256>0&&y%256<255&&x>>>8===y>>>8,'dst','须为同一 /24 内另一台主机')
 path(['A','B']);ips={A:src+'/24',B:dst+'/24'};note='MTU 1500 B · ARP 已建立 · 仅模拟上层协议号与数据区'
 let t=mode===3?ttl^1:ttl
 check(t>0,'ttl','翻转后 TTL 为 0，请增大 TTL')
 check(mode!==2||len>0,'len','数据区为空，无法翻转数据位')
 let w=header(len+20,t,id,0,src,dst,[17,6,1][proto]),cs=w[5];w[5]=0
 emit('A 构造 20 B 首部，总长度 '+(len+20)+' B','A','','IPv4',{w:mode===3?w.map((x,k)=>k===4?ttl*256+(x&255):x):w,phase:'构造',word:1,byte:0})
 if(mode===3)emit('发送前 TTL 从 '+ttl+' 改为 '+t+'，重新计算校验和','A','','IPv4',{word:4,w})
 for(let j=0;j<10;j++)emit('校验和置零 · 累加第 '+(j+1)+' 组，回卷后为 '+hex(sum(w.slice(0,j+1))),'A','','IPv4',{word:j,phase:'发送端求和'})
 w[5]=cs;emit('按位取反，写入校验和 '+hex(cs),'A','','IPv4',{w,word:5,phase:'封装完成'})
 emit('A → B 发送 IPv4 数据报','A','B')
 if(mode===1)w[4]^=256
 if(mode===1||mode===2)emit('链路层检查后翻转'+(mode===1?' TTL 最低位':'数据区一位'),'B','','IPv4',{w,byte:+(mode===2),word:mode===1?4:-1,phase:'错误注入'})
 for(let j=0;j<10;j++)emit('B 含校验和累加第 '+(j+1)+' 组，结果 '+hex(sum(w.slice(0,j+1))),'B','','IPv4',{word:j,phase:'接收端求和'})
 emit('首部和 '+hex(sum(w))+(checksum(w)?'，校验失败，丢弃':'，校验通过，交付上层'),'B','','IPv4',{phase:'校验结束',word:5})
 }
 if(i===1){
 if(!v.mode){
 let d=divide(v.net,v.p,v.q)
 nodes=[];links=[];note='网络位 '+v.p+' · 借位 '+(v.q-v.p)+' · 主机位 '+(32-v.q)
 emit('原网络 '+v.net+'/'+v.p,'','','CIDR',{q:v.p})
 for(let j=v.p+1;j<=v.q;j++)emit('借用 '+(j-v.p)+' 位，划分为 '+2**(j-v.p)+' 个子网','','','CIDR',{q:j})
 emit(d.total+' 个地址块，每块可用 '+(d.size-2)+' 个地址','','','CIDR')
 }else{
 nodes=['A','S1','B','R1','S2','C'];links=[['A','S1'],['S1','B'],['S1','R1'],['R1','S2'],['S2','C']]
 let dst=v.mode===1?'B':'C',p=v.mode===3?24:26
 ips={A:A+'/'+p,B:'192.168.1.50/26',C:'192.168.1.100/26',R1:'192.168.1.1 / .65'}
 let rows=[A,ips[dst].split('/')[0]].map(x=>[x,addr(mask(p)),addr(network(ip(x),p))])
 let same=rows[0][2]===rows[1][2];note='缓存为空 · 代理 ARP 已禁用'
 emit('A 使用 /'+p+' 掩码计算源网络','A','','AND',{rows:rows.slice(0,1)})
 emit(same?'网络相同，直接查询 '+dst:'网络不同，选择网关 .1','A','','AND',{rows})
 emit('查询 '+(same?dst:'网关')+' 的 MAC','A','S1','ARP')
 if(v.mode===3)emit('C 位于另一广播域，ARP 超时，交付失败','A','','ARP')
 else{let r=same?['A','S1','B']:['A','S1','R1','S2','C'];r.slice(1).forEach((b,j)=>emit(r[j]+' → '+b+' 转发数据报',r[j],b))}
 }}
 if(i===2)arp(v,emit,(ns,ls,ad)=>{nodes=ns;links=ls;ips=ad;note='S1 · 1–5 口依次连接 A / B / C / D / R1'})
 if(i===3){
 nodes=['A','R1','R2','R3','R4','B','C'];links=[['A','R1'],['R1','R2'],['R1','R3'],['R2','R4'],['R3','R4'],['R4','B'],['R4','C']]
 ips={A,B,C,R1:'192.168.1.1 · .1 · .5',R2:'.2 · .9',R3:'.6 · .13',R4:'.10 · .14 · LAN .1'}
 note='路由器间 10.0.0.x/30 · ARP 已建立'
 let dest=v.target?'C':'B',dst=ips[dest],ttl=v.ttl,rows=[],hops=[],best=-1,next=''
 let routes=v.routes.map(r=>[...parseRoute(r.text),r.on])
 function hop(a,b){
 let w=header(v.len,ttl,1,0,A,dst)
 let k=links.findIndex(l=>l[0]===a&&l[1]===b)*2+1
 hops.push([a+' → '+b,ttl,hex(w[5]),mac(k),mac(k+1),events.length+1])
 emit(a+' → '+b+' · TTL '+ttl+'，重写链路层地址',a,b,'IPv4',{hops,w,src:A,dst})}
 hop('A','R1')
 for(let [x,p,n,on] of routes){
 let hit=on&&network(ip(dst),p)===x
 if(hit&&p>best){best=p;next=n}
 rows.push([addr(x)+'/'+p,addr(mask(p)),n,n==='R2'?'10.0.0.2':'10.0.0.6',!on?'停用':hit?'匹配':'不匹配'])
 emit('R1 检查 /'+p+' · '+rows.at(-1)[4],'R1','','LPM',{rows,best,next})}
 if(!next)emit('无匹配路由，网络不可达','R1')
 else{
 emit('最长匹配 /'+best+'，选择 '+next,'R1')
 let r=['R1',next,'R4',dest]
 for(let j=0;j<3;j++){if(--ttl===0){emit('TTL 耗尽，丢弃数据报',r[j]);break}hop(r[j],r[j+1])}
 if(ttl)emit(dest+' 收到数据报，TTL '+ttl,dest)}
 }
 if(i===4||i===5)transit(i,v,emit)
 if(i===4)note='MTU（B） · '+[v.m1,v.m2,v.m3].join(' → ')+' · 仅单次分片'
 if(i===6){
 nodes=['R1','R2','R3','N'];links=[['R1','R2'],['R2','R3'],['R1','R3'],['R3','N']]
 ips={R1:'10.0.0.1',R2:'10.0.0.2',R3:'10.0.0.3',N:'172.16.0.0/16'};note='同步轮次 · 毒性逆转 · 省略真实定时器'
 rip(v,emit)}
 if(i===7){
 nodes=['A','B','C','R1','R2','服务器'];links=[['A','R1'],['B','R1'],['C','R1'],['R1','R2'],['R2','服务器']]
 ips={R1:v.out+' Mbps',R2:'→ 服务端'};note='1000 B / 包 · FIFO · 同刻先完成再按 A/B/C 入队 · 简化反馈，非 TCP'
 queue(v,emit)}
 return {nodes,links,ips,note,events}
}
function arp(v,emit,top){
 let hosts=['A','B','C','D','R1','E'],dst=['B','C','D','E'][v.target],first=dst==='E'?'R1':dst
 let ips={A,B:'192.168.1.20',C:'192.168.1.30',D:'192.168.1.40',R1:'192.168.1.1',E:'192.168.2.10',R:'192.168.2.1'}
 top(['A','B','C','D','S1','R1','E'],[...hosts.slice(0,5).map(h=>[h,'S1']),['R1','E']],Object.fromEntries(hosts.map(h=>[h,h==='R1'?ips.R1+' / '+ips.R:ips[h]+'/24'])))
 let port=h=>hosts.indexOf(h)+1,m=h=>mac(h==='R'?7:port(h))
 let cache=structuredClone(v.cache??{}),table={...v.table},requests=0
 function learn(a,b){cache[a]??={};cache[a][ips[b]]=m(b)}
 let frame={},arp=null
 function send(msg,a,b='',type='ARP'){emit(msg,a,b,type,{cache,table,requests,frame,arp,flood:msg.includes('泛洪')},type==='ARP'?requests:1)}
 function packet(a,b,reply){
 frame={EtherType:'0x0806',源:m(a),目的:reply?m(b):'FF:FF:FF:FF:FF:FF'}
 arp={硬件类型:1,协议类型:'0x0800',硬件长度:6,协议长度:4,操作码:reply?2:1,发送IP:ips[a],发送MAC:m(a),目标IP:ips[b],目标MAC:reply?m(b):'00:00:00:00:00:00'}}
 function resolve(a,b){
 let left=a==='A',src=left?a:'R1'
 if(cache[a]?.[ips[b]]){send('命中缓存 '+ips[b],src,'','IPv4');return true}
 for(let j=1;j<=3;j++){
 requests++;packet(a,b,false);send('第 '+j+' 次广播查询 '+ips[b],src,left?'S1':'E')
 if(left){table[m(a)]=1;send('S1 学习 A → 1，向 2、3、4、5 口泛洪','S1',b)}
 if(v.off&&dst===b)continue
 learn(b,a);packet(b,a,true);send(b+' 单播应答',b,left?'S1':src)
 if(left){table[m(b)]=port(b);send('S1 学习 '+b+' → '+port(b)+'，单播到 1 口','S1','A')}
 learn(a,b);send(src+' 更新 ARP 缓存',src);return true}
 send('3 次查询超时，丢弃暂存数据报',src);return false}
 send('A 暂存发往 '+dst+' 的 IP 数据报','A','','IPv4')
 if(!resolve('A',first))return
 function data(a,b){arp=null;frame={EtherType:'0x0800',源:m(a),目的:m(b),源IP:A,目的IP:ips[dst]}}
 data('A',first);send('发送正式数据帧','A','S1','IPv4');table[m('A')]=1
 let p=table[m(first)]
 if(p===1){send('同口过滤','S1','','IPv4');return}
 send(p?'已知单播，转发到 '+p+' 口':'未知单播，向其余端口泛洪','S1',first,'IPv4')
 if(dst==='E'){if(!resolve('R','E'))return;data('R','E');send('R1 更换帧头后转发','R1','E','IPv4')}
 send(v.off?'目标离线，数据未交付':'数据已交付 '+dst,dst,'','IPv4')
}
function transit(i,v,emit){
 let ping=i===5,ttl=ping?[64,1,2,64,64][v.mode]:64
 let len=ping?(v.mode===4?2000:28):v.len,df=ping?v.mode===4:v.df,id=ping?1:v.id,proto=ping?1:17
 let w=header(len,ttl,id,df?16384:0,A,B,proto),echo=[2048,0,id,1];echo[1]=checksum(echo)
 let info={w,src:A,dst:B,...(ping?{icmp:echo}:{})}
 if(!ping)check(len<=v.m1,'m1','请提高第一段 MTU，避免 A 提前分片')
 emit(ping?'发送回送请求 8/0':'发送 '+len+' B 数据报','A','R1',ping?'ICMP':'IPv4',info)
 function reply(at,type,code){
 let src=at==='R1'?'192.168.1.1':at==='R2'?'10.0.0.2':B
 let ref=type?[...w,...(ping?echo:[0,0,0,0])]:[],icmp=[type*256+code,0,type?0:id,type?(code===4?v.m2:0):1,...ref]
 icmp[1]=checksum(icmp)
 if(type)emit('丢弃原包 · '+(type===11?'TTL 耗尽':code===4?'DF 禁止分片':'网络不可达'),at,'','IPv4',{failure:type===11?'TTL 耗尽':code===4?'需要分片':'网络不可达'})
 let back=['B','R2','R1','A'].slice(['B','R2','R1'].indexOf(at))
 let d={icmp,ref,src,dst:A,w:header(20+icmp.length*2,64,2,0,src,A,1)}
 emit('新建 ICMP '+type+'/'+code+(code===4?' · 下一跳 MTU '+v.m2:''),at,'','ICMP',d,'2')
 back.slice(1).forEach((b,j)=>emit('ICMP '+type+'/'+code+' 返回 '+b,back[j],b,'ICMP',{w:header(20+icmp.length*2,64-j,2,0,src,A,1)},'2'))
 emit(type?'A 收到差错通知 · '+src+' 返回 '+type+'/'+code:'A 收到 Ping 应答，往返成功','A','','ICMP',{received:true},'2')}
 if(ttl===1)return reply('R1',11,0)
 if(ping&&v.mode===3)return reply('R1',3,0)
 if(!ping||df)emit('R1 比较总长 '+len+' B 与出口 MTU '+v.m2+' B','R1','','IPv4',{phase:'compare'})
 if(len>v.m2&&df)return reply('R1',3,4)
 if(ping){
 w=header(len,ttl-1,id,df?16384:0,A,B,1);emit('R1 转发请求','R1','R2','ICMP',{w})
 if(ttl===2)return reply('R2',11,0)
 emit('R2 转发请求','R2','B','ICMP',{w:header(len,ttl-2,id,0,A,B,1)})
 return reply('B',0,0)}
 let parts=fragments(len,v.m2),buf=[]
 check(parts.every(p=>p.n+20<=v.m3),'m3','请提高第三段 MTU，避免 R2 再次分片')
 check(parts.length<=256,'m2','分片超过 256，请提高 MTU')
 check(parts.length===1||v.loss<=parts.length,'loss','片号超过分片数量')
 if(parts.length>1)emit('R1 按 8 字节对齐切分 '+(len-20)+' B 数据，每个非末片最多 '+parts[0].n+' B','R1','','IPv4',{phase:'cut',parts,buf},1,1900)
 emit(parts.length===1?'长度未超出 MTU，直接转发':'R1 复制首部，切为 '+parts.length+' 片','R1','','IPv4',{parts,buf,phase:'wrap'})
 let order=parts.slice();if(v.order&&order.length>1)order.unshift(order.pop())
 for(let p of order){
 let h=t=>header(p.n+20,t,id,(df?16384:0)+p.mf*8192+p.offset)
 emit('发送 #'+p.no+' · 偏移 '+p.offset,'R1','R2','IPv4',{part:p.no,w:h(63),phase:'ship',sent:order.slice(0,order.indexOf(p)+1).map(x=>x.no)},p.no)
 if(parts.length>1&&p.no===v.loss){emit('第 '+p.no+' 片丢失','R2','','IPv4',{lost:p.no,phase:'lost'},p.no);continue}
 emit('R2 转发 #'+p.no,'R2','B','IPv4',{w:h(62)},p.no)
 buf.push(p.no);emit('B 缓冲 #'+p.no,'B','','IPv4',{buf,phase:'buffer'},p.no)}
 let done=parts.some(p=>!p.mf&&buf.includes(p.no))&&parts.filter(p=>buf.includes(p.no)).reduce((n,p)=>n+p.n,0)===len-20
 if(!done)emit('B 等待缺失的第 '+v.loss+' 片，重组计时到期','B','','IPv4',{phase:'timeout',part:null,w:null},'—')
 emit(done?(parts.length>1?'字节完整，重组成功':'完整交付'):'重组超时，清空缓冲区','B','','IPv4',{buf:done?buf:[],done,phase:done?'joined':'empty',w:done?header(len,62,id,df?16384:0,A,B,proto):null,part:null},done?'完整':'—')
}
function rip(v,emit){
 let serial=0,r={R1:[16,'—'],R2:[16,'—'],R3:[1,'直连']}
 emit('N 直连 R3，度量 1','R3','','RIP',{r,down:false})
 function rounds(down){
 for(let t=1;t<=v.limit;t++){
 let next=structuredClone(r),rows=[]
 for(let a of Object.keys(r))for(let b of Object.keys(r)){
 if(a===b||down&&a!=='R2'&&b!=='R2')continue
 let metric=r[a][1]===b?16:r[a][0],c=Math.min(16,metric+1),win=c<next[b][0]
 let poison=r[a][1]===b
 rows.push([a+' → '+b,r[b][0],metric,c,win?'暂选':poison?'毒性逆转':metric===16?'邻居不可达':'保留'])
 if(win)next[b]=[c,a]
 emit((down?'断链后':'初始')+'第 '+t+' 轮 · '+a+' → '+b+' 通告 '+metric+(poison?'（毒性逆转）':''),a,b,'RIP',{rows,metric,down,poison,round:t,kind:'ad',changed:[]},++serial,1500)}
 let changed=Object.keys(r).filter(k=>r[k].join()!==next[k].join()),same=!changed.length;r=next
 emit(same?(v.mode&&!down?'初次收敛，即将断开 R1–R3':'路由收敛，各路由保持稳定'):t===v.limit?'达到上限，尚未确认收敛':'同步更新 '+changed.join('、'),changed[0]||'','','RIP',{r,rows,metric:null,kind:same?'stable':'apply',changed})
 if(same)return true}}
 if(rounds(false)&&v.mode){r.R1=[16,'—'];emit('断开 R1–R3，撤销 R1 失效项','R1','','RIP',{r,down:true,rows:[],kind:'break',changed:['R1']});rounds(true)}
}
function queue(v,emit){
 let gap=8/v.rate,service=8/v.out,arrival=0,end=Infinity,active=null,q=[],lost=0,done=0,wait=0,started=0,count=0,signal=null,cut=Infinity,rate=v.rate,batch=[]
 function flush(t,kind='batch'){
 let last=batch.at(-1),drops=batch.filter(x=>x.drop).length
 const label=kind==='signal'?'达到 80% 阈值，R1 发出反馈':kind==='cut'?'控制周期到达，三台主机速率减半':kind==='full'?'缓冲区已满，首次丢包':'等待 '+q.length+' 包 · 本批丢弃 '+drops
 emit(t.toFixed(2)+' ms · '+label,'R1','','FIFO',{kind,drops,q:q.map(x=>x.id),sources:q.map(x=>x.from),active:active?.id,inService:active,simTime:t,count,done,lost,avg:wait/(started||1),signal,rate,batch},last?.id??null,kind==='batch'?650:1950)
 batch=[]}
 function start(p,t){active=p;p.start=t;wait+=t-p.in;started++;end=t+service}
 while(true){
 let prevSignal=signal,prevLost=lost,t=Math.min(arrival,end,cut)
 if(t>v.ms+1e-8)break
 if(end<=t+1e-8){done++;active.end=t;batch.push({...active,from:'R1'});active=null;end=Infinity;if(q.length)start(q.shift(),t)}
 if(cut<=t+1e-8){rate/=2;gap*=2;arrival=t+2*(arrival-t);cut=Infinity;flush(t,'cut')}
 if(arrival<=t+1e-8&&t<v.ms-1e-8){
 for(let from of ['A','B','C']){
 let p={id:++count,from,in:t};
 if(!active)start(p,t);else if(q.length<v.cap)q.push(p);else{lost++;p.drop=true}
 batch.push({...p})
 if(v.feedback&&signal===null&&q.length>=Math.ceil(.8*v.cap)){signal=t;cut=(Math.floor(t/5+1e-8)+1)*5}}
 arrival+=gap
 }else if(arrival<=t+1e-8)arrival=Infinity
 check(count<=6000,'ms','超过 6000 包，请缩短时长或降低速率')
 if(signal!==prevSignal)flush(t,'signal')
 else if(!prevLost&&lost)flush(t,'full')
 else if(t<v.ms-1e-8&&(count<=6||batch.length>=12))flush(t)}
 flush(v.ms,batch.length?'batch':'idle')
}
if(typeof module!=='undefined')module.exports={simulate,divide,checksum,sum,fragments,routes0,mask,ip,addr}

