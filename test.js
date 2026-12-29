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
console.log(cases+' tests passed')
