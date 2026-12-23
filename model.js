// The only edit language accepted from models or persisted projects.
(function(root){
const looks=['Original','Cinema','Warm','Cool','Mono','Punch'], shapes=['16:9','9:16','1:1','4:5'];
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),round=n=>Math.round(n*1000)/1000;
const length=c=>(c.end-c.start)/c.speed;
const duration=ed=>ed.clips.reduce((s,c)=>s+length(c),0);
const defaults=()=>({ratio:'16:9',fit:'contain',clips:[],music:null,musicGain:.2,captions:false});
const clip=(src,start=0,end=src.duration)=>({source:src.id,start,end,speed:1,volume:1,look:'Original',zoom:1,pan:0,tilt:0,fade:0,title:'',position:'bottom'});
const invariant=(ok,msg)=>{if(!ok)throw Error(msg)};
function validate(ed,assets){
 invariant(ed&&shapes.includes(ed.ratio)&&['cover','contain'].includes(ed.fit),'Unsupported canvas settings.');
 invariant(Array.isArray(ed.clips)&&ed.clips.length<=120,'Use up to 120 shots.');
 const result=defaults();result.ratio=ed.ratio;result.fit=ed.fit;result.captions=ed.captions===true;
 result.music=ed.music??null;
 invariant(result.music===null||assets.some(s=>s.id===result.music&&s.audio),'Unknown music source.');
 result.musicGain=ed.musicGain??.2;
 invariant(Number.isFinite(result.musicGain)&&result.musicGain>=0&&result.musicGain<=2,'Invalid music level.');
 for(const item of ed.clips){
  const src=assets.find(a=>a.id===item.source&&!a.audio);
  invariant(src,'An edit referenced a missing video.');
  let c=clip(src);
  for(const key of Object.keys(c))if(item[key]!==undefined)c[key]=item[key];
  invariant([c.start,c.end,c.speed,c.volume,c.zoom,c.pan,c.tilt,c.fade].every(Number.isFinite),'Non-numeric edit.');
  invariant(c.start>=0&&c.end<=src.duration+.025&&c.end-c.start>=.09,'Source range outside '+src.name+' ('+c.start+' – '+c.end+').');
  c.end=Math.min(c.end,src.duration);
  invariant(c.speed>=.25&&c.speed<=4&&c.volume>=0&&c.volume<=3&&c.zoom>=1&&c.zoom<=3&&Math.abs(c.pan)<=1&&Math.abs(c.tilt)<=1&&c.fade>=0&&c.fade<=3,'Unsupported speed, audio, fade or framing.');
  invariant(length(c)>=.075,'This shot is too short.');
  invariant(looks.includes(c.look)&&['top','center','bottom'].includes(c.position)&&typeof c.title==='string'&&c.title.length<=120,'Invalid title or colour.');
  c.title=c.title.replace(/[\x00-\x1f]+/g,' ').trim();c.fade=Math.min(c.fade,length(c)/2);
  result.clips.push(c);
 }
 invariant(duration(result)<=21601,'Sequence exceeds six hours.');
 return result;
}
function locate(ed,time){let offset=0,i=0;for(const c of ed.clips){if(time<offset+length(c)-.00001||i===ed.clips.length-1)return {i,c,offset,local:clamp(time-offset,0,length(c))};offset+=length(c);i++}return null;}
function subtitles(ed,assets){
 let rows=[],offset=0;
 for(const c of ed.clips){
  let s=assets.find(x=>x.id===c.source);
  for(const t of s?.speech||[]){
   const left=Math.max(c.start,t.start),right=Math.min(c.end,t.end);
   if(right-left>.04)rows.push({start:offset+(left-c.start)/c.speed,end:offset+(right-c.start)/c.speed,text:t.text});
  }offset+=length(c);
 }return rows;
}
function srt(ed,assets){
 const stamp=t=>new Date(Math.round(t*1000)).toISOString().slice(11,23).replace('.',',');
 return subtitles(ed,assets).map((r,i)=>(i+1)+'\r\n'+stamp(r.start)+' --> '+stamp(r.end)+'\r\n'+r.text+'\r\n').join('\r\n');
}
function silence(ed,assets,pad=.12){
 let seq=structuredClone(ed);seq.clips=[];
 for(const c of ed.clips){
  const src=assets.find(a=>a.id===c.source);let cursor=c.start;
  for(let [a,b] of src.gaps||[]){a+=pad;b-=pad;if(b<=cursor||a>=c.end||b<=a)continue;
   if(a-cursor>=Math.max(.15,c.speed*.1))seq.clips.push({...c,start:cursor,end:Math.min(a,c.end)});cursor=Math.max(cursor,b);
  }
  if(c.end-cursor>=Math.max(.15,c.speed*.1))seq.clips.push({...c,start:cursor});
 }
 invariant(seq.clips.length,'No audible sections found.');return validate(seq,assets);
}
const api={looks,shapes,clip,defaults,validate,length,duration,locate,clamp,round,subtitles,srt,silence};
if(typeof module!=='undefined')module.exports=api;else root.M=api;
})(globalThis);

