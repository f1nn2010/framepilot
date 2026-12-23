const {app,BrowserWindow,ipcMain,dialog,protocol,shell}=require('electron');
const fs=require('node:fs'),path=require('node:path'),{Readable}=require('node:stream'),{spawn}=require('node:child_process');
const media=require('./media'),providers=require('./providers'),M=require('./model'),{bin}=require('./process');
const qa=false;
const data=app.getPath('userData'),db=path.join(data,'workspace.json'),cache=path.join(data,'previews');
const sources=new Map(),urls=new Map(),renders=new Map();let win,job=null;
protocol.registerSchemesAsPrivileged([{scheme:'fpmedia',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}]);
if(!app.requestSingleInstanceLock()){app.quit()}else{
app.on('second-instance',()=>{if(win){win.restore();win.focus()}});
app.whenReady().then(start);
app.on('window-all-closed',()=>app.quit());
}
function serve(file){
 const id=media.digest(file);urls.set(id,file);return 'fpmedia://local/'+id;
}
function stream(req){
 const file=urls.get(new URL(req.url).pathname.slice(1));if(!file||!fs.existsSync(file))return new Response('',{status:404});
 const size=fs.statSync(file).size;let r=req.headers.get('range')?.match(/^bytes=(\d+)-(\d*)/);
 const start=r?+r[1]:0,end=r&&r[2]?Math.min(+r[2],size-1):size-1;
 if(start>end)return new Response('',{status:416});
 let headers={'Content-Type':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.m4a')?'audio/mp4':'video/mp4','Content-Length':String(end-start+1),'Accept-Ranges':'bytes','Cache-Control':'no-store'};
 if(r)headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
 return new Response(req.method==='HEAD'?null:Readable.toWeb(fs.createReadStream(file,{start,end})),{status:r?206:200,headers});
}
function publicAsset(a){
 sources.set(a.id,a);
 let {file,board,proxy,...rest}=a;
 return {...rest,src:serve(proxy),sheet:board?serve(board):null,missing:!fs.existsSync(file)};
}
function read(id){const a=sources.get(id);if(!a)throw Error('Missing local source. Reimport the file.');return a}
function store(state){
 const content=JSON.stringify({state,sources:[...sources.values()].filter(s=>state.projects.some(p=>p.ids.includes(s.id)))});
 const tmp=db+'.tmp';fs.writeFileSync(tmp,content);if(fs.existsSync(db))fs.copyFileSync(db,db+'.bak');fs.renameSync(tmp,db);
}
function init(){
 let saved;
 for(let f of [db,db+'.bak'])if(fs.existsSync(f)){try{saved=JSON.parse(fs.readFileSync(f,'utf8'));break}catch{}}
 if(!saved&&fs.existsSync(db))throw Error('Unable to read workspace. Your files have been preserved at '+data);
 return {state:saved?.state,assets:(saved?.sources||[]).map(publicAsset),speech:!!media.speechPaths(),qa};
}
function notify(stage,p=null){if(win&&!win.isDestroyed())win.webContents.send('progress',{stage,p});}
async function task(fn){if(job)throw Error('Wait for the current job to finish.');job=new AbortController();try{return await fn(job.signal)}finally{job=null}}
async function loadFiles(files,signal){
 let imported=[],errors=[];
 for(let [i,f] of files.entries()){
 if(signal.aborted)throw Error('Cancelled');
 try{
 if(!/\.(mp4|mov|mkv|webm|avi|m4v|wav|mp3|flac|m4a|ogg|aac)$/i.test(f)||!path.isAbsolute(f))throw Error('Unsupported file');
 const a=await media.ingest(f,cache,signal,(msg,p)=>notify(msg+'  '+(i+1)+'/'+files.length,p));
 if(sources.get(a.id)?.speech?.length)a.speech=sources.get(a.id).speech;
 imported.push(publicAsset(a));
 }catch(e){if(signal.aborted)throw Error('Cancelled');errors.push(path.basename(f)+': '+e.message.slice(-225))}
 }
 return {imported,errors};
}
async function savePath(name,ext){
 const r=await dialog.showSaveDialog(win,{defaultPath:path.join(app.getPath('videos'),name.replace(/[<>:"/\\|?*]/g,'-')+'.'+ext),filters:[{name:ext.toUpperCase(),extensions:[ext]}]});
 if(r.canceled)return null;
 if(!r.filePath.toLowerCase().endsWith('.'+ext)||fs.existsSync(r.filePath))throw Error('Use a new .'+ext+' filename. Originals and prior exports are protected.');
 return r.filePath;
}
async function action(op,a){
 switch(op){
 case 'init':return init();
 case 'persist':store(a);return true;
 case 'catalog':return require('./engines').catalog();
 case 'status':return Object.fromEntries(await Promise.all(['codex','claude','agy'].map(async key=>[key,await providers.auth(key)])));
 case 'login':{
 if(!['claude','codex'].includes(a))throw Error('Invalid CLI');
 const proc=spawn(bin(a),a==='claude'?['auth','login']:['login'],{detached:true,windowsHide:false,stdio:'ignore'});proc.unref();return true;}
 case 'cancel':if(job)job.abort();return true;
 case 'pick':{
 let files;
 if(a.paths)files=a.paths;
 else {let r=await dialog.showOpenDialog(win,{properties:['openFile','multiSelections'],filters:[{name:'Video and audio',extensions:'mp4 mov mkv webm avi m4v wav mp3 flac m4a ogg aac'.split(' ')}]});if(r.canceled)return null;files=r.filePaths;}
 return task(signal=>loadFiles(files,signal));}
 case 'plan':{
 const assets=a.ids.map(read);const edit=M.validate(a.edit,assets);
 return task(signal=>providers.plan(a.provider,{...a,assets,edit},signal,notify));}
 case 'speech':{
 let s=read(a.id),speech;
 if(a.srt){let r=await dialog.showOpenDialog(win,{filters:[{name:'SRT subtitles',extensions:['srt']}]});if(r.canceled)return null;
 if(fs.statSync(r.filePaths[0]).size>4000000)throw Error('Subtitle file too large.');speech=media.parseSrt(fs.readFileSync(r.filePaths[0],'utf8'));}
 else{notify('Transcribing locally · English');speech=await task(signal=>media.transcribe(s,signal));}
 s.speech=speech.filter(x=>x.start<s.duration);return publicAsset(s);}
 case 'srt':{
 const text=M.srt(a.edit,a.ids.map(read));if(!text)throw Error('Transcribe or import subtitles first.');
 let file=await savePath(a.name,'srt');if(file)fs.writeFileSync(file,text,{flag:'wx'});return file;}
 case 'render':{
 const assets=a.ids.map(read),ed=M.validate(a.edit,assets);
 if(![360,720,1080,1440,2160].includes(a.size))throw Error('Invalid resolution.');
 const key=media.digest(JSON.stringify([ed,a.ids,assets.map(x=>x.speech),'r2']));
 const dest=a.preview?path.join(cache,'review-'+key+'.mp4'):await savePath(a.name,'mp4');
 if(!dest)return null;
 for(const s of assets.filter(x=>ed.clips.some(c=>c.source===x.id)||x.id===ed.music)){
 const st=fs.statSync(s.file);if(media.digest(s.file+st.size+':'+st.mtimeMs+':v4')!==s.id)throw Error('Original changed on disk: '+s.name+'. Import the current version.');}
 if(!a.preview||!fs.existsSync(dest))await task(signal=>media.render(ed,assets,dest,a.preview?360:a.size,signal,notify));
 renders.set(key,dest);return {url:serve(dest),key,name:path.basename(dest)};}
 case 'show':if(renders.has(a))shell.showItemInFolder(renders.get(a));return;
 case 'source':shell.showItemInFolder(read(a).file);return;
 default:throw Error('Unknown command');
 }}
async function start(){
 fs.mkdirSync(cache,{recursive:true});protocol.handle('fpmedia',stream);
 win=new BrowserWindow({width:1490,height:940,minWidth:1060,minHeight:685,backgroundColor:'#101114',title:'FramePilot',icon:path.join(__dirname,'icon.ico'),autoHideMenuBar:true,show:!qa,webPreferences:{offscreen:qa,preload:path.join(__dirname,'preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
 win.removeMenu();win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
 ipcMain.handle('command',async(e,op,arg)=>{if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)throw Error('Invalid frame');try{return {ok:true,value:await action(op,arg)}}catch(x){return {ok:false,error:String(x.message).slice(-950)}}});
 win.on('close',e=>{if(job){if(dialog.showMessageBoxSync(win,{message:'Stop the active job and quit?',buttons:['Keep working','Stop and quit']})===0){e.preventDefault();return}job.abort();}});
 await win.loadFile(path.join(__dirname,'index.html'));
}
