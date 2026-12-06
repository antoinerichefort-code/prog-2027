(function(){
"use strict";

// ---------- constantes ----------
const ZONES=[
  {k:"EF",name:"Z2 · Endurance",a:-5,b:10},
  {k:"AM",name:"Z3 · Allure marathon",a:-5,b:5},
  {k:"AS",name:"Z4 · Seuil / allure semi",a:-5,b:5},
  {k:"A10",name:"Z5 · Allure 10 km",a:-3,b:2},
  {k:"VMA",name:"Z5+ · VMA",a:-5,b:5}
];
const BASE={EF:305,AM:250,AS:235,A10:218,VMA:200};
const DEF={t5:"",t10:"",sv1:158,sv2:170,rm5:"",pds:80,over:{}};
const FEELS=["Très lourd","Lourd","Normal","Bien","Excellent"];
const GOALS=[
  {label:"Double Pro",date:"2027-02-06",color:"#C2410C"},
  {label:"Semi St-Sébastien",date:"2027-04-04",color:"#B4586B"},
  {label:"Backyard",date:"2027-05-08",color:"#4F8A62"}
];

// ---------- stockage ----------
function lsGet(k,d){ try{ const v=localStorage.getItem(k); return v?JSON.parse(v):d; }catch(e){ return d; } }
function lsSet(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); return true; }catch(e){ return false; } }
let S=Object.assign({},DEF,lsGet("prog27-refs",{}));
let DAYS=lsGet("prog27-days",{});
function persist(){ lsSet("prog27-refs",S); lsSet("prog27-days",DAYS); }

// ---------- dates ----------
function pad(n){ return String(n).padStart(2,"0"); }
function isoLocal(d){ return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); }
function utcDate(s){ const a=s.split("-").map(Number); return new Date(Date.UTC(a[0],a[1]-1,a[2])); }
function shift(s,n){ const a=s.split("-").map(Number); return new Date(Date.UTC(a[0],a[1]-1,a[2]+n)).toISOString().slice(0,10); }
function fmtDay(s,opt){ return utcDate(s).toLocaleDateString("fr-FR",Object.assign({timeZone:"UTC"},opt)); }
function daysUntil(s){ const t=utcDate(s).getTime(), n=utcDate(isoLocal(new Date())).getTime(); return Math.round((t-n)/86400000); }
function mondayOf(s){ const dow=utcDate(s).getUTCDay(); return shift(s,-((dow+6)%7)); }

// ---------- plan ----------
const PLAN={}; const WEEKS=window.PLAN_DATA.weeks; const EVENTS=window.PLAN_DATA.events;
WEEKS.forEach((w,wi)=>{ w.days.forEach((d,i)=>{ PLAN[shift(w.start,i)]={t:d.t,d:d.d,wk:w.label,wi:wi}; }); });
const FIRST=WEEKS[0].start, LAST=shift(WEEKS[WEEKS.length-1].start,6);
function isLight(p){ return p&&(/^Off/.test(p.t)||/^Minimum/.test(p.t)); }

// ---------- allures ----------
function parseT(s){ if(s==null) return null; s=String(s).trim().replace(/['’]/g,":").replace(/[^0-9:]/g,""); if(!s) return null; const p=s.split(":").map(Number); if(p.some(isNaN)) return null; if(p.length===1) return p[0]*60; if(p.length===2) return p[0]*60+p[1]; return p[0]*3600+p[1]*60+p[2]; }
function fmt(sec){ sec=Math.round(sec); return Math.floor(sec/60)+"'"+pad(sec%60); }
function centers(){
  const t10=parseT(S.t10), t5=parseT(S.t5); const c={};
  if(t10){ const p=t10/10; c.A10=p; c.AS=p+15; c.AM=p+30; c.EF=p+85; c.VMA=p-20; }
  else if(t5){ const p=t5/5; c.A10=p+7; c.AS=p+20; c.AM=p+35; c.EF=p+90; c.VMA=p-15; }
  else Object.assign(c,BASE);
  ZONES.forEach(z=>{ const o=parseT(S.over[z.k]); if(o) c[z.k]=o; });
  return c;
}
function xp(s){
  const c=centers();
  return (s||"").replace(/\{(EF|AM|AS|A10|VMA)\}/g,(m,k)=>{ const z=ZONES.find(q=>q.k===k); return fmt(c[k]+z.a)+"-"+fmt(c[k]+z.b); });
}

// ---------- petits outils DOM ----------
function el(tag,attrs){
  const e=document.createElement(tag);
  if(attrs) Object.keys(attrs).forEach(k=>{
    if(k==="class") e.className=attrs[k];
    else if(k==="text") e.textContent=attrs[k];
    else if(k.slice(0,2)==="on") e.addEventListener(k.slice(2),attrs[k]);
    else e.setAttribute(k,attrs[k]);
  });
  for(let i=2;i<arguments.length;i++){ const c=arguments[i]; if(c==null||c===false) continue; e.append(c.nodeType?c:document.createTextNode(c)); }
  return e;
}
// icônes dessinées (SVG, même trait partout)
const ICONS={
  check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  prev:'<path d="M14.5 6l-6 6 6 6"/>',
  next:'<path d="M9.5 6l6 6-6 6"/>',
  flag:'<path d="M6 21V4M6 5h11l-2 4 2 4H6"/>'
};
function ico(name){
  const s=document.createElementNS("http://www.w3.org/2000/svg","svg");
  s.setAttribute("viewBox","0 0 24 24"); s.setAttribute("class","ico"); s.setAttribute("aria-hidden","true");
  s.innerHTML=ICONS[name]; return s;
}
const $=s=>document.querySelector(s);
function clear(n){ while(n.firstChild) n.removeChild(n.firstChild); }

// ---------- état de navigation ----------
let CUR=isoLocal(new Date());
if(CUR<FIRST) CUR=FIRST; if(CUR>LAST) CUR=LAST;
let WEEK=mondayOf(CUR);
let VIEW="today";

function entry(k){ return DAYS[k]||{}; }
let STRAVA={};
function stravaOf(k){ return STRAVA[k]||[]; }
function isDone(k){ return !!(DAYS[k]&&DAYS[k].done) || stravaOf(k).length>0; }
function fmtPace(s){ if(!s) return ""; const m=Math.floor(s/60), r=Math.round(s%60); return m+":"+String(r).padStart(2,"0")+"/km"; }
function fmtDur(s){ const h=Math.floor(s/3600), m=Math.floor(s%3600/60); return h?h+"h"+String(m).padStart(2,"0"):m+" min"; }
function loadStrava(){
  fetch("strava.json?t="+Date.now(),{cache:"no-store"}).then(r=>r.ok?r.json():null).then(j=>{
    if(!j||!j.activities) return;
    const m={}; j.activities.forEach(a=>{ (m[a.date]=m[a.date]||[]).push(a); });
    STRAVA=m; STRAVA_AT=j.updated||""; renderChips(); if(VIEW) show(VIEW);
  }).catch(()=>{});
}
let STRAVA_AT="";
function backLabel(v){ return v>=5?["Rouge : plus de charge sur le dos, et consulte.","back-bad"]:v>=3?["Orange : garde la même charge, n'en ajoute pas.","back-mid"]:["Vert : tout va bien.","back-ok"]; }

function streak(){
  let k=isoLocal(new Date()); let n=0;
  if(!isDone(k)) k=shift(k,-1);
  while(isDone(k)){ n++; k=shift(k,-1); }
  return n;
}
function bestStreak(){
  const ks=Object.keys(DAYS).filter(isDone).sort(); let best=0,run=0,prev=null;
  ks.forEach(k=>{ run=(prev&&shift(prev,1)===k)?run+1:1; if(run>best) best=run; prev=k; });
  return best;
}
function weekCount(mon){ let n=0,ok=0; for(let i=0;i<7;i++){ const k=shift(mon,i); if(PLAN[k]){ n++; if(isDone(k)) ok++; } } return {n,ok}; }

// ---------- en-tête ----------

// ---------- extras : prévu/réel, bilans, rappels ----------
const RUNT=["Run","TrailRun","VirtualRun"];
function runsOf(k){ return stravaOf(k).filter(a=>RUNT.indexOf(a.type)>=0); }
function kmOf(k){ return runsOf(k).reduce((s,a)=>s+a.km,0); }
function planKm(k){
  const p=PLAN[k]; if(!p||!/Sortie|Footing|Récup|Run |Trail/i.test(p.t)||/VMA|Seuil|Tempo|Fartlek|Côtes|SIMU|BACKYARD/i.test(p.t)) return null;
  const f=(p.d||"").split(/\. |\n/)[0]; let m=null, r;
  if((r=f.match(/(\d+)\s*h\s*(\d+)?/))) m=+r[1]*60+(+r[2]||0); else if((r=f.match(/(\d+)\s*['’]/))) m=+r[1];
  return m? m*60/centers().EF : null;
}
function weekStats(mon){
  let km=0,plan=0,act=0,n=0,hrS=0,hrN=0;
  for(let i=0;i<7;i++){ const k=shift(mon,i); const q=planKm(k); if(q) plan+=q; if(PLAN[k]) n++; if(stravaOf(k).length||(DAYS[k]&&DAYS[k].done)) act++;
    runsOf(k).forEach(a=>{ km+=a.km; if(a.hr&&a.pace>270){ hrS+=a.hr; hrN++; } }); }
  const wk=WEEKS.find(x=>x.start===mon), m=wk&&wk.label.match(/~\s*(\d+)\s*km/); if(m) plan=+m[1];
  return {km,plan,act,n,hr:hrN?hrS/hrN:0};
}
function weekCard(mon){
  const w=weekStats(mon); const box=el("div",{class:"card"},el("b",{text:"Bilan de la semaine"}));
  const d=w.km-w.plan; const grid=el("div",{class:"stats"});
  function st(v,l,c){ return el("div",{class:"stat"+(c?" "+c:"")},el("b",{text:v}),el("span",{text:l})); }
  grid.append(st(w.km.toFixed(1)+" km","courus"), st(w.plan?("≈"+Math.round(w.plan)+" km"):"—","prévus"), st(w.act+"/"+w.n,"jours actifs"), st(w.hr?Math.round(w.hr)+" bpm":"—","FC endurance"));
  box.append(grid);
  if(w.plan>10 && d>w.plan*0.2) box.append(el("p",{class:"msg back-mid",text:"Tu es au-dessus du volume prévu : garde les séances faciles vraiment faciles."}));
  return box;
}
function ehCard(){
  const pts=[]; Object.keys(STRAVA).sort().forEach(k=>runsOf(k).forEach(a=>{ if(a.hr>=140&&a.hr<=160&&a.km>=5&&a.pace>0) pts.push({k:k,v:3600/a.pace,pace:a.pace,hr:a.hr}); }));
  const box=el("div",{class:"card"},el("b",{text:"Allure en endurance (FC 140-160)"}));
  if(pts.length<3){ box.append(el("p",{class:"small",text:"Pas encore assez de sorties de 5 km+ en endurance : il en faut au moins 3."})); return box; }
  const v=pts.map(p=>p.v); const mx=Math.ceil(Math.max.apply(null,v)+1);
  box.append(spark(v,mx,"var(--accent)"));
  const f=pts[0],l=pts[pts.length-1]; const dd=f.pace-l.pace;
  box.append(el("p",{class:"small",text:"Dernière : "+fmtPace(l.pace)+" à "+Math.round(l.hr)+" bpm · première : "+fmtPace(f.pace)+" à "+Math.round(f.hr)+" bpm"+(Math.abs(dd)>=3?(dd>0?" · "+Math.round(dd)+" s/km plus vite":" · "+Math.round(-dd)+" s/km plus lent"):"")}));
  return box;
}
function goalsCard(){
  const box=el("div",{class:"card"},el("b",{text:"Mes objectifs"}));
  const info={"Double Pro":"Objectif 56' · jouer sur la régularité des stations","Semi St-Sébastien":"1h23 = environ 3'56/km","Backyard":"6,7 km par heure · allure facile, tenir le plus de tours"};
  const total=daysUntil(LAST)+ (Math.round((utcDate(isoLocal(new Date())).getTime()-utcDate(FIRST).getTime())/86400000));
  GOALS.forEach(g=>{
    const d=daysUntil(g.date); const pct=Math.max(0,Math.min(100,Math.round((1-d/Math.max(1,Math.round((utcDate(g.date)-utcDate(FIRST))/86400000)))*100)));
    box.append(el("div",{style:"margin-top:12px"},el("div",{class:"row between"},el("b",{text:g.label}),el("span",{class:"small",text:d>0?"J-"+d+" · "+Math.ceil(d/7)+" sem.":"Passé"})),
      el("div",{class:"bar"},el("i",{style:"width:"+pct+"%;background:"+g.color})), el("div",{class:"small",text:info[g.label]||""})));
  });
  return box;
}
function fmtPace(s){ return Math.floor(s/60)+":"+String(Math.round(s%60)).padStart(2,"0")+"/km"; }

// rappels calendrier (.ics)
function icsEscape(t){ return String(t).replace(/\\/g,"\\\\").replace(/;/g,"\;").replace(/,/g,"\\,").replace(/\n/g,"\\n"); }
function makeICS(hhmm,days){
  const [H,M]=hhmm.split(":").map(Number); const out=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Prog 2027//FR","CALSCALE:GREGORIAN"];
  let k=isoLocal(new Date());
  for(let i=0;i<days;i++,k=shift(k,1)){ const p=PLAN[k]; if(!p) continue;
    const ds=k.replace(/-/g,"")+"T"+pad(H)+pad(M)+"00";
    out.push("BEGIN:VEVENT","UID:prog27-"+k+"@prog2027","DTSTAMP:"+new Date().toISOString().replace(/[-:]/g,"").slice(0,15)+"Z","DTSTART:"+ds,"DURATION:PT30M","SUMMARY:"+icsEscape("🏃 "+p.t),
      "DESCRIPTION:"+icsEscape(xp(p.d)),"BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:"+icsEscape(p.t),"TRIGGER:PT0M","END:VALARM","END:VEVENT"); }
  out.push("END:VCALENDAR"); return out.join("\r\n");
}
function downloadICS(){
  const t=lsGet("prog27-remind","07:30"); const blob=new Blob([makeICS(t,60)],{type:"text/calendar"});
  const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="prog2027-rappels.ics"; document.body.append(a); a.click(); setTimeout(()=>a.remove(),500);
}

function renderChips(){
  const box=$("#chips"); clear(box);
  GOALS.forEach(g=>{ const d=daysUntil(g.date); box.append(el("div",{class:"chip",style:"--c:"+g.color},g.label,el("b",{text:d>0?"J-"+d:(d===0?"Aujourd'hui":"Fait")}))); });
  const s=streak(); box.append(el("div",{class:"chip"},"Série",el("b",{text:s+" j"})));
}

// ---------- vue Aujourd'hui ----------
let saveTimer=null;
function saveDay(k,patch){
  DAYS[k]=Object.assign({},DAYS[k],patch);
  persist();
  const s=$("#saved"); if(s){ s.textContent=""; s.append(ico("check"),"Enregistré"); clearTimeout(saveTimer); saveTimer=setTimeout(()=>{ const x=$("#saved"); if(x) x.textContent=""; },1500); }
  renderChips();
}
function renderToday(){
  const root=$("#v-today"); clear(root);
  const p=PLAN[CUR]; const v=entry(CUR);
  const card=el("div",{class:"card"});
  card.append(el("div",{class:"navday"},
    el("button",{class:"ghost icon","aria-label":"Jour précédent",onclick:()=>{ CUR=shift(CUR,-1); WEEK=mondayOf(CUR); renderToday(); }},ico("prev")),
    el("b",{text:fmtDay(CUR,{weekday:"long",day:"numeric",month:"long"})}),
    el("button",{class:"ghost icon","aria-label":"Jour suivant",onclick:()=>{ CUR=shift(CUR,1); WEEK=mondayOf(CUR); renderToday(); }},ico("next"))
  ));
  if(CUR!==isoLocal(new Date())) card.append(el("button",{class:"ghost",style:"margin-bottom:10px",onclick:()=>{ CUR=isoLocal(new Date()); if(CUR<FIRST)CUR=FIRST; if(CUR>LAST)CUR=LAST; WEEK=mondayOf(CUR); renderToday(); }},"Revenir à aujourd'hui"));
  if(p){
    card.append(el("h3",{text:p.t}));
    card.append(el("span",{class:"badge",text:p.wk}));
    if(EVENTS[CUR]) card.append(el("span",{class:"badge ev"},ico("flag"),EVENTS[CUR]));
    card.append(el("p",{class:"detail",text:xp(p.d)}));
  } else card.append(el("p",{class:"small",text:"Pas de séance prévue ce jour-là."}));
  const sa=stravaOf(CUR);
  if(sa.length){
    const sc=el("div",{class:"strava"},el("b",null,ico("check"),"Fait sur Strava"));
    const pk=planKm(CUR), rk=kmOf(CUR);
    if(pk&&rk){ const dd=rk-pk; sc.append(el("p",{class:"msg "+(Math.abs(dd)<=pk*0.15?"back-ok":"back-mid"),text:"Prévu ≈"+pk.toFixed(1)+" km · fait "+rk.toFixed(1)+" km ("+(dd>=0?"+":"")+dd.toFixed(1)+" km)"})); }
    sa.forEach(a=>{ const bits=[a.type]; if(a.km) bits.push(a.km.toFixed(2)+" km"); bits.push(fmtDur(a.time)); if(a.type==="Run"&&a.pace) bits.push(fmtPace(a.pace)); if(a.hr) bits.push(Math.round(a.hr)+" bpm");
      sc.append(el("p",{class:"detail",text:a.name+" · "+bits.join(" · ")})); });
    card.append(sc);
  }
  const done=el("button",{class:"bigdone"+(isDone(CUR)?" on":""),onclick:()=>{ saveDay(CUR,{done:!isDone(CUR)}); renderToday(); }},isDone(CUR)?ico("check"):null,isDone(CUR)?"Séance faite":"Marquer comme faite");
  card.append(done);
  if(CUR===isoLocal(new Date()) && !isDone(CUR) && !isLight(p)){
    const fb=el("div",{class:"fallback",hidden:true},el("p",{class:"detail",text:"Pas de panique. Le but : ne pas casser la chaîne.\n10-15' de marche, mobilité hanches ou gainage. C'est validé."}),
      el("button",{onclick:()=>{ saveDay(CUR,{done:true,minimum:true,note:(entry(CUR).note||"")+" [minimum du jour]"}); renderToday(); }},ico("check"),"Je fais le minimum"));
    card.append(el("button",{class:"ghost",style:"margin-top:8px;width:100%",onclick:()=>{ fb.hidden=!fb.hidden; }},"Pas le temps / fatigué"),fb);
  }
  if(CUR===isoLocal(new Date()) && !isDone(CUR) && new Date().getHours()>=18) card.append(el("p",{class:"msg back-mid",text:"Il est tard : une séance minimum vaut mieux que rien."}));
  root.append(card);

  // suivi du jour
  const f=el("div",{class:"card"});
  const rpe=el("input",{type:"range",min:"1",max:"10",value:v.rpe||5,"aria-label":"Effort ressenti (RPE) de 1 à 10"});
  const rpeOut=el("span",{text:v.rpe?v.rpe+"/10":"—"});
  rpe.addEventListener("input",()=>{ rpeOut.textContent=rpe.value+"/10"; saveDay(CUR,{rpe:+rpe.value}); });
  f.append(el("div",{class:"field",style:"margin-top:0"},el("label",null,el("span",{text:"Effort (RPE)"}),rpeOut),rpe));

  const feel=el("div",{class:"feel"});
  FEELS.forEach(t=>{ const b=el("button",{type:"button",class:v.feel===t?"on":"",onclick:()=>{ saveDay(CUR,{feel:entry(CUR).feel===t?"":t}); renderToday(); }},t); feel.append(b); });
  f.append(el("div",{class:"field"},el("label",null,el("span",{text:"Sensations"})),feel));

  const back=el("input",{type:"range",min:"0",max:"10",value:(v.back===0||v.back)?v.back:0,"aria-label":"Douleur au dos de 0 à 10"});
  const backOut=el("span",{text:(v.back===0||v.back)?v.back+"/10":"—"});
  const backMsg=el("div",{class:"msg"});
  function showBack(val){ const [t,c]=backLabel(val); backMsg.textContent=t; backMsg.className="msg "+c; }
  if(v.back===0||v.back) showBack(+v.back);
  back.addEventListener("input",()=>{ backOut.textContent=back.value+"/10"; showBack(+back.value); saveDay(CUR,{back:+back.value}); });
  f.append(el("div",{class:"field"},el("label",null,el("span",{text:"Dos"}),backOut),back,backMsg));

  const note=el("textarea",{placeholder:"Jambes, sommeil, météo, motivation…","aria-label":"Notes du jour"}); note.value=v.note||"";
  note.addEventListener("input",()=>saveDay(CUR,{note:note.value}));
  f.append(el("div",{class:"field"},el("label",null,el("span",{text:"Notes"})),note), el("div",{id:"saved",class:"saved","aria-live":"polite"}));
  root.append(f);

  // semaine
  const wc=weekCount(mondayOf(CUR));
  root.append(el("div",{class:"card"},
    el("div",{class:"row between"},el("b",{text:"Cette semaine"}),el("span",{class:"small",text:wc.ok+" / "+wc.n+" jours"})),
    el("div",{class:"bar"},el("i",{style:"width:"+(wc.n?Math.round(wc.ok/wc.n*100):0)+"%"})),
    el("button",{class:"ghost",style:"margin-top:10px;width:100%",onclick:()=>{ WEEK=mondayOf(CUR); show("week"); }},"Voir la semaine")
  ));
}

// ---------- vue Semaine ----------
function renderWeek(){
  const root=$("#v-week"); clear(root);
  const wi=WEEKS.findIndex(w=>w.start===WEEK); const w=WEEKS[wi];
  root.append(el("div",{class:"navday"},
    el("button",{class:"ghost icon","aria-label":"Semaine précédente",onclick:()=>{ if(wi>0){ WEEK=WEEKS[wi-1].start; renderWeek(); } }},ico("prev")),
    el("b",{text:w?fmtDay(w.start,{day:"numeric",month:"short"})+" → "+fmtDay(shift(w.start,6),{day:"numeric",month:"short"}):"—"}),
    el("button",{class:"ghost icon","aria-label":"Semaine suivante",onclick:()=>{ if(wi<WEEKS.length-1){ WEEK=WEEKS[wi+1].start; renderWeek(); } }},ico("next"))
  ));
  if(!w) return;
  const wc=weekCount(w.start);
  root.append(el("div",{class:"card"},
    el("div",{class:"row between"},el("b",{text:w.label}),el("span",{class:"small",text:wc.ok+" / "+wc.n})),
    el("div",{class:"bar"},el("i",{style:"width:"+Math.round(wc.ok/wc.n*100)+"%"}))));
  root.append(weekCard(w.start));
  const today=isoLocal(new Date());
  w.days.forEach((d,i)=>{
    const k=shift(w.start,i);
    const first=xp(d.d).split(". ")[0];
    const b=el("button",{class:"day"+(k===CUR?" cur":"")+(isDone(k)?" done":"")+(isLight(d)?" light":""),onclick:()=>{ CUR=k; show("today"); }},
      el("div",{class:"dt"},fmtDay(k,{weekday:"short"}),el("br"),fmtDay(k,{day:"numeric"})),
      el("div",{class:"tt"},el("b",null,EVENTS[k]?ico("flag"):null,d.t),el("span",{text:first})),
      el("div",{class:"ck"},isDone(k)?ico("check"):null));
    root.append(b);
  });
}

// ---------- vue Suivi ----------
function spark(values,max,color){
  const W=300,H=70,P=6; const n=values.length;
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg"); svg.setAttribute("viewBox","0 0 "+W+" "+H); svg.setAttribute("class","spark");
  if(n<2){ return svg; }
  const pts=values.map((v,i)=>[P+i*(W-2*P)/(n-1), H-P-(v/max)*(H-2*P)]);
  const path=document.createElementNS("http://www.w3.org/2000/svg","polyline");
  path.setAttribute("points",pts.map(p=>p.join(",")).join(" ")); path.setAttribute("fill","none"); path.style.stroke=color; path.setAttribute("stroke-width","2.5"); path.setAttribute("stroke-linejoin","round");
  svg.append(path);
  pts.forEach(p=>{ const c=document.createElementNS("http://www.w3.org/2000/svg","circle"); c.setAttribute("cx",p[0]); c.setAttribute("cy",p[1]); c.setAttribute("r","3"); c.style.fill=color; svg.append(c); });
  return svg;
}
function renderTrack(){
  const root=$("#v-track"); clear(root);
  const keys=Array.from(new Set(Object.keys(DAYS).concat(Object.keys(STRAVA)))).filter(k=>{ const v=DAYS[k]||{}; return v.done||v.rpe||v.feel||v.back===0||v.back||v.note||stravaOf(k).length; }).sort();
  const dones=keys.filter(isDone);
  root.append(el("div",{class:"stats"},
    el("div",{class:"stat"},el("b",{text:streak()}),el("span",{text:"jours d'affilée"})),
    el("div",{class:"stat"},el("b",{text:bestStreak()}),el("span",{text:"meilleure série"})),
    el("div",{class:"stat"},el("b",{text:dones.length}),el("span",{text:"séances faites"}))));
  root.append(weekCard(mondayOf(isoLocal(new Date()))), ehCard(), goalsCard());
  // régularité 4 dernières semaines
  const todayMon=mondayOf(isoLocal(new Date())); let tot=0,ok=0;
  for(let i=0;i<4;i++){ const c=weekCount(shift(todayMon,-7*i)); tot+=c.n; ok+=c.ok; }
  root.append(el("h2",{text:"Régularité · 4 dernières semaines"}),
    el("div",{class:"card"},el("div",{class:"row between"},el("b",{text:tot?Math.round(ok/tot*100)+" %":"—"}),el("span",{class:"small",text:ok+" jours sur "+tot})),el("div",{class:"bar"},el("i",{style:"width:"+(tot?Math.round(ok/tot*100):0)+"%"}))));
  const last=keys.slice(-20);
  const rp=last.filter(k=>DAYS[k]&&DAYS[k].rpe), bk=last.filter(k=>DAYS[k]&&(DAYS[k].back===0||DAYS[k].back));
  root.append(el("h2",{text:"Tendances · 20 derniers jours"}),
    el("div",{class:"grid2"},
      el("div",{class:"card"},el("div",{class:"small",text:"Effort (RPE)"}),spark(rp.map(k=>DAYS[k].rpe),10,"var(--accent)")),
      el("div",{class:"card"},el("div",{class:"small",text:"Dos (0 à 10)"}),spark(bk.map(k=>DAYS[k].back),10,"var(--bad)"))));
  root.append(el("h2",{text:"Journal"}));
  const list=el("div",{class:"card"});
  if(!keys.length) list.append(el("p",{class:"small",text:"Rien d'enregistré pour l'instant. Coche ta première séance dans « Aujourd'hui »."}));
  keys.slice().reverse().slice(0,60).forEach(k=>{
    const v=DAYS[k]||{}, p=PLAN[k], sa=stravaOf(k);
    const bits=[]; sa.forEach(a=>bits.push("Strava : "+(a.km?a.km.toFixed(1)+" km":a.type))); if(v.rpe) bits.push("RPE "+v.rpe); if(v.feel) bits.push(v.feel); if(v.back===0||v.back) bits.push("dos "+v.back+"/10");
    list.append(el("div",{class:"log"},
      el("b",null,(v.done||sa.length)?ico("check"):null,fmtDay(k,{weekday:"short",day:"numeric",month:"short"})+(p?" · "+p.t:"")),
      bits.length?el("div",{class:"small",text:bits.join(" · ")}):null,
      v.note?el("div",{text:v.note}):null));
  });
  root.append(list);
}

// ---------- vue Réglages ----------
function renderSettings(){
  const root=$("#v-settings"); clear(root);
  const f=el("div",{class:"card"});
  const fields=[["t5","Test 5 km (mm:ss)","text"],["t10","Test 10 km (mm:ss)","text"],["sv1","FC seuil 1 (bpm)","number"],["sv2","FC seuil 2 (bpm)","number"],["rm5","5RM back squat (kg)","number"],["pds","Poids (kg)","number"]];
  fields.forEach(([k,label,type])=>{
    const inp=el("input",{type:type,inputmode:type==="number"?"decimal":"text",placeholder:k==="t5"?"ex. 17:30":(k==="t10"?"ex. 35:45":"")}); inp.value=S[k]||"";
    inp.addEventListener("change",()=>{ S[k]=(type==="number")?(+inp.value||DEF[k]||""):inp.value.trim(); persist(); renderZones(); });
    f.append(el("div",{class:"field",style:"margin-top:10px"},el("label",null,el("span",{text:label})),inp));
  });
  root.append(el("h2",{text:"Mes références"}),f,el("h2",{text:"Mes allures"}));
  const z=el("div",{class:"card",id:"zones"}); root.append(z); renderZones();
  const ti=el("input",{type:"time"}); ti.value=lsGet("prog27-remind","07:30"); ti.addEventListener("change",()=>lsSet("prog27-remind",ti.value||"07:30"));
  root.append(el("h2",{text:"Rappels quotidiens"}),
    el("div",{class:"card"},
      el("p",{class:"small",text:"Ajoute à ton calendrier iPhone un rappel chaque jour (60 jours) avec la séance du jour. Les alertes sonnent même quand l'app est fermée."}),
      el("div",{class:"field",style:"margin-top:0"},el("label",null,el("span",{text:"Heure du rappel"})),ti),
      el("button",{style:"margin-top:10px;width:100%",onclick:downloadICS},"Ajouter les rappels au calendrier")));
  root.append(el("h2",{text:"Sauvegarde"}),
    el("div",{class:"card"},
      el("p",{class:"small",text:"Tes données restent sur cet appareil. Exporte-les de temps en temps, ou pour changer de téléphone."}),
      el("div",{class:"row"},
        el("button",{onclick:exportData},"Exporter"),
        el("button",{class:"ghost",onclick:()=>$("#imp").click()},"Importer"),
        el("input",{id:"imp",type:"file",accept:"application/json",hidden:"",onchange:importData}))));
}
function renderZones(){
  const box=$("#zones"); if(!box) return; clear(box);
  const c=centers(); const t=el("table");
  ZONES.forEach(z=>{ t.append(el("tr",null,el("td",{text:z.name}),el("td",{style:"text-align:right;font-weight:700",text:fmt(c[z.k]+z.a)+"-"+fmt(c[z.k]+z.b)+"/km"}))); });
  box.append(t);
  const rm=parseFloat(S.rm5);
  box.append(el("p",{class:"small",style:"margin-top:8px",text:rm?"1RM estimé : "+Math.round(rm/0.87)+" kg (5RM ÷ 0,87).":"Sans test, les allures viennent de la base du plan (semi ~3'55)."}));
}
function exportData(){
  const blob=new Blob([JSON.stringify({version:1,refs:S,days:DAYS},null,1)],{type:"application/json"});
  const a=el("a",{href:URL.createObjectURL(blob),download:"prog2027-"+isoLocal(new Date())+".json"}); document.body.append(a); a.click(); a.remove();
}
function importData(e){
  const file=e.target.files[0]; if(!file) return;
  const r=new FileReader();
  r.onload=()=>{
    try{
      const j=JSON.parse(r.result);
      const days=j.days||j.d||null; const refs=j.refs||null;
      if(days&&typeof days==="object") DAYS=Object.assign({},DAYS,days);
      if(refs&&typeof refs==="object") S=Object.assign({},DEF,refs);
      persist(); renderChips(); show("settings"); alert("Import terminé.");
    }catch(err){ alert("Fichier illisible."); }
  };
  r.readAsText(file);
}

// ---------- navigation ----------
function show(v){
  VIEW=v;
  document.querySelectorAll(".view").forEach(s=>{ s.hidden=(s.id!=="v-"+v); });
  document.querySelectorAll(".tabs button").forEach(b=>{ b.classList.toggle("on",b.dataset.view===v); b.setAttribute("aria-selected",b.dataset.view===v?"true":"false"); });
  ({today:renderToday,week:renderWeek,track:renderTrack,settings:renderSettings})[v]();
  window.scrollTo(0,0);
}
document.querySelectorAll(".tabs button").forEach(b=>b.addEventListener("click",()=>{ if(b.dataset.view==="week") WEEK=mondayOf(CUR); show(b.dataset.view); }));
renderChips(); show("today"); loadStrava();

if("serviceWorker" in navigator && location.protocol.indexOf("http")===0){ navigator.serviceWorker.register("sw.js").catch(()=>{}); }
})();
