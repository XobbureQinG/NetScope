// node smoke.js [path to Edge or Chrome]
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const browser=process.argv[2]||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'netscope-'))
try{
 const doc=path.join(dir,'verify.html')
 const test=fs.readFileSync('browser-test.js','utf8')
 const run='try{document.title=runBrowserTests()}catch(e){document.title="FAIL "+e.stack}'
 fs.writeFileSync(doc,fs.readFileSync('NetScope.html','utf8')+'<script>'+test+'\n'+run+'</script>')
 for(const width of [1155,1366]){
 const result=spawnSync(browser,['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+path.join(dir,'profile'+width),'--window-size='+width+',860','--dump-dom',require('node:url').pathToFileURL(doc).href],{encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:4000000})
 if(result.error)throw result.error
 const title=result.stdout.match(/<title>(.*?)<\/title>/s)?.[1]
 if(!title?.startsWith('PASS'))throw Error(title||result.stderr.slice(-500))
 console.log(width+'px '+title)
 }
}finally{
 fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})
}
