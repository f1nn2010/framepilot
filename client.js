const {spawn}=require('node:child_process'),path=require('node:path'),{bin}=require('./process');
module.exports=function invoke(file,name,args,signal){
 return new Promise((resolve,reject)=>{
 const child=spawn(bin('node'),[path.join(__dirname,'mcp.js'),file],{windowsHide:true,signal:signal||undefined});
 const timer=setTimeout(()=>done(Error('Timeline tool timed out')),12000);
 function done(err,data){clearTimeout(timer);child.stdin.end();if(err){child.kill();reject(err)}else resolve(data)}
 child.on('error',done);child.stdin.on('error',done);
 child.on('close',()=>{clearTimeout(timer);reject(Error('MCP server disconnected'))});
 const send=(id,method,params)=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
 require('node:readline').createInterface({input:child.stdout}).on('line',line=>{
 try{
 let {id,result,error}=JSON.parse(line);
 if(error||result?.isError)throw Error(error?.message||result.content[0].text);
 if(id===1){send(undefined,'notifications/initialized',{});send(2,'tools/list',{})}
 if(id===2){if(!result.tools.some(t=>t.name===name))throw Error('Missing MCP tool');send(3,'tools/call',{name,arguments:args})}
 if(id===3)done(null,JSON.parse(result.content[0].text))
 }catch(e){done(e)}
 });
 send(1,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'FramePilot',version:'1.2.0'}})
 })
}
