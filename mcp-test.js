const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const M=require('./model'),invoke=require('./client');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fp-mcp-check-')),file=path.join(dir,'timeline.json');
 try{
 const a={id:'a',duration:10,speech:[{start:1,end:3,text:'New Horizon'}]},edit={...M.defaults(),clips:[M.clip(a)]};
 const setup=require('./engines').configure('claude',{mcp:true,model:'sonnet',effort:'medium',assets:[a],edit},dir);
 assert.ok(setup.flags.includes('--mcp-config'));assert.equal((await setup.inspect()).duration,10);
 assert.equal((await invoke(file,'find_dialogue',{phrase:'horizon'}))[0].start,1);
 await assert.rejects(invoke(file,'check_cut',{shots:[{source:'a',start:0,end:40}]}),/outside/);
 const result=await setup.finish({edit});assert.deepEqual(result.used,['inspect_timeline','find_dialogue','check_cut']);console.log('PASS',result.used,result.checked)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})()
