const {bin,run}=require('./process'),fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto'),M=require('./model');
const digest=s=>crypto.createHash('sha256').update(s).digest('hex').slice(0,24);
const ff=(args,opts)=>run(bin('ffmpeg'),['-nostdin','-hide_banner','-loglevel','error','-y',...args],{timeout:7200000,...opts});
async function probe(file,signal){
 const r=JSON.parse((await run(bin('ffprobe'),['-v','error','-show_streams','-show_format','-of','json',file],{signal,timeout:60000})).stdout);
 const v=r.streams.find(x=>x.codec_type==='video'&&!x.disposition?.attached_pic),a=r.streams.find(x=>x.codec_type==='audio');
 if(!a&&!v)throw Error('No supported streams');
 const duration=+(v?.duration||r.format.duration||a?.duration);
 if(!(duration>.1&&duration<=21600))throw Error('Use media between 0.1 seconds and six hours.');
 const rotation=Math.abs(v?.side_data_list?.find(x=>x.rotation)?.rotation||0);
 return {duration:M.round(duration),width:(rotation===90?v?.height:v?.width)||0,height:(rotation===90?v?.width:v?.height)||0,audio:!v,hasAudio:!!a,codec:v?.codec_name||a?.codec_name};
}
function progress(total,notify){return s=>{const m=s.match(/^out_time_us=(\d+)/);if(m)notify(Math.min(.999,Number(m[1])/1000000/total))}}
async function ingest(file,cache,signal,notify=()=>{}){
 const stat=fs.statSync(file);if(!stat.isFile())throw Error('Choose a local file');
 const id=digest(file+stat.size+':'+stat.mtimeMs+':v4'),dir=path.join(cache,id);
 fs.mkdirSync(dir,{recursive:true});
 const manifest=path.join(dir,'source.json');
 if(fs.existsSync(manifest)){let a=JSON.parse(fs.readFileSync(manifest));if(fs.existsSync(a.proxy)&&(a.audio||fs.existsSync(a.board)))return a;}
 const a={id,file,name:path.basename(file),...await probe(file,signal),gaps:[],wave:[],times:[],speech:[]};
 const proxy=a.proxy=path.join(dir,a.audio?'preview.m4a':'preview.mp4');
 const analysis=path.join(dir,'wave.raw');
 let args=['-loglevel','warning','-progress','pipe:2','-i',file];
 if(!a.audio)args.push('-map','0:V:0','-vf',"scale=w='min(iw,1280)':h='min(ih,1280)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1,format=yuv420p",'-c:v','libx264','-preset','veryfast','-threads','3','-g','24','-crf','20');
 if(a.hasAudio)args.push('-map','0:a:0','-c:a','aac','-ac','2','-ar','48000','-b:a','160k');
 args.push('-movflags','+faststart',proxy);
 if(a.hasAudio)args.push('-map','0:a:0','-vn','-ar','2000','-ac','1','-f','s16le',analysis);
 await ff(args,{signal,cwd:dir,onLine:progress(a.duration,p=>notify('Building preview',p))});
 if(a.hasAudio){
 const raw=fs.readFileSync(analysis);fs.unlinkSync(analysis);const count=Math.floor(raw.length/2),bins=Math.min(2400,Math.max(180,Math.floor(a.duration*15)));
 let quiet=-1;
 for(let i=0;i<bins;i++){let peak=0;for(let j=Math.floor(i*count/bins);j<Math.floor((i+1)*count/bins);j++)peak=Math.max(peak,Math.abs(raw.readInt16LE(j*2))/32768);a.wave.push(Math.round(Math.sqrt(peak)*100));}
 for(let i=0;i<count;i+=100){let sum=0;for(let j=i;j<Math.min(i+100,count);j++){let v=raw.readInt16LE(j*2);sum+=v*v;}
 if(sum/100<110000){if(quiet<0)quiet=i/2000}else if(quiet>=0){if(i/2000-quiet>.45)a.gaps.push([quiet,i/2000]);quiet=-1}}
 if(quiet>=0&&a.duration-quiet>.45)a.gaps.push([quiet,a.duration]);
 }
 if(!a.audio){
 notify('Sampling frames',.96);a.times=Array.from({length:12},(_,i)=>M.round((i+.5)*a.duration/12));
 a.board=path.join(dir,'sheet.jpg');
 await ff(['-i',proxy,'-vf','fps='+12/a.duration+':start_time=0:round=up,scale=256:144:force_original_aspect_ratio=decrease,pad=256:144:(ow-iw)/2:(oh-ih)/2,tile=4x3','-frames:v','1','-q:v','3',a.board],{signal});
 if(!fs.existsSync(a.board))throw Error('Could not decode video frames.');
 }
 fs.writeFileSync(manifest,JSON.stringify(a));return a;
}
function speechPaths(){
 const py=[path.join(process.env.LOCALAPPDATA,'FramePilotSpeech/Scripts/python.exe')].find(x=>fs.existsSync(x));
 const models=path.join(os.homedir(),'.cache/huggingface/hub');
 for(let size of ['tiny.en','small.en']){
 let folder=path.join(models,'models--Systran--faster-whisper-'+size,'snapshots');
 if(fs.existsSync(folder))for(const hash of fs.readdirSync(folder)){const model=path.join(folder,hash);if(py&&fs.existsSync(path.join(model,'model.bin')))return {py,model};}
 }
}
async function transcribe(a,signal){
 const paths=speechPaths();if(!paths)throw Error('Local English speech engine unavailable. Import an SRT file instead.');
 if(!a.hasAudio)throw Error('This source has no audio.');
 let {stdout}=await run(paths.py,['-I',path.join(__dirname,'transcribe.py'),paths.model,a.proxy,bin('ffmpeg')],{signal,timeout:7200000,env:{...process.env,HF_HUB_OFFLINE:'1'}});
 return JSON.parse(stdout);
}
function parseSrt(text){
 let rows=[];for(let block of text.replace(/\r/g,'').trim().split(/\n\s*\n/)){
 let lines=block.split('\n'),idx=lines.findIndex(x=>x.includes('-->'));if(idx<0)continue;
 const times=lines[idx].match(/\d{1,3}:\d\d:\d\d[.,]\d{3}/g);
 if(!times||times.length!==2)continue;
 let [start,end]=times.map(v=>v.replace(',','.').split(':').reduce((s,n)=>60*s+Number(n),0));const t=lines.slice(idx+1).join(' ').trim();if(end>start&&t)rows.push({start,end,text:t.slice(0,450)});
 }if(!rows.length)throw Error('No valid SRT captions found.');return rows.sort((a,b)=>a.start-b.start);
}
const grades={Original:'null',Cinema:'eq=contrast=1.12:saturation=0.82:brightness=-0.018',Warm:'colorbalance=rm=.10:bm=-.08,eq=saturation=1.1',Cool:'colorbalance=bm=.10:rm=-.07',Mono:'hue=s=0',Punch:'eq=contrast=1.09:saturation=1.38'};
function dimensions(ratio,size){let [x,y]=ratio.split(':').map(Number),factor=size/Math.min(x,y);if(x<y)factor=size/x;return [2*Math.round(x*factor/2),2*Math.round(y*factor/2)]}
function wrap(s,len){let lines=[''];for(let word of s.split(/\s+/)){while(word.length>len){lines.push(word.slice(0,len));word=word.slice(len)}if(lines.at(-1).length+word.length>len)lines.push(word);else lines[lines.length-1]=(lines.at(-1)+' '+word).trim()}return lines.filter(Boolean).join('\n')}
async function render(raw,assets,file,size,signal,notify=()=>{}){
 const edit=M.validate(raw,assets);if(!edit.clips.length)throw Error('Add video to the timeline.');
 const [w,h]=dimensions(edit.ratio,size);const temp=fs.mkdtempSync(path.join(os.tmpdir(),'frame-export-'));
 const dest=path.join(path.dirname(file),'.framepilot-'+crypto.randomUUID()+'.mp4');
 let total=M.duration(edit),args=['-filter_complex_threads','3','-progress','pipe:2'],filters=[],links='',track=edit.clips.length;
 try{
 fs.copyFileSync(path.join(process.env.SystemRoot,'Fonts','segoeuib.ttf'),path.join(temp,'font.ttf'));
 let texts=0;
 function overlay(text,pos,big,start,end){
  let font=Math.round(Math.min(w,h)*(big?.069:.049));const filename='text'+texts+++'.txt';fs.writeFileSync(path.join(temp,filename),wrap(text,Math.max(12,Math.floor(w*.82/(font*.62)))));
  let y=pos==='center'?'(h-text_h)/2':pos==='top'?'h*0.1':'h*0.89-text_h';
  return "drawtext=fontfile=font.ttf:textfile="+filename+":expansion=none:fontsize="+font+":fontcolor=white:x=(w-text_w)/2:y="+y+":box=1:boxcolor=black@0.52:boxborderw="+Math.round(font*.28)+":line_spacing=5"+(start!==undefined?":enable='between(t,"+start+","+end+")'":'');
 }
 edit.clips.forEach((c,i)=>{
  const src=assets.find(a=>a.id===c.source),len=M.length(c);
  if(!fs.existsSync(src.file))throw Error('Missing media: '+src.name);
  args.push('-threads','2','-ss',String(c.start),'-t',String(c.end-c.start),'-i',src.file);
  let base=edit.fit==='cover'?'increase':'decrease';
  let v=['setpts=(PTS-STARTPTS)/'+c.speed,'fps=30','scale='+w+':'+h+':force_original_aspect_ratio='+base+':force_divisible_by=2','setsar=1'];
  if(c.zoom!==1)v.push('scale=trunc(iw*'+c.zoom+'/2)*2:trunc(ih*'+c.zoom+'/2)*2');
  v.push("crop='min(iw,"+w+")':'min(ih,"+h+")':(in_w-out_w)*"+(c.pan+1)/2+':(in_h-out_h)*'+(c.tilt+1)/2,'pad='+w+':'+h+':(ow-iw)/2:(oh-ih)/2:black','setsar=1','format=yuv420p',grades[c.look],'tpad=stop_mode=clone:stop_duration=0.15','trim=duration='+len,'setpts=PTS-STARTPTS');
  if(c.title)v.push(overlay(c.title,c.position,true));
  let a=['aresample=48000','aformat=sample_fmts=fltp:channel_layouts=stereo','asetpts=PTS-STARTPTS'];
  if(c.speed!==1)a.push('atempo='+Math.sqrt(c.speed),'atempo='+Math.sqrt(c.speed));
  a.push('volume='+c.volume,'apad','atrim=duration='+len,'asetpts=PTS-STARTPTS');
  if(c.fade>0)for(let [mode,t] of [['in',0],['out',len-c.fade]]){v.push('fade=t='+mode+':st='+t+':d='+c.fade);a.push('afade=t='+mode+':st='+t+':d='+c.fade)}
  filters.push('['+i+':V:0]'+v.join(',')+'[v'+i+']',(src.hasAudio?'['+i+':a:0]':'anullsrc=r=48000:cl=stereo,')+a.join(',')+'[a'+i+']');
  links+='[v'+i+'][a'+i+']';
 });
 filters.push(links+'concat=n='+track+':v=1:a=1[joined][mix]');
 let captions=edit.captions?M.subtitles(edit,assets):[];
 if(captions.length>2500)throw Error('Use an SRT sidecar for more than 2500 captions.');
 filters.push('[joined]'+(captions.length?captions.map(c=>overlay(c.text,'bottom',false,c.start,c.end)).join(','):'null')+'[video]');
 if(edit.music){args.push('-stream_loop','-1','-i',assets.find(a=>a.id===edit.music).file);filters.push('['+track+':a:0]volume='+edit.musicGain+',atrim=duration='+total+'[bed]','[mix][bed]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.96:level=0:latency=1[audio]')}
 else filters.push('[mix]alimiter=limit=0.96:level=0:latency=1[audio]');
 fs.writeFileSync(path.join(temp,'edit.txt'),filters.join(';\n'));
 await ff([...args,'-/filter_complex','edit.txt','-map','[video]','-map','[audio]','-c:v','libx264','-preset',size<720?'ultrafast':'veryfast','-threads','4','-pix_fmt','yuv420p','-crf',size<720?'23':'18','-c:a','aac','-b:a','192k','-movflags','+faststart','-t',String(total),dest],{signal,cwd:temp,onLine:progress(total,p=>notify('Rendering '+w+' × '+h,p))});
 const check=await probe(dest,signal);if(check.width!==w||check.height!==h||!check.hasAudio||Math.abs(check.duration-total)>.25)throw Error('The rendered media did not pass verification.');
 if(fs.existsSync(file))throw Error('Choose a new filename to avoid replacing an existing file.');
 fs.renameSync(dest,file);return check;
 }finally{fs.rmSync(dest,{force:true});fs.rmSync(temp,{recursive:true,force:true})}
}
module.exports={ingest,render,probe,parseSrt,transcribe,speechPaths,digest,dimensions};

