const {simulate,divide,checksum,sum,fragments,routes0,mask,ip,addr}=require('./engine')
const assert=require('node:assert/strict')
let cases=0
function test(name,fn){fn();console.log('PASS',++cases,name)}
const end=(i,v)=>simulate(i,v).events.at(-1).state
const base={src:'192.168.1.10',dst:'192.168.1.20',ttl:64,len:1000,id:1,proto:0}
test('IPv4 F295',()=>assert.equal(checksum('4500 03E8 0001 0000 4011 0000 C0A8 010A C0A8 0214'.split(' ').map(x=>parseInt(x,16))),0xf295))
for(let mode=0;mode<4;mode++)test('IPv4 mode '+mode,()=>assert.equal(sum(end(0,{...base,mode}).w)===65535,mode!==1))
test('IPv4 invalid',()=>assert.throws(()=>simulate(0,{...base,dst:base.src})))
test('/0 pagination and /26',()=>{
 assert.equal(mask(0),0);assert.equal(addr(ip('255.255.255.255')),'255.255.255.255')
 assert.equal(divide('0.0.0.0',0,30).rows.length,8)
 assert.deepEqual(divide('192.168.1.0',24,26).rows[1],[2,...[64,65,126,127].map(x=>'192.168.1.'+x)])})
test('wrong mask',()=>assert.match(simulate(1,{mode:3}).events.at(-1).action,/超时/))
test('ARP cold/warm/remote/offline',()=>{
 let s=end(2,{target:1});assert.equal(s.requests,1)
 assert.equal(end(2,{target:1,cache:s.cache,table:s.table}).requests,0)
 assert.equal(end(2,{target:3}).requests,2);assert.equal(end(2,{target:1,off:true}).requests,3)})
for(let i=0;i<=4;i++)test('LPM '+i,()=>{
 let s=end(3,{...base,routes:routes0.map((text,j)=>({text,on:j>=i}))})
 assert.equal(s.best,[32,24,16,0,-1][i]);assert.equal(s.hops.at(-1)[1],i<4?61:64)})
const frag={len:4000,m1:4500,m2:1500,m3:1500,id:100,loss:0}
test('fragments',()=>{
 let s=end(4,frag);assert.deepEqual(s.parts.map(p=>[p.n,p.offset,p.mf]),[[1480,0,1],[1480,185,1],[1020,370,0]])
 assert.deepEqual(end(4,{...frag,order:1}).buf,[3,1,2]);assert.deepEqual(end(4,{...frag,loss:2}).buf,[])
 assert.equal(fragments(1499,1499).length,1);assert.equal(fragments(4000,1499)[0].n,1472)
 assert.throws(()=>end(4,{...frag,m3:1200}));assert.equal(end(4,{...frag,df:true}).icmp[0],772)})
for(let mode=0;mode<5;mode++)test('ICMP '+mode,()=>{
 let s=end(5,{mode,m2:1500});assert.equal(s.icmp[0],[0,2816,2816,768,772][mode]);assert.equal(sum(s.icmp),65535);assert.equal(s.ref.length,mode?14:0)})
test('RIP normal and broken',()=>{
 assert.deepEqual(end(6,{limit:8}).r.R1,[2,'R3']);assert.deepEqual(end(6,{limit:8,mode:1}).r.R1,[3,'R2'])})
for(let [rate,feedback] of [[2,false],[6,false],[6,true]])test('FIFO '+rate+' feedback '+feedback,()=>{
 let v={rate,feedback,out:10,cap:20,ms:100},a=simulate(7,v)
 assert.deepEqual(a,simulate(7,v))
 for(let {state:s} of a.events)assert.equal(s.count,s.done+Number(!!s.active)+s.q.length+s.lost)
 let s=a.events.at(-1).state
 console.log('  arrivals, done, waiting, dropped, Mbps',s.count,s.done,s.q.length,s.lost,3*s.rate)
 assert.equal(s.rate,feedback?3:rate);assert.equal(s.lost>0,rate===6&&!feedback)})

test('prefix /24 to /23',()=>assert.throws(()=>divide('192.168.1.0',24,23),e=>e.key==='q'))
test('C → D → C learning and isolated tables',()=>{
 const c=end(2,{target:1}),d=end(2,{...c,target:2})
 assert.equal(Object.keys(c.cache.A).length,1)
 assert.equal(Object.keys(d.cache.A).length,2)
 assert.equal(Object.keys(d.table).length,3)
 assert.equal(end(2,{...d,target:1}).requests,0)
 assert.equal(end(2,{...d,target:1,cache:{}}).requests,1)
 const flood=simulate(2,{...d,target:1,table:{}}).events
 assert.ok(flood.some(e=>e.type==='IPv4'&&e.state.flood))
 assert.equal(flood.at(-1).state.requests,0)
})
test('complete reassembly header restored',()=>{
 for(const order of [0,1]){
 const s=end(4,{...frag,order})
 assert.equal(s.w[1],4000);assert.equal(s.w[2],100);assert.equal(s.w[3],0)
 assert.equal(s.part,null);assert.equal(sum(s.w),65535)
 }
})
test('missing fragment timeout',()=>{
 const events=simulate(4,{...frag,loss:2}).events
 assert.deepEqual(events.at(-2).state.buf,[1,3])
 assert.deepEqual(events.at(-1).state.buf,[])
 assert.equal(events.at(-1).state.w,null)
})
test('ICMP errors reference an original header and reach A',()=>{
 for(const mode of [1,2,3,4]){
 const s=end(5,{mode,m2:1500})
 assert.ok(s.failure&&s.received)
 assert.equal(s.dst,base.src)
 assert.equal(sum(s.ref.slice(0,10)),65535)
 if(mode===4)assert.equal(s.icmp[3],1500)
 }
})
test('poison reverse, route changes and two convergence points',()=>{
 const e=simulate(6,{mode:1,limit:8}).events
 assert.deepEqual(e.filter(x=>x.state.kind==='stable').map(x=>x.state.r.R1[0]),[2,3])
 assert.deepEqual(e.find(x=>x.state.kind==='apply'&&x.state.down).state.changed,['R1'])
 for(const x of e.filter(x=>x.state.kind==='ad'&&x.state.poison)){
 assert.equal(x.state.metric,16);assert.equal(x.state.r[x.from][1],x.to)
 }
})
const fifo={cap:20,out:10,rate:6,ms:100}
test('sampled FIFO keeps first backlog and empty batch has no packet',()=>{
 const e=simulate(7,{...fifo,rate:2,ms:8}).events
 assert.deepEqual(e[0].state.q,[2,3]);assert.equal(e.at(-1).packet,null)
 assert.equal(e.at(-1).state.done,6)
})
test('first full queue and exact feedback timing',()=>{
 const over=simulate(7,fifo).events
 assert.equal(over.find(e=>e.state.kind==='full').state.batch.find(p=>p.drop).id,45)
 const fb=simulate(7,{...fifo,feedback:true}).events
 assert.equal(fb.filter(e=>e.state.kind==='signal').length,1)
 const cut=fb.find(e=>e.state.kind==='cut').state
 assert.equal(cut.simTime,15);assert.equal(cut.rate,3)
 assert.ok(Math.abs(cut.signal-40/3)<1e-7)
 assert.deepEqual([over.at(-1).state.lost,fb.at(-1).state.q.length],[81,6])
})
console.log(cases+' tests passed')
