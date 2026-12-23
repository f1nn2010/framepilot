const {run,bin}=require('./process'),fs=require('fs'),path=require('path');
async function catalog(){
 const out={agy:[],claude:['sonnet','opus','haiku'].map(id=>({id,levels:['low','medium','high']})),codex:[]};
 try{let {stdout}=await run(bin('codex'),['debug','models'],{timeout:15000});
 out.codex=JSON.parse(stdout).models.filter(x=>x.visibility==='list').map(x=>({id:x.slug,levels:x.supported_reasoning_levels.map(y=>y.effort)}))
 }catch{}
 try{const r=await run(bin('agy'),['models'],{timeout:20000,cwd:require('os').tmpdir()});
 out.agy=r.stdout.split(/\r?\n/).filter(x=>/^[\w.-]+\t/.test(x)).map(x=>({id:x.split('\t')[0],levels:[]}))}catch{}
 return out
}
function configure(provider,data,cwd){
 let {model,effort,mcp}=data,flags=[];
 if(model){if(!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,100}$/.test(model))throw Error('Invalid model identifier');flags.push('--model',model)}
 if(effort){if(!['low','medium','high','xhigh','max','ultra'].includes(effort))throw Error('Invalid effort');flags.push(...(provider==='codex'?['-c','model_reasoning_effort="'+effort+'"']:['--effort',effort]))}
 const file=path.join(cwd,'timeline.json');
 if(mcp){
 const command=bin('node'),args=[path.join(__dirname,'mcp.js'),file];
 fs.writeFileSync(file,JSON.stringify({edit:data.edit,assets:data.assets.map(({id,audio,duration,speech})=>({id,audio,duration,speech:speech||[]}))}));
 if(provider==='codex')flags.push('-c','mcp_servers={framepilot={required=true,enabled=true,tools={inspect_timeline={approval_mode="approve"},find_dialogue={approval_mode="approve"},check_cut={approval_mode="approve"}},command='+JSON.stringify(command)+',args='+JSON.stringify(args)+'}}');
 else if(provider==='claude')flags.push('--mcp-config',JSON.stringify({mcpServers:{framepilot:{command,args}}}),'--allowedTools',require('./mcp').map(x=>'mcp__framepilot__'+x.name).join(','))
 }
 const invoke=(name,args)=>require('./client')(file,name,args,data.signal);
 return {flags,inspect:()=>invoke('inspect_timeline',{}),finish:async r=>{
 if(!mcp)return {...r,used:[]};
 const checked=await invoke('check_cut',{shots:r.edit.clips.map(({source,start,end,speed})=>({source,start,end,speed}))});
 return {...r,checked,used:fs.readFileSync(file+'.log','utf8').trim().split('\n')}
 }}
}
module.exports={configure,catalog};
