// Node.js 18+ · 将可编辑源文件合成单文件离线版
const fs=require('node:fs')
const read=f=>fs.readFileSync(f,'utf8')
let html=read('index.html').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
for(let file of ['engine.js','visual.js','ui.js'])html=html.replace('<script src="'+file+'"></script>',()=>'<script>'+read(file)+'</script>')
fs.writeFileSync('NetScope.html',html)
console.log('Built NetScope.html')
