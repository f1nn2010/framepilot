'use strict';
async function status(){auth=await call('status');showStats();if(tab==='chat')panel()}
const payload=()=>({ids:project().ids,edit:edit(),name:project().name+' - '+thread().name});
async function propose(provider,request){
 ready();let t=thread();
 let cfg=clone(engine());
 let r=await work('Planning your edit',()=>call('plan',{...payload(),...cfg,provider,request,history:t.messages,vision:state.vision}));
 let trace=[cfg.model||'CLI default',cfg.effort,r.checked?'MCP verified '+r.checked.duration+'s':'',...[...new Set(r.used||[])].map(x=>x.replaceAll('_',' '))].filter(Boolean).join(' · ');
 if(t.pending)t.messages.at(-1).label='Revised';
 t.messages.push({role:'user',text:request},{role:'assistant',provider:provider==='agy'?'Antigravity':provider==='codex'?'Codex':'Claude Code',text:r.summary,trace,snapshot:clone(r.edit),label:'Proposed'});t.pending=r;if(t.draft.trim()===request)t.draft='';reset()
}
async function render(preview,size=360){
 let r=await work('Rendering locally',()=>call('render',{...payload(),preview,size}));if(!r)return;
 if(preview){exact=r.url;loaded='';selected=0;timeline();panel();seek(0);el('quality').textContent='Back to quick preview';play()}
 else modal('Export complete','<p>'+esc(r.name)+'</p>',[['Show in folder',()=>call('show',r.key)]])
}
function branch(name,ed,messages=[]){let n=newThread(name,ed);n.messages=clone(messages);project().threads.push(n);project().current=n.id;reset()}
async function action(key,id){
 if(key==='cancel')return call('cancel');
 if(key==='close')return dialog.close();
 ready();
 let p=project(),t=thread(),ed=clone(edit()),i=selected,c=ed.clips[i],a=assets[c?.source],provider=state.provider;
 switch(key){
 case 'archive':{
 let hidden=state.projects.filter(x=>x.archived);
 return modal('Archived projects',hidden.length?hidden.map(x=>'<button class="restore" data-a="restore" data-id="'+x.id+'">'+ico('archive-restore')+esc(x.name)+'</button>').join(''):'<p>No archived projects.</p>',[['Archive current',()=>{p.archived=true;let n=state.projects.find(x=>!x.archived);if(!n){n=makeProject('Untitled');state.projects.push(n)}state.current=n.id;reset()}]])}
 case 'restore':dialog.close();state.projects.find(x=>x.id===id).archived=false;state.current=id;return reset();
 case 'project':return askName('New project','Untitled',name=>{let n=makeProject(name);state.projects.unshift(n);state.current=n.id;reset()});
 case 'selectProject':if(id===p.id)return askName('Rename project',p.name,name=>{p.name=name;side();persist()});state.current=id;return reset();
 case 'thread':if(id===t.id)return askName('Rename cut',t.name,name=>{t.name=name;side();persist()});p.current=id;return reset();
 case 'branch':return askName('Copy timeline to new cut','Cut '+(p.threads.length+1),name=>branch(name,ed));
 case 'asset':a=assets[id];return modal(a.name,'<p>'+fmt(a.duration)+' · '+(a.audio?'Audio':a.width+' × '+a.height)+'</p>',[['Show file',()=>call('source',id)],[a.audio?'Use as music':'Append to cut',()=>append(a)]]);
 case 'chooseProvider':state.provider=id;panel();persist();return;
 case 'connections':await status();return modal('CLI connections',Object.entries(auth).map(([k,v])=>'<p><b>'+esc(k)+'</b> · '+esc(v.label)+'</p>').join('')+'<p>Run agy in a terminal to sign in to Antigravity. Then reopen this panel to refresh account status. Subscription usage limits apply.</p>',[['Codex login',()=>call('login','codex')],['Claude login',()=>call('login','claude')]]);
 case 'collapse':return document.body.classList.toggle('collapsed');
 case 'keys':return modal('Shortcuts','<p>Space &nbsp; Play / pause<br>← → &nbsp; Step 1/30 second<br>S &nbsp; Split<br>Delete &nbsp; Remove clip<br>Ctrl+D &nbsp; Duplicate<br>Ctrl+Z / Y &nbsp; Undo / redo<br>Ctrl+I / E &nbsp; Import / export</p><p>Double-click a shot to inspect it. Click the active project or cut to rename it.</p>');
 case 'import':return ingest({});
 case 'chat':case 'inspect':case 'transcript':return setTab(key);
 case 'settings':return settings();
 case 'speech':case 'srtIn':{
 free();if(!a)return;let r=await work('Reading transcript',()=>call('speech',{id:a.id,srt:key==='srtIn'}));if(r){assets[r.id]=r;refresh();persist();toast(r.speech.length+' lines detected')}return}
 case 'srtOut':return call('srt',payload());
 case 'captions':ed.captions=!ed.captions;return commit(ed,'captions');
 case 'cue':{let line=a.speech[id],j=ed.clips.findIndex(x=>x.source===a.id&&x.start<line.end&&x.end>line.start);if(j<0)return toast('Outside this cut');let x=ed.clips[j];return jump(startOf(j)+Math.max(0,line.start-x.start)/x.speed)}
 case 'mcp':return modal('FramePilot MCP','<p>Local tools available to the selected CLI for this request. Each tool reads a temporary project snapshot.</p><div class="tools"><b>Inspect timeline</b>Read shot settings and output offsets.<b>Find dialogue</b>Search all project transcripts for a phrase.<b>Check cut</b>Validate source ranges and calculate duration.</div><p>Tool calls appear under each reply. No shell or file editing tools are provided by this server.</p>',[[engine().mcp?'Disable MCP':'Enable MCP',()=>{engine().mcp=!engine().mcp;drawEngine();persist()}]]);
 case 'vision':state.vision=!state.vision;panel();return persist();
 case 'suggest':t.draft=id;panel();el('prompt').focus();return persist();
 case 'send':{
 ready();let request=t.draft.trim();if(!request||!c)return toast('Add footage and describe an edit first.');
 if(!auth[provider].ready){await status();if(!auth[provider].ready)return action('connections')}
 return modal((t.pending?(showAlt?'Revise proposal with ':'Start from original with '):'Send to ')+(provider==='agy'?'Antigravity':provider==='codex'?'Codex':'Claude Code')+'?','<p><b>'+esc(engine().model||'CLI default')+' · '+esc(engine().effort||'auto effort')+'</b> · MCP '+(engine().mcp?'on':'off')+'</p><p>By sending, you allow the enabled FramePilot tools to read the project timeline and transcripts for this request. Your signed-in CLI receives this request, recent messages, filenames, edit settings, timings, transcripts'+(state.vision?' and sampled frames':'')+'. Your source videos stay local.</p>',[['Send request',()=>{dialog.close();return propose(provider,request)}]])}
 case 'checkpoint':{
 let m=t.messages[Number(id)];if(!m?.snapshot)return;
 let version=M.validate(m.snapshot,media()),log=clone(t.messages.slice(0,Number(id)+1));log.at(-1).label='Restored';
 return branch('Version '+(p.threads.length+1),version,log)}
 case 'shotJump':{
 if(!t.pending)return;
 if(!showAlt){showAlt=true;refresh()}
 return jump(startOf(+id))}
 case 'toggleProposal':showAlt=!showAlt;at=selected=0;return refresh();
 case 'apply':case 'fork':case 'reject':{
 let r=t.pending;if(!r)return;t.pending=null;t.messages.at(-1).label={apply:'Applied',fork:'Branched',reject:'Discarded'}[key];showAlt=true;
 if(key==='apply')return commit(r.edit,'agent edit',0,0);
 if(key==='fork')return branch('Cut '+(p.threads.length+1),r.edit,t.messages);
 return reset()}
 case 'quality':if(!c)return;if(exact)return refresh();return render(true);
 case 'export':if(!c)return toast('Add a clip first');return modal('Export '+(t.pending&&showAlt?'proposal':'cut'),'<p>MP4 · H.264 + AAC · 30 fps · '+fmt(dur(ed))+' · '+ed.ratio+'</p><select id="outSize">'+opt(['720','1080','1440','2160'],'1080')+'</select><p>Short edge in pixels. Choose a new filename.</p>',[['Choose location',()=>{let n=+el('outSize').value;dialog.close();return render(false,n)}]]);
 case 'undo':return travel('history','future');
 case 'redo':return travel('future','history');
 case 'split':return split();
 case 'duplicate':if(c){ed.clips.splice(i,0,clone(c));commit(ed,'duplicate',i+1,startOf(i+1))}return;
 case 'delete':if(c){ed.clips.splice(i,1);commit(ed,'remove clip',i,startOf(i))}return;
 case 'trimGaps':{let r=M.silence(ed,media());if(dur(ed)-dur(r)<.01)return toast('No long pauses found');return commit(r,'cut pauses',0,0)}
 case 'play':return play();
 case 'previous':case 'next':{let j=locate(ed,at)?.i||0;return jump(startOf(key==='next'?j+1:Math.max(0,at-startOf(j)>.25?j:j-1)))}
 case 'frameBack':case 'frameNext':return jump(at+(key==='frameBack'?-1:1)/30);
 case 'mute':muted=!muted;el('mute').innerHTML=ico(muted?'volume-x':'volume-2');if(c)overlays(locate(ed,at));return;
 case 'fullscreen':return document.fullscreenElement?document.exitFullscreen():el('stage').requestFullscreen();
 case 'fit':el('zoom').value=1;return timeline();
 }
}

