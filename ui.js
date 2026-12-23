'use strict';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)),el=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]));
const ico=n=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICONS[n]||'')+'</svg>';
all('[data-icon]').forEach(x=>x.innerHTML=ico(x.dataset.icon));
const video=el('video'),bed=el('bed'),dialog=el('dialog'),rail=el('rail'),content=el('content');
const uid=()=>crypto.randomUUID(),clone=structuredClone,fmt=(n,dec=true)=>{n=Math.max(0,Number(n)||0);let t=new Date(n*1000).toISOString();return t.slice(n>=3600?11:14,dec?22:19)};
const {length:len,duration:dur,locate,round,clamp}=M;
let state,assets={},speech=false,qa=false,busy=false,tab='chat',at=0,selected=0,playing=false,exact=null,muted=false,toastTimer,showAlt=true,loaded='',mouse=null,captionRows=[],prevClip=-1;
let auth={agy:{label:'Checking…'},codex:{label:'Checking…'},claude:{label:'Checking…'}};
const project=()=>state.projects.find(x=>x.id===state.current),thread=()=>project().threads.find(x=>x.id===project().current);
const edit=()=>thread().pending&&showAlt?thread().pending.edit:thread().edit;
const media=()=>project().ids.map(id=>assets[id]).filter(Boolean);
const newThread=(name='Main cut',ed=M.defaults())=>({id:uid(),name,edit:clone(ed),messages:[],history:[],future:[],pending:null,draft:''});
function makeProject(name){const t=newThread();return {id:uid(),name,ids:[],threads:[t],current:t.id}}
function toast(s){el('toast').textContent=s;el('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el('toast').hidden=true,4800)}
async function call(op,arg){let r=await studio.call(op,arg);if(!r.ok)throw Error(r.error);return r.value}
let saves=Promise.resolve();
function persist(){
 el('saved').textContent='Saving…';const data=clone(state);
 saves=saves.then(()=>call('persist',data)).then(()=>el('saved').textContent='Saved locally').catch(e=>{el('saved').textContent='Save failed';toast(e.message)});
}
function progress({stage,p}){el('jobText').textContent=stage;if(p==null)el('progress').removeAttribute('value');else el('progress').value=p}
studio.onProgress(progress);
async function work(title,fn){
 if(busy)throw Error('A job is already running.');pause();busy=true;progress({stage:title});el('job').hidden=false;
 try{return await fn()}finally{busy=false;el('job').hidden=true}
}
const message=e=>{toast(e.message||String(e));if(qa)console.error(String(e),e.stack)};
function ready(){if(busy)throw Error('Wait for the current job or cancel it.');}
function free(){ready();if(thread().pending)throw Error('Apply, branch or discard the suggested cut first.')}
function modal(title,html,actions=[]){
 if(dialog.open)dialog.close();dialog.innerHTML='<h2>'+esc(title)+'</h2>'+html+'<div class="row actions"><button data-a="close">Close</button>'+actions.map(([t],i)=>'<button data-button="'+i+'" class="'+(i===actions.length-1?'primary':'')+'">'+esc(t)+'</button>').join('')+'</div>';
 all('[data-button]').forEach(b=>b.onclick=async()=>{try{let cb=actions[+b.dataset.button][1];if(await cb()!==false)dialog.close()}catch(e){dialog.close();message(e)}});
 dialog.showModal();
}
function askName(label,old,fn){modal(label,'<input maxlength="64" id="rename" value="'+esc(old)+'">',[['Save',()=>{let name=el('rename').value.trim();if(!name)return false;fn(name)}]]);el('rename').select();el('rename').onkeydown=e=>{if(e.key==='Enter')dialog.querySelector('[data-button]').click()}}
function opt(values,current){return values.map(x=>'<option '+(x===current?'selected':'')+'>'+esc(x)+'</option>').join('')}
function side(){
 let p=project(),t=thread();el('projectName').textContent=p.name;el('threadName').textContent=t.name;
 el('projects').innerHTML=state.projects.filter(x=>!x.archived).map(x=>'<button class="project" data-a="selectProject" data-id="'+x.id+'" title="Open project">'+ico(x===p?'folder-open':'folder')+'<span>'+esc(x.name)+'</span></button>'+(x===p?x.threads.map(y=>'<button class="thread '+(y===t?'active':'')+'" data-a="thread" data-id="'+y.id+'" title="'+esc(y.name)+'">'+ico('git-branch')+'<span>'+esc(y.name)+'</span><small>'+fmt(dur(y.edit),false)+'</small></button>').join('')+'<button class="thread" data-a="branch">'+ico('plus')+'New cut</button>':'')).join('');
 el('mediaCount').textContent=p.ids.length;
 el('bin').innerHTML=media().map(a=>'<button class="asset" data-a="asset" data-id="'+a.id+'" title="'+esc(a.name)+'"><div class="thumb" style="'+(a.sheet?'background-image:url('+a.sheet+')':'')+'">'+(a.audio?ico('music-2'):'')+'</div><span>'+esc(a.name)+'<small>'+(a.missing?'Offline':fmt(a.duration,false)+' · '+(a.audio?'Audio':a.height+'p'))+'</small></span></button>').join('')||'<p class="hint">MP4, MOV, WebM, MKV, MP3 and WAV</p>';
}
function showStats(){el('online').innerHTML=Object.values(auth).map(a=>'<span class="dot '+(a.ready?'ok':'')+'" title="'+esc(a.label)+'"></span>').join(' ')}
function setTab(mode){tab=mode;all('#tabs button').forEach(b=>b.classList.toggle('active',b.dataset.a===mode));el('agentInput').hidden=mode!=='chat';panel()}
function panel(){
 const ed=edit(),c=ed.clips[selected],t=thread(),p=project();
 const input=(key,title,value,min,max,step=.1)=>'<div><label>'+title+'</label><input id="f-'+key+'" type="number" step="'+step+'" min="'+min+'" max="'+max+'" value="'+round(value)+'"></div>';
 if(tab==='inspect'){
 let a=assets[c?.source];
 content.innerHTML='<div class="form">'+(c?'<h3>'+esc(a.name)+'</h3><div class="row">'+input('start','Source in · s',c.start,0,a.duration,.01)+input('end','Out · s',c.end,0,a.duration,.01)+'</div><div class="row">'+input('speed','Speed ×',c.speed,.25,4,.25)+input('volume','Audio %',c.volume*100,0,300,5)+input('fade','Fade · s',c.fade,0,3)+'</div><div class="row"><div><label>Colour</label><select id="look">'+opt(M.looks,c.look)+'</select></div><div><label>Canvas fit</label><select id="fit">'+opt(['contain','cover'],ed.fit)+'</select></div></div><div class="row">'+input('zoom','Zoom',c.zoom,1,3)+input('pan','Pan',c.pan,-1,1)+input('tilt','Tilt',c.tilt,-1,1)+'</div><label>Title · entire clip</label><input id="title" maxlength="120" placeholder="Add text…" value="'+esc(c.title)+'"><select id="position">'+opt(['top','center','bottom'],c.position)+'</select>':'<p>Add video to the timeline to edit a clip.</p>')+
 '<label>Music bed</label><select id="bedChoice"><option value="">None</option>'+media().filter(x=>x.audio).map(x=>'<option '+(ed.music===x.id?'selected':'')+' value="'+x.id+'">'+esc(x.name)+'</option>').join('')+'</select>'+input('gain','Music volume %',ed.musicGain*100,0,200,5)+'<button class="primary" data-a="settings">Apply settings</button><div class="hint">Music loops to fit the cut. Use Render preview to check final colour, titles and audio.</div></div>';return;
 }
 if(tab==='transcript'){
 let a=assets[c?.source];
 content.innerHTML=!a?'<p>Select a video first.</p>':'<div class="agent">'+ico('captions')+esc(a.name)+'</div><p class="hint">Local English recognition or an SRT file in source time. Click a line to jump within the cut.</p><div class="row"><button class="primary" data-a="speech">Transcribe</button><button data-a="srtIn">Import SRT</button></div><hr><div class="row"><button data-a="captions">'+ico(ed.captions?'square-check':'square')+' Burn in</button><button data-a="srtOut">Save SRT</button></div>'+a.speech.map((line,i)=>'<button class="cue" data-a="cue" data-id="'+i+'"><small>'+fmt(line.start,false)+'</small>'+esc(line.text)+'</button>').join('');
 return;
 }
 const current=t.pending;
 let chat=t.messages.map((m,j)=>'<div class="agent">'+ico(m.role==='user'?'user-round':'sparkles')+esc(m.role==='user'?'You':m.provider)+'<small>'+esc(m.label||'')+'</small></div><div class="msg '+(m.role==='user'?'question':'')+'">'+esc(m.text)+'</div>'+(m.trace?'<div class="trace">'+esc(m.trace)+'</div>':'')+(m.snapshot&&(!current||j!==t.messages.length-1)?'<button class="checkpoint" data-a="checkpoint" data-id="'+j+'">'+ico('git-branch')+'Open as new cut · '+fmt(dur(m.snapshot))+'</button>':'')).join('');
 if(!chat&&!ed.clips.length)chat='<div class="agent">'+ico('terminal')+'CLI workspace</div><div class="providers">'+Object.entries(auth).map(([k,v])=>'<button data-a="chooseProvider" data-id="'+k+'" class="'+(k===state.provider?'chosen':'')+'"><span class="dot '+(v.ready?'ok':'')+'"></span>'+(k==='agy'?'Antigravity':k==='claude'?'Claude Code':'Codex')+'<small>'+esc(v.label)+'</small></button>').join('')+'</div>';
 else if(!chat)chat='<div class="agent">'+ico('sparkles')+'Edit with an agent</div><p>Tell me what to keep, cut or change. You can compare the proposed edit with your current cut before applying it.</p>'+
 [['clapperboard','Make a short trailer','Cut a punchy trailer, half as long as the original. Pick visually distinct moments and open with a short title.'],['smartphone','Reframe for vertical','Make a vertical 9:16 cut. Fill the frame and adjust pan to keep the main subject visible.'],['scissors','Tighten pauses','Remove long silence between spoken lines using the silent intervals. Keep some breathing room.']].map(([icon,label,v])=>'<button class="suggest" data-a="suggest" data-id="'+esc(v)+'">'+ico(icon)+label+'<span class="spacer"></span>'+ico('arrow-up-right')+'</button>').join('');
 if(current){
 let d=current.edit,prior=t.edit;
 chat+='<div class="change"><b>Proposed cut</b><p>'+prior.clips.length+' → '+d.clips.length+' shots &nbsp; '+fmt(dur(prior))+' → '+fmt(dur(d))+'</p><small>'+d.ratio+' · '+d.fit+(d.music?' · music':'')+(d.captions?' · captions':'')+'</small><ul>'+d.clips.map((x,j)=>'<li><button class="jumpShot" data-a="shotJump" data-id="'+j+'">'+ico('play')+esc(assets[x.source].name)+' '+fmt(x.start)+' – '+fmt(x.end)+' · '+x.speed+'× · '+x.look+(x.title?' · “'+esc(x.title)+'”':'')+'</button></li>').join('')+'</ul><div class="row"><button class="primary" data-a="apply">Apply</button><button data-a="fork">Keep as new</button><button data-a="reject">Discard</button></div></div>';
 }
 content.innerHTML=chat;content.scrollTop=content.scrollHeight;
 el('provider').value=state.provider;drawEngine();el('vision').classList.toggle('on',state.vision);
 el('attach').innerHTML=ico('paperclip')+p.ids.length+' sources · '+(state.vision?'frames + edit data':'edit data only')+' · '+(auth[state.provider].ready?'ready':'check CLI');
 el('prompt').value=t.draft||'';el('prompt').disabled=false;el('prompt').placeholder=current?(showAlt?'Ask for changes to this proposal…':'Describe another edit of the original…'):'Describe the cut you want…';
}
function commit(ed,label,select=selected,position=at){
 free();let t=thread();ed=M.validate(ed,media());t.history.push({edit:t.edit,label});if(t.history.length>60)t.history.shift();t.future=[];t.edit=ed;selected=select;at=position;refresh();persist();
}
function travel(from,to){free();const t=thread(),prior=t[from].pop();if(!prior)return;t[to].push({edit:t.edit,label:prior.label});t.edit=prior.edit;refresh();persist();toast((from==='history'?'Undid ':'Redid ')+prior.label)}
function refresh(){
 pause();exact=null;prevClip=-1;let ed=edit();at=clamp(at,0,dur(ed));selected=clamp(selected,0,Math.max(0,ed.clips.length-1));captionRows=ed.captions?M.subtitles(ed,media()):[];
 side();panel();timeline();size();seek(at);el('ratio').value=ed.ratio;el('mode').textContent=thread().pending&&showAlt?'Proposal':'Program';el('reviewSwitch').hidden=!thread().pending;el('reviewSwitch').textContent=showAlt?'View original':'View proposal';el('quality').textContent='Render preview';el('undo').disabled=!thread().history.length;el('redo').disabled=!thread().future.length;
}
function reset(){at=0;selected=0;showAlt=true;tab='chat';el('zoom').value=1;refresh();setTab('chat');persist()}
function append(a){
 let ed=clone(edit());if(a.audio){ed.music=a.id;commit(ed,'music');return}
 let t=dur(ed);ed.clips.push(M.clip(a));commit(ed,'append clip',ed.clips.length-1,t);
}
async function ingest(arg){
 free();const result=await work('Reading media',()=>call('pick',arg));if(!result)return;
 let p=project(),ed=clone(edit()),first=!ed.clips.length;
 for(let a of result.imported){assets[a.id]=a;if(!p.ids.includes(a.id))p.ids.push(a.id);if(!a.audio&&ed.clips.length<120)ed.clips.push(M.clip(a));if(a.audio&&!ed.music&&!arg.demo)ed.music=a.id}
 if(result.imported.length){if(first&&ed.clips[0]){let a=assets[ed.clips[0].source];ed.ratio=a.height>a.width?'9:16':a.height===a.width?'1:1':'16:9'}commit(ed,'import');}
 if(result.errors.length)modal('Some files failed','<p>'+esc(result.errors.join(' · '))+'</p>');
}
function startOf(i){return edit().clips.slice(0,i).reduce((s,c)=>s+len(c),0)}
function size(){
 if(!state)return;let stage=el('stage'),[a,b]=edit().ratio.split(':').map(Number),r=a/b;
 let margin=document.fullscreenElement?0:24,w=Math.max(1,Math.min(stage.clientWidth-margin,(stage.clientHeight-margin)*r));
 el('canvas').style.width=w+'px';el('canvas').style.height=w/r+'px';el('overlay').style.fontSize=Math.min(w,w/r)*.069+'px';el('subtitle').style.fontSize=Math.min(w,w/r)*.049+'px';
}
function timeline(){
 if(!state)return;
 let ed=edit(),t=dur(ed),width=Math.max(100,el('scroll').clientWidth-28)*+el('zoom').value;rail.style.width=width+'px';
 el('shotCount').textContent=ed.clips.length+(ed.clips.length===1?' shot':' shots');el('total').textContent='/ '+fmt(t);el('resolution').textContent=ed.ratio+'  ·  30 fps output';
 let interval=[.1,.25,.5,1,2,5,10,15,30,60,120,300,600,1800,3600].find(x=>x*width/Math.max(.1,t)>62)||3600;
 let ticks='';for(let i=0;i<t;i+=interval)ticks+='<span style="left:'+100*i/t+'%">'+(interval<1?fmt(i):fmt(i,false))+'</span>';el('ruler').innerHTML=ticks;
 let shots=el('shots'),audio=el('audio');shots.replaceChildren();audio.replaceChildren();
 ed.clips.forEach((c,i)=>{
 let a=assets[c.source],pct=100*len(c)/t;let node=document.createElement('div');node.className='shot'+(i===selected?' selected':'');node.style.width=pct+'%';node.dataset.index=i;node.title=a.name+' · '+fmt(c.start)+' to '+fmt(c.end)+' · double-click for settings';
 let n=clamp(Math.round(width*pct/100/91),1,120),tiles='';
 for(let j=0;j<n;j++){let frame=clamp(Math.floor(12*(c.start+(j+.5)/n*(c.end-c.start))/a.duration),0,11);tiles+='<div style="background-image:url('+a.sheet+');background-position:'+frame%4*100/3+'% '+Math.floor(frame/4)*50+'%"></div>'}
 node.innerHTML='<div class="strip">'+tiles+'</div><b>'+esc(c.title||a.name)+' · '+fmt(len(c))+'</b><div class="handle start"></div><div class="handle end"></div>';shots.append(node);
 let cv=document.createElement('canvas');cv.width=clamp(Math.floor(width*pct/100),2,8000);cv.height=48;cv.style.width=pct+'%';let ctx=cv.getContext('2d');ctx.fillStyle='#78d4b8';
 for(let j=0;j<cv.width;j+=3){let f=(c.start+j/cv.width*(c.end-c.start))/a.duration;let h=clamp((a.wave[Math.floor(f*a.wave.length)]||0)*.44*c.volume,1,45);ctx.fillRect(j,24-h/2,2,h)}audio.append(cv);
 });
 el('music').classList.toggle('active',!!ed.music);el('music').innerHTML=ico('music-2')+(ed.music?esc(assets[ed.music].name)+' · '+Math.round(ed.musicGain*100)+'%':'Add music from the media bin');head();
}
function head(){let pct=100*at/(dur(edit())||1);el('head').style.left=pct+'%';el('elapsed').textContent=fmt(at);if(playing){let sc=el('scroll'),x=pct/100*rail.clientWidth;if(x>sc.scrollLeft+sc.clientWidth-32||x<sc.scrollLeft)sc.scrollLeft=Math.max(0,x-45)}}
const filters={Original:'none',Cinema:'contrast(1.12) saturate(.82) brightness(.98)',Warm:'sepia(.24) saturate(1.25)',Cool:'hue-rotate(10deg) saturate(.91)',Mono:'grayscale(1)',Punch:'contrast(1.09) saturate(1.38)'};
function overlays(k){
 let c=k.c,ed=edit();el('subtitle').textContent=exact?'':captionRows.find(x=>at>=x.start&&at<x.end)?.text||'';
 let alpha=exact||!c.fade?1:clamp(Math.min(k.local,len(c)-k.local)/c.fade,0,1);video.style.opacity=alpha;el('overlay').style.opacity=alpha;
 video.volume=muted?0:clamp(+el('master').value*(exact?1:c.volume*alpha),0,1);
 bed.volume=muted?0:clamp(+el('master').value*ed.musicGain,0,1);
}
function seek(time){
 let ed=edit();at=clamp(time,0,dur(ed));head();let k=locate(ed,at);el('empty').hidden=!!k;el('canvas').hidden=!k;if(!k){loaded='';video.removeAttribute('src');bed.removeAttribute('src');return}
 let c=k.c,src=exact||assets[c.source].src;
 if(loaded!==src){loaded=src;video.src=src}
 video.playbackRate=exact?1:c.speed;video.currentTime=exact?at:c.start+k.local*c.speed;
 prevClip=k.i;
 video.style.objectFit=exact?'contain':ed.fit;video.style.objectPosition=exact?'center':(c.pan+1)*50+'% '+(c.tilt+1)*50+'%';
 video.style.transformOrigin=video.style.objectPosition;video.style.transform=exact?'none':'scale('+c.zoom+')';video.style.filter=exact?'none':filters[c.look];
 el('overlay').textContent=exact?'':c.title;el('overlay').style.top=c.position==='center'?'50%':c.position==='top'?'10%':'89%';el('overlay').style.transform='translate(-50%,'+(c.position==='center'?'-50%':c.position==='top'?'0%':'-100%')+')';
 if(ed.music&&!exact){let m=assets[ed.music];if(bed.src!==m.src)bed.src=m.src;bed.loop=true;bed.currentTime=at%m.duration}else{bed.pause();bed.removeAttribute('src')}
 overlays(k);if(playing)beginMedia();
}
function beginMedia(){video.play().catch(e=>{if(e.name!=='AbortError'){pause();message(e)}});if(edit().music&&!exact)bed.play().catch(()=>{})}
let raf;
function tick(){
 if(!playing)return;let ed=edit(),c=ed.clips[prevClip];
 if(!video.seeking&&video.readyState>=2){
 let time=exact?video.currentTime:startOf(prevClip)+(video.currentTime-c.start)/c.speed;
 if((!exact&&video.currentTime>=c.end-.005)||video.ended||time>=dur(ed)){
 if(!exact&&prevClip<ed.clips.length-1)seek(startOf(prevClip+1));else{pause();seek(dur(ed));return}
 }else{at=clamp(time,0,dur(ed));head();overlays(locate(ed,at))}
 }
 raf=requestAnimationFrame(tick);
}
function play(){if(playing)return pause();if(!edit().clips.length)return;if(at>=dur(edit())-.01)seek(0);playing=true;el('play').innerHTML=ico('pause');beginMedia();tick()}
function pause(){playing=false;video.pause();bed.pause();cancelAnimationFrame(raf);el('play').innerHTML=ico('play')}
function jump(time){pause();seek(time);selected=locate(edit(),at)?.i||0;all('.shot').forEach((b,i)=>b.classList.toggle('selected',i===selected));if(tab!=='chat')panel()}
function split(){let ed=clone(edit()),k=locate(ed,at);if(!k||k.local<.11||len(k.c)-k.local<.11)throw Error('Move the playhead inside the clip.');let f=round(k.c.start+k.local*k.c.speed);ed.clips.splice(k.i,1,{...k.c,end:f},{...k.c,start:f});commit(ed,'split',k.i+1)}
function settings(){let ed=clone(edit()),c=ed.clips[selected];if(c){for(let key of ['start','end','speed','volume','fade','zoom','pan','tilt'])c[key]=Number(el('f-'+key).value);c.volume/=100;c.title=el('title').value;c.look=el('look').value;c.position=el('position').value;ed.fit=el('fit').value}
 ed.music=el('bedChoice').value||null;ed.musicGain=+el('f-gain').value/100;commit(ed,'settings',selected,startOf(selected))}

