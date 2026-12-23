'use strict';
const fs=require('node:fs'),path=require('node:path'),M=require('./model');
const tools=[
 ['inspect_timeline','Return the active timeline with source ranges, edit settings and output offsets.',{}],
 ['find_dialogue','Search source transcripts for spoken words and return source timestamps.',{phrase:{type:'string',minLength:1}}],
 ['check_cut','Validate a proposed sequence of source ranges and report duration before returning an edit.',{shots:{type:'array',minItems:1,maxItems:120,items:{type:'object',properties:{source:{type:'string'},start:{type:'number'},end:{type:'number'},speed:{type:'number'}},required:['source','start','end'],additionalProperties:false}}}]
].map(([name,description,properties])=>({name,description,annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true},inputSchema:{type:'object',properties,required:Object.keys(properties),additionalProperties:false}}));
function server(file){
 const {edit,assets}=JSON.parse(fs.readFileSync(file,'utf8'));
 function call(name,args){
 if(name==='inspect_timeline'){let pos=0;return {...edit,duration:M.duration(edit),clips:edit.clips.map(c=>{let offset=M.round(pos);pos+=M.length(c);return {...c,offset}})}}
 if(name==='find_dialogue'){let q=String(args.phrase||'').trim().toLowerCase();if(!q)throw Error('Enter a phrase');return assets.flatMap(a=>a.speech.filter(s=>s.text.toLowerCase().includes(q)).map(s=>({...s,source:a.id}))).slice(0,40)}
 if(name==='check_cut'){if(!args.shots?.length)throw Error('Supply shots');let proposal=M.validate({...edit,clips:args.shots},assets);return {duration:M.round(M.duration(proposal)),count:proposal.clips.length}}
 throw Error('Unknown tool')
 }
 const send=o=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...o})+'\n');
 require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 let r;try{r=JSON.parse(line)}catch{return send({id:null,error:{code:-32700,message:'Parse error'}})}
 if(r?.id==null)return;
 let result={},id=r.id;
 switch(r.method){
 case 'initialize':result={protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(r.params?.protocolVersion)?r.params.protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'framepilot',version:'1.2.0'}};break;
 case 'ping':break;
 case 'tools/list':result={tools};break;
 case 'tools/call':{
 const name=r.params?.name;
 if(!tools.some(x=>x.name===name))return send({id,error:{code:-32602,message:'Unknown tool'}});
 try{const data=call(name,r.params.arguments||{});fs.appendFileSync(file+'.log',name+'\n');result={content:[{type:'text',text:JSON.stringify(data)}]}}
 catch(e){result={isError:true,content:[{type:'text',text:e.message}]}}break}
 default:return send({id,error:{code:-32601,message:'Method not found'}})
 }
 send({id,result})
 })
}
if(require.main===module)server(path.resolve(process.argv[2]));
module.exports=tools;
