'use strict';
const runAction=(k,id)=>action(k,id).catch(message);
document.onclick=e=>{let b=e.target.closest('[data-a]');if(b)runAction(b.dataset.a,b.dataset.id)};
el('prompt').oninput=e=>{thread().draft=e.target.value;persist()};
el('prompt').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();runAction('send')}};
el('provider').onchange=e=>{state.provider=e.target.value;panel();persist()};
el('ratio').onchange=e=>{try{commit({...edit(),ratio:e.target.value},'canvas')}catch(err){e.target.value=edit().ratio;message(err)}};
el('master').oninput=()=>{let k=locate(edit(),at);if(k)overlays(k)};
el('zoom').oninput=()=>timeline();
el('stage').onclick=e=>{if(!e.target.closest('button'))runAction('play')};
el('music').onclick=()=>runAction('inspect');
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{e.preventDefault();if(!dialog.open&&e.dataTransfer.files.length)ingest({paths:studio.paths(e.dataTransfer.files)}).catch(message)};
document.onkeydown=e=>{
 if(!state||dialog.open||e.target.matches('input,textarea,select')||e.altKey)return;
 let k=(e.ctrlKey?{i:'import',e:'export',z:e.shiftKey?'redo':'undo',y:'redo',d:'duplicate',b:'split'}:{' ':'play',s:'split',delete:'delete',arrowleft:'frameBack',arrowright:'frameNext'})[e.key.toLowerCase()];
 if(k){e.preventDefault();runAction(k)}
};
el('resize').onpointerdown=e=>{mouse={resize:true};e.preventDefault()};
const point=e=>clamp((e.clientX-rail.getBoundingClientRect().left)/rail.clientWidth,0,1)*dur(edit());
rail.onpointerdown=e=>{
 if(busy||e.button!==0||!edit().clips.length||e.target.closest('#music'))return;
 let shot=e.target.closest('.shot'),edge=e.target.closest('.handle');e.preventDefault();pause();
 mouse={x:e.clientX,i:shot?+shot.dataset.index:null,edge:edge?(edge.classList.contains('start')?'start':'end'):null};
 if(!edge)jump(point(e));if(shot&&e.detail===2)setTab('inspect')
};
document.onpointermove=e=>{
 if(!mouse)return;
 if(mouse.resize){document.documentElement.style.setProperty('--tl',clamp(innerHeight-e.clientY,200,innerHeight-415)+'px');return}
 if(mouse.i===null)return jump(point(e));
 let delta=(e.clientX-mouse.x)/rail.clientWidth*dur(edit()),c=edit().clips[mouse.i];
 if(mouse.edge){
 let min=Math.max(.1,.101*c.speed),s=mouse.edge==='start';
 mouse.value=round(clamp(c[mouse.edge]+delta*c.speed,s?0:c.start+min,s?c.end-min:assets[c.source].duration));
 el('hint').textContent='Source '+mouse.edge+' · '+fmt(mouse.value)
 }else if(Math.abs(e.clientX-mouse.x)>5){mouse.dest=locate(edit(),point(e))?.i;el('hint').textContent='Move to shot '+(mouse.dest+1)}
};
document.onpointerup=()=>{
 let m=mouse;mouse=null;if(!m||m.resize)return;
 el('hint').textContent='Drag clip edges to trim · Drag clips to reorder';
 let ed=clone(edit());
 try{if(m.value!=null){ed.clips[m.i][m.edge]=m.value;commit(ed,'trim',m.i,startOf(m.i))}
 else if(m.dest!=null&&m.dest!==m.i){ed.clips.splice(m.dest,0,...ed.clips.splice(m.i,1));commit(ed,'reorder',m.dest,ed.clips.slice(0,m.dest).reduce((sum,c)=>sum+len(c),0))}}catch(e){message(e)}
};
window.onblur=()=>mouse=null;
video.onerror=()=>{if(video.getAttribute('src'))message(Error(video.error?.message||'Cannot play this preview'))};
async function boot(){
 let d=await call('init');qa=d.qa;speech=d.speech;assets=Object.fromEntries(d.assets.map(a=>[a.id,a]));
 let p=makeProject('Untitled');state=d.state||{projects:[p],current:p.id,provider:'codex',vision:true};
 if(!qa&&!state.libraryV2){
 const old=state.projects.find(x=>x.name==='Afterlight'&&x.ids.length===2&&x.ids.every(id=>['Afterlight.mp4','Signal.wav'].includes(assets[id]?.name)));
 if(old){old.archived=true;if(state.current===old.id){let n=makeProject('Untitled');state.projects.unshift(n);state.current=n.id}}
 state.libraryV2=true;persist()
 }
 refresh();
 new ResizeObserver(()=>{size();timeline()}).observe(el('stage'));
 let check=Promise.all([status(),call('catalog').then(r=>{catalog=r;drawEngine()})]).catch(message);
 await check;
}
let catalog={codex:[],claude:[],agy:[]};
function engine(){
 state.engines??={};return state.engines[state.provider]??={model:'',effort:'',mcp:true}
}
function drawEngine(){
 const cfg=engine(),list=catalog[state.provider]||[],active=list.find(x=>x.id===cfg.model);
 const fill=(id,label,options,val)=>{
 const select=el(id);select.replaceChildren(new Option(label,''));
 for(let key of new Set([...options,val].filter(Boolean)))select.add(new Option(key,key));
 select.value=val
 };
 fill('model','CLI default',list.map(x=>x.id),cfg.model);
 el('effort').hidden=state.provider==='agy';fill('effort','Auto effort',active?.levels||['low','medium','high'],cfg.effort);
 el('mcp').classList.toggle('on',cfg.mcp);el('mcp').setAttribute('aria-pressed',String(cfg.mcp))
}
el('model').onchange=e=>{engine().model=e.target.value;engine().effort='';drawEngine();persist()};
el('effort').onchange=e=>{engine().effort=e.target.value;persist()};
boot().catch(e=>{console.error(e.stack);message(e);if(qa)studio.qa('exit')});


