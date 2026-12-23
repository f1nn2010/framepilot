const {spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
function bin(name){
 const base=path.join(process.env.APPDATA||'','npm','node_modules');
 let files=[];
 if(name==='agy')files.push(path.join(process.env.LOCALAPPDATA||'','agy/bin/agy.exe'));
 if(name==='codex')files.push(path.join(base,'@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe'));
 if(name==='claude')files.push(path.join(process.env.USERPROFILE||'','.local/bin/claude.exe'),path.join(base,'@anthropic-ai/claude-code/bin/claude.exe'));
 if(name.startsWith('ff')){
 const winget=path.join(process.env.LOCALAPPDATA||'','Microsoft/WinGet/Packages');
 try{for(let dir of fs.readdirSync(winget).filter(n=>n.startsWith('Gyan.FFmpeg'))){for(let v of fs.readdirSync(path.join(winget,dir)).reverse())files.push(path.join(winget,dir,v,'bin',name+'.exe'));}}catch{}
 }
 for(let d of (process.env.PATH||'').split(path.delimiter))if(path.isAbsolute(d))files.push(path.join(d,name+'.exe'));
 let found=files.find(f=>fs.existsSync(f));if(!found)throw Error(name+' executable missing. Install it and restart FramePilot.');return found;
}
function run(file,args,{cwd,signal,input='',timeout=600000,onLine,env=process.env,stream}={}){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted)return reject(Error('Cancelled'));
  let p=spawn(file,args,{cwd,windowsHide:true,shell:false,env,stdio:['pipe','pipe','pipe']});
  let stdout='',stderr='',pending='',expired=false;
  const cancel=()=>{if(p.exitCode===null)p.kill()};const timer=setTimeout(()=>{expired=true;cancel()},timeout);
  signal?.addEventListener('abort',cancel,{once:true});
  p.stdout.on('data',d=>{if(stream)stream(d);else stdout=(stdout+d).slice(-6000000)});
  if(!stream)p.stdout.setEncoding('utf8');
  p.stderr.setEncoding('utf8');p.stderr.on('data',s=>{stderr=(stderr+s).slice(-120000);if(onLine){let l=(pending+s).split(/[\n\r]/);pending=l.pop();for(let x of l)onLine(x)}});
  p.stdin.on('error',()=>{});p.stdin.end(input);
  p.on('error',reject);p.on('close',code=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);
    if(signal?.aborted)return reject(Error('Cancelled'));if(expired)return reject(Error('Timed out waiting for '+path.basename(file)));
    if(code!==0){let e=Error((stderr.trim()||stdout.trim()||'Exit '+code).slice(-900));e.stdout=stdout;reject(e)}else resolve({stdout,stderr});
  });
 });
}
module.exports={bin,run};

