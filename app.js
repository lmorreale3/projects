// Project trackers: one site, a tracker per project, access per project (Supabase row-level security).
{
const C=window.TRACKER_CONFIG||window.MHF_CONFIG||{};
const SITE=C.siteName||'Project trackers';
const ALLTABS={
 actions:{label:'Actions',one:'action',main:'title',fields:[['title','What needs doing','text'],['who','Who','text'],['due','Due','date'],['status','Status','select',['open','in progress','waiting','done']],['notes','Notes','area'],['source','Where this came from','text']]},
 dates:{label:'Dates',one:'date',main:'label',fields:[['label','What','text'],['date','Date (working date for sorting)','date'],['end','Ends (for multi-day events)','date'],['approx','As written, if loose ("mid-April")','text'],['kind','Kind','select',['deadline','milestone','meeting','call']],['notes','Notes','area'],['source','Where this came from','text']]},
 people:{label:'People',one:'person',main:'name',fields:[['name','Name','text'],['org','Institution','text'],['role','Role in the project','text'],['group','Group','list'],['email','Email','text'],['status','Status','text'],['notes','Notes','area'],['source','Where this came from','text']]},
 questions:{label:'Questions',one:'question',main:'question',fields:[['question','Question','area'],['status','Status','select',['open','decided']],['proposal','Ideas so far','area'],['decision','Decision','area'],['who','Who decides','text'],['source','Where this came from','text']]},
 plan:{label:'Notes',one:'note',main:'topic',fields:[['topic','Topic','text'],['text','What has been agreed or proposed','area'],['source','Where this came from','text']]},
 links:{label:'Links',one:'link',main:'title',fields:[['title','Title','text'],['url','Address (https://…)','text'],['notes','Notes','area']]}
};
const KEYS=Object.keys(ALLTABS);
const COLORS=['#2140b8','#8a3fb0','#0f7d6c','#b06a00','#c8381c','#3b5b8c','#5a7d1e','#9c2f5e','#6b4a2b','#1f6fa8','#4a4f63'];
let sb=null,me=null,admin=false,loaded=false,chan=null,editing=null,lastUndo=null,calToken=null;
let projects=[],members=[],items={};
let view={kind:'home',pid:null,tab:'actions'},strand='';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate())};
const pd=s=>{if(!s||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const fmt=s=>{const d=pd(s);return d?`${WD[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`:''};
const days=s=>{const d=pd(s);return d?Math.round((d-today())/864e5):null};
const rel=n=>n==null?'':n===0?'today':n===1?'tomorrow':n===-1?'yesterday':n>0?`in ${n} days`:`${-n} days ago`;
const ago=t=>{if(!t)return'';const m=Math.round((Date.now()-t)/6e4);return m<1?'just now':m<60?`${m} min ago`:m<1440?`${Math.round(m/60)} h ago`:`${Math.round(m/1440)} days ago`};
const nid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const status=t=>{$('status').textContent=t||''};
const ymd=d=>`${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;

// ── projects ──
const proj=id=>projects.find(p=>p.id===id);
const P=()=>proj(view.pid);
const pd_=p=>p?.data||{};
const short=p=>pd_(p).short||p?.name||'';
const color=p=>pd_(p).color||COLORS[0];
const tabsOf=p=>(pd_(p).tabs||KEYS).filter(k=>ALLTABS[k]);
const labelOf=(p,k)=>pd_(p).labels?.[k]||ALLTABS[k].label;
const strandsOf=p=>pd_(p).strands||[];
const list=(pid,k)=>((items[pid]||={})[k]||=[]);
const live_=p=>!pd_(p).archived;
const canEdit=pid=>admin||members.some(m=>m.project_id===pid&&m.email.toLowerCase()===me&&m.role!=='viewer');
const pmembers=pid=>members.filter(m=>m.project_id===pid);
function fieldsFor(p,k){
 const f=ALLTABS[k].fields.map(x=>[...x]);
 if((k==='actions'||k==='dates')&&strandsOf(p).length)f.splice(k==='actions'?3:5,0,['strand',pd_(p).strandLabel||'Strand','select',['',...strandsOf(p)]]);
 return f;
}
function who(pid,e){const x=String(e).toLowerCase();const p=list(pid,'people').find(y=>(y.email||'').toLowerCase()===x);if(p?.name)return p.name;const m=members.find(y=>y.email.toLowerCase()===x&&y.name);return m?.name||x.split('@')[0]}
function gcal(pid,title,d1,d2,notes){const a=pd(d1);if(!a)return'';const b=new Date(pd(d2)||a);b.setDate(b.getDate()+1);
 const link=location.origin+location.pathname+'#/p/'+pid;
 return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent(`[${short(proj(pid))}] ${title}`)+'&dates='+ymd(a)+'/'+ymd(b)+'&details='+encodeURIComponent((notes?notes+'\n\n':'')+link)}
const gcLink=(pid,title,d1,d2,notes)=>d1?`<a class="gc" href="${esc(gcal(pid,title,d1,d2,notes))}" target="_blank" rel="noopener" title="Open Google Calendar with this filled in">+ Google Calendar</a>`:'';

// ── project view ──
function sorted(pid,k){
 const a=[...list(pid,k)];
 if(k==='actions')return a.sort((x,y)=>((x.status==='done')-(y.status==='done'))||((x.due||'9999')<(y.due||'9999')?-1:(x.due||'9999')>(y.due||'9999')?1:0));
 if(k==='dates')return a.sort((x,y)=>(x.date||'9999')<(y.date||'9999')?-1:1);
 if(k==='questions')return a.sort((x,y)=>((x.status==='decided')-(y.status==='decided')));
 return a.sort((x,y)=>String(x[ALLTABS[k].main]||'').localeCompare(String(y[ALLTABS[k].main]||'')));
}
function visible(pid,k){
 const q=$('q').value.trim().toLowerCase();const sd=$('showdone').checked;const os=$('onlysug').checked;
 return sorted(pid,k).filter(it=>(k!=='actions'||sd||it.status!=='done')&&(!os||it.suggested)&&(!strand||!(k==='actions'||k==='dates')||it.strand===strand)&&(!q||Object.values(it).join(' ').toLowerCase().includes(q)));
}
function metaLine(pid,it){
 const p=[];
 if(it.suggested)p.push(canEdit(pid)?`<button type="button" class="chip sug" data-ok="${esc(it.id)}" title="Mark as checked">from email: check ✓</button>`:'<span class="chip sug">from email: check</span>');
 if(it.updatedBy)p.push(`edited by ${esc(who(pid,it.updatedBy))} ${esc(ago(it.updatedAt))}`);
 if(it.source)p.push(esc(it.source));
 return p.length?`<div class="meta">${p.map(x=>`<span>${x}</span>`).join('')}</div>`:'';
}
function renderList(){
 const p=P(),pid=p.id,k=view.tab,its=visible(pid,k),L=$('list'),ed=canEdit(pid);
 $('donewrap').style.display=k==='actions'?'':'none';
 const ss=strandsOf(p);$('strand').style.display=ss.length&&(k==='actions'||k==='dates')?'':'none';
 if(!its.length){L.innerHTML=`<p class="empty">${loaded?(ed?'Nothing here yet. Use Add to start the list.':'Nothing here yet.'):'Loading…'}</p>`;return}
 const edit=it=>ed?`<button type="button" class="ed" data-ed="${esc(it.id)}">Edit</button>`:'<span></span>';
 const sc=it=>it.strand?`<span class="chip">${esc(it.strand)}</span>`:'';
 if(k==='actions')L.innerHTML=its.map(it=>{const n=days(it.due);const hot=it.status!=='done'&&n!=null&&n<=7;return`<div class="it ${it.status==='done'?'done':''}" data-id="${esc(it.id)}"><input type="checkbox" class="ck" data-done="${esc(it.id)}" ${it.status==='done'?'checked':''} ${ed?'':'disabled'} aria-label="Done"><div><div class="t">${esc(it.title)}</div>${it.notes?`<div class="n">${esc(it.notes)}</div>`:''}<div class="meta">${it.who?`<span>${esc(it.who)}</span>`:''}${it.due?`<span class="chip ${hot?'hot':''}">${esc(fmt(it.due))} · ${esc(rel(n))}</span>`:'<span>no date</span>'}${it.status&&it.status!=='open'&&it.status!=='done'?`<span class="chip">${esc(it.status)}</span>`:''}${sc(it)}${it.status!=='done'?gcLink(pid,'Due: '+it.title,it.due,null,it.notes):''}</div>${metaLine(pid,it)}</div>${edit(it)}</div>`}).join('');
 if(k==='dates')L.innerHTML=its.map(it=>{const d=pd(it.date),e=pd(it.end);const past=(e||d)&&(e||d)<today();return`<div class="it ${past?'past':''}" data-id="${esc(it.id)}"><div class="big ${esc(it.kind)}">${d?`${d.getDate()} ${MON[d.getMonth()]}${e?'–'+e.getDate()+(e.getMonth()!==d.getMonth()?' '+MON[e.getMonth()]:''):''}<small>${d.getFullYear()} · ${esc(it.kind||'')}</small>`:'—'}</div><div><div class="t">${esc(it.label)}</div>${it.approx?`<div class="n">As written: ${esc(it.approx)}</div>`:''}${it.notes?`<div class="n">${esc(it.notes)}</div>`:''}<div class="meta">${d?`<span>${esc(rel(days(it.date)))}</span>`:''}${sc(it)}${!past?gcLink(pid,it.label,it.date,it.end,it.notes):''}</div>${metaLine(pid,it)}</div>${edit(it)}</div>`}).join('');
 if(k==='people'){const order=pd_(p).groups||[];const gi=g=>{const i=order.indexOf(g);return i<0?999:i};const groups=[...new Set(its.map(it=>it.group||'Other'))].sort((a,b)=>gi(a)-gi(b)||a.localeCompare(b));L.innerHTML=groups.map(g=>`<h3 class="grp">${esc(g)}</h3><div class="ppl">${its.filter(it=>(it.group||'Other')===g).map(it=>`<div class="pc" data-id="${esc(it.id)}"><div class="t">${esc(it.name)}</div><div>${esc(it.role)}</div><div style="color:var(--mut);font-size:15px">${esc(it.org)}</div>${it.email?`<div style="font-size:15px;overflow-wrap:anywhere">${esc(it.email)}</div>`:''}${it.status?`<div class="meta"><span class="chip">${esc(it.status)}</span></div>`:''}${it.notes?`<div style="color:var(--mut);white-space:pre-wrap;font-size:15px;margin-top:6px">${esc(it.notes)}</div>`:''}${metaLine(pid,it)}<div style="margin-top:8px">${edit(it)}</div></div>`).join('')}</div>`).join('')}
 if(k==='questions')L.innerHTML=its.map(it=>`<div class="q ${it.status==='decided'?'decided':''}" data-id="${esc(it.id)}"><div class="t">${esc(it.question)}</div><dl>${it.proposal?`<dt>Ideas so far</dt><dd>${esc(it.proposal)}</dd>`:''}<dt>Status</dt><dd>${esc(it.status||'open')}${it.who?' · decides: '+esc(it.who):''}</dd>${it.decision?`<dt>Decision</dt><dd>${esc(it.decision)}</dd>`:''}</dl>${metaLine(pid,it)}<div style="margin-top:8px">${edit(it)}</div></div>`).join('');
 if(k==='plan')L.innerHTML=its.map(it=>`<div class="it" data-id="${esc(it.id)}" style="grid-template-columns:minmax(0,12em) minmax(0,1fr) auto"><div class="t">${esc(it.topic)}</div><div><div style="white-space:pre-wrap">${esc(it.text)}</div>${metaLine(pid,it)}</div>${edit(it)}</div>`).join('');
 if(k==='links')L.innerHTML=its.map(it=>{const ok=/^https:\/\//i.test(it.url||'');return`<div class="it" data-id="${esc(it.id)}" style="grid-template-columns:minmax(0,1fr) auto"><div><div class="t">${ok?`<a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.title)}</a>`:esc(it.title)}</div><div class="n" style="overflow-wrap:anywhere">${esc(it.url)}</div>${it.notes?`<div class="n">${esc(it.notes)}</div>`:''}${metaLine(pid,it)}</div>${edit(it)}</div>`}).join('');
}
function renderNav(){
 const p=P(),pid=p.id;
 $('nav').innerHTML=tabsOf(p).map(k=>{const a=list(pid,k);const c=k==='actions'?a.filter(x=>x.status!=='done').length:k==='questions'?a.filter(x=>x.status!=='decided').length:a.length;return`<a href="#/p/${esc(pid)}/${k}" ${k===view.tab?'aria-current="page"':''}>${esc(labelOf(p,k))} <small>${c}</small></a>`}).join('');
 $('add').textContent='Add '+ALLTABS[view.tab].one;$('add').style.display=canEdit(pid)?'':'none';
 const ss=strandsOf(p);$('strand').innerHTML=`<option value="">${esc('All '+(pd_(p).strandLabel||'strand').toLowerCase()+'s')}</option>`+ss.map(s=>`<option ${s===strand?'selected':''}>${esc(s)}</option>`).join('');
}
function nextRows(acts,dts,showP){
 const pc=pid=>showP?`<span class="pch" style="--pc:${esc(color(proj(pid)))}">${esc(short(proj(pid)))}</span>`:'';
 $('nxa').innerHTML=acts.length?acts.map(x=>{const n=days(x.due);return`<div class="d ${n!=null&&n<=7?'hot':''}">${x.due?esc(rel(n)):'no date'}</div><div>${pc(x._p)}${showP?`<a href="#/p/${esc(x._p)}/actions" style="color:inherit;text-decoration:none">${esc(x.title)}</a>`:esc(x.title)}${x.who?` <span style="color:var(--mut)">· ${esc(x.who)}</span>`:''}</div>`}).join(''):'<div></div><div style="color:var(--mut)">No open actions.</div>';
 $('nxd').innerHTML=dts.length?dts.map(x=>`<div class="d ${x.kind==='deadline'?'hot':''}">${esc(x.approx||fmt(x.date))}</div><div>${pc(x._p)}${esc(x.label)}</div>`).join(''):'<div></div><div style="color:var(--mut)">No dates yet.</div>';
}
const upcoming=(pid)=>{const t=today();return list(pid,'dates').filter(x=>{const e=pd(x.end)||pd(x.date);return e&&e>=t})};
function renderNext(){
 const pid=view.pid;
 $('nxah').textContent='Next actions';$('nxdh').textContent='Coming dates';
 const a=list(pid,'actions').filter(x=>x.status!=='done').sort((x,y)=>(x.due||'9999')<(y.due||'9999')?-1:1).slice(0,5);
 nextRows(a,upcoming(pid).sort((x,y)=>x.date<y.date?-1:1).slice(0,4),false);
}
function renderStrip(){
 const S=$('strip');const home=view.kind==='home';if(!home&&(view.kind!=='project'||!P()))return;const VW=S.clientWidth;if(!VW)return;const pid=view.pid;
 const pids=home?projects.filter(live_).map(p=>p.id):[pid];const allD=()=>pids.flatMap(id=>list(id,'dates').map(x=>({...x,_p:id})));
 const t=today();const start=new Date(t.getFullYear(),t.getMonth(),1);
 const minEnd=new Date(start.getFullYear(),start.getMonth()+(home?2:12),1),cap=new Date(start.getFullYear(),start.getMonth()+(home?72:26),1);
 const dated=allD().filter(x=>pd(x.date));
 let last=minEnd;for(const x of dated){const d=pd(x.date);if(d<cap&&d>=last)last=new Date(d.getFullYear(),d.getMonth()+1,1)}
 const end=last;const months=(end.getFullYear()-start.getFullYear())*12+end.getMonth()-start.getMonth();const W=home?Math.max(VW,Math.round(VW/2*months)):VW;const span=end-start;const X=d=>Math.round((d-start)/span*(W-8))+4;
 let h='';
 for(let d=new Date(start);d<end;d.setMonth(d.getMonth()+1)){const x=X(d);const mid=X(new Date(d.getFullYear(),d.getMonth(),15));h+=`<div class="tick" style="left:${x}px"></div>`;if(W>=700||d.getMonth()%2===0)h+=`<div class="mon" style="left:${mid}px">${MON[d.getMonth()]}${d.getMonth()===0||+d===+start?' '+String(d.getFullYear()).slice(2):''}</div>`}
 if(home)for(let d=new Date(start);d<end;d.setDate(d.getDate()+1))if(d.getDay()===1)h+=`<div class="tick" style="left:${X(d)}px;top:31px;height:8px;opacity:.45" title="Week of ${d.getDate()} ${MON[d.getMonth()]}"></div>`;
 h+=`<div class="axis"></div>`;
 const its=dated.filter(x=>{const d=pd(x.date);return d>=start&&d<end&&(home||!strand||x.strand===strand)}).sort((a,b)=>a.date<b.date?-1:1);
 const lanes=[];const TOP=i=>58+i*42;
 its.forEach(it=>{const x=X(pd(it.date));const lab=it.label.length>30?it.label.slice(0,28)+'…':it.label;const sub=(home?short(proj(it._p))+' · ':'')+(it.approx||fmt(it.date).slice(4));const pcs=home?` style="--pc:${esc(color(proj(it._p)))}"`:'';const w=Math.max(lab.length*7.6,sub.length*7)+14;const left=Math.min(Math.max(x-6,0),Math.max(0,W-w));let l=lanes.findIndex(e=>e<left);if(l<0)l=lanes.length;lanes[l]=left+w+8;
  h+=`<div class="lead" style="left:${x}px;top:40px;height:${TOP(l)-40}px"></div><div class="mk ${esc(it.kind)}${home?' pcol':''}" style="left:${x}px;${home?'--pc:'+esc(color(proj(it._p))):''}" title="${esc(it.label)}"></div>${home?`<a href="#/p/${esc(it._p)}/dates"`:'<div'} class="lab ${esc(it.kind)}" style="left:${left}px;top:${TOP(l)}px"><b>${home?`<i class="pdot"${pcs}></i>`:''}${esc(lab)}</b><span>${esc(sub)}</span>${home?'</a>':'</div>'}`});
 h+=`<div class="now" style="left:${X(t)}px"><span>Today</span></div>`;
 if(!its.length)h+=`<div style="position:absolute;top:58px;left:0;color:var(--mut);font-size:14px">No dates on the timeline yet.</div>`;
 const H=TOP(Math.max(lanes.length,1))+16;
 if(home){const sl=S.scrollLeft;S.style.overflowX='auto';S.style.overflowY='hidden';S.style.height=(H+16)+'px';S.innerHTML=`<div style="position:relative;width:${W}px;height:${H}px">${h}</div>`;S.scrollLeft=sl}
 else{S.style.overflowX='';S.style.overflowY='';S.style.height=H+'px';S.innerHTML=h}
 const later=dated.filter(x=>pd(x.date)>=end&&(home||!strand||x.strand===strand)).sort((a,b)=>a.date<b.date?-1:1);
 $('later').textContent=later.length?'Then: '+later.map(x=>`${home?'['+short(proj(x._p))+'] ':''}${x.label} (${x.approx||fmt(x.date)})`).join(' · '):'';
 if(home)return;
 $('vlist').innerHTML='<div class="nx">'+sorted(pid,'dates').filter(x=>{const e=pd(x.end)||pd(x.date);return e&&e>=t&&(!strand||x.strand===strand)}).map(x=>`<div class="d ${x.kind==='deadline'?'hot':''}">${esc(x.approx||fmt(x.date))}</div><div>${esc(x.label)}</div>`).join('')+'</div>';
}

// ── home ──
function renderHome(){
 const vis=projects.filter(live_);
 const acts=[],dts=[];
 for(const p of vis){for(const a of list(p.id,'actions'))if(a.status!=='done')acts.push({...a,_p:p.id});for(const d of upcoming(p.id))dts.push({...d,_p:p.id})}
 acts.sort((x,y)=>(x.due||'9999')<(y.due||'9999')?-1:1);dts.sort((x,y)=>x.date<y.date?-1:1);
 $('nxah').textContent='Next actions, all projects';$('nxdh').textContent='Coming dates, all projects';
 nextRows(acts.slice(0,8),dts.slice(0,6),true);renderStrip();
 const card=p=>{const a=list(p.id,'actions').filter(x=>x.status!=='done');const hot=a.filter(x=>{const n=days(x.due);return n!=null&&n<=7}).length;
  const nd=upcoming(p.id).sort((x,y)=>x.date<y.date?-1:1)[0];const mm=pmembers(p.id);
  return`<div class="card" style="--pc:${esc(color(p))}"><h3><a href="#/p/${esc(p.id)}">${esc(p.name)}</a></h3>${pd_(p).description?`<p>${esc(pd_(p).description)}</p>`:''}<div class="nums">${a.length} open action${a.length===1?'':'s'}${hot?` · <span class="hot">${hot} due within a week</span>`:''}</div>${nd?`<p>Next date: ${esc(nd.label)} (${esc(nd.approx||fmt(nd.date))})</p>`:''}<p>${mm.length?`Shared with ${mm.length} ${mm.length===1?'person':'people'}`:'Only you (no one else added yet)'}</p></div>`};
 const arch=projects.filter(p=>!live_(p));
 $('other').innerHTML=`<h2 style="margin-bottom:14px">Projects</h2>${vis.length?`<div class="cards">${vis.map(card).join('')}</div>`:'<p class="empty">No projects yet.</p>'}${arch.length?`<h3 class="grp">Archived</h3><div class="cards">${arch.map(card).join('')}</div>`:''}`;
}

// ── admin ──
function renderAdmin(){
 if(!admin){$('other').innerHTML='<p class="empty">Only the site administrator can manage projects.</p>';return}
 const tabsel=p=>KEYS.map(k=>`<label><input type="checkbox" name="tab_${k}" ${tabsOf(p).includes(k)?'checked':''}> ${esc(labelOf(p,k))}</label>`).join('');
 const block=p=>{const d=pd_(p);const mm=pmembers(p.id).sort((a,b)=>a.email.localeCompare(b.email));
  return`<details class="adm" data-pid="${esc(p.id)}" ${view.open===p.id?'open':''}><summary><h3><span class="pdot" style="--pc:${esc(color(p))}"></span>${esc(p.name)}</h3><span>${mm.length} ${mm.length===1?'person':'people'}${d.archived?' · archived':''} · address #/p/${esc(p.id)}</span></summary>
  <h4 style="margin:6px 0 0">Who has access</h4>
  ${mm.length?`<table class="mem"><thead><tr><th>Email</th><th>Name</th><th>Can</th><th></th></tr></thead><tbody>${mm.map(m=>`<tr><td>${esc(m.email)}</td><td>${esc(m.name||'')}</td><td><select data-role="${esc(m.email)}"><option value="editor" ${m.role==='editor'?'selected':''}>edit</option><option value="viewer" ${m.role==='viewer'?'selected':''}>only read</option></select></td><td><button type="button" class="del" data-rm="${esc(m.email)}">Remove</button></td></tr>`).join('')}</tbody></table>`:'<p style="color:var(--mut);margin:6px 0">No one yet: only you can open this project.</p>'}
  <form class="addm" data-add="${esc(p.id)}"><input type="email" name="email" required placeholder="their@email.address" aria-label="Email address"><input type="text" name="name" placeholder="Name" aria-label="Name"><select name="role" aria-label="Can"><option value="editor">edit</option><option value="viewer">only read</option></select><button type="submit" class="pri">Add person</button></form>
  <p style="color:var(--mut);font-size:14px;margin:6px 0 0">Adding someone sends nothing: tell them the site address. They sign in with that same email.</p>
  <form class="pset" data-set="${esc(p.id)}">
   <h4 style="margin:18px 0 0">Settings</h4>
   <div class="grid2"><div><label>Name</label><input type="text" name="name" value="${esc(p.name)}" required></div><div><label>Short name (calendar, chips)</label><input type="text" name="short" value="${esc(d.short||'')}"></div></div>
   <label>Description</label><textarea name="description">${esc(d.description||'')}</textarea>
   <label>Tabs</label><div class="tabsel">${tabsel(p)}</div>
   <div class="grid2"><div><label>Strands (comma-separated, e.g. Leeds, Kalamazoo)</label><input type="text" name="strands" value="${esc(strandsOf(p).join(', '))}"></div><div><label>What a strand is called</label><input type="text" name="strandLabel" value="${esc(d.strandLabel||'')}" placeholder="Strand"></div></div>
   <label>People groups (comma-separated, in order)</label><input type="text" name="groups" value="${esc((d.groups||[]).join(', '))}">
   <div class="grid2"><div><label>Colour</label><input type="color" name="color" value="${esc(color(p))}" style="min-height:40px;width:80px;padding:2px"></div><div><label>Position on the home page</label><input type="text" name="order" value="${esc(d.order??'')}" inputmode="numeric"></div></div>
   <label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" name="archived" ${d.archived?'checked':''}> Archived (moved to the bottom of the home page, left out of calendars)</label>
   <div class="row"><button type="submit" class="pri">Save settings</button></div>
  </form></details>`};
 $('other').innerHTML=`<h2>Manage projects</h2><p class="sub" style="margin-bottom:10px">Add the people who may open each project. Everyone signs in with the email address listed here.</p>
 <details class="adm" ${view.open==='+new'?'open':''}><summary><h3>+ New project</h3></summary><form id="newp" class="grid2"><div><label>Name</label><input type="text" name="name" required></div><div><label>Short name</label><input type="text" name="short"></div><div class="row" style="grid-column:1/-1;margin-top:8px"><button type="submit" class="pri">Create project</button></div></form></details>
 ${projects.map(block).join('')}`;
}
async function adminOp(fn,msg,open){const{error}=await fn();if(error){status('Could not save: '+error.message);return false}view.open=open;status('');await load();toast(msg);return true}
$('other').addEventListener('submit',async e=>{
 const f=e.target;e.preventDefault();const v=n=>(f.elements[n]?.value||'').trim();
 if(f.id==='newp'){const name=v('name');let id=name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'project';while(proj(id))id+='-2';
  const order=Math.max(0,...projects.map(p=>+pd_(p).order||0))+1;
  await adminOp(()=>sb.from('projects').insert({id,name,data:{short:v('short'),order,color:COLORS[projects.length%COLORS.length],description:'',tabs:KEYS,labels:{plan:'Notes'},groups:['Collaborators','Other']}}),'Project created',id);return}
 if(f.dataset.add){const pid=f.dataset.add;await adminOp(()=>sb.from('project_members').upsert({project_id:pid,email:v('email').toLowerCase(),name:v('name')||null,role:v('role')}),'Added',pid);return}
 if(f.dataset.set){const pid=f.dataset.set;const p=proj(pid);const d={...pd_(p)};
  d.short=v('short');d.description=v('description');d.tabs=KEYS.filter(k=>f.elements['tab_'+k].checked);if(!d.tabs.length)d.tabs=['actions'];
  d.strands=v('strands').split(',').map(s=>s.trim()).filter(Boolean);d.strandLabel=v('strandLabel');d.groups=v('groups').split(',').map(s=>s.trim()).filter(Boolean);
  d.color=v('color');const o=parseFloat(v('order'));if(!isNaN(o))d.order=o;d.archived=f.elements.archived.checked;
  await adminOp(()=>sb.from('projects').update({name:v('name')||p.name,data:d}).eq('id',pid),'Settings saved',pid)}
});
$('other').addEventListener('change',async e=>{const s=e.target.closest('[data-role]');if(!s)return;const pid=s.closest('[data-pid]').dataset.pid;
 await adminOp(()=>sb.from('project_members').update({role:s.value}).eq('project_id',pid).eq('email',s.dataset.role),'Changed',pid)});
$('other').addEventListener('click',async e=>{
 const r=e.target.closest('[data-rm]');if(r){if(r.textContent!=='Really remove?'){r.textContent='Really remove?';return}const pid=r.closest('[data-pid]').dataset.pid;
  await adminOp(()=>sb.from('project_members').delete().eq('project_id',pid).eq('email',r.dataset.rm),'Removed',pid);return}
 const c=e.target.closest('[data-copy]');if(c){try{await navigator.clipboard.writeText(c.dataset.copy);toast('Link copied')}catch(_){toast('Copy was blocked: select the link and copy it')}return}
 if(e.target.id==='calnew'){if(e.target.textContent!=='Really make a new link?'){e.target.textContent='Really make a new link?';return}await getCal(true);toast('New link made: the old one no longer works')}
});

// ── calendar ──
async function getCal(renew){const{data,error}=await sb.rpc('my_calendar_token',{renew:!!renew});if(error){status('Could not get your calendar link: '+error.message);return}calToken=data;renderCalendar()}
function renderCalendar(){
 if(!calToken){$('other').innerHTML='<p class="empty">Getting your calendar link…</p>';getCal(false);return}
 const base=C.supabaseUrl.replace(/\/$/,'')+'/functions/v1/calendar?t='+calToken;
 const row=(label,u)=>`<label>${label}</label><div class="calrow"><input type="text" readonly value="${esc(u)}" onclick="this.select()"><button type="button" data-copy="${esc(u)}">Copy</button></div>`;
 $('other').innerHTML=`<div class="calbox"><h2>Your calendar</h2>
 <p class="sub">Put every due date and event from your projects into Google Calendar (or Apple or Outlook Calendar). Done actions drop out by themselves.</p>
 <h3>Add it to Google Calendar</h3>
 <ol><li>Copy one of the links below.</li><li>In Google Calendar on a computer, find <b>Other calendars</b> in the left column, click <b>+</b>, then <b>From URL</b>.</li><li>Paste the link and click <b>Add calendar</b>. Rename it or pick its colour there if you like.</li></ol>
 <p style="color:var(--mut);font-size:15px">Google refreshes these calendars on its own schedule, usually every few hours, sometimes once a day. For something urgent, use <b>+ Google Calendar</b> beside the item instead. These links are private: anyone who has one can see those dates, so don't post them.</p>
 ${row('All my projects',base)}
 <h3>One calendar per project (for separate colours)</h3>
 ${projects.filter(live_).map(p=>row(esc(p.name),base+'&p='+encodeURIComponent(p.id))).join('')}
 <h3>If a link got out</h3><p><button type="button" id="calnew">Make new links</button> <span style="color:var(--mut);font-size:15px">The old links stop working; add the new ones to your calendar again.</span></p></div>`;
}

// ── routing and frame ──
function renderFrame(){
 document.body.dataset.view=view.kind;
 const p=view.kind==='project'?P():null;
 $('crumb').innerHTML=me&&view.kind!=='home'?`<a href="#/">← All projects</a>`:'';
 document.title=p?`${p.name} · ${SITE}`:SITE;
 $('title').innerHTML=p?`<span class="pdot" style="--pc:${esc(color(p))}"></span>${esc(p.name)}`:esc(SITE);
 $('sub').textContent=p?(pd_(p).description||''):!me?'Sign in to see the projects you are part of.':view.kind==='home'?'Everything coming up across your projects.':'';
 if(p){const mm=pmembers(p.id);$('shared').textContent=mm.length?'Shared with: '+mm.map(m=>m.name||m.email.split('@')[0]).join(', '):'Not shared with anyone yet.'}
}
function render(){
 renderFrame();if(!me||!loaded)return;
 if(view.kind==='project'){$('other').innerHTML='';renderNav();renderList();renderNext();renderStrip()}
 else if(view.kind==='admin')renderAdmin();
 else if(view.kind==='calendar')renderCalendar();
 else renderHome();
}
function route(){
 const s=location.hash.replace(/^#\/?/,'').split('/');const prev=view.pid;
 if(s[0]==='p'&&s[1])view={kind:'project',pid:decodeURIComponent(s[1]),tab:s[2]||''};
 else if(s[0]==='admin')view={kind:'admin',open:view.open};
 else if(s[0]==='calendar')view={kind:'calendar'};
 else view={kind:'home'};
 if(view.kind==='project'&&loaded){const p=P();if(!p)view={kind:'home'};else if(!tabsOf(p).includes(view.tab))view.tab=tabsOf(p)[0]}
 if(view.pid!==prev){strand='';$('q').value=''}
 if(editing)closeEd();
 render();
}
window.addEventListener('hashchange',route);
new ResizeObserver(()=>renderStrip()).observe($('strip'));

// ── editing ──
function openEd(k,it){
 const p=P();editing={pid:p.id,k,it};const f=fieldsFor(p,k);$('dlgt').textContent=(it?'Edit ':'New ')+ALLTABS[k].one;
 $('fields').innerHTML=f.map(([n,l,ty,opts])=>{let v=it?.[n]??(n==='status'&&opts?opts[0]:'');if(!it&&n==='strand'&&strand)v=strand;const id='f_'+n;
  if(ty==='area')return`<label for="${id}">${esc(l)}</label><textarea id="${id}" name="${n}">${esc(v)}</textarea>`;
  if(ty==='select'){const o=opts.includes(v)?opts:[...opts,v];return`<label for="${id}">${esc(l)}</label><select id="${id}" name="${n}">${o.map(x=>`<option value="${esc(x)}" ${x===v?'selected':''}>${esc(x||'—')}</option>`).join('')}</select>`}
  if(ty==='list'){const o=[...new Set([...(pd_(p).groups||[]),...list(p.id,k).map(x=>x[n]).filter(Boolean)])];return`<label for="${id}">${esc(l)}</label><input id="${id}" name="${n}" list="dl_${n}" value="${esc(v)}"><datalist id="dl_${n}">${o.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`}
  return`<label for="${id}">${esc(l)}</label><input id="${id}" name="${n}" type="${ty==='date'?'date':'text'}" value="${esc(v)}">`}).join('');
 if(it?.suggested)$('fields').insertAdjacentHTML('beforeend','<label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" id="f_checked" style="width:auto" checked> I have checked this item</label>');
 $('delb').style.display=it?'':'none';$('delb').textContent='Delete';$('ov').classList.add('on');$('fields').querySelector('input,textarea')?.focus();
}
const closeEd=()=>{$('ov').classList.remove('on');editing=null};
function stamp(o){o.updatedAt=Date.now();if(me)o.updatedBy=me;return o}
function apply(pid,k,id,obj){const a=list(pid,k);const i=a.findIndex(x=>x.id===id);if(obj==null){if(i>=0)a.splice(i,1)}else if(i>=0)a[i]={...obj,id};else a.push({...obj,id})}
async function save(pid,k,id,obj,msg){
 if(!sb||!me){status('Cannot save: please sign in.');return false}
 const{error}=await sb.from('items').upsert({project_id:pid,collection:k,id,data:obj,updated_at:new Date().toISOString(),updated_by:me});
 if(error){status('Could not save: '+error.message);return false}
 status('');apply(pid,k,id,obj);render();if(msg)toast(msg);return true
}
async function remove(pid,k,id){const{error}=await sb.from('items').delete().eq('project_id',pid).eq('collection',k).eq('id',id);if(error){status('Could not delete: '+error.message);return false}apply(pid,k,id,null);render();return true}
function plain(it){if(!it)return null;const o={...it};delete o.id;return o}
async function change(pid,k,id,prev,next,msg){if(await save(pid,k,id,next,null)){lastUndo={pid,k,id,prev};toast(msg,true)}}
function toast(t,undo){$('toastt').textContent=t;$('undo').style.display=undo?'':'none';$('toast').classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>$('toast').classList.remove('on'),undo?15000:2500)}
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key==='z'&&!editing&&lastUndo&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')){e.preventDefault();$('undo').click()}});
$('dlg').addEventListener('submit',async e=>{e.preventDefault();if(!editing)return;const{pid,k,it}=editing;const o={...(it||{})};delete o.id;
 for(const[n]of fieldsFor(proj(pid),k))o[n]=($('f_'+n).value||'').trim();
 if(!o[ALLTABS[k].main]){$('f_'+ALLTABS[k].main).focus();return}
 if(it?.suggested&&$('f_checked')?.checked)o.suggested=false;
 if(!it)o.createdAt=Date.now();
 const id=it?.id||nid();if(await save(pid,k,id,stamp(o),null)){lastUndo={pid,k,id,prev:plain(it)};closeEd();toast(it?'Saved':'Added',true)}});
$('cancel').onclick=closeEd;
$('ov').addEventListener('click',e=>{if(e.target===$('ov'))closeEd()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&editing)closeEd()});
$('delb').onclick=async()=>{if($('delb').textContent==='Delete'){$('delb').textContent='Really delete?';return}
 const{pid,k,it}=editing;if(await remove(pid,k,it.id)){lastUndo={pid,k,id:it.id,prev:plain(it)};closeEd();toast('Deleted',true)}};
$('undo').onclick=async()=>{if(!lastUndo)return;const{pid,k,id,prev}=lastUndo;lastUndo=null;$('toast').classList.remove('on');
 if(prev)await save(pid,k,id,stamp({...prev}),'Undone');else if(await remove(pid,k,id))toast('Undone')};
$('add').onclick=()=>openEd(view.tab,null);
$('list').addEventListener('click',async e=>{const pid=view.pid,k=view.tab;const b=e.target.closest('[data-ed]');if(b){openEd(k,list(pid,k).find(i=>i.id===b.dataset.ed));return}
 const ok=e.target.closest('[data-ok]');if(ok){const it=list(pid,k).find(i=>i.id===ok.dataset.ok);if(it){const o=plain(it);o.suggested=false;await change(pid,k,it.id,plain(it),stamp(o),'Marked as checked')}}});
$('list').addEventListener('change',async e=>{const c=e.target.closest('[data-done]');if(!c)return;const pid=view.pid;const it=list(pid,'actions').find(i=>i.id===c.dataset.done);if(!it)return;const o=plain(it);o.status=c.checked?'done':'open';await change(pid,'actions',it.id,plain(it),stamp(o),c.checked?'Marked done':'Reopened')});
['q','showdone','onlysug'].forEach(i=>$(i).addEventListener('input',renderList));
$('strand').addEventListener('change',()=>{strand=$('strand').value;renderList();renderStrip()});
$('copy').onclick=async()=>{const p=P(),k=view.tab;const f=fieldsFor(p,k);const txt=`${p.name}: ${labelOf(p,k)}\n\n`+visible(p.id,k).map(it=>f.filter(([n])=>it[n]&&n!=='source').map(([n,l])=>`${l}: ${n==='due'||n==='date'||n==='end'?fmt(it[n]):it[n]}`).join('\n')).join('\n\n');try{await navigator.clipboard.writeText(txt);toast('Copied')}catch(e){toast('Copy was blocked by the browser')}};

// ── data ──
async function fetchAll(table,cols){let out=[];for(let i=0;;i+=1000){const{data,error}=await sb.from(table).select(cols).range(i,i+999);if(error)return{error};out=out.concat(data);if(data.length<1000)return{data:out}}}
let loading=null;
async function load(){
 if(loading)return loading;
 loading=(async()=>{
  const[pr,mm,it,ad]=await Promise.all([fetchAll('projects','id,name,data'),fetchAll('project_members','project_id,email,name,role'),fetchAll('items','project_id,collection,id,data'),sb.rpc('is_admin')]);
  const err=pr.error||mm.error||it.error;if(err){status('Could not load: '+err.message);return}
  admin=ad.data===true;
  projects=pr.data.sort((a,b)=>((+pd_(a).order||999)-(+pd_(b).order||999))||a.name.localeCompare(b.name));
  members=mm.data;items={};for(const r of it.data)list(r.project_id,r.collection).push({...r.data,id:r.id});
  loaded=true;
  if(!projects.length&&!admin){status(`${me} is not on any project yet. Ask whoever invited you to add this address.`);document.body.classList.add('out');return}
  status('');document.body.classList.remove('out');acct();route();
 })();
 try{await loading}finally{loading=null}
}
let reloadT=null;const reloadSoon=()=>{clearTimeout(reloadT);reloadT=setTimeout(load,400)};
function live(){
 if(chan)return;
 chan=sb.channel('trackers')
  .on('postgres_changes',{event:'*',schema:'public',table:'items'},p=>{const r=p.eventType==='DELETE'?p.old:p.new;if(!r?.project_id||!proj(r.project_id))return;apply(r.project_id,r.collection,r.id,p.eventType==='DELETE'?null:r.data);if(view.kind!=='admin')render()})
  .on('postgres_changes',{event:'*',schema:'public',table:'projects'},reloadSoon)
  .on('postgres_changes',{event:'*',schema:'public',table:'project_members'},reloadSoon)
  .subscribe();
}
function acct(){$('acct').innerHTML=me?`<span>${esc(me)}</span><a href="#/calendar">Calendar link</a>${admin?'<a href="#/admin">Manage projects</a>':''}<button type="button" id="out">Sign out</button>`:'';if(me)$('out').onclick=async()=>{await sb.auth.signOut();location.hash='';location.reload()}}
async function signedIn(session){
 me=session?.user?.email?.toLowerCase()||null;acct();
 if(!me){document.body.classList.add('out');$('signin').hidden=false;status('');renderFrame();return}
 $('signin').hidden=true;await load();live();
}
$('sif').addEventListener('submit',async e=>{e.preventDefault();const email=$('sie').value.trim();if(!email)return;$('sim').textContent='Sending…';
 const{error}=await sb.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname}});
 $('sim').textContent=error?'Could not send the link: '+error.message:`Link sent to ${email}. Open it on this device; you can close this tab.`});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&me&&view.kind!=='admin')load()});
function boot(){
 renderFrame();
 if(!window.supabase||!C.supabaseUrl||/PASTE/.test(C.supabaseUrl+C.supabaseAnonKey)){status('The site is not connected to its database yet (config.js).');return}
 sb=window.supabase.createClient(C.supabaseUrl,C.supabaseAnonKey);
 sb.auth.onAuthStateChange((ev,session)=>{if(ev==='INITIAL_SESSION'||ev==='SIGNED_IN'||ev==='SIGNED_OUT')setTimeout(()=>signedIn(session),0)});
}
boot();
}
