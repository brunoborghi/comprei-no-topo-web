const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname,'..');
const read = f => fs.readFileSync(path.join(root,f),'utf8').replaceAll('\r\n','\n');
const hash = data => createHash('sha256').update(data).digest('hex');
function surface(){
  const node = [], clients = {};
  for(const f of fs.readdirSync(root).filter(f=>/^server.*\.ts$/.test(f))){
    for(const [,method,p] of read(f).matchAll(/app\.(get|post|put|delete|patch)\(\s*['"]((?:\/api\/|\/\.well-known\/)[^'"]+)/g))
      node.push(method.toUpperCase()+' '+p.replace(/:(\w+)/g,'{$1}'));
  }
  for(const f of fs.readdirSync(path.join(root,'src'),{recursive:true}).sort()){
    if(!/\.tsx?$/.test(f)) continue;
    const refs = [...read('src/'+f).matchAll(/['"\x60](\/api\/[^'"\x60?\s]+)/g)].map(m=>m[1].replace(/\$\{[^}]+\}/g,'{}'));
    if(refs.length) clients[f.replaceAll('\\','/')] = [...new Set(refs)].sort();
  }
  const files = ['openspec/contracts/openapi.yaml','openspec/contracts/firestore-contract.json','src/services/portfolioSync.ts','src/services/portfolioCoverage.ts','firestore.rules'];
  return {node:node.sort(),clients,files:Object.fromEntries(files.map(f=>[f,hash(read(f))])),
    database:JSON.parse(read('firebase-applet-config.json')).firestoreDatabaseId};
}
module.exports = surface;
if(require.main===module){
  const file=path.join(__dirname,'surface.json');
  if(process.argv.includes('--candidate')) console.log(JSON.stringify(surface(),null,2));
  else assert.deepStrictEqual(surface(),JSON.parse(fs.readFileSync(file,'utf8')));
}
