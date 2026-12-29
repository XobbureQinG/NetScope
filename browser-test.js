window.onerror=(m,u,l)=>{window.fault=m+' line '+l}
function verify(){
 let frames=0
 const ok=(b,k)=>{if(!b||window.fault)throw Error((window.fault||k)+' scene '+scene+' step '+idx)}
 const set=(k,x)=>{let a=el(k);if(a.tagName==='SELECT')a.selectedIndex=x;else if(a.type==='checkbox')a.checked=x;else a.value=x;a.dispatchEvent(new Event('input',{bubbles:true}))}
 const finish=()=>jump(model.events.length-1)
 for(let i=0;i<8;i++){
 openLab(i);ok(model,'init');let sel=el('mode')||el('target')
 for(let j=0;j<(sel?.options.length||1);j++){
 if(sel)set(sel.id,j)
 ok(model,'valid preset')
 for(let k=0;k<model.events.length;k++){
 jump(k);f=.45;move();f=1;move();if(el('packet')){el('packet').click();closeDrawer()}
 ok(el('action').innerText.includes('STEP'),'render')
 frames++
 }
 prepare()
 }
 }
 openLab(1);set('q',23);ok(!model&&el('q').classList.contains('bad')&&!el('num').value,'prefix')
 set('q',26);set('num',3);ok(!model,'power');set('num',8);ok(v.q===27,'count');set('p',0);set('net','0.0.0.0');set('q',30);finish();flipPage(1)
 openLab(2);el('reset').click();finish();ok(learned.cache.A['192.168.1.30'],'C')
 set('target',2);ok(el('data').innerText.includes('192.168.1.30'),'visible');finish()
 ok(Object.keys(learned.cache.A).length===2&&Object.keys(learned.table).length===3,'D');set('target',1);finish();ok(current().state.requests===0,'hit')
 const step=idx,cache=JSON.stringify(learned),theme=document.documentElement.className
 el('theme').click()
 ok(document.documentElement.className!==theme&&idx===step&&JSON.stringify(learned)===cache,'theme preserves playback and cache')
 el('theme').click()
 ok(document.documentElement.className===theme,'restore theme')
 el('again').click();pause();el('stop').click();clearOne(1);ok(el('data').innerText.includes('192.168.1.30')&&!Object.keys(learned.table).length,'MAC only')
 finish();ok(current().state.requests===0&&model.events.some(x=>x.state.flood),'flood');clearOne(0);ok(el('data').innerText.includes('02:00:00:00:00:01'),'arp only')
 set('off',true);finish();ok(current().state.requests===3&&$('.offline'),'off');el('reset').click()
 openLab(3);el('routes').children[0].children[0].click();finish();ok(current().state.best===24,'LPM');editRoute(-1);set('target',1);finish();ok(current().state.next==='R2','new route');set('ttl',2);finish();ok($('.device.drop'),'ttl')
 openLab(4);set('order',1);finish();inspect('报文');ok(el('drawer').innerText.includes('4000 B')&&!el('drawer').innerText.includes('分片 #3'),'joined');closeDrawer()
 set('loss',2);finish();ok(current().state.done===false,'loss');set('df',true);finish();ok(current().state.icmp[0]===772,'df')
 openLab(6);set('mode',1);jump(14);ok(!el('packet'),'stable');jump(20);ok($('#data .updated').innerText.includes('R1'),'rip row');finish();ok(!el('packet'),'stable again')
 openLab(7);preset(0);set('ms',8);finish();ok(!$('.flight'),'phantom')
 set('ms',100);preset(1);jump(model.events.findIndex(e=>e.state.kind==='full'));ok($('.flight.drop'),'drop');preset(2);jump(model.events.findIndex(e=>e.state.kind==='signal'));ok(document.querySelectorAll('.signal').length===3,'signal');finish();compareQueue();closeDrawer()
 openLab(0);el('play').click();tick(last+120);let old=f;el('packet').dispatchEvent(new Event('pointerenter'));tick(last+100);ok(f===old,'hover');el('packet').click();closeDrawer();ok(!playing,'lock')
 ok(!window.fault,'runtime')
 return 'PASS '+frames+' screens + ARP / subnet / routes / fragments / RIP / queue / playback'
}
function audit(){
 let overlaps=new Set()
 for(let i of [0,1,2,3,4,5,6,7]){
 openLab(i)
 if(i===1||i===6){el('mode').selectedIndex=1;prepare()}
 for(let k=0;k<model.events.length;k++){
 jump(k)
 for(let t of [.05,.5,.95]){
 f=t;move()
 let devices=[...document.querySelectorAll('.device')],packets=[...document.querySelectorAll('.flight:not(.drop):not(.pass)')]
 for(let p of packets){
 let a=p.getBoundingClientRect()
 for(let d of devices.concat(packets)){
 if(d===p)continue
 let b=d.getBoundingClientRect()
 let x=Math.min(a.right,b.right)-Math.max(a.left,b.left),y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
 if(x>5&&y>5)overlaps.add((i+1)+' '+p.innerText+' on '+d.innerText.split('\n')[0])
 }
 }
 }
 }
 }
 return [...overlaps].slice(0,16).join(' ; ')||'clear'
}
// Run in a disposable copy of the built page. No network or third-party modules.
function runBrowserTests(){
 const result=verify()
 const collisions=audit()
 if(collisions!=='clear')throw Error(collisions)
 openLab(0)
 return result+' / overlap audit clear'
}
