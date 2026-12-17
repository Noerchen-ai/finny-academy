import QG from './lib/qgen.js';
import Chess from './lib/chess.js';
import boomUrl from './assets/boom.mp3';
import {DEF,mergeProfile,isEmpty,bestLocal,mergeBest} from './lib/mapping.js';
import {createBackend} from './lib/backend.js';
import {MAX_LEVEL,lvFloor,levelOf,rankOf,firstLevelOf,lastLevelOf,RANKS,perksAt,levelCoins,rankBonus,SKINS,SKIN_BY_ID,SLOTS,balance,canBuy} from './lib/progress.js';
import {evaluate as cevaluate,fmt as cfmt,show as cshow,press as cpress,resultToExpr as cresultToExpr} from './lib/calc.js';
/* ====================== helpers ====================== */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const rnd=a=>a[Math.floor(Math.random()*a.length)];
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e};
const f2=QG.f2, eur=QG.eur, pct=QG.pct;
const nf=(x,d=2)=>Number(x).toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
const wait=(p,ms)=>Promise.race([Promise.resolve(p),new Promise(r=>setTimeout(()=>r(null),ms))]);
const TOPIC_IDS=Object.keys(QG.TOPICS);
/* Erscheinen beim Scrollen, Ripple auf Knöpfen, Hochzählen von Zahlen (alles aus bei reduzierter Bewegung) */
const revealIO=(!reduce&&'IntersectionObserver' in window)?new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');revealIO.unobserve(e.target)}}),{threshold:.06,rootMargin:'0px 0px -4% 0px'}):null;
function reveal(){
  if(!revealIO)return;
  const sel='.card:not(.hero),.stat,.mode,.qitem,.rk,.akpi,.feat > div';
  $$('[data-view]:not([hidden]) :is('+sel+')').forEach((n,i)=>{
    if(n.classList.contains('rv'))return;
    n.classList.add('rv');n.style.setProperty('--i',Math.min(i%8,7));revealIO.observe(n);
  });
  setTimeout(()=>$$('.rv:not(.in)').forEach(n=>{const r=n.getBoundingClientRect();if(r.top<innerHeight&&r.bottom>0)n.classList.add('in')}),900);
}
function countUp(node,to,ms=900){
  to=Number(to)||0;
  if(reduce||to===0){node.textContent=to.toLocaleString('de-DE');return}
  const t0=performance.now();
  (function step(t){const p=Math.min(1,(t-t0)/ms),e=1-Math.pow(1-p,3);node.textContent=Math.round(to*e).toLocaleString('de-DE');if(p<1)requestAnimationFrame(step)})(t0);
}
document.addEventListener('pointerdown',e=>{
  const b=e.target.closest&&e.target.closest('.btn');if(!b||reduce||b.disabled)return;
  const r=b.getBoundingClientRect();b.style.setProperty('--rx',(e.clientX-r.left)+'px');b.style.setProperty('--ry',(e.clientY-r.top)+'px');
  b.classList.remove('rip');void b.offsetWidth;b.classList.add('rip');setTimeout(()=>b.classList.remove('rip'),700);
},{passive:true});
const today=()=>new Date().toISOString().slice(0,10);

/* ====================== Konto, Profil, Speichern ====================== */
// P ist der Lernstand des angemeldeten Kontos. Er wird bei jeder Änderung automatisch in Supabase gespeichert.
// Pro-Status und Rolle kommen ausschließlich vom Server (acct), nie aus P.
let P=DEF(), B=null, acct=null, userId=null, saveT=null, dirty=false, saving=false, offline=false;
const cacheKey=id=>'finny-cache-'+id, acctKey=id=>'finny-acct-'+id;
const SYNC_TXT={ok:'Gespeichert',wait:'Änderungen …',busy:'Speichert …',err:'Offline, wird nachgeholt',off:''};
function setSync(s){const e=$('#sync');if(!e)return;e.dataset.s=s;e.hidden=!s||s==='off';$('#syncT').textContent=SYNC_TXT[s]||''}
function save(){
  P.updated=Date.now();
  if(!userId)return;
  try{localStorage.setItem(cacheKey(userId),JSON.stringify(P))}catch(e){}
  dirty=true;setSync('wait');clearTimeout(saveT);saveT=setTimeout(flush,1200);
}
async function flush(){
  clearTimeout(saveT);saveT=null;
  if(!dirty||!userId||!B||saving)return;
  saving=true;const uid=userId,snap=JSON.parse(JSON.stringify(P));dirty=false;setSync('busy');let failed=false;
  try{await B.save(uid,snap);setSync(dirty?'wait':'ok')}
  catch(e){failed=true;dirty=true;setSync('err');Auth.checkAccount()}
  finally{saving=false}
  if(dirty&&userId===uid){clearTimeout(saveT);saveT=setTimeout(flush,failed?8000:300)}
}
const isAdmin=()=>!!acct&&!acct.banned&&acct.role==='admin';
const isPro=()=>!!acct&&!acct.banned&&(acct.role==='admin'||acct.plan==='pro');
function applyTheme(){
  let t=userId?(P.theme||'auto'):'auto';
  if(!userId){try{t=localStorage.getItem('finny-theme')||'auto'}catch(e){}}
  const r=document.documentElement;
  if(t==='auto')r.removeAttribute('data-theme');else r.dataset.theme=t;
  if(userId){try{localStorage.setItem('finny-theme',t)}catch(e){}}
  const dark=t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);
  $$('.theme-toggle').forEach(b=>{b.setAttribute('aria-pressed',dark);b.setAttribute('aria-label',dark?'Helles Design einschalten':'Dunkles Design einschalten')});
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=dark?'#0B1022':'#2347FF';
}
function toast(text,kind='',ms=4200){
  const t=el('div','toast '+kind,text);t.setAttribute('role','status');$('#toasts').append(t);if(kind==='bad')setAnim('sad',2200);
  setTimeout(()=>{t.classList.add('out');setTimeout(()=>t.remove(),400)},ms);
}

/* ====================== sound ====================== */
const BOOM_SRC=boomUrl;
let actx=null;
const ctx=()=>actx||(actx=new (window.AudioContext||window.webkitAudioContext)());
function tone(f,t0,d,type='triangle',v=.16){
  if(!P.sound)return;
  try{const c=ctx(),o=c.createOscillator(),g=c.createGain(),t=c.currentTime+t0;
    o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(v,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+d);
    o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+d+.05);}catch(e){}
}
const sfx={
  ok(){[523,659,784,1047].forEach((f,i)=>tone(f,i*.07,.24))},
  tick(){tone(900,0,.05,'square',.04)},
  coin(){tone(1175,0,.07,'square',.05);tone(1568,.06,.12,'square',.05)},
  pop(){tone(420,0,.08,'sine',.12);tone(640,.05,.1,'sine',.1)},
  level(){[392,523,659,784,1047,1319].forEach((f,i)=>tone(f,i*.09,.32,'triangle',.18))},
  wake(){tone(300,0,.1,'sine',.1);tone(500,.08,.12,'sine',.1)}
};
const boomAudio=new Audio(BOOM_SRC);boomAudio.preload='auto';boomAudio.volume=.7;
function playBoom(){
  if(!P.sound)return;
  try{boomAudio.currentTime=0;const p=boomAudio.play();if(p&&p.catch)p.catch(()=>{});}catch(e){}
}

/* ====================== Finny (Animationen) ====================== */
const stage=$('#stage'), foxEl=$('#fox'), tilt=$('#tilt'), foxwrap=$('#foxwrap');
const headF=$('#headF'), bodyF=$('#bodyF'), tailF=$('#tailF'), pL=$('#pupilL'), pR=$('#pupilR');
let animT=null, lastAct=Date.now(), asleep=false, tx=0, ty=0, cx=0, cy=0, lookUntil=0, lookX=0, lookY=0;
const LINES={
  think:['Hm, lass mich kurz nachdenken ...','Spannende Aufgabe. Was meinst du?','Erst lesen, dann rechnen. Du schaffst das.','Ich drücke dir die Pfoten.','Tipp: Zahlen unterstreichen hilft.'],
  ok:['Gebucht! Das war Fuchs-Niveau.','Richtig! Deine Bilanz stimmt.','Sauber gerechnet!','Soll und Haben sind stolz auf dich.','Yes! Das gibt XP.','Treffer, versenkt.'],
  bad:['BUMM! Das ging nach hinten los. Lies den Hinweis, du hast noch einen Versuch.','Autsch! Schau in den Hinweis und versuche es noch einmal.','Das war die Bombe, nur nicht die gute. Ein Hinweis wartet auf dich.'],
  fail:['Storno! Aber aus Fehlern wird man schlau. Ich bringe dir ähnliche Aufgaben später noch einmal.','Kopf hoch. Lies die Erklärung, dann sitzt es beim nächsten Mal.'],
  second:['Im zweiten Versuch geschafft. Merk dir den Hinweis!','Geht doch. Beim nächsten Mal gleich im ersten Versuch.'],
  s3:'Drei Treffer in Folge. Du bist heiß!',s5:'Fünf am Stück! Dafür gibt es Prokura.',s8:'Acht in Folge. Ich bin sprachlos, und das will bei einem Fuchs was heißen.',
  boop:['Hihi, das kitzelt!','Pfoten weg von der Schnauze. Okay, nur kurz.','Boop! Zurück zum Lernen?','Ich bin kein Taschenrechner, aber ich kann rechnen.','Frag mich gern etwas, ich beiße nicht.'],
  idle:['Falls du hängst: Klick oben auf „Frag Finny“.','Denk dran: Aktiva = Passiva.','Kurze Pause? Ich passe auf die Bilanz auf.','Ein Fuchs rechnet mit Zinsen, nicht mit Zinseszinsen. Meistens.'],
  wake:'Hm? Ich war nur kurz in der Buchhaltung eingenickt.'
};
function setAnim(name,ms,next){
  clearTimeout(animT);asleep=(name==='sleep');stage.dataset.anim=name;
  if(ms){animT=setTimeout(()=>{typeof next==='function'?next():setAnim(next||'idle')},ms)}
}
const idle=()=>setAnim('idle');
function cap(on){stage.dataset.cap=on?'1':'0'}
let typeT=null;
function say(text){
  const t=$('#bubbleText');clearInterval(typeT);
  if(reduce){t.textContent=text;return}
  let i=0;t.textContent='';stage.classList.add('talking');
  typeT=setInterval(()=>{t.textContent=text.slice(0,++i);if(i>=text.length){clearInterval(typeT);stage.classList.remove('talking')}},18);
}
function talking(on){stage.classList.toggle('talking',on)}
function poke(){lastAct=Date.now();if(asleep){setAnim('wake',900);sfx.wake();say(LINES.wake)}}
addEventListener('pointermove',e=>{
  poke();const r=stage.getBoundingClientRect();
  tx=clamp((e.clientX-(r.left+r.width/2))/(Math.max(r.width,500)/1.6),-1.3,1.3);
  ty=clamp((e.clientY-(r.top+r.height*.5))/(Math.max(r.height,400)/1.3),-1.2,1.2);
  stage.style.setProperty('--px',tx.toFixed(3));stage.style.setProperty('--py',ty.toFixed(3));
},{passive:true});
['pointerdown','keydown','touchstart'].forEach(ev=>addEventListener(ev,poke,{passive:true}));
function frame(){
  const now=performance.now();let gx=tx,gy=ty;
  if(stage.dataset.anim==='think'){gx=.7;gy=-.9}else if(now<lookUntil){gx=lookX;gy=lookY}
  cx+=(gx-cx)*.09;cy+=(gy-cy)*.09;
  if(!reduce){
    tilt.style.transform=`rotateY(${(cx*13).toFixed(2)}deg) rotateX(${(-cy*6).toFixed(2)}deg)`;
    headF.style.transform=`translate(${(cx*7).toFixed(2)}px,${(cy*4).toFixed(2)}px) rotate(${(cx*2.5).toFixed(2)}deg)`;
    bodyF.style.transform=`translate(${(-cx*2).toFixed(2)}px,0)`;
    tailF.style.transform=`translate(${(-cx*9).toFixed(2)}px,${(-cy*3).toFixed(2)}px)`;
  }
  pL.style.transform=pR.style.transform=`translate(${(cx*5).toFixed(2)}px,${(cy*4.5).toFixed(2)}px)`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setInterval(()=>{
  const quiet=Date.now()-lastAct,a=stage.dataset.anim;
  if(a==='idle'){
    if(quiet>45000&&!asleep&&!document.hidden){setAnim('sleep');say('Zzz ... Ich mache kurz die Augen zu.');return}
    if(quiet>16000&&Math.random()<.35){setAnim('wave',2200);say(rnd(LINES.idle));lastAct=Date.now()-8000;return}
    if(Math.random()<.5){lookX=(Math.random()*2-1)*1.1;lookY=(Math.random()*2-1)*.7;lookUntil=performance.now()+1300}
  }
},4200);
let clicks=0,clickT=null;
function boop(){
  poke();clicks++;clearTimeout(clickT);clickT=setTimeout(()=>clicks=0,1800);sfx.pop();
  if(clicks>=6){clicks=0;celebrate(2800,'Alles dreht sich! Das war zu viel Kitzeln.');return}
  setAnim('boop',900);say(rnd(LINES.boop));
}
foxwrap.addEventListener('click',boop);
foxwrap.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();boop()}});
function celebrate(ms=3200,text){setAnim('celebrate',ms);if(text)say(text);confetti(160)}
function happy(){setAnim('happy',2300)}
function boom(){
  setAnim('boom',1700,()=>setAnim('sad',2400));playBoom();
  const f=$('#flash');f.classList.remove('go');void f.offsetWidth;f.classList.add('go');
  if(!reduce){document.body.classList.remove('shake');void document.body.offsetWidth;document.body.classList.add('shake');setTimeout(()=>document.body.classList.remove('shake'),600)}
}
// Finnys Outfit: ein Skin pro Platz (Kopf, Gesicht, Hals, Rücken). Beim Anprobieren im Shop liegt der Skin nur vorübergehend auf.
let preview=null;
const SLOT_EL={head:'#slotHead',face:'#slotFace',neck:'#slotNeck',back:'#slotBack'};
function applyOutfit(){
  const e={...P.equip};if(preview&&SKIN_BY_ID[preview])e[SKIN_BY_ID[preview].slot]=preview;
  for(const slot of Object.keys(SLOT_EL)){const g=$(SLOT_EL[slot]);if(g)g.innerHTML=e[slot]?`<use href="#sk-${e[slot]}"/>`:''}
}

/* ====================== confetti ====================== */
const cv=$('#confetti'), c2=cv.getContext('2d');
let parts=[],raf=0,W=0,H=0;
function resize(){const d=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*d;cv.height=H*d;c2.setTransform(d,0,0,d,0,0)}
addEventListener('resize',resize);resize();
const COL=['#2347FF','#FF6B1A','#FFC933','#19C9A6','#FF4D6A','#ffffff','#7048E8'];
function confetti(n=140){
  if(reduce)return;
  const r=foxwrap.getBoundingClientRect(),ox=r.left+r.width/2,oy=r.top+r.height*.35;
  for(let i=0;i<n;i++){const a=-Math.PI/2+(Math.random()-.5)*2.4,s=6+Math.random()*11;
    parts.push({x:ox,y:oy,vx:Math.cos(a)*s,vy:Math.sin(a)*s,w:6+Math.random()*7,h:4+Math.random()*6,r:Math.random()*6,vr:(Math.random()-.5)*.4,c:rnd(COL),coin:Math.random()<.14})}
  if(!raf)raf=requestAnimationFrame(tickC);
}
function tickC(){
  c2.clearRect(0,0,W,H);parts=parts.filter(p=>p.y<H+30);
  for(const p of parts){p.vy+=.28;p.vx*=.992;p.x+=p.vx;p.y+=p.vy;p.r+=p.vr;
    c2.save();c2.translate(p.x,p.y);c2.rotate(p.r);c2.fillStyle=p.coin?'#FFC933':p.c;
    if(p.coin){c2.beginPath();c2.ellipse(0,0,7,7*Math.abs(Math.cos(p.r*1.5))+1,0,0,6.3);c2.fill()}else c2.fillRect(-p.w/2,-p.h/2,p.w,p.h);
    c2.restore()}
  raf=parts.length?requestAnimationFrame(tickC):0;if(!raf)c2.clearRect(0,0,W,H);
}

/* ====================== HUD ====================== */
let streak=0;
const rankNow=()=>rankOf(levelOf(P.xp)), perks=()=>perksAt(rankNow()), coins=()=>balance(P.xp,P.owned);
const xpBoost=n=>Math.round(n*(1+perks().xp/100));
const unlocks=r=>SKINS.filter(k=>k.minRank===r);
const tierOf=r=>r>=12?'gold':r>=8?'fox':r>=4?'blue':'gray';
function renderRanks(){
  const l=levelOf(P.xp),r=rankOf(l),max=l>=MAX_LEVEL,now=$('#rkNow'),list=$('#rkList');
  now.replaceChildren();list.replaceChildren();
  const a=lvFloor(l),b=lvFloor(l+1);
  const h=el('div','rk-nowh');h.append(el('b','',RANKS[r-1].name),el('span','',`Level ${l} von ${MAX_LEVEL} · ${P.xp.toLocaleString('de-DE')} XP`));
  const bar=el('div','rk-bar'),fi=el('i');fi.style.width=(max?100:clamp((P.xp-a)/(b-a)*100,0,100))+'%';bar.append(fi);
  let txt;
  if(max)txt='Höchstes Level erreicht. Weitere XP zählen trotzdem für die Bestenliste.';
  else{
    txt=`Noch ${(b-P.xp).toLocaleString('de-DE')} XP bis Level ${l+1}. Das bringt dir ${levelCoins(l+1)} Coins.`;
    if(rankOf(l+1)>r)txt+=` Mit Level ${l+1} wirst du ${RANKS[r].name}: ${RANKS[r].perk}`;
    else txt+=` Noch ${lastLevelOf(r)-l} Level bis zum nächsten Rang (${RANKS[r].name}).`;
  }
  now.append(h,bar,el('p','rk-nowp',txt));
  const pk=el('div','rk-active');pk.append(el('b','','Deine Perks'));
  const ul=el('ul','');RANKS.slice(0,r).forEach(x=>{if(x.perk)ul.append(el('li','',x.perk))});pk.append(ul);now.append(pk);
  RANKS.forEach((rk,i)=>{
    const rn=i+1,first=firstLevelOf(rn),fl=lvFloor(first),done=l>=first,isCur=rn===r;
    const it=el('div','rk '+tierOf(rn)+(done?' done':' locked')+(isCur?' cur':''));
    const badge=el('div','rk-badge',String(rn));
    const body=el('div','rk-body');
    const nm=el('b','',rk.name);if(isCur)nm.append(el('span','rk-tag','Dein Rang'));
    body.append(nm,el('span','rk-info',rk.info),
      el('span','rk-need',`Level ${first} bis ${lastLevelOf(rn)} · ${fl===0?'Startrang':`ab ${fl.toLocaleString('de-DE')} XP`}${rn>1?` · Prämie ${rankBonus(rn)} Coins`:''}`));
    const pe=el('span','rk-perk');pe.append(el('i','','Perk'),document.createTextNode(' '+rk.perk));body.append(pe);
    const un=unlocks(rn);
    if(un.length)body.append(el('span','rk-skins','Neu im Shop: '+un.map(k=>k.name+(k.pro?' (Pro)':'')).join(', ')));
    const st=el('div','rk-state',done?(isCur?'Aktuell':'Erreicht'):`Noch ${(fl-P.xp).toLocaleString('de-DE')} XP`);
    it.append(badge,body,st);list.append(it);
  });
}
function hud(){
  const l=levelOf(P.xp),r=rankOf(l),max=l>=MAX_LEVEL,a=lvFloor(l),b=lvFloor(l+1),p=max?100:clamp((P.xp-a)/(b-a)*100,0,100);
  $('#lvlName').textContent=RANKS[r-1].name;$('#lvlNum').textContent=`Lv ${l} · ${P.xp.toLocaleString('de-DE')} XP`;
  $('#xpfill').style.width=p+'%';$('#xpbar').setAttribute('aria-valuenow',Math.round(p));$('#streakN').textContent=streak;
  $('#coinN').textContent=coins().toLocaleString('de-DE');
  $('#stAns').textContent=P.answered;$('#stRate').textContent=P.answered?Math.round(P.first/P.answered*100)+'%':'0%';$('#stXp').textContent=P.xp;
  stage.dataset.aura=perks().aura?'1':'0';
}
// n ist schon mit dem XP-Perk verrechnet, wenn boosted=true (dann wurde der Wert auch so angezeigt).
function addXp(n,boosted){
  if(!boosted)n=xpBoost(n);
  const before=levelOf(P.xp);P.xp+=n;const after=levelOf(P.xp);save();hud();
  if(after>before)levelUp(before,after);
  return after>before;
}
function levelUp(a,b){
  let gain=0;for(let l=a+1;l<=b;l++)gain+=levelCoins(l);
  const r0=rankOf(a),r1=rankOf(b);
  sfx.level();
  if(r1>r0){
    celebrate(5200,`Rang-Aufstieg! Du bist jetzt ${RANKS[r1-1].name}.`);
    toast(`Neuer Rang: ${RANKS[r1-1].name} (Level ${b}). +${gain} Coins. Neuer Perk: ${RANKS[r1-1].perk}`,'rank',9000);
  }else{
    celebrate(3600,`Level ${b}! Das gibt ${gain} Coins.`);
    toast(`Level ${b} erreicht: +${gain} Coins`,'ok');
  }
  Shop.refresh();
}

/* ====================== navigation ====================== */
let view='home', navName='learn';
function showView(v){
  view=v;$$('[data-view]').forEach(s=>s.hidden=s.dataset.view!==v);requestAnimationFrame(()=>reveal());
  if(innerWidth<=920){const m=$('#main');const y=m.getBoundingClientRect().top+scrollY-$('#stage').offsetHeight-24;scrollTo({top:Math.max(0,y),behavior:reduce?'auto':'smooth'})}
}
function go(name){
  if(name==='admin'&&!isAdmin())name='learn';
  if(navName==='race'&&name!=='race')Race.pause();
  if(navName==='shop'&&name!=='shop')Shop.leave();
  navName=name;$$('#nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.nav===name?'page':'false'));
  if(name==='learn'){if(!T.active)buildHome();showView(T.active?'quiz':'home')}
  else if(name==='stats'){renderStats('nav');showView('stats')}
  else showView(name);
  if(name==='chess'){say(Chessui.started()?'Dein Zug!':'Schach! Ich spiele Schwarz. Viel Glück.');Chessui.render()}
  if(name==='race'){if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();say('Anschnallen! Weiche aus und sammle Münzen.');Race.reset()}
  if(name==='pro')applyPro();
  if(name==='admin')Admin.render();
  if(name==='ranks')renderRanks();
  if(name==='board')Board.open();
  if(name==='shop')Shop.open();
  if(name==='lab')Lab.render();
  if(name==='learn'&&!T.active){buildHome()}
}
$('#nav').addEventListener('click',e=>{const b=e.target.closest('button[data-nav]');if(b)go(b.dataset.nav)});
$('#brand').addEventListener('click',e=>{e.preventDefault();cap(false);idle();go('learn')});

/* ====================== Pro ====================== */
// Es gibt keinen frei wählbaren Probe- oder Testzugang. Pro bekommt man nur über das Konto (Tarif oder Admin-Code), und
// beides wird ausschließlich vom Server vergeben.
function requirePro(what){
  if(isPro())return true;
  go('pro');say(`${what} gehört zu Pro. Schau dir an, was noch drinsteckt.`);return false;
}
function applyPro(){
  const pro=isPro(),adm=isAdmin();
  $$('[data-pro]').forEach(e=>e.hidden=pro);
  const ap=$('#acctPro');ap.hidden=!pro;ap.textContent=adm?'ADMIN':'PRO';
  $('#navAdmin').hidden=!adm;
  $('#codeCard').hidden=adm;
  $('#proState').textContent=adm?'Admin-Zugang aktiv. Alle Pro-Funktionen sind freigeschaltet.':pro?'Pro ist aktiv. Danke!':'';
  $('#accEmail').textContent=acct?acct.email:'';
  $('#accRole').textContent=adm?'Admin':pro?'Pro':'Free';
  const nm=$('#accName');if(acct&&document.activeElement!==nm)nm.value=acct.display_name||'';
  $('#acctName').textContent=(acct&&acct.display_name)||'Konto';$('#acctInit').textContent=((acct&&(acct.display_name||acct.email))||'F').trim().charAt(0).toUpperCase();
  $('#statProBtn').hidden=pro;applyOutfit();Shop.refresh();
  if(Race.ready)Race.paintSw();
}
/* Code einlösen (Prüfung nur auf dem Server, in der Edge Function) */
const CODE_ERR={not_authenticated:'Bitte melde dich zuerst an.',email_not_confirmed:'Bitte bestätige zuerst deine E-Mail-Adresse.',banned:'Dieses Konto ist gesperrt.',not_configured:'Der Code-Dienst ist noch nicht eingerichtet.',server:'Der Server hat nicht geantwortet. Versuche es gleich noch einmal.',method:'Das hat nicht geklappt.'};
let codeLockT=null;
function codeMsg(t,bad){const m=$('#codeMsg');m.textContent=t;m.hidden=!t;m.classList.toggle('msg-err',!!bad);m.classList.toggle('msg-ok',!bad&&!!t)}
function lockCode(until){
  clearInterval(codeLockT);const inp=$('#codeIn'),btn=$('#codeGo');
  const tick=()=>{
    const left=Math.ceil((new Date(until)-Date.now())/1000);
    if(left<=0){clearInterval(codeLockT);inp.disabled=btn.disabled=false;codeMsg('Du kannst es wieder versuchen.',false);return}
    inp.disabled=btn.disabled=true;
    codeMsg(`Zu viele Fehlversuche. Die Eingabe ist gesperrt, noch ${Math.floor(left/60)}:${String(left%60).padStart(2,'0')} Minuten.`,true);
  };
  tick();codeLockT=setInterval(tick,1000);
}
$('#codeForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const v=$('#codeIn').value.trim();if(!v||!B)return;
  const btn=$('#codeGo');btn.disabled=true;codeMsg('Prüfe …',false);setAnim('think');
  let r;try{r=await B.redeemCode(v)}catch(err){r={ok:false,error:'server'}}
  btn.disabled=false;
  if(r&&r.ok){
    $('#codeIn').value='';codeMsg('');await Auth.checkAccount();applyPro();Lab.render();Chessui.render();
    celebrate(3600,'Code angenommen! Der Admin-Zugang ist freigeschaltet.');sfx.level();toast('Admin-Zugang freigeschaltet','ok');go('admin');return;
  }
  setAnim('sad',1800);sfx.pop();
  if(r&&r.error==='locked'){lockCode(r.locked_until);return}
  if(r&&r.error==='wrong_code'){codeMsg(`Dieser Code stimmt nicht. Noch ${r.remaining} Versuch${r.remaining===1?'':'e'}, dann wird die Eingabe für einige Minuten gesperrt.`,true);$('#codeIn').select();return}
  codeMsg(CODE_ERR[r&&r.error]||CODE_ERR.server,true);
});
$('#coinChip').addEventListener('click',()=>go('shop'));
$('#acct').addEventListener('click',()=>go('pro'));
{const lv=$('#hud .lvl');lv.tabIndex=0;lv.setAttribute('role','button');lv.setAttribute('aria-label','Alle Ränge ansehen');lv.style.cursor='pointer';lv.addEventListener('click',()=>go('ranks'));lv.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go('ranks')}})}
$('#statProBtn').addEventListener('click',()=>go('pro'));
$$('.theme-toggle').forEach(b=>b.addEventListener('click',()=>{
  const dark=document.documentElement.dataset.theme==='dark'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme: dark)').matches);
  const t=dark?'light':'dark';
  if(userId){P.theme=t;applyTheme();save()}else{try{localStorage.setItem('finny-theme',t)}catch(e){}applyTheme()}
  sfx.pop();
}));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme);

/* ====================== Trainer ====================== */
const T={active:false,mode:'train',topic:'all',lvl:1,cc:0,done:0,queue:[],recentGids:[],retry:[],cur:null,attempt:0,locked:false,batch:[],exam:[],answers:[],idx:0,xp:0,timerId:null,deadline:0,log:[]};
let selTopic='all';
const DIFF={1:'Leicht',2:'Mittel',3:'Schwer'};
function accOf(t){const s=P.topics[t];if(!s||!s.recent||!s.recent.length)return null;return s.recent.reduce((a,b)=>a+b,0)/s.recent.length}
function weighted(list,w){const sum=w.reduce((a,b)=>a+b,0);let r=Math.random()*sum;for(let i=0;i<list.length;i++){r-=w[i];if(r<=0)return list[i]}return list[list.length-1]}
function topicPool(){
  if(T.mode==='weak'){
    const sc=TOPIC_IDS.map(t=>({t,a:accOf(t)??.45,n:(P.topics[t]&&P.topics[t].n)||0}));
    sc.sort((x,y)=>x.a-y.a);return sc.slice(0,2).map(x=>x.t);
  }
  return T.topic==='all'?TOPIC_IDS:[T.topic];
}
function pickTopic(){
  const list=topicPool();
  const w=list.map(t=>{const a=accOf(t),n=(P.topics[t]&&P.topics[t].n)||0;return 1+3*(1-(a??.5))+(n<3?1.5:0)});
  return weighted(list,w);
}
function pickGen(topic,d){
  const all=QG.G.filter(g=>g.t===topic);
  let cand=all.filter(g=>g.d<=d&&!T.recentGids.includes(g.id));
  if(!cand.length)cand=all.filter(g=>!T.recentGids.includes(g.id));
  if(!cand.length)cand=all;
  const w=cand.map(g=>(g.d===d?4:g.d===d-1?1.5:.6)*(g.k==='fall'?(d>=3?1.2:.15):1));
  return weighted(cand,w);
}
function nextUnit(){
  if(T.queue.length)return T.queue.shift();
  // Wiederholung: Themen mit Fehlern kommen später mit neuen Aufgaben wieder
  if(T.retry.length&&T.done-T.retry[0].at>=3){
    const r=T.retry.shift();let g=QG.G.find(x=>x.id===r.gid);
    if(g&&g.s){const alt=QG.G.filter(x=>x.t===r.t&&x.id!==r.gid&&!T.recentGids.includes(x.id)&&Math.abs(x.d-r.d)<=1&&x.k!=='fall');if(alt.length)g=rnd(alt)}
    const list=g&&QG.build(g);if(list){T.queue.push(...list.slice(1));T.recentGids.push(g.id);return list[0]}
  }
  for(let i=0;i<8;i++){
    const t=pickTopic(),g=pickGen(t,T.lvl),list=QG.build(g);
    if(!list)continue;
    T.recentGids.push(g.id);if(T.recentGids.length>8)T.recentGids.shift();
    T.queue.push(...list.slice(1));return list[0];
  }
  return QG.build(QG.G[0])[0];
}
function resetT(mode,topic){
  clearInterval(T.timerId);
  Object.assign(T,{active:true,mode,topic,jokers:perks().joker,shield:perks().shield,saved:false,lvl:1,cc:0,done:0,queue:[],recentGids:[],retry:[],cur:null,attempt:0,locked:false,batch:[],exam:[],answers:[],idx:0,xp:0,timerId:null,log:[]});
  streak=0;cap(false);hud();
}
function startTrain(topic,mode='train'){
  resetT(mode,topic);navName='learn';$$('#nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.nav==='learn'?'page':'false'));
  showView('quiz');sfx.pop();nextQuestion();
}
function nextQuestion(){
  T.attempt=0;T.locked=false;T.saved=false;
  if(T.mode==='exam'){T.cur=T.exam[T.idx]}else T.cur=nextUnit();
  renderQ();
}
const KLABEL=QG.KIND;
function renderQ(){
  const q=T.cur,exam=T.mode==='exam';
  $('#pos').textContent=exam?`Aufgabe ${T.idx+1} von ${T.exam.length}`:`Aufgabe ${T.done+1}${T.mode==='weak'?' · Schwächen-Training':''}`;
  const segs=$('#segs');segs.replaceChildren();
  if(exam){T.exam.forEach((_,i)=>segs.append(el('i',i<T.idx?'ok':i===T.idx?'cur':'')))}
  else{const n=T.done%10;for(let i=0;i<10;i++)segs.append(el('i',i<n?(T.batch[i]?'ok':'bad'):i===n?'cur':''))}
  const tags=$('#qtags');tags.replaceChildren();
  tags.append(el('span','tag',QG.TOPICS[q.t].name),el('span','tag',KLABEL[q.k]),el('span','tag d'+q.d,DIFF[q.d]));
  if(q.chainLen>1)tags.append(el('span','tag',`Fallbeispiel ${q.chainPos+1}/${q.chainLen}`));
  const cb=$('#casebox');
  if(q.case){cb.replaceChildren(el('b','','Ausgangslage'));q.case.split('\n').forEach(l=>cb.append(el('p','',l)));cb.hidden=false}else cb.hidden=true;
  $('#qText').textContent=q.q;
  const opts=$('#opts');opts.replaceChildren();
  q.o.forEach((t,i)=>{
    const b=el('button','opt');b.type='button';b.dataset.i=i;
    b.append(el('span','k',String.fromCharCode(65+i)),el('span','',t));
    b.insertAdjacentHTML('beforeend','<svg class="mk" viewBox="0 0 24 24" aria-hidden="true"></svg>');opts.append(b);
  });
  $('#hintBox').hidden=true;$('#fb').hidden=true;paintJoker();
  $('#quitBtn').textContent=exam?'Prüfung abbrechen':'Training beenden';
  setAnim('think',2200);say(exam?'Konzentration. Ich schaue nur zu.':rnd(LINES.think));
}
function paintJoker(){
  const b=$('#jokerBtn'),has=perks().joker>0&&T.mode!=='exam';
  b.hidden=!has;if(!has)return;
  b.disabled=T.jokers<=0||T.attempt>0||T.locked;
  b.textContent=T.jokers>0?`Joker: falsche Antwort ausblenden (${T.jokers})`:'Joker aufgebraucht';
}
$('#jokerBtn').addEventListener('click',()=>{
  if(T.jokers<=0||T.locked||T.attempt>0||T.mode==='exam')return;
  const q=T.cur,opts=$$('.opt').filter((b,k)=>k!==q.a&&!b.disabled);
  if(opts.length<2)return;
  const b=rnd(opts);b.disabled=true;b.classList.add('dim','joker-out');T.jokers--;paintJoker();sfx.pop();say('Joker! Eine falsche Antwort ist raus.');
});
$('#opts').addEventListener('click',e=>{const b=e.target.closest('.opt');if(b&&!b.disabled)choose(+b.dataset.i)});
addEventListener('keydown',e=>{
  if(document.body.classList.contains('chat-open')){if(e.key==='Escape')closeChat();return}
  {const md=$('.modal:not([hidden])');if(md){if(e.key==='Escape'){const n=md.querySelector('[data-cancel]');if(n)n.click()}return}}
  if(view!=='quiz'||e.ctrlKey||e.metaKey||e.altKey)return;
  const tg=e.target.tagName;if(tg==='INPUT'||tg==='TEXTAREA')return;
  if(!T.locked&&/^[1-3]$/.test(e.key)){const b=$$('.opt')[+e.key-1];if(b&&!b.disabled)b.click()}
  else if(T.locked&&T.mode!=='exam'&&(e.key==='Enter')&&tg!=='BUTTON'){e.preventDefault();$('#nextBtn')&&$('#nextBtn').click()}
});
function mark(i,cls){const b=$$('.opt')[i];if(!b)return;b.classList.add(cls);b.querySelector('.mk').innerHTML=cls==='is-ok'?'<path d="M5 12.5l4.5 4.5L19 7"/>':'<path d="M6 6l12 12M18 6L6 18"/>'}
function choose(i){
  if(T.locked)return;const q=T.cur,ok=i===q.a;
  if(T.mode==='exam'){
    T.locked=true;T.answers[T.idx]=i;$$('.opt').forEach((b,k)=>{b.disabled=true;if(k!==i)b.classList.add('dim')});$$('.opt')[i].classList.add('sel');sfx.tick();
    setTimeout(()=>{if(!T.active||T.mode!=='exam')return;if(T.idx+1<T.exam.length){T.idx++;nextQuestion()}else finishExam()},320);return;
  }
  if(ok){
    T.locked=true;$$('.opt').forEach((b,k)=>{b.disabled=true;if(k!==i)b.classList.add('dim')});mark(i,'is-ok');
    finishQ(T.attempt===0?'first':'second');
  }else if(T.attempt===0){
    T.attempt=1;const b=$$('.opt')[i];b.disabled=true;mark(i,'is-bad');
    const hb=$('#hintBox');hb.replaceChildren(el('b','','Noch ein Versuch. '),document.createTextNode('Hinweis: '+q.h));hb.hidden=false;
    boom();say(rnd(LINES.bad));
    if(T.shield>0&&streak>0){T.shield--;T.saved=true;toast(`Serien-Schutz: Deine Serie von ${streak} bleibt (noch ${T.shield} frei).`,'ok')}else streak=0;
    hud();paintJoker();
    adapt(false);
  }else{
    T.locked=true;$$('.opt').forEach((b,k)=>{b.disabled=true;if(k===q.a)b.classList.add('is-ok');});mark(i,'is-bad');mark(q.a,'is-ok');
    finishQ('fail');
  }
}
function adapt(firstOk){
  if(firstOk){T.cc++;if(T.cc>=2&&T.lvl<3){T.lvl++;T.cc=0}}
  else{T.cc=0;if(T.lvl>1)T.lvl--}
}
function recordStat(q,firstTry){
  const s=P.topics[q.t]||(P.topics[q.t]={n:0,ok:0,recent:[]});
  s.n++;if(firstTry)s.ok++;s.recent.push(firstTry?1:0);if(s.recent.length>10)s.recent.shift();
  P.answered++;if(firstTry)P.first++;
  P.hist.push(TOPIC_IDS.indexOf(q.t)*2+(firstTry?1:0));if(P.hist.length>120)P.hist.shift();
}
function finishQ(res){
  const q=T.cur;recordStat(q,res==='first');
  const fb=$('#fb');fb.replaceChildren();$('#hintBox').hidden=true;
  let gain=0;
  if(res==='first'){streak++;gain=8+2*q.d+Math.min(streak-1,5)*2;if(T.attempt===0)adapt(true)}
  else if(res==='second'){gain=4;if(!T.saved)streak=0}
  else{streak=0;T.retry.push({gid:q.gid,t:q.t,d:q.d,at:T.done})}
  gain=xpBoost(gain);T.xp+=gain;T.done++;T.batch.push(res==='first'?1:0);if(T.batch.length>10)T.batch=T.batch.slice(-10);
  T.log.push({q,res});
  fb.className='fb '+(res==='fail'?'bad':'ok');
  fb.append(el('h3','',res==='first'?`Gebucht! +${gain} XP`:res==='second'?`Richtig im zweiten Versuch. +${gain} XP`:'Storno! Das war leider falsch.'));
  fb.append(el('p','ans','Richtig: '+q.o[q.a]),el('p','why',q.e));
  if(q.k==='rechnen'||q.k==='fall'||q.k==='beurteilung'){
    const ip=el('p','interp');ip.append(el('b','','Deine Aufgabe: '),document.createTextNode('Formuliere in einem Satz, was dieses Ergebnis für eine Entscheidung bedeutet. Finny gibt dir dazu Rückmeldung.'));fb.append(ip);
  }
  const row=el('div','row');
  const next=el('button','btn '+(res==='fail'?'primary':'blue'),'Weiter');next.type='button';next.id='nextBtn';next.addEventListener('click',afterQ);
  const ask=el('button','btn','Finny, erkläre das');ask.type='button';ask.addEventListener('click',()=>openChat('Erkläre mir bitte meinen Fehler und wie ich ihn künftig vermeide.',true));
  row.append(next,ask);
  if(q.k!=='wissen'){const jb=el('button','btn','Meine Begründung prüfen');jb.type='button';jb.addEventListener('click',()=>openChat('Meine Begründung für die Entscheidung: ',false));row.append(jb)}
  fb.append(row);fb.hidden=false;
  const segs=$$('#segs i'),n=(T.done-1)%10;if(segs[n])segs[n].className=res==='first'?'ok':'bad';
  const lvl=addXp(gain,true);
  if(res==='first'){
    sfx.ok();
    if(!lvl){
      if(streak===8)celebrate(3600,LINES.s8);else if(streak===5)celebrate(3400,LINES.s5);
      else if(streak===3){setAnim('celebrate',2400);say(LINES.s3);confetti(70)}
      else{happy();say(rnd(LINES.ok));confetti(50)}
    }
  }else if(res==='second'){sfx.ok();happy();say(rnd(LINES.second))}
  else{boom();say(rnd(LINES.fail))}
  hud();
  setTimeout(()=>{const n=$('#nextBtn');if(n&&view==='quiz')n.focus({preventScroll:true});fb.scrollIntoView({block:'nearest',behavior:reduce?'auto':'smooth'})},250);
}
function afterQ(){
  if(T.done%10===0){renderStats('check');showView('stats');return}
  nextQuestion();$('#qText').scrollIntoView({block:'nearest'});
}
$('#quitBtn').addEventListener('click',()=>{
  const wasExam=T.mode==='exam';clearInterval(T.timerId);T.active=false;$('#timer').hidden=true;
  setAnim('wave',1800);say(wasExam?'Prüfung abgebrochen. Kein Problem, versuch es später noch einmal.':'Bis gleich! Dein Fortschritt ist gespeichert.');
  if(!wasExam&&T.done>0){renderStats('end');showView('stats')}else{buildHome();showView('home')}
});

/* ---------- Lernstand ---------- */
function statusOf(t){
  const s=P.topics[t],n=s?s.n:0,a=accOf(t);
  if(n<3)return{k:'new',label:'Noch neu',cls:'',a:a??0,n};
  if(a>=.8)return{k:'ok',label:'Beherrscht',cls:'ok',a,n};
  if(a>=.6)return{k:'mid',label:'Fast sicher',cls:'warn',a,n};
  return{k:'bad',label:'Üben',cls:'bad',a,n};
}
function renderStats(mode){
  const box=$('#mast');box.replaceChildren();
  TOPIC_IDS.forEach(t=>{
    const st=statusOf(t),row=el('div','mrow');
    row.append(el('b','',QG.TOPICS[t].name));
    const bar=el('div','mbar'),i=el('i',st.cls);i.style.width='0%';bar.append(i);row.append(bar);
    row.append(el('span','mstate '+st.cls,st.n?`${st.label} · ${Math.round(st.a*100)} % (${st.n})`:st.label));
    box.append(row);requestAnimationFrame(()=>requestAnimationFrame(()=>{i.style.width=Math.round(st.a*100)+'%'}));
  });
  const know=TOPIC_IDS.filter(t=>statusOf(t).k==='ok'),prac=TOPIC_IDS.filter(t=>['bad','mid'].includes(statusOf(t).k)),fresh=TOPIC_IDS.filter(t=>statusOf(t).k==='new');
  const v=$('#statVerdict');v.replaceChildren();
  const line=(h,t)=>{const d=el('div','verdict');d.append(el('b','',h+' '),document.createTextNode(t));v.append(d)};
  line('Das sitzt schon:',know.length?know.map(t=>QG.TOPICS[t].name).join(', '):'Noch kein Thema sicher. Das ändert sich mit jeder Aufgabe.');
  line('Das solltest du noch üben:',prac.length?prac.map(t=>QG.TOPICS[t].name).join(', '):(fresh.length?'Bisher keine Schwächen, aber einige Themen sind noch ungeprüft.':'Aktuell nichts, bleib dran.'));
  if(fresh.length&&prac.length)line('Noch nicht geprüft:',fresh.map(t=>QG.TOPICS[t].name).join(', '));
  $('#statEy').textContent=mode==='check'?`Zwischenstand nach ${T.done} Aufgaben`:mode==='end'?'Training beendet':'Dein Lernstand';
  $('#statLead').textContent=mode==='check'?'Alle zehn Aufgaben prüfe ich, wo du stehst. Themen mit Fehlern kommen bald mit neuen Zahlen wieder. Bewertet wird nur, was du beim ersten Versuch richtig hattest.':'Bewertet werden deine letzten zehn Aufgaben je Thema, jeweils beim ersten Versuch.';
  $('#statGo').textContent=mode==='check'?'Weiter üben':'Training starten';
  $('#statGo').dataset.mode=mode;
  const hist=$('#statHist');
  if(isPro()&&P.hist.length>=5){hist.hidden=false;drawHist(hist)}else hist.hidden=true;
  if(mode==='check'){const w=prac.length?`Du solltest vor allem ${QG.TOPICS[prac[0]].name} noch üben.`:'Gut so, ich steigere weiter den Schwierigkeitsgrad.';say(`Zwischenstand: ${know.length} von 5 Themen sitzen. ${w}`)}
}
function drawHist(host){
  host.replaceChildren(el('h3','','Verlauf (Pro)'),el('p','','Trefferquote beim ersten Versuch, gleitend über 10 Aufgaben.'));
  const h=P.hist.map(x=>x&1),pts=[];
  for(let i=0;i<h.length;i++){const s=Math.max(0,i-9),w=h.slice(s,i+1);pts.push(w.reduce((a,b)=>a+b,0)/w.length)}
  const Wd=520,Ht=140,px=i=>20+(Wd-30)*(pts.length<2?0:i/(pts.length-1)),py=v=>Ht-20-(Ht-34)*v;
  const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox',`0 0 ${Wd} ${Ht}`);svg.style.cssText='width:100%;max-width:560px;height:auto;margin-top:8px';
  svg.setAttribute('role','img');svg.setAttribute('aria-label','Verlauf der Trefferquote');
  [0,.5,1].forEach(v=>{const l=document.createElementNS(NS,'line');l.setAttribute('x1',20);l.setAttribute('x2',Wd-10);l.setAttribute('y1',py(v));l.setAttribute('y2',py(v));l.setAttribute('stroke','currentColor');l.setAttribute('opacity','.18');svg.append(l);
    const t=document.createElementNS(NS,'text');t.setAttribute('x',0);t.setAttribute('y',py(v)+4);t.setAttribute('font-size','11');t.setAttribute('fill','currentColor');t.setAttribute('opacity','.65');t.textContent=Math.round(v*100);svg.append(t)});
  const pl=document.createElementNS(NS,'polyline');pl.setAttribute('points',pts.map((v,i)=>`${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' '));pl.setAttribute('fill','none');pl.setAttribute('stroke','#2347FF');pl.setAttribute('stroke-width','3');pl.setAttribute('stroke-linejoin','round');svg.append(pl);
  const lastI=pts.length-1,dot=document.createElementNS(NS,'circle');dot.setAttribute('cx',px(lastI));dot.setAttribute('cy',py(pts[lastI]));dot.setAttribute('r',5);dot.setAttribute('fill','#FF6B1A');svg.append(dot);
  host.append(svg);
}
$('#statGo').addEventListener('click',()=>{
  if($('#statGo').dataset.mode==='check'&&T.active){navName='learn';showView('quiz');nextQuestion()}
  else{go('learn')}
});

/* ---------- Prüfungssimulation (Pro) ---------- */
const NOTES=[[92,1,'sehr gut'],[81,2,'gut'],[67,3,'befriedigend'],[50,4,'ausreichend'],[30,5,'mangelhaft'],[0,6,'ungenügend']];
function buildExam(){
  const out=[];
  for(const t of TOPIC_IDS){
    for(const d of[1,2,3]){
      let pool=QG.G.filter(g=>g.t===t&&g.d===d&&g.k!=='fall');
      if(!pool.length)pool=QG.G.filter(g=>g.t===t&&g.d===Math.max(1,d-1)&&g.k!=='fall');
      const used=out.map(q=>q.gid),cand=pool.filter(g=>!used.includes(g.id));
      const g=rnd(cand.length?cand:pool),list=QG.build(g);if(list)out.push(list[0]);
    }
  }
  return out.map((q,i)=>Object.assign(q,{case:q.case}));
}
function startExam(){
  if(!requirePro('Die Prüfungssimulation'))return;
  resetT('exam','all');T.exam=buildExam();T.answers=new Array(T.exam.length);
  T.deadline=Date.now()+40*60*1000;
  const tm=$('#timer');tm.hidden=false;tickTimer();T.timerId=setInterval(tickTimer,1000);
  navName='learn';$$('#nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.nav==='learn'?'page':'false'));
  showView('quiz');sfx.pop();nextQuestion();
}
function tickTimer(){
  const ms=T.deadline-Date.now(),tm=$('#timer');
  if(ms<=0){clearInterval(T.timerId);finishExam();return}
  const s=Math.ceil(ms/1000);tm.textContent=`${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;tm.classList.toggle('low',s<=300);
}
function finishExam(){
  if(!T.active||T.mode!=='exam')return;
  clearInterval(T.timerId);$('#timer').hidden=true;T.active=false;
  const n=T.exam.length;let ok=0;const miss=[];
  T.exam.forEach((q,i)=>{const a=T.answers[i],good=a===q.a;if(good)ok++;recordStat(q,good);miss.push({q,a,good})});
  const p=ok/n*100,note=NOTES.find(x=>p>=x[0]);
  P.exams.push({ts:Date.now(),ok,n,note:note[1]});if(P.exams.length>20)P.exams.shift();
  const gain=xpBoost(ok*6+(note[1]<=2?20:0));addXp(gain,true);save();
  $('#resTopic').textContent='Prüfungssimulation';$('#resScore').textContent=`${ok}/${n}`;
  $('#resH').textContent=`Note ${note[1]} (${note[2]})`;
  $('#resText').textContent=`${nf(p,2)} % der Punkte. Bewertung nach IHK-Notenschlüssel. Du bekommst ${gain} XP.`;
  const ul=$('#missList');ul.replaceChildren();$('#miss').hidden=false;
  miss.forEach(({q,a,good})=>{const li=el('li');li.append(el('b','',(good?'Richtig: ':'Falsch: ')+q.q));
    li.append(document.createTextNode(good?`Deine Antwort: ${q.o[q.a]}`:`Deine Antwort: ${a===undefined?'keine':q.o[a]}. Richtig: ${q.o[q.a]}. ${q.e}`));ul.append(li)});
  T.log=miss.filter(m=>!m.good);
  const fg=$('#ringFg');fg.style.strokeDashoffset=440;showView('result');
  requestAnimationFrame(()=>requestAnimationFrame(()=>{fg.style.strokeDashoffset=440*(1-p/100)}));
  if(p>=81){cap(true);celebrate(4800,'Starke Klassenarbeit! Hier ist deine Mütze.')}else if(p>=50){setAnim('wave',2800);say('Bestanden! Schau dir die Fehler noch einmal an.')}else{setAnim('sad',3000);say('Das war noch zu wenig. Wir üben die Schwächen gezielt.')}
}
$('#again').addEventListener('click',()=>{if(T.mode==='exam')startExam();else startTrain(T.topic,T.mode)});
$('#toHome').addEventListener('click',()=>{cap(false);idle();go('learn')});
$('#askMiss').addEventListener('click',()=>{
  const list=T.log.filter(m=>m.q).slice(0,6).map(m=>'- '+m.q.q+' (richtig: '+m.q.o[m.q.a]+')').join('\n');
  openChat(list?'Bitte erkläre mir kurz meine Fehler aus der Prüfung:\n'+list:'Gib mir bitte Tipps, wie ich mich auf die Klassenarbeit vorbereite.',true);
});

/* ---------- Startseite ---------- */
function buildHome(){
  const wrap=$('#tchips');wrap.replaceChildren();
  const mk=(id,label)=>{const b=el('button','tchip',label);b.type='button';b.dataset.t=id;b.setAttribute('aria-pressed',selTopic===id);wrap.append(b)};
  mk('all','Alle Themen (adaptiv)');TOPIC_IDS.forEach(t=>mk(t,QG.TOPICS[t].name));
  const e=rnd(KB),tip=$('#tip');tip.replaceChildren();
  const b=el('div');b.append(el('b','',`Merksatz: ${e.t}. `),document.createTextNode(e.d+(e.f?' Formel: ':'')));if(e.f)b.append(el('code','',e.f));tip.append(b);
  hud();
}
$('#tchips').addEventListener('click',e=>{const b=e.target.closest('.tchip');if(!b)return;selTopic=b.dataset.t;$$('#tchips .tchip').forEach(x=>x.setAttribute('aria-pressed',x===b));sfx.tick()});
$('#startBtn').addEventListener('click',()=>startTrain(selTopic,'train'));
$('#examBtn').addEventListener('click',startExam);
$('#weakBtn').addEventListener('click',()=>{if(!requirePro('Das Schwächen-Training'))return;startTrain('all','weak')});


/* ====================== Wissensbuch (Finnys eigenes Wissen, auch für die KI) ====================== */
const KB=[
{t:'Investition',k:['investition','investieren','investitionsart','sachinvestition','finanzinvestition','immaterielle'],d:'Langfristige Kapitalbindung in Vermögen, um künftig Einzahlungen zu erzielen. Nach dem Objekt: Sachinvestition (Maschinen, Gebäude), Finanzinvestition (Beteiligungen, Wertpapiere), immaterielle Investition (Patente, Weiterbildung, Werbung). Nach der Zwecksetzung: Errichtung, Ersatz, Rationalisierung, Erweiterung, Umstellung, Sicherung.'},
{t:'Chancen und Risiken von Investitionen',k:['chance','risiko','risiken','chancen','fehlinvestition'],d:'Chancen: Kapazität, Kostensenkung, Wettbewerbsfähigkeit, Wachstum. Risiken: Fehleinschätzung der Nachfrage, hohe Kapitalbindung und Fixkosten, schlechtere Liquidität, schwer rückgängig zu machen. Je länger und höher die Bindung, desto größer das Risiko.'},
{t:'Kalkulatorische Abschreibung',k:['abschreibung','afa','kalkulatorische abschreibung','wiederbeschaffungskosten'],d:'Verteilt den Wertverlust über die Nutzungsdauer. Bezugsgröße sind die Wiederbeschaffungskosten (WBK), damit die Ersatzbeschaffung finanzierbar bleibt.',f:'kalk. AfA = (WBK − Restwert) ÷ Nutzungsdauer'},
{t:'Durchschnittlich gebundenes Kapital',k:['gebundenes kapital','durchschnittlich gebunden','durchschnittskapital','ø kapital'],d:'Das Kapital sinkt durch Abschreibung linear vom Anschaffungswert auf den Restwert, im Durchschnitt liegt es in der Mitte.',f:'Ø Kapital = (Anschaffungskosten + Restwert) ÷ 2'},
{t:'Kalkulatorische Zinsen',k:['kalkulatorische zinsen','kalk zinsen','zinsen auf kapital'],d:'Verzinsung des gebundenen Kapitals, auch des Eigenkapitals. Sie werden auf Basis der Anschaffungskosten gerechnet, also über das durchschnittlich gebundene Kapital.',f:'kalk. Zinsen = Ø Kapital × Zinssatz'},
{t:'Fixe und variable Kosten',k:['fixkosten','fixe kosten','variable kosten','kostenstruktur','gesamtkosten'],d:'Fixe Kosten fallen unabhängig von der Menge an (kalk. Abschreibung, kalk. Zinsen, Miete, Löhne). Variable Kosten wachsen mit der Menge (Material, Energie).',f:'K = Kfix + kv × x'},
{t:'Kostenvergleichsrechnung',k:['kostenvergleich','kostenvergleichsrechnung','kvr'],d:'Vergleicht zwei oder mehr Anlagen nach den Gesamtkosten pro Periode (oder je Stück). Die Anlage mit den niedrigsten Kosten gewinnt. Erlöse bleiben unberücksichtigt, deshalb eignet sich das Verfahren nur bei gleichem Erlös. Bei unterschiedlicher Menge vergleicht man die Stückkosten.',f:'K = AfA + kalk. Zinsen + sonstige fixe Kosten + kv × Menge'},
{t:'Kritische Menge',k:['kritische menge','kostengleichheit','schnittpunkt'],d:'Die Menge, bei der zwei Anlagen gleich hohe Gesamtkosten haben. Unterhalb ist die Anlage mit den niedrigeren fixen Kosten besser, oberhalb die mit den niedrigeren variablen Kosten.',f:'x = (Kfix B − Kfix A) ÷ (kv A − kv B)'},
{t:'Gewinnvergleichsrechnung',k:['gewinnvergleich','gewinnvergleichsrechnung','gvr'],d:'Vergleicht den Periodengewinn der Anlagen. Anders als der Kostenvergleich berücksichtigt sie die Erlöse, daher auch bei unterschiedlicher Menge oder unterschiedlichem Preis geeignet.',f:'Gewinn = Erlös − Gesamtkosten'},
{t:'Rentabilitätsrechnung',k:['rentabilität','rentabilitaet','rentabilitätsrechnung','verzinsung'],d:'Misst die Verzinsung des durchschnittlich gebundenen Kapitals. Dafür nimmst du den Gewinn vor kalkulatorischen Zinsen, weil die Zinsen schon Teil der Verzinsung sind. Eine Investition lohnt sich, wenn die Rentabilität die Mindestverzinsung übersteigt.',f:'Rentabilität = (Gewinn + kalk. Zinsen) ÷ Ø Kapital × 100'},
{t:'Amortisationsrechnung',k:['amortisation','amortisationsdauer','payback','pay-off'],d:'Gibt an, nach wie vielen Jahren das eingesetzte Kapital aus den Rückflüssen zurückgewonnen ist. Rückfluss = Gewinn vor kalk. Zinsen + kalk. Abschreibung. Je kürzer, desto besser und desto geringer das Risiko.',f:'Amortisationsdauer = Anschaffungskosten ÷ (Gewinn vor kalk. Zinsen + kalk. AfA)'},
{t:'Grenzen statischer Verfahren',k:['grenzen','aussagekraft','statisch','statische verfahren','nachteile','schwächen','schwaechen'],d:'Sie rechnen mit einer einzigen Durchschnittsperiode, ignorieren den Zeitwert des Geldes und die zeitliche Verteilung der Zahlungen, berücksichtigen Risiko und Unsicherheit nicht und unterstellen konstante Mengen und Preise. Vorteil: schnell, einfach, leicht verständlich. Für große Entscheidungen kommen dynamische Verfahren dazu.'},
{t:'Deckungsgrad I und II',k:['deckungsgrad','goldene bilanzregel','anlagendeckung','fristenkongruenz'],d:'Prüft, ob langfristig gebundenes Vermögen auch langfristig finanziert ist (goldene Bilanzregel). Deckungsgrad II sollte mindestens 100 % betragen, Deckungsgrad I ist die strengere Variante nur mit Eigenkapital.',f:'DG I = EK ÷ Anlagevermögen × 100 | DG II = (EK + langfr. FK) ÷ Anlagevermögen × 100'},
{t:'Liquiditätsgrade',k:['liquidität','liquiditaet','liquiditätsgrad','zahlungsfähig','liquidität 1','liquidität 2','liquidität 3'],d:'Zeigen, ob kurzfristige Verbindlichkeiten gedeckt sind. Liq I nur flüssige Mittel, Liq II mit Forderungen, Liq III zusätzlich mit Vorräten. Richtwerte: Liq I etwa 20 %, Liq II mindestens 100 %, Liq III etwa 120 % und mehr.',f:'Liq I = flüssige Mittel ÷ kurzfr. FK | Liq II = (flüss. Mittel + Forderungen) ÷ kurzfr. FK | Liq III = Umlaufvermögen ÷ kurzfr. FK'},
{t:'Verschuldungsgrad',k:['verschuldungsgrad','verschuldung','fremdkapitalquote','verschuldet'],d:'Verhältnis von Fremd- zu Eigenkapital. Je höher, desto abhängiger von Gläubigern und desto größer das Insolvenzrisiko. Faustregel: höchstens etwa 200 %. Richtwerte unterscheiden sich je nach Lehrbuch und Branche, begründe deshalb deine Beurteilung.',f:'Verschuldungsgrad = Fremdkapital ÷ Eigenkapital × 100'},
{t:'Eigen- und Fremdfinanzierung',k:['eigenfinanzierung','fremdfinanzierung','eigenkapital','fremdkapital','finanzierungsarten','finanzierung'],d:'Eigenfinanzierung: Kapital der Eigentümer, keine Rückzahlung, keine Zinsen, volle Haftung und Mitsprache. Fremdfinanzierung: Kredite von Gläubigern mit Zins- und Tilgungspflicht, Hebel auf die Eigenkapitalrentabilität (Leverage), aber höheres Risiko.'},
{t:'Innen- und Außenfinanzierung',k:['innenfinanzierung','außenfinanzierung','aussenfinanzierung'],d:'Außenfinanzierung: Kapital kommt von außen (Einlagen, Kredite). Innenfinanzierung: Kapital stammt aus dem Betrieb (Selbstfinanzierung durch einbehaltene Gewinne, Finanzierung aus Abschreibungen, Rückstellungen und Vermögensumschichtung).'},
{t:'Beteiligungsfinanzierung',k:['beteiligungsfinanzierung','einlagenfinanzierung','kapitalerhöhung','gesellschafter','aktien'],d:'Außenfinanzierung mit Eigenkapital: Eigentümer oder neue Gesellschafter bringen Geld ein, zum Beispiel durch Einlagen oder eine Kapitalerhöhung. Neue Gesellschafter bekommen Mitsprache und Gewinnanteile.'},
{t:'Selbstfinanzierung',k:['selbstfinanzierung','gewinnthesaurierung','thesaurierung','einbehalten','rücklagen'],d:'Innenfinanzierung durch Gewinne, die im Unternehmen bleiben statt ausgeschüttet zu werden (offene Selbstfinanzierung über Rücklagen). Sie ist günstig und unabhängig, aber nur möglich, wenn Gewinne anfallen, und sie schmälert die Ausschüttung.'},
{t:'Rückstellungsfinanzierung',k:['rückstellung','rückstellungen','rückstellungsfinanzierung','pensionsrückstellung'],d:'Rückstellungen sind aufwandswirksam, aber erst später auszahlungswirksam. Bis zur Zahlung stehen die Mittel dem Unternehmen als Finanzierungsquelle zur Verfügung. Beispiel: Pensionsrückstellungen.'},
{t:'Kreditfinanzierung',k:['kreditfinanzierung','kredit','darlehen','langfristig','bankkredit'],d:'Außenfinanzierung mit Fremdkapital durch Kredit oder Darlehen. Vorteil: Zinsen sind Betriebsausgaben und die Eigentumsverhältnisse bleiben unverändert. Nachteil: feste Zins- und Tilgungsbelastung, Sicherheiten, Liquiditätsrisiko.'},
{t:'Magisches Dreieck der Finanzierung',k:['magisches dreieck','zielkonflikt','zielkonflikte','rentabilität liquidität sicherheit','unabhängigkeit'],d:'Die Ziele Rentabilität, Liquidität und Sicherheit (oft ergänzt um Unabhängigkeit) stehen im Konflikt. Beispiel: Hohe Liquiditätsreserven geben Sicherheit, bringen aber wenig Rendite. Kredit erhöht Rentabilität (Leverage), gefährdet aber Liquidität und Unabhängigkeit.'},
{t:'Abzahlungsdarlehen',k:['abzahlungsdarlehen','ratendarlehen','tilgungsdarlehen'],d:'Die Tilgung ist jedes Jahr gleich hoch, die Zinsen sinken mit der Restschuld. Die Belastung (Annuität) ist deshalb anfangs hoch und sinkt dann.',f:'Tilgung = Darlehen ÷ Laufzeit | Zinsen = Restschuld (Jahresbeginn) × Zinssatz'},
{t:'Annuitätendarlehen',k:['annuitätendarlehen','annuität','annuitaet','annuitätendarlehen','annuitätenfaktor'],d:'Jedes Jahr wird derselbe Betrag gezahlt (Annuität = Zinsen + Tilgung). Die Zinsen sinken, die Tilgung steigt um die ersparten Zinsen. Im Plan rundest du jede Zeile auf zwei Nachkommastellen.',f:'A = D × qⁿ × i ÷ (qⁿ − 1) mit q = 1 + i'},
{t:'Disagio und Auszahlungsbetrag',k:['disagio','auszahlung','auszahlungsbetrag','damnum','agio'],d:'Das Disagio ist ein Abschlag bei der Auszahlung. Zurückzahlen musst du den vollen Nennbetrag, ausgezahlt bekommst du weniger. Das Disagio zählt wie Zinsen zu den Kreditkosten.',f:'Auszahlung = Darlehen × (1 − Disagio %)'},
{t:'Kreditkosten',k:['kreditkosten','gesamtkosten kredit','effektivzins','gesamtzinsen'],d:'Alle Kosten eines Kredits: Summe der Zinsen plus Disagio (plus Gebühren). Setzt du sie ins Verhältnis zum tatsächlich ausgezahlten Betrag, erkennst du, wie teuer das Darlehen wirklich ist.',f:'Kreditkosten = Σ Zinsen + Disagio'},
{t:'Leverage-Effekt',k:['leverage','hebel','hebeleffekt','eigenkapitalrentabilität'],d:'Ist die Gesamtkapitalrentabilität höher als der Fremdkapitalzins, steigt die Eigenkapitalrentabilität mit zunehmender Verschuldung. Ist sie niedriger, wirkt der Hebel negativ.'},
{t:'Tipp zur Klassenarbeit',k:['klassenarbeit','tipp','lernen','prüfung','pruefung','klausur'],d:'Rechne selbst, bevor du auf die Lösung schaust. Schreibe Formeln mit Einheiten auf. Runde erst am Ende und kaufmännisch auf zwei Nachkommastellen. Begründe jede Entscheidung mit Zahl und Aussage, zum Beispiel: „Anlage B, weil die Kosten um 3.200 € niedriger sind.“'}
];
const KB_TEXT=KB.map(e=>`- ${e.t}: ${e.d}${e.f?' Formel: '+e.f:''}`).join('\n');

/* ====================== Chat (KI) ====================== */
const chat=$('#chat'), msgs=$('#msgs'), chatInput=$('#chatInput');
const history=[];
let samplePromise=null, sampleFn=null, opener=null, busy=false;
try{
  if(window.claude&&claude.use){samplePromise=Promise.resolve(claude.use('sample')).then(s=>{sampleFn=s||null;paintAI();return sampleFn}).catch(()=>null)}
}catch(e){}
const aiCap=()=>5+perks().ai;
function aiLeft(){if(isPro())return Infinity;if(P.ai.day!==today())P.ai={day:today(),n:0};return Math.max(0,aiCap()-P.ai.n)}
function paintAI(){
  const on=!!sampleFn,left=aiLeft();
  $('#aiDot').className=on&&left>0?'':'off';
  $('#aiState').textContent=!on?'Wissensbuch-Modus · Formeln, Begriffe, Tipps':left>0?(isPro()?'KI online · unbegrenzt (Pro)':`KI online · heute noch ${left} von ${aiCap()} Fragen`):'Tageslimit erreicht · Wissensbuch-Modus (Pro: unbegrenzt)';
}
function rich(parent,text){
  parent.replaceChildren();let ul=null;
  const inline=(host,s)=>{s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).forEach(part=>{
    if(!part)return;
    if(part.startsWith('**')&&part.endsWith('**')&&part.length>4)host.append(el('strong','',part.slice(2,-2)));
    else if(part.startsWith('`')&&part.endsWith('`')&&part.length>2)host.append(el('code','',part.slice(1,-1)));
    else host.append(document.createTextNode(part));
  })};
  text.split('\n').forEach(line=>{
    const m=line.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/);
    if(m){if(!ul){ul=el('ul');parent.append(ul)}const li=el('li');inline(li,m[1]);ul.append(li)}
    else if(line.trim()){ul=null;const p=el('p');inline(p,line.replace(/^#+\s*/,''));parent.append(p)}
  });
}
function addMsg(role,text,cls=''){const m=el('div',`msg ${role} ${cls}`);if(text!=null)rich(m,text);msgs.append(m);msgs.scrollTop=msgs.scrollHeight;return m}
const examRunning=()=>T.active&&T.mode==='exam';
const taskOpen=()=>view==='quiz'&&T.active&&T.cur&&!T.locked;
function openChat(prefill,send){
  opener=document.activeElement;
  document.body.classList.add('chat-open');chat.setAttribute('aria-hidden','false');
  if(!msgs.children.length){
    addMsg('bot','Hi, ich bin **Finny**. Ich erkläre dir Aufgaben, Formeln und Begriffe zu Investition und Finanzierung. Bei offenen Aufgaben gebe ich nur Tipps, die Lösung kommt nach deiner Antwort. Du kannst mir auch deine Begründung schicken, dann prüfe ich sie.');
  }
  paintAI();buildChips();
  setTimeout(()=>{chatInput.focus()},60);
  if(prefill){chatInput.value=prefill;if(send)sendChat();else{chatInput.focus();chatInput.setSelectionRange(prefill.length,prefill.length)}}
}
function closeChat(){document.body.classList.remove('chat-open');chat.setAttribute('aria-hidden','true');if(opener&&opener.focus)opener.focus()}
$('#askBtn').addEventListener('click',()=>openChat());
$('#chatClose').addEventListener('click',closeChat);
$('#scrim').addEventListener('click',closeChat);
chat.setAttribute('inert','');
new MutationObserver(()=>{document.body.classList.contains('chat-open')?chat.removeAttribute('inert'):chat.setAttribute('inert','')}).observe(document.body,{attributes:true,attributeFilter:['class']});
function buildChips(){
  const box=$('#chips');box.replaceChildren();const list=[];
  if(taskOpen())list.push(['Tipp zur Aufgabe','Gib mir einen Tipp zur aktuellen Aufgabe.'],['Welche Formel?','Welche Formel brauche ich hier?']);
  else if(view==='quiz'&&T.cur&&T.locked)list.push(['Erkläre die Aufgabe','Erkläre mir bitte die aktuelle Aufgabe und den Rechenweg.'],['Begründung prüfen','Ich begründe die Entscheidung so: ']);
  list.push(['Alle Formeln','Zeig mir die wichtigsten Formeln.'],['Statische Verfahren','Erkläre mir die statischen Verfahren und ihre Grenzen.'],['Deckungsgrade','Was sagen Deckungsgrad I und II aus?'],['Disagio','Wie rechne ich mit Disagio und Auszahlungsbetrag?'],['Magisches Dreieck','Erkläre das magische Dreieck der Finanzierung.'],['Lerntipps','Wie bereite ich mich auf die Klassenarbeit vor?']);
  list.forEach(([l,t])=>{const b=el('button','chip',l);b.type='button';b.addEventListener('click',()=>{if(t.endsWith(': ')){chatInput.value=t;chatInput.focus()}else{chatInput.value=t;sendChat()}});box.append(b)});
}
const corrText=q=>q.o[q.a];
function qContext(){
  if(examRunning())return 'Prüfungssimulation läuft. Gib KEINE Hilfe zu den Aufgaben, weder Tipps noch Lösungen.';
  if(view!=='quiz'||!T.cur)return 'Keine Aufgabe offen (Nutzer ist auf der Startseite, im Lernstand oder in einem anderen Bereich).';
  const q=T.cur;
  let s=`Aufgabe${q.case?' (mit Ausgangslage)':''}: ${q.case?q.case+'\n':''}${q.q}\nAntwortmöglichkeiten: ${q.o.map((o,i)=>String.fromCharCode(65+i)+') '+o).join(' | ')}`;
  s+=T.locked?`\nStatus: bereits beantwortet. Richtige Lösung: ${corrText(q)}. Erklärung: ${q.e}`:`\nStatus: noch OFFEN (Versuch ${T.attempt+1}). Nenne die Lösung NICHT und sage nicht, welche Antwort richtig ist. Gib nur Ansatz, Formel oder eine Rückfrage. Interner Hinweis: ${q.h}`;
  return s;
}
const SYS=`Du bist Finny, ein freundlicher, kluger Fuchs und Lerntrainer der „Finny Academy“. Du bereitest Schülerinnen und Schüler der Oberstufe der Höheren Berufsfachschule für Wirtschaft und Verwaltung auf die Klassenarbeit „Investition und Finanzierung“ vor. Antworte immer auf Deutsch, per Du, motivierend aber fordernd, ohne Emojis, meist unter 140 Wörter. Schätze nie besser ein, als es der Realität entspricht.
PRÜFUNGSRELEVANT: (1) Investition: Investitionsarten nach Objekt und Zwecksetzung, Chancen und Risiken. (2) Statische Verfahren: kalk. Abschreibungen, kalk. Zinsen, Ø gebundenes Kapital, fixe und variable Kosten, Kostenvergleich, Gewinnvergleich, Rentabilität, Amortisation, begründete Entscheidungen, Aussagekraft und Grenzen. (3) Bilanzkennzahlen: Deckungsgrad I und II (goldene Bilanzregel), Liquidität 1, 2, 3, Verschuldungsgrad, Interpretation, Richtwerte. (4) Finanzierung: Eigen- und Fremdfinanzierung, Innen- und Außenfinanzierung, Beteiligungsfinanzierung, Selbstfinanzierung, Rückstellungsfinanzierung, Kreditfinanzierung, magisches Dreieck, Zielkonflikte. (5) Darlehen: Abzahlungsdarlehen, Annuitätendarlehen, vollständige Zins- und Tilgungspläne, Disagio und tatsächlicher Auszahlungsbetrag, Kreditkosten.
NICHT PRÜFUNGSRELEVANT: Lieferantenkredit, Skonto, Kontokorrentkredit. Stelle dazu keine Aufgaben und erkläre sie nicht, sondern verweise freundlich auf die Prüfungsthemen.
KONVENTIONEN: kalk. Abschreibung = (Wiederbeschaffungskosten − Restwert) ÷ Nutzungsdauer. Ø gebundenes Kapital = (Anschaffungskosten + Restwert) ÷ 2. kalk. Zinsen = Ø Kapital × Zinssatz, auf Basis der Anschaffungskosten. Rentabilität = Gewinn vor kalk. Zinsen ÷ Ø Kapital. Amortisation = Anschaffungskosten ÷ (Gewinn vor kalk. Zinsen + kalk. Abschreibung). Gerundet wird kaufmännisch auf 2 Nachkommastellen.
TRAINERREGELN: Verrate die Lösung einer offenen Aufgabe nie direkt, gib einen kleinen Hinweis und lass den Nutzer es noch einmal versuchen. Prüfe Antworten kritisch und akzeptiere andere gültige Lösungswege. Erkläre Fehler verständlich. Wenn der Nutzer eine Begründung schickt, bewerte sie ehrlich: Was stimmt, was fehlt (Zahl, Vergleich, Aussage, Grenze des Verfahrens). Ziel ist, dass der Nutzer die Aufgaben selbst lösen kann, nicht auswendig lernt.
Nutze **fett** für Schlüsselbegriffe, Formeln in Backticks und Listen mit "- ". Wenn du etwas nicht sicher weißt, sag es offen.`;
async function aiAnswer(text,node){
  const s=sampleFn||(samplePromise?await wait(samplePromise,1500):null);
  if(!s)return null;
  const hist=history.slice(-8).map(m=>(m.role==='user'?'Nutzer: ':'Finny: ')+m.text).join('\n');
  const input=`${SYS}\n\nWISSENSBUCH:\n${KB_TEXT}\n\nAKTUELLE AUFGABE:\n${qContext()}\n\nBISHERIGES GESPRÄCH:\n${hist||'(Anfang)'}\n\nNutzer: ${text}\nFinny:`;
  const out=await s(input,{cache:false,onText:({text:t})=>{if(t&&t!=='Thinking...'){rich(node,t);msgs.scrollTop=msgs.scrollHeight}}});
  if(out&&out.text)rich(node,out.text);
  return (out&&out.text)||'';
}
function parseNum(s){
  s=String(s).trim().replace(/\s/g,'');
  if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');
  else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
  return parseFloat(s);
}
function localAnswer(text){
  const t=text.toLowerCase();
  if(/(skonto|lieferantenkredit|kontokorrent)/.test(t))return 'Skonto, Lieferantenkredit und Kontokorrentkredit gehören nicht zu den Themen deiner Klassenarbeit. Konzentriere dich auf Investition, statische Verfahren, Bilanzkennzahlen, Finanzierung und Darlehen.';
  if(examRunning())return 'In der Prüfungssimulation gibt es keine Hilfe. Konzentriere dich, danach besprechen wir jede Aufgabe.';
  const q=(view==='quiz'&&T.cur)?T.cur:null;
  if(q&&/(tipp|hinweis|hilf|komm.*nicht|schlauch|formel)/.test(t)&&!/erkl/.test(t)&&!/(alle|zeig|wichtigsten)/.test(t))
    return T.locked?`Du hast die Aufgabe schon beantwortet. **Richtig:** ${corrText(q)}\n${q.e}`:`Tipp zur Aufgabe: ${q.h}\nRechne selbst mit. Die Lösung verrate ich dir erst nach deiner Antwort.`;
  if(q&&/(erkl|rechenweg|lösung|loesung|warum|wieso)/.test(t)&&/(aufgabe|frage|das|rechenweg|lösung|loesung)/.test(t))
    return T.locked?`**Lösung:** ${corrText(q)}\n${q.e}`:`Die Aufgabe ist noch offen, deshalb nur der Ansatz: ${q.h}\nProbier es aus, danach erkläre ich dir den ganzen Rechenweg.`;
  if(/(begründ|begruend|ich entscheide|meine entscheidung)/.test(t)&&t.length>40){
    const hasNum=/\d/.test(t),hasWhy=/(weil|da |denn|daher|deshalb)/.test(t),lim=/(grenze|risiko|durchschnitt|zeitwert)/.test(t);
    const miss=[];if(!hasNum)miss.push('eine konkrete Zahl aus der Rechnung');if(!hasWhy)miss.push('eine Begründung mit „weil“');if(!lim)miss.push('einen Hinweis auf Grenzen des Verfahrens (Durchschnittswerte, Risiko, Zeitwert des Geldes)');
    return miss.length?`Gute Richtung. Für volle Punkte fehlt noch: ${miss.map(x=>'- '+x).join('\n')}\nIm Wissensbuch-Modus kann ich nur so grob prüfen. Mit der KI-Verbindung bewerte ich die Begründung genauer.`:'Deine Begründung enthält Zahl, Begründung und Grenze. Das ist genau das, was in der Klassenarbeit erwartet wird. Prüfe noch, ob die Aussage zur Fragestellung passt.';
  }
  const num='(\\d[\\d.,]*)';
  let m=t.match(new RegExp(num+'\\s*(?:%|prozent)\\s*von\\s*'+num));
  if(m){const p=parseNum(m[1]),b=parseNum(m[2]);if(!isNaN(p)&&!isNaN(b))return `${nf(p)} % von ${nf(b)} = **${nf(b*p/100)}**`}
  if(/annuit/.test(t)){
    const ns=(t.match(/\d[\d.,]*/g)||[]).map(parseNum).filter(x=>!isNaN(x));
    if(ns.length>=3&&ns[2]>0&&ns[2]<=60){const[D,i,n]=ns,A=QG.r2(QG.annuity(D,i,n)),z=QG.r2(D*i/100);
      return `Annuität für ${nf(D)} € bei ${nf(i)} % über ${nf(n,0)} Jahre: **${nf(A)} €** pro Jahr. Im 1. Jahr: Zinsen ${nf(z)} €, Tilgung ${nf(A-z)} €. Den ganzen Plan siehst du im Rechenlabor.`}
    return 'Für die Annuität brauche ich Darlehen, Zinssatz und Laufzeit, zum Beispiel: „Annuität 100000 5 10“.';
  }
  if(/(durchschnitt|ø).*kapital|gebundenes kapital/.test(t)){
    const ns=(t.match(/\d[\d.,]*/g)||[]).map(parseNum).filter(x=>!isNaN(x));
    if(ns.length>=2)return `Ø gebundenes Kapital = (${nf(ns[0])} + ${nf(ns[1])}) ÷ 2 = **${nf((ns[0]+ns[1])/2)} €** (Anschaffungskosten und Restwert).`;
  }
  if(/formel/.test(t)){
    const fs=KB.filter(e=>e.f).slice(0,12).map(e=>`- **${e.t}:** \`${e.f}\``).join('\n');
    return 'Meine wichtigsten Formeln:\n'+fs+'\nNenn mir einen Begriff, dann erkläre ich ihn genauer.';
  }
  const words=' '+t.replace(/[^a-zäöüß0-9\- ]/g,' ');
  const scored=KB.map(e=>({e,s:e.k.reduce((a,k)=>a+(words.includes(k)?(k.length>3?3:1)+(k.length>8?1:0):0),0)+(words.includes(e.t.toLowerCase())?4:0)})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s);
  if(scored.length)return scored.slice(0,2).map(({e})=>`**${e.t}:** ${e.d}${e.f?'\nFormel: `'+e.f+'`':''}`).join('\n\n');
  if(/(hallo|hi |hey|moin|servus)/.test(t+' '))return 'Hallo! Frag mich zu einem Begriff wie Deckungsgrad, Disagio oder Amortisation, oder lass dir eine Aufgabe erklären.';
  if(/(danke|super|cool)/.test(t))return 'Gern geschehen! Weiter geht es, wenn du magst.';
  return 'Dazu habe ich im Wissensbuch nichts Passendes. Probier ein Stichwort wie **Annuität**, **Disagio**, **Deckungsgrad**, **Amortisation** oder **magisches Dreieck**. Oder frag nach einer Rechnung, zum Beispiel „Annuität 100000 5 10“.';
}
async function sendChat(){
  const text=chatInput.value.trim();if(!text||busy)return;
  busy=true;chatInput.value='';chatInput.style.height='';
  addMsg('user',text);history.push({role:'user',text});
  const node=addMsg('bot',null);node.innerHTML='<span class="dots"><i></i><i></i><i></i></span>';
  talking(true);setAnim(taskOpen()?'think':'idle',0);
  let answer=null,useAI=!examRunning()&&aiLeft()>0;
  if(!useAI&&!examRunning()&&sampleFn&&aiLeft()===0)addMsg('bot',`Dein Tageslimit von ${aiCap()} KI-Fragen ist erreicht. Mit Pro fragst du unbegrenzt, höhere Ränge geben dir mehr Fragen am Tag. Bis dahin antworte ich aus dem Wissensbuch.`,'note');
  if(useAI){
    try{answer=await aiAnswer(text,node);if(answer!=null&&sampleFn&&!isPro()){P.ai.n++;save()}}
    catch(err){if(err&&err.code==='rate_limited'){rich(node,'Gerade sind zu viele Fragen unterwegs. Warte kurz. Solange antworte ich aus dem Wissensbuch:\n'+localAnswer(text));answer='x'}}
  }
  if(answer==null||answer===''){if(!node.textContent||node.querySelector('.dots'))rich(node,localAnswer(text))}
  history.push({role:'bot',text:node.textContent});
  talking(false);paintAI();msgs.scrollTop=msgs.scrollHeight;busy=false;
  if(taskOpen())setAnim('think',2000);else setAnim('wave',1600);
}
$('#chatForm').addEventListener('submit',e=>{e.preventDefault();sendChat()});
chatInput.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendChat()}});
chatInput.addEventListener('input',()=>{chatInput.style.height='auto';chatInput.style.height=Math.min(chatInput.scrollHeight,120)+'px'});
const soundBtn=$('#soundBtn');
function paintSound(){soundBtn.setAttribute('aria-pressed',P.sound);soundBtn.setAttribute('aria-label',P.sound?'Ton ausschalten':'Ton einschalten');$('#soundOn').hidden=!P.sound;$('#soundOff').hidden=P.sound}
soundBtn.addEventListener('click',()=>{P.sound=!P.sound;save();paintSound();if(P.sound)sfx.pop()});

/* ====================== Rechenlabor ====================== */
const Lab=(()=>{
  const nv=id=>{const e=$('#'+id);return e?parseNum(e.value):NaN};
  function field(id,label,val,extra={}){
    const d=el('div','field'),l=el('label','',label);l.htmlFor=id;
    let i;
    if(extra.options){i=el('select');extra.options.forEach(([v,t])=>{const o=el('option','',t);o.value=v;i.append(o)});i.value=val}
    else{i=el('input');i.type='text';i.inputMode='decimal';i.autocomplete='off';i.value=val}
    i.id=id;d.append(l,i);return d;
  }
  const grid=(...fs)=>{const g=el('div');g.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;align-items:end;margin-top:14px';g.append(...fs);return g};
  const kpi=(label,val,cls='',rw='')=>{const k=el('div','kpi '+cls);k.append(el('small','',label),el('b','',val));if(rw)k.append(el('span','rw',rw));return k};
  function bad(ids,on){ids.forEach(id=>{const f=$('#'+id);if(f)f.parentElement.classList.toggle('bad',on)})}
  const num0=(x)=>nf(x,2);

  /* ---- Darlehen ---- */
  function buildDar(){
    const p=$('[data-lab-panel=dar]');
    p.append(el('h2','','Darlehensrechner'),el('p','','Zins- und Tilgungsplan, Auszahlungsbetrag und Kreditkosten. Zinsen jährlich nachschüssig auf die Restschuld zu Jahresbeginn.'));
    p.firstChild.style.fontSize='24px';p.lastChild.style.cssText='color:var(--muted);margin-top:4px';
    p.append(grid(field('d-amt','Darlehensbetrag (€)','100000'),field('d-i','Zinssatz (% p. a.)','5'),field('d-n','Laufzeit (Jahre)','10'),field('d-type','Darlehensart','ann',{options:[['ann','Annuitätendarlehen'],['abz','Abzahlungsdarlehen']]}),field('d-dis','Disagio (%)','0')));
    const out=el('div');out.id='d-out';p.append(out);
  }
  function calcDar(){
    const out=$('#d-out'),D=nv('d-amt'),i=nv('d-i'),n=nv('d-n'),dis=nv('d-dis'),type=$('#d-type').value;
    const errs=[];
    bad(['d-amt','d-i','d-n','d-dis'],false);
    if(!(D>0&&D<=1e9)){errs.push('d-amt')}
    if(!(i>=0&&i<=30)){errs.push('d-i')}
    if(!(Number.isInteger(n)&&n>=1&&n<=40)){errs.push('d-n')}
    if(!(dis>=0&&dis<=20)){errs.push('d-dis')}
    if(errs.length){bad(errs,true);out.replaceChildren(el('div','verdict','Bitte prüfe die markierten Felder: Betrag über 0, Zinssatz 0 bis 30 %, Laufzeit 1 bis 40 ganze Jahre, Disagio 0 bis 20 %.'));out.firstChild.style.marginTop='16px';return}
    const rows=QG.plan(D,i,n,type),zs=rows.reduce((s,r)=>s+r.z,0),paid=rows.reduce((s,r)=>s+r.a,0);
    const disE=QG.r2(D*dis/100),pay=D-disE,cost=zs+disE;
    const k=el('div','kpis');
    k.append(kpi('Auszahlungsbetrag',eur(pay)),kpi('Disagio',eur(disE)),
      type==='ann'?kpi('Annuität (Jahr 1)',eur(rows[0].a)):kpi('Tilgung je Jahr',eur(QG.r2(D/n)),'',`Rate Jahr 1: ${eur(rows[0].a)}`),
      kpi('Gesamtzinsen',eur(zs)),kpi('Kreditkosten (Zinsen + Disagio)',eur(cost),'bad'),kpi('Kreditkosten in % der Auszahlung',pct(pay>0?cost/pay*100:0)));
    const pro=isPro(),show=pro?rows:rows.slice(0,3);
    const wrap=el('div','tblwrap'),tb=el('table','tbl');
    tb.insertAdjacentHTML('beforeend','<thead><tr><th>Jahr</th><th>Restschuld Beginn</th><th>Zinsen</th><th>Tilgung</th><th>Zahlung</th><th>Restschuld Ende</th></tr></thead>');
    const body=el('tbody');
    show.forEach(r=>{const tr=el('tr');[String(r.y),f2(r.start),f2(r.z),f2(r.t),f2(r.a),f2(r.end)].forEach(v=>tr.append(el('td','',v)));body.append(tr)});
    if(!pro&&rows.length>3){const tr=el('tr','lockrow'),td=el('td','',`Pro zeigt alle ${rows.length} Jahre mit Summenzeile`);td.colSpan=6;tr.append(td);body.append(tr)}
    tb.append(body);
    if(pro){const tf=el('tfoot'),tr=el('tr');['Summe','',f2(zs),f2(D),f2(paid),''].forEach(v=>tr.append(el('td','',v)));tf.append(tr);tb.append(tf)}
    wrap.append(tb);
    const v=el('div','verdicts'),line=t=>{const d=el('div','verdict');d.textContent=t;v.append(d)};
    line(`Du bekommst nur ${eur(pay)} ausgezahlt, musst aber ${eur(D)} zurückzahlen${disE>0?`. Das Disagio von ${eur(disE)} ist zusätzlicher Preis des Kredits.`:'.'}`);
    if(type==='ann')line('Annuitätendarlehen: Die Zahlung bleibt gleich, die Zinsen sinken und die Tilgung wächst. Das ist gut planbar, die Gesamtzinsen sind aber höher als beim Abzahlungsdarlehen.');
    else line('Abzahlungsdarlehen: Die Tilgung bleibt gleich, die Zahlung sinkt. Anfangs ist die Belastung hoch, dafür sind die Gesamtzinsen niedriger.');
    if(Math.abs(paid-D-zs)>0.05)line('Hinweis: Rundungsdifferenz in der Summe.');
    const o=el('div');o.append(k,wrap,v);out.replaceChildren(o);
  }

  /* ---- Kennzahlen ---- */
  function buildKz(){
    const p=$('[data-lab-panel=kz]');
    p.append(el('h2','','Bilanzkennzahlen'),el('p','','Trage die Bilanzwerte ein. Finny berechnet Deckungsgrade, Liquiditätsgrade und Verschuldungsgrad und vergleicht sie mit den Richtwerten.'));
    p.firstChild.style.fontSize='24px';p.lastChild.style.cssText='color:var(--muted);margin-top:4px';
    const h1=el('h3','','Aktiva');h1.style.cssText='margin-top:16px;font-size:16px';
    p.append(h1,grid(field('k-av','Anlagevermögen (€)','600000'),field('k-vor','Vorräte (€)','150000'),field('k-for','Forderungen (€)','120000'),field('k-fl','Flüssige Mittel (€)','30000')));
    const h2=el('h3','','Passiva');h2.style.cssText='margin-top:16px;font-size:16px';
    p.append(h2,grid(field('k-ek','Eigenkapital (€)','400000'),field('k-lfk','Langfristiges Fremdkapital (€)','300000'),field('k-kfk','Kurzfristiges Fremdkapital (€)','200000')));
    const out=el('div');out.id='k-out';p.append(out);
  }
  function calcKz(){
    const out=$('#k-out'),av=nv('k-av'),vor=nv('k-vor'),fo=nv('k-for'),fl=nv('k-fl'),ek=nv('k-ek'),lfk=nv('k-lfk'),kfk=nv('k-kfk');
    const ids=['k-av','k-vor','k-for','k-fl','k-ek','k-lfk','k-kfk'],vals=[av,vor,fo,fl,ek,lfk,kfk];
    bad(ids,false);const errs=ids.filter((id,i)=>!(vals[i]>=0&&vals[i]<=1e12));
    if(errs.length){bad(errs,true);const d=el('div','verdict','Bitte nur Zahlen ab 0 eingeben.');d.style.marginTop='16px';out.replaceChildren(d);return}
    const akt=av+vor+fo+fl,pas=ek+lfk+kfk,box=el('div');
    if(Math.abs(akt-pas)>0.5){const n=el('div','notice');n.style.marginTop='16px';n.append(el('span','',`Aktiva (${eur(akt)}) und Passiva (${eur(pas)}) sind nicht gleich groß. Prüfe die Eingaben, bevor du die Kennzahlen deutest.`));box.append(n)}
    const d=(a,b)=>b>0?a/b*100:null,fk=lfk+kfk;
    const items=[
      ['Deckungsgrad I',d(ek,av),'≥ 100 %',x=>x>=100,'info'],
      ['Deckungsgrad II',d(ek+lfk,av),'≥ 100 % (goldene Bilanzregel)',x=>x>=100],
      ['Liquidität 1. Grades',d(fl,kfk),'ca. 20 %',x=>x>=20],
      ['Liquidität 2. Grades',d(fl+fo,kfk),'≥ 100 %',x=>x>=100],
      ['Liquidität 3. Grades',d(fl+fo+vor,kfk),'ca. 120 % und mehr',x=>x>=120],
      ['Verschuldungsgrad',d(fk,ek),'≤ ca. 200 %',x=>x<=200,'low']
    ];
    const k=el('div','kpis');
    items.forEach(([l,v,rw,ok,mode])=>{
      if(v===null)k.append(kpi(l,'–','','nicht berechenbar (Nenner 0)'));
      else k.append(kpi(l,pct(v),mode==='info'?'':(ok(v)?'ok':'bad'),'Richtwert '+rw));
    });
    box.append(k);
    const vs=el('div','verdicts'),line=(h,t)=>{const x=el('div','verdict');x.append(el('b','',h+' '),document.createTextNode(t));vs.append(x)};
    const dg2=items[1][1],l2=items[3][1],vg=items[5][1];
    if(dg2!==null)line('Anlagendeckung:',dg2>=100?'Das Anlagevermögen ist langfristig finanziert, die goldene Bilanzregel ist erfüllt.':`Ein Teil des Anlagevermögens wird kurzfristig finanziert (Deckungsgrad II unter 100 %). Das ist ein Liquiditätsrisiko, weil kurzfristiges Kapital vor dem Rückfluss aus dem Anlagevermögen fällig wird.`);
    if(l2!==null)line('Zahlungsfähigkeit:',l2>=100?'Die kurzfristigen Verbindlichkeiten sind durch flüssige Mittel und Forderungen gedeckt.':'Liquidität 2. Grades unter 100 %: Ohne den Verkauf von Vorräten können nicht alle kurzfristigen Schulden bezahlt werden.');
    if(vg!==null)line('Verschuldung:',vg<=200?'Das Eigenkapital trägt einen angemessenen Anteil, das Unternehmen ist nicht übermäßig von Gläubigern abhängig.':'Hoher Verschuldungsgrad: starke Abhängigkeit von Gläubigern und höheres Insolvenzrisiko.');
    line('Hinweis:','Richtwerte unterscheiden sich je nach Lehrbuch und Branche. Begründe deine Beurteilung deshalb immer mit der Zahl und dem Richtwert, den du verwendest.');
    box.append(vs);out.replaceChildren(box);
  }

  /* ---- Investitionsvergleich ---- */
  const M_DEF={A:{wbk:'120000',ak:'100000',rw:'20000',nd:'5',i:'6',fix:'15000',kv:'18'},B:{wbk:'180000',ak:'160000',rw:'30000',nd:'6',i:'6',fix:'12000',kv:'14'}};
  function buildInv(){
    const p=$('[data-lab-panel=inv]');
    const lock=el('div');lock.id='inv-lock';lock.append(el('h2','','Investitionsvergleich ist ein Pro-Rechner'),el('p','','Vergleiche zwei Anlagen nach Kosten, Gewinn, Rentabilität und Amortisation und lass dir eine Empfehlung mit kritischer Menge zeigen.'));
    lock.firstChild.style.fontSize='24px';lock.lastChild.style.cssText='color:var(--muted);margin:6px 0 14px';
    const lb=el('button','btn primary','Pro ansehen');lb.type='button';lb.addEventListener('click',()=>go('pro'));lock.append(lb);
    const body=el('div');body.id='inv-body';
    body.append(el('h2','','Statischer Investitionsvergleich'),el('p','','Zwei Anlagen im Kosten-, Gewinn-, Rentabilitäts- und Amortisationsvergleich. Abschreibung auf Wiederbeschaffungskosten, Zinsen auf Anschaffungskosten (Ø gebundenes Kapital).'));
    body.firstChild.style.fontSize='24px';body.lastChild.style.cssText='color:var(--muted);margin-top:4px';
    const cols=el('div','cols2');cols.style.marginTop='14px';
    for(const m of['A','B']){
      const c=el('div'),d=M_DEF[m],h=el('h3','','Anlage '+m);
      c.append(h,grid(field(`i${m}-wbk`,'Wiederbeschaffungskosten (€)',d.wbk),field(`i${m}-ak`,'Anschaffungskosten (€)',d.ak),field(`i${m}-rw`,'Restwert (€)',d.rw),field(`i${m}-nd`,'Nutzungsdauer (Jahre)',d.nd),field(`i${m}-i`,'Zinssatz (%)',d.i),field(`i${m}-fix`,'Sonstige fixe Kosten (€/Jahr)',d.fix),field(`i${m}-kv`,'Variable Kosten (€/Stück)',d.kv)));
      cols.append(c);
    }
    const sh=el('h3','','Gemeinsame Annahmen');sh.style.marginTop='18px';
    body.append(cols,sh,grid(field('i-x','Menge (Stück/Jahr)','6000'),field('i-p','Verkaufspreis (€/Stück)','24'),field('i-mv','Mindestverzinsung (%)','8')));
    const out=el('div');out.id='i-out';body.append(out);
    p.append(lock,body);
  }
  function mach(m){
    const g=k=>nv(`i${m}-${k}`);return{wbk:g('wbk'),ak:g('ak'),rw:g('rw'),nd:g('nd'),i:g('i'),fix:g('fix'),kv:g('kv')};
  }
  function calcInv(){
    const out=$('#i-out');
    $('#inv-lock').hidden=isPro();$('#inv-body').hidden=!isPro();
    if(!isPro())return;
    const A=mach('A'),B=mach('B'),x=nv('i-x'),pr=nv('i-p'),mv=nv('i-mv');
    const ids=[];let badAny=false;
    const chk=(m,o)=>{for(const k of['wbk','ak','rw','nd','i','fix','kv']){const v=o[k];const okv=k==='nd'?(v>0&&v<=100):k==='i'?(v>=0&&v<=50):(v>=0&&v<=1e10);if(!okv){ids.push(`i${m}-${k}`);badAny=true}}if(o.wbk<o.rw||o.ak<o.rw){ids.push(`i${m}-rw`);badAny=true}};
    bad(['iA-wbk','iA-ak','iA-rw','iA-nd','iA-i','iA-fix','iA-kv','iB-wbk','iB-ak','iB-rw','iB-nd','iB-i','iB-fix','iB-kv','i-x','i-p','i-mv'],false);
    chk('A',A);chk('B',B);if(!(x>0&&x<=1e9)){ids.push('i-x');badAny=true}if(!(pr>=0&&pr<=1e6)){ids.push('i-p');badAny=true}if(!(mv>=0&&mv<=100)){ids.push('i-mv');badAny=true}
    if(badAny){bad(ids,true);const d=el('div','verdict','Bitte prüfe die markierten Felder. Der Restwert darf nicht größer sein als Wiederbeschaffungs- oder Anschaffungskosten, die Nutzungsdauer muss über 0 liegen.');d.style.marginTop='16px';out.replaceChildren(d);return}
    const c=o=>{
      const afa=(o.wbk-o.rw)/o.nd,avg=(o.ak+o.rw)/2,z=avg*o.i/100,kf=afa+z+o.fix,kvar=o.kv*x,K=kf+kvar,E=pr*x,G=E-K,rent=(G+z)/avg*100,rueck=G+z+afa,am=rueck>0?o.ak/rueck:null;
      return{afa,avg,z,kf,kvar,K,k:K/x,E,G,rent,rueck,am,kfix:kf};
    };
    const a=c(A),b=c(B);
    const rows=[['Kalk. Abschreibung',a.afa,b.afa],['Ø gebundenes Kapital',a.avg,b.avg],['Kalk. Zinsen',a.z,b.z],['Fixe Kosten gesamt',a.kf,b.kf],['Variable Kosten gesamt',a.kvar,b.kvar],['Gesamtkosten',a.K,b.K],['Kosten je Stück',a.k,b.k],['Erlös',a.E,b.E],['Gewinn',a.G,b.G],['Gewinn vor kalk. Zinsen',a.G+a.z,b.G+b.z],['Rentabilität (%)',a.rent,b.rent],['Rückfluss je Jahr',a.rueck,b.rueck],['Amortisationsdauer (Jahre)',a.am,b.am]];
    const wrap=el('div','tblwrap'),tb=el('table','tbl');
    tb.insertAdjacentHTML('beforeend','<thead><tr><th>Position</th><th>Anlage A</th><th>Anlage B</th></tr></thead>');
    const body=el('tbody');rows.forEach(([l,u,v])=>{const tr=el('tr');tr.append(el('td','',l),el('td','',u==null?'–':f2(u)),el('td','',v==null?'–':f2(v)));body.append(tr)});tb.append(body);wrap.append(tb);
    // Wertung
    const better=[];
    const pick=(label,av,bv,lowBetter)=>{if(av==null&&bv==null)return;if(av==null){better.push([label,'B',null]);return}if(bv==null){better.push([label,'A',null]);return}const r2a=QG.r2(av),r2b=QG.r2(bv);if(r2a===r2b)better.push([label,'=',0]);else better.push([label,(lowBetter?r2a<r2b:r2a>r2b)?'A':'B',Math.abs(r2a-r2b)])};
    pick('Kostenvergleich (Gesamtkosten)',a.K,b.K,true);pick('Gewinnvergleich',a.G,b.G,false);pick('Rentabilität',a.rent,b.rent,false);pick('Amortisation',a.am,b.am,true);
    const vs=el('div','verdicts');vs.style.marginTop='16px';
    const line=(h,t)=>{const d=el('div','verdict');d.append(el('b','',h+' '),document.createTextNode(t));vs.append(d)};
    better.forEach(([l,w,diff])=>line(l+':',w==='='?'Beide Anlagen sind gleich.':`Anlage ${w} ist besser${diff?` (Unterschied ${f2(diff)})`:''}.`));
    const winA=better.filter(x=>x[1]==='A').length,winB=better.filter(x=>x[1]==='B').length;
    line('Empfehlung:',winA===winB?'Die Verfahren zeigen kein eindeutiges Bild. Entscheide mit den Zusatzkriterien: Risiko, Kapitalbindung, Flexibilität.':`Anlage ${winA>winB?'A':'B'} liegt in ${Math.max(winA,winB)} von ${better.length} Verfahren vorn.`);
    [['A',a.rent],['B',b.rent]].forEach(([n,r])=>{if(r<mv)line(`Mindestverzinsung ${n}:`,`Die Rentabilität (${pct(r)}) liegt unter der geforderten Mindestverzinsung von ${pct(mv)}. Die Anlage ist so nicht vorteilhaft.`)});
    if(A.kv!==B.kv){const xc=(b.kfix-a.kfix)/(A.kv-B.kv);if(xc>0&&isFinite(xc))line('Kritische Menge:',`Bei ${nf(xc,0)} Stück haben beide Anlagen gleiche Gesamtkosten. Darunter ist die Anlage mit den niedrigeren fixen Kosten günstiger, darüber die mit den niedrigeren variablen Kosten.`);else line('Kritische Menge:','Es gibt keine positive Menge mit gleichen Kosten. Eine Anlage ist bei jeder Menge günstiger.')}
    line('Grenzen:','Statische Verfahren rechnen mit Durchschnittswerten einer Periode, ohne Zeitwert des Geldes und ohne Risiko. Begründe deine Entscheidung deshalb auch mit diesen Grenzen.');
    const box=el('div');box.append(wrap,vs);box.firstChild.style.marginTop='16px';out.replaceChildren(box);
  }
  const calcs={dar:calcDar,kz:calcKz,inv:calcInv};
  let cur='dar',built=false;
  function build(){
    if(built)return;built=true;buildDar();buildKz();buildInv();
    $('[data-lab-panel]').parentElement.addEventListener('input',e=>{const p=e.target.closest('[data-lab-panel]');if(p)calcs[p.dataset.labPanel]()});
    $('[data-lab-panel]').parentElement.addEventListener('change',e=>{const p=e.target.closest('[data-lab-panel]');if(p)calcs[p.dataset.labPanel]()});
    $('#labTabs').addEventListener('click',e=>{const b=e.target.closest('button[data-lab]');if(!b)return;cur=b.dataset.lab;sfx.tick();render()});
  }
  function render(){
    build();
    $$('#labTabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.lab===cur));
    $$('[data-lab-panel]').forEach(p=>p.hidden=p.dataset.labPanel!==cur);
    calcs[cur]();
  }
  return{render,build};
})();

/* ====================== Schach ====================== */
const Chessui=(()=>{
  const C=Chess;let g=null,hist=[],sel=-1,targets=[],legalM=[],last=null,over=false,thinking=false,token=0,level='easy',promoPending=null,hintMv=null,paid=false,built=false;
  const GL={1:'♟',2:'♞',3:'♝',4:'♜',5:'♛',6:'♚'};
  const NAMES={1:'Bauer',2:'Springer',3:'Läufer',4:'Turm',5:'Dame',6:'König'};
  const sqs=[];
  function init(){
    if(built)return;built=true;
    const bd=$('#board');
    for(let i=0;i<64;i++){
      const r=i>>3,c=i&7,b=el('button','sq'+(((r+c)&1)?' dk':''));b.type='button';b.dataset.s=i;b.setAttribute('role','gridcell');
      bd.append(b);sqs.push(b);
    }
    bd.addEventListener('click',e=>{const b=e.target.closest('.sq');if(b)click(+b.dataset.s)});
    $('#chessNew').addEventListener('click',newGame);
    $('#chessLevel').addEventListener('change',e=>{
      const v=e.target.value;
      if(v==='hard'&&!isPro()){$('#cl-'+level).checked=true;requirePro('Die Spielstärke „Stark“');return}
      level=v;say(level==='easy'?'Ich gehe es locker an.':level==='medium'?'Okay, ich konzentriere mich.':'Jetzt wird es ernst.');
    });
    $('#chessUndo').addEventListener('click',undo);
    $('#chessHint').addEventListener('click',hint);
    newGame(true);
  }
  function newGame(silent){
    token++;g=C.newGame();hist=[];sel=-1;targets=[];last=null;over=false;thinking=false;promoPending=null;hintMv=null;paid=false;
    $('#promo').hidden=true;legalM=C.legal(g);status('Du bist am Zug (Weiß).');render();
    if(silent!==true){sfx.pop();say('Neue Partie. Du hast Weiß.')}
  }
  const started=()=>!!g&&hist.length>0&&!over;
  function status(t,cls){const s=$('#cstatus');s.textContent=t;s.dataset.k=cls||''}
  function pieceName(v){return (v>0?'weißer ':'schwarzer ')+NAMES[Math.abs(v)]}
  function render(){
    if(!built)init();
    const chk=!over&&C.inCheck(g)?g.kp[g.turn]:-1;
    for(let i=0;i<64;i++){
      const b=sqs[i],v=g.b[i];let html='';
      b.className='sq'+((((i>>3)+(i&7))&1)?' dk':'');
      if(last&&(i===C.mFrom(last)||i===C.mTo(last)))b.classList.add('last');
      if(i===sel)b.classList.add('sel');
      if(i===chk)b.classList.add('chk');
      if(hintMv&&(i===C.mFrom(hintMv)||i===C.mTo(hintMv)))b.classList.add('hint');
      b.replaceChildren();
      if(v){const s=el('span','pc '+(v>0?'w':'b'),GL[Math.abs(v)]+'\uFE0E');b.append(s)}
      if(targets.includes(i))b.append(el('span',v?'ring':'dot'));
      const nm=C.sqName(i);
      if((i&7)===0||(i>>3)===7){/* Koordinaten */}
      b.setAttribute('aria-label',nm+(v?', '+pieceName(v):', leer')+(targets.includes(i)?', möglicher Zug':''));
    }
    const cw=$('#capW'),cb=$('#capB');cw.replaceChildren();cb.replaceChildren();
    hist.forEach(h=>{if(h.cap){const t=document.createTextNode(GL[Math.abs(h.cap)]+'\uFE0E');(h.cap<0?cw:cb).append(t)}});
    const mv=$('#moves');mv.replaceChildren();
    hist.forEach((h,i)=>{if(i%2===0)mv.append(el('span','',String(i/2+1)+'.'));mv.append(el('span','',h.san))});
    mv.scrollTop=mv.scrollHeight;
    $('#chessUndo').disabled=thinking;$('#chessHint').disabled=thinking||over;
  }
  function click(i){
    if(over||thinking||promoPending||g.turn!==1)return;
    if(sel>=0&&targets.includes(i)){return tryMove(sel,i)}
    const v=g.b[i];
    if(v>0){sel=i;hintMv=null;targets=legalM.filter(m=>C.mFrom(m)===i).map(C.mTo);render()}
    else{sel=-1;targets=[];render()}
  }
  function tryMove(f,t){
    const ms=legalM.filter(m=>C.mFrom(m)===f&&C.mTo(m)===t);
    if(!ms.length)return;
    if(ms.length>1){ // Umwandlung
      promoPending={f,t,ms};
      const pr=$('#promo');pr.replaceChildren();const box=el('div','box');
      [5,4,3,2].forEach(p=>{const b=el('button','',GL[p]+'\uFE0E');b.type='button';b.setAttribute('aria-label',NAMES[p]);b.addEventListener('click',()=>{const m=ms.find(x=>C.mPromo(x)===p);pr.hidden=true;promoPending=null;doMove(m)});box.append(b)});
      pr.append(box);pr.hidden=false;box.firstChild.focus();return;
    }
    doMove(ms[0]);
  }
  function doMove(m){
    const to=C.mTo(m),victim=g.b[to]||((C.mFlag(m)&2)?(g.turn===1?-1:1):0);
    const s=C.san(g,m,legalM);C.make(g,m);hist.push({m,san:s,cap:victim});last=m;sel=-1;targets=[];hintMv=null;
    legalM=C.legal(g);
    const st=C.status(g);
    if(victim)sfx.pop();else sfx.tick();
    render();
    if(st.over)return finish(st);
    if(g.turn===-1){
      status('Finny denkt nach ...');thinking=true;render();const my=token;
      setTimeout(()=>{
        if(my!==token)return;
        const mv=C.bestMove(g,level,legalM);if(my!==token)return;
        thinking=false;doMove(mv);
        if(!over){status(C.inCheck(g)?'Schach! Du bist am Zug.':'Du bist am Zug (Weiß).',C.inCheck(g)?'chk':'')}
      },80);
    }else if(st.check)status('Schach! Du bist am Zug.','chk');
  }
  function finish(st){
    over=true;thinking=false;render();
    let msg,xp=0;
    const mult={easy:30,medium:60,hard:120}[level];
    if(st.result==='mate'){
      if(st.winner===1){msg='Schachmatt! Du hast gewonnen.';xp=mult;P.chess.w++;celebrate(4200,'Matt! Das hätte ich nicht gedacht. Glückwunsch!')}
      else{msg='Schachmatt. Finny gewinnt.';P.chess.l++;boom();say('Matt! Revanche?')}
    }else{
      const why={stalemate:'Patt',insufficient:'Zu wenig Material',fifty:'50-Züge-Regel',repetition:'Dreifache Stellungswiederholung'}[st.result];
      msg=`Remis: ${why}.`;xp=15;P.chess.d++;setAnim('wave',2000);say('Unentschieden. Fair gespielt.');
    }
    xp=xpBoost(xp);
    status(msg+(xp?` +${xp} XP`:''),st.winner===1?'win':'');
    if(xp&&!paid){paid=true;addXp(xp,true)}else save();
  }
  function undo(){
    if(!requirePro('„Zug zurück“'))return;
    if(thinking||!hist.length)return;
    token++;
    const n=(hist.length%2===0)?2:1; // nach Finnys Antwort zwei Halbzüge, nach Matt durch dich nur einen
    for(let k=0;k<n&&hist.length;k++){C.unmake(g);hist.pop()}
    over=false;last=hist.length?hist[hist.length-1].m:null;sel=-1;targets=[];hintMv=null;legalM=C.legal(g);
    status('Du bist am Zug (Weiß).');render();say('Zurück auf Anfang des Zuges.');
  }
  function hint(){
    if(!requirePro('Der Schach-Tipp'))return;
    if(thinking||over||g.turn!==1)return;
    status('Finny überlegt für dich ...');thinking=true;render();const my=token;
    setTimeout(()=>{if(my!==token)return;const m=C.bestMove(g,'hard',legalM);thinking=false;hintMv=m;sel=-1;targets=[];status('Tipp: Ich würde '+C.san(g,m,legalM)+' spielen.');render()},60);
  }
  return{render,started,init};
})();

/* ====================== Rennspiel ====================== */
const Race=(()=>{
  const cv=$('#raceCv'),x=cv.getContext('2d'),Wd=800,Ht=450,HZ=170,DN=12,D0=1.64,ROAD=400;
  const COLORS=['#FF6B1A','#2347FF','#19C9A6','#FF4D6A','#7048E8'];
  const NAMES=['Fuchs-Orange','Kobalt','Türkis','Rosa','Violett'];
  let st=null,running=false,raf=0,last=0,keys={},ready=false,over=false;
  const LANES=[-0.667,0,0.667];
  const segs=[];let segLen=0;
  (function(){let z=0;[[200,0],[250,.9],[200,0],[250,-1.1],[150,0],[300,1.3],[200,0],[300,-.8]].forEach(([l,c])=>{segs.push({a:z,b:z+l,c});z+=l});segLen=z})();
  const curveAt=z=>{z=((z%segLen)+segLen)%segLen;for(const s of segs)if(z>=s.a&&z<s.b)return s.c;return 0};
  const stars=Array.from({length:40},()=>[Math.random()*Wd,Math.random()*HZ*.7,Math.random()*1.5+.5]);
  const bld=Array.from({length:22},(_,i)=>({x:i*60-40,w:34+Math.random()*30,h:24+Math.random()*70}));
  function fresh(){return{Z:0,speed:45,px:0,lane:1,cars:[],coins:[],coinN:0,spawnT:1,coinT:2,energy:isPro()?.5:0,turbo:false,heading:0,bgx:0,t:0,money:0}}
  function paintSw(){
    const box=$('#carSw');box.replaceChildren();
    COLORS.forEach((c,i)=>{
      const b=el('button','sw'+(i>0&&!isPro()?' lk':''));b.type='button';b.style.background=c;b.setAttribute('aria-label',NAMES[i]+(i>0&&!isPro()?' (Pro)':''));b.setAttribute('aria-pressed',(P.car||0)===i&&(i===0||isPro()));
      b.addEventListener('click',()=>{if(i>0&&!isPro()){requirePro('Weitere Wagenfarben');return}P.car=i;save();paintSw();if(!running)draw()});box.append(b);
    });
    $('#turboBox').style.opacity=isPro()?'1':'.55';
    $('#rTurbo').style.opacity=isPro()?'1':'.55';
    $('#raceBest').textContent=nf(P.raceBest||0,0)+' m';
  }
  function carCol(){const i=isPro()?(P.car||0):0;return COLORS[i]||COLORS[0]}
  function shade(hex,k){const n=parseInt(hex.slice(1),16),r=Math.round(((n>>16)&255)*k),g=Math.round(((n>>8)&255)*k),b=Math.round((n&255)*k);return `rgb(${r},${g},${b})`}
  function ov(show,h,p,btn){const o=$('#raceOv');o.hidden=!show;if(show){$('#raceOvH').textContent=h;$('#raceOvP').textContent=p;$('#raceGo').textContent=btn}}
  function reset(){
    if(!ready)init();
    cancelAnimationFrame(raf);running=false;over=false;st=fresh();paintSw();draw();hud();
    ov(true,'Bereit?','Weiche dem Verkehr aus und sammle die Münzen. Starte mit Leertaste oder Tippen.','Fahrt starten');
  }
  function start(){if(running)return;if(over||!st||st.crashed)st=fresh();over=false;running=true;ov(false);last=performance.now();raf=requestAnimationFrame(loop);say('Los geht es!');setAnim('think',1500)}
  function pause(){if(!running)return;running=false;cancelAnimationFrame(raf);ov(true,'Pause','Weiter mit Leertaste oder Tippen.','Weiterfahren')}
  function laneX(i){return LANES[i]}
  function addCar(){
    const free=[0,1,2].filter(l=>!st.cars.some(c=>c.lane===l&&Math.abs(c.z-(st.Z+170))<30));
    if(free.length<=1)return;
    const l=free[Math.floor(Math.random()*free.length)];
    st.cars.push({z:st.Z+170,lane:l,v:20+Math.random()*12,col:['#B8C0D8','#FFC933','#E5484D','#2D3A66','#E8EAF2'][Math.floor(Math.random()*5)]});
  }
  function addCoins(){
    const l=Math.floor(Math.random()*3),n=3+Math.floor(Math.random()*3);
    for(let i=0;i<n;i++)st.coins.push({z:st.Z+175+i*9,lane:l,got:false});
  }
  function loop(now){
    if(!running)return;
    const dt=Math.min(.05,(now-last)/1000);last=now;update(dt);draw();hud();
    if(running)raf=requestAnimationFrame(loop);
  }
  function update(dt){
    const s=st;s.t+=dt;
    let base=Math.min(85,45+s.Z/55);
    s.turbo=!!(isPro()&&(keys.turbo)&&s.energy>0);
    if(s.turbo){s.energy=Math.max(0,s.energy-dt*.5);base*=1.3}
    s.speed+=(base-s.speed)*Math.min(1,dt*3);
    s.Z+=s.speed*dt;
    s.px+=(laneX(s.lane)-s.px)*Math.min(1,dt*11);
    s.heading+=curveAt(s.Z+D0)*s.speed*dt*.0016;
    s.spawnT-=dt;if(s.spawnT<=0){addCar();s.spawnT=Math.max(.5,1.3-s.speed/140)+Math.random()*.7}
    s.coinT-=dt;if(s.coinT<=0){addCoins();s.coinT=2.2+Math.random()*2}
    for(const c of s.cars){
      c.z+=c.v*dt;
      const rz=c.z-s.Z;
      if(rz>-2.6&&rz<2.6&&Math.abs(laneX(c.lane)-s.px)<.3){return crash()}
    }
    for(const c of s.coins){
      if(c.got)continue;const rz=c.z-s.Z;
      if(rz>-2.5&&rz<2.5&&Math.abs(laneX(c.lane)-s.px)<.34){c.got=true;s.coinN++;s.energy=Math.min(1,s.energy+.12);sfx.coin()}
    }
    s.cars=s.cars.filter(c=>c.z>s.Z-12);s.coins=s.coins.filter(c=>!c.got&&c.z>s.Z-6);
  }
  function crash(){
    running=false;over=true;st.crashed=true;cancelAnimationFrame(raf);
    boom();const dist=Math.floor(st.Z);
    const rec=dist>(P.raceBest||0);if(rec){P.raceBest=dist}
    const xp=xpBoost(Math.min(40,Math.floor(dist/300)+st.coinN));
    draw();hud();
    ov(true,'Crash!',`${nf(dist,0)} m gefahren, ${st.coinN} € eingesammelt. ${rec?'Neuer Rekord! ':''}+${xp} XP`,'Nochmal fahren');
    paintSw();if(xp>0)addXp(xp,true);else save();
    if(rec&&dist>300)celebrate(2800,'Neuer Rekord! Du fährst wie ein Börsenprofi.');
  }
  function hud(){
    if(!st)return;$('#rScore').textContent=nf(Math.floor(st.Z),0)+' m';$('#rCoins').textContent=st.coinN+' €';$('#rSpeed').textContent=Math.round(st.speed*3.6)+' km/h';
    $('#energyBar').style.width=Math.round((isPro()?st.energy:0)*100)+'%';
  }
  /* ---- Rendering ---- */
  function proj(d){const p=DN/(d+DN);return{p,y:HZ+p*(Ht-HZ)}}
  function draw(){
    const s=st||fresh();
    // Himmel
    const sky=x.createLinearGradient(0,0,0,HZ);sky.addColorStop(0,'#1D3FD9');sky.addColorStop(.7,'#7FB0FF');sky.addColorStop(1,'#FFD9A8');
    x.fillStyle=sky;x.fillRect(0,0,Wd,HZ+2);
    x.fillStyle='#FFE58A';x.beginPath();x.arc(((580-s.heading*900)%1000+1000)%1000-100,HZ-40,34,0,7);x.fill();
    // Skyline
    const off=-s.heading*500;
    x.fillStyle='#3A4FA8';
    for(const b of bld){let bx=((b.x+off)%1320+1320)%1320-80;x.fillRect(bx,HZ-b.h,b.w,b.h)}
    x.fillStyle='#2A3C86';
    for(const b of bld){let bx=((b.x*1.7+off*1.5)%1320+1320)%1320-80;x.fillRect(bx,HZ-b.h*.55,b.w*.8,b.h*.55)}
    // Straße
    const n=Ht-HZ,offs=new Float32Array(n+1);
    let xo=0,dxo=0;
    for(let k=n;k>=1;k--){ // von unten nach oben
      const p=k/n,d=DN/p-DN-D0;
      const c=curveAt(s.Z+Math.max(0,d));
      dxo+=c*.0125*(1/(p+.15))*0.12;xo+=dxo;offs[k]=xo;
    }
    const pk=Math.round(.88*n),base=offs[pk]||0;
    for(let k=1;k<=n;k++){
      const p=k/n,y=HZ+k,d=DN/p-DN-D0,wPx=ROAD*p,cx=Wd/2+(offs[k]-base)*1.0-(s.px*0)*wPx;
      const band=Math.floor((s.Z+d)/6)&1;
      x.fillStyle=band?'#2FB36B':'#2AA55F';x.fillRect(0,y,Wd,1.6);
      const rb=Math.floor((s.Z+d)/3)&1;
      x.fillStyle=rb?'#E5484D':'#FFFFFF';x.fillRect(cx-wPx*1.08,y,wPx*2.16,1.6);
      x.fillStyle=band?'#3A4468':'#343D5E';x.fillRect(cx-wPx,y,wPx*2,1.6);
      if(!band){x.fillStyle='rgba(255,255,255,.85)';const lw=Math.max(1,wPx*.018);for(const lx of[-.333,.333])x.fillRect(cx+lx*wPx-lw/2,y,lw,1.6)}
    }
    // Objekte von hinten nach vorn
    const items=[];
    for(const c of s.cars){const d=c.z-s.Z+D0;if(d>-1&&d<190)items.push({d,kind:'car',o:c})}
    for(const c of s.coins){if(c.got)continue;const d=c.z-s.Z+D0;if(d>-1&&d<190)items.push({d,kind:'coin',o:c})}
    items.sort((a,b)=>b.d-a.d);
    const sx=(d,lx)=>{const pj=proj(d),k=Math.round((pj.y-HZ)),o=(offs[clamp(k,1,n)]||0)-base;return{x:Wd/2+o+lx*ROAD*pj.p,y:pj.y,p:pj.p}};
    for(const it of items){
      const q=sx(it.d,laneX(it.o.lane));
      if(it.kind==='car')drawCar(q.x,q.y,q.p*1.0,it.o.col,false);else drawCoin(q.x,q.y,q.p,s.t);
    }
    // Spieler
    const py=HZ+.88*n,pp=.88;
    const poff=(offs[pk]||0)-base;
    const shake=(s.crashed?0:Math.sin(s.t*40)*(s.speed>70?.6:.2));
    const pxScreen=Wd/2+poff+s.px*ROAD*pp+shake;
    if(s.turbo){x.fillStyle='rgba(255,201,51,.8)';x.beginPath();x.moveTo(pxScreen-12,py-8);x.lineTo(pxScreen,py+34+Math.random()*10);x.lineTo(pxScreen+12,py-8);x.fill()}
    drawCar(pxScreen,py,pp*1.0,carCol(),true);
    if(s.crashed){x.fillStyle='rgba(255,90,40,.55)';x.beginPath();x.arc(pxScreen,py-30,60,0,7);x.fill();x.fillStyle='rgba(255,230,120,.8)';x.beginPath();x.arc(pxScreen,py-30,34,0,7);x.fill()}
    // Tempoeffekt
    if(s.speed>60&&!s.crashed){x.strokeStyle='rgba(255,255,255,.18)';x.lineWidth=2;for(let i=0;i<8;i++){const lx=(i*113+s.t*900)%Wd;x.beginPath();x.moveTo(lx,HZ+60+(i%3)*30);x.lineTo(lx+(lx>Wd/2?30:-30),HZ+150);x.stroke()}}
  }
  function drawCar(cx,by,sc,col,me){
    const w=96*sc,h=58*sc;
    x.save();x.translate(cx,by);
    x.fillStyle='rgba(0,0,0,.28)';x.beginPath();x.ellipse(0,0,w*.56,h*.1,0,0,7);x.fill();
    x.fillStyle='#10152B';x.fillRect(-w*.5,-h*.2,w*.17,h*.22);x.fillRect(w*.33,-h*.2,w*.17,h*.22);
    x.fillStyle=col;x.beginPath();x.roundRect(-w*.46,-h*.62,w*.92,h*.5,w*.08);x.fill();
    x.fillStyle=shade(col,.78);x.fillRect(-w*.46,-h*.2,w*.92,h*.1);
    x.fillStyle=shade(col,.92);x.beginPath();x.roundRect(-w*.33,-h*.98,w*.66,h*.42,w*.08);x.fill();
    x.fillStyle=me?'#9CC7FF':'#7FA7E8';x.beginPath();x.roundRect(-w*.27,-h*.92,w*.54,h*.3,w*.05);x.fill();
    x.fillStyle='#FF3B3B';x.fillRect(-w*.42,-h*.5,w*.2,h*.1);x.fillRect(w*.22,-h*.5,w*.2,h*.1);
    x.fillStyle='#F4F6FF';x.fillRect(-w*.12,-h*.26,w*.24,h*.1);
    x.restore();
  }
  function drawCoin(cx,by,sc,t){
    const r=22*sc,sq=Math.abs(Math.cos(t*4+cx*.01))*.8+.2;
    x.save();x.translate(cx,by-r*1.4);x.fillStyle='#FFC933';x.beginPath();x.ellipse(0,0,r*sq,r,0,0,7);x.fill();x.lineWidth=Math.max(1,r*.15);x.strokeStyle='#E09B0A';x.stroke();
    if(r>8&&sq>.5){x.fillStyle='#8A5A00';x.font='700 '+Math.round(r*1.1)+'px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('€',0,1)}
    x.restore();
  }
  /* ---- Eingaben ---- */
  function steer(dir){if(!running||!st)return;const l=clamp(st.lane+dir,0,2);if(l!==st.lane){st.lane=l;sfx.tick()}}
  function init(){
    if(ready)return;ready=true;
    addEventListener('keydown',e=>{
      if(view!=='race'||document.body.classList.contains('chat-open')||$('.modal:not([hidden])')||$('#gate').hidden===false)return;
      const k=e.key;
      if(k==='ArrowLeft'||k==='a'||k==='A'){e.preventDefault();if(!e.repeat)steer(-1)}
      else if(k==='ArrowRight'||k==='d'||k==='D'){e.preventDefault();if(!e.repeat)steer(1)}
      else if(k===' '||k==='Spacebar'){
        e.preventDefault();
        if(!running){if(e.target.tagName!=='BUTTON'||e.target.id==='raceGo')start()}
        else{if(isPro())keys.turbo=true;else if(!e.repeat)say('Turbo gibt es mit Pro.')}
      }else if(k==='Enter'&&!running&&e.target.tagName!=='BUTTON'){start()}
      else if(k==='Escape'){pause()}
    });
    addEventListener('keyup',e=>{if(e.key===' '||e.key==='Spacebar')keys.turbo=false});
    addEventListener('blur',pause);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
    $('#raceGo').addEventListener('click',start);
    $('#rLeft').addEventListener('pointerdown',e=>{e.preventDefault();steer(-1)});
    $('#rRight').addEventListener('pointerdown',e=>{e.preventDefault();steer(1)});
    const tb=$('#rTurbo');
    tb.addEventListener('pointerdown',e=>{e.preventDefault();if(isPro()){keys.turbo=true;tb.classList.add('on')}else say('Turbo gibt es mit Pro.')});
    ['pointerup','pointerleave','pointercancel'].forEach(ev=>tb.addEventListener(ev,()=>{keys.turbo=false;tb.classList.remove('on')}));
    cv.addEventListener('pointerdown',e=>{
      if(!running)return;const r=cv.getBoundingClientRect();steer(e.clientX<r.left+r.width/2?-1:1);
    });
    $('#raceOv').addEventListener('click',e=>{if(e.target.id!=='raceGo'&&e.target.closest('.in')===null)start()});
  }
  return{get ready(){return ready},paintSw,pause,reset};
})();
/* ====================== Dialog-Helfer ====================== */
function askConfirm(title,text,okLabel='Ja, ausführen',danger=false){
  return new Promise(res=>{
    const m=$('#dlg');$('#dlgH').textContent=title;$('#dlgP').textContent=text;
    const ok=$('#dlgOk'),no=$('#dlgNo');ok.textContent=okLabel;ok.classList.toggle('danger',danger);
    const done=v=>{m.hidden=true;ok.onclick=no.onclick=m.onclick=null;res(v)};
    ok.onclick=()=>done(true);no.onclick=()=>done(false);m.onclick=e=>{if(e.target===m)done(false)};
    m.hidden=false;no.focus();
  });
}

/* ====================== Taschenrechner ====================== */
// Der Rechenkern steht in src/lib/calc.js (ohne eval, getestet). Hier nur die Bedienung.
const Calc=(()=>{
  const root=$('#calc'),btn=$('#calcBtn'),exprEl=$('#calcExpr'),resEl=$('#calcRes'),r2=$('#calcR2'),
    histEl=$('#calcHist'),histBtn=$('#calcHistBtn'),pad=$('.calc-pad',root);
  let expr='',fresh=false,hist=[],lastVal=null,isOpen=false;
  const KEYMAP={'+':'+','-':'-','*':'*','x':'*','X':'*','×':'*','/':'/',':':'/','÷':'/','(':'(',')':')','%':'%',',':'.','.':'.'};

  function paint(){
    exprEl.textContent=cshow(expr)||'\u00a0';
    let txt='0',err=false;
    if(expr){
      let r=cevaluate(expr);
      if(!r.ok&&r.incomplete){const cut=expr.replace(/[+\-*/^√(]+$/,'');r=cut?cevaluate(cut):r}
      if(r.ok){txt=cfmt(r.value,r2.checked);lastVal=r.value}
      else if(r.error){txt=r.error;err=true;lastVal=null}
      else{txt=resEl.dataset.keep||'0'}
    }else lastVal=null;
    if(!err)resEl.dataset.keep=txt;
    resEl.textContent=txt;resEl.classList.toggle('err',err);resEl.classList.toggle('long',txt.length>11&&!err);resEl.classList.toggle('xl',txt.length>16&&!err);
    exprEl.scrollLeft=exprEl.scrollWidth;
  }
  function renderHist(){
    histEl.textContent='';
    if(!hist.length){histEl.append(el('p','calc-none','Noch keine Rechnung.'));return}
    hist.forEach(h=>{
      const b=el('button','calc-h-item');b.type='button';
      b.append(el('span','e',h.e),el('b','',h.r));
      b.addEventListener('click',()=>{expr=h.v;fresh=true;paint()});
      histEl.append(b);
    });
  }
  function equals(){
    const r=cevaluate(expr);
    if(!r.ok){if(r.error){root.classList.remove('shake');void root.offsetWidth;root.classList.add('shake')}return}
    if(!/[+\-*/%^√(]/.test(expr.replace(/^-/,''))&&!expr.includes('(')){fresh=true;paint();return} // nur eine Zahl: nichts zu tun
    hist.unshift({e:cshow(expr),r:cfmt(r.value,r2.checked),v:cresultToExpr(r.value,r2.checked)});hist=hist.slice(0,8);
    expr=cresultToExpr(r.value,r2.checked);fresh=true;paint();renderHist();
  }
  function key(k){
    if(k==='=')return equals();
    if(fresh&&(/^\d$/.test(k)||k==='.'||k==='('||k==='sqrt'))expr='';
    fresh=false;
    expr=cpress(expr,k);paint();
  }
  function open(){
    if(isOpen)return;isOpen=true;root.hidden=false;btn.setAttribute('aria-expanded','true');
    requestAnimationFrame(()=>root.classList.add('open'));
    paint();renderHist();root.focus({preventScroll:true});
  }
  function close(back=true){
    if(!isOpen)return;isOpen=false;root.classList.remove('open');btn.setAttribute('aria-expanded','false');
    const done=()=>{if(!isOpen)root.hidden=true};
    if(reduce)done();else setTimeout(done,220);
    if(back&&userId)btn.focus({preventScroll:true});
  }
  const toggle=()=>isOpen?close():open();

  btn.addEventListener('click',toggle);
  $('#calcX').addEventListener('click',()=>close());
  pad.addEventListener('click',e=>{const b=e.target.closest('button[data-k]');if(b)key(b.dataset.k)});
  r2.addEventListener('change',()=>{if(fresh&&lastVal!=null){expr=cresultToExpr(lastVal,r2.checked)}paint()});
  histBtn.addEventListener('click',()=>{const on=histEl.hidden;histEl.hidden=!on;histBtn.setAttribute('aria-expanded',on);if(on)renderHist()});
  $('#calcCopy').addEventListener('click',async()=>{
    if(lastVal==null){toast('Noch kein Ergebnis zum Kopieren')||0;return}
    const text=cfmt(lastVal,r2.checked).replace(/\./g,'');
    try{await navigator.clipboard.writeText(text);toast('Ergebnis kopiert: '+text,'ok')}
    catch(e){try{const t=el('textarea');t.value=text;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();document.execCommand('copy');t.remove();toast('Ergebnis kopiert: '+text,'ok')}catch(e2){toast('Kopieren hat nicht geklappt.','bad')}}
  });
  // Tastatur: nur solange der Rechner offen ist und man nicht gerade in ein anderes Feld tippt.
  document.addEventListener('keydown',e=>{
    if(!isOpen||e.ctrlKey||e.metaKey||e.altKey)return;
    const t=e.target,inRoot=root.contains(t);
    const covered=!$('#dlg').hidden||$('#chat').getAttribute('aria-hidden')==='false'; // Dialog oder Chat liegen darüber
    if(e.key==='Escape'){if(covered)return;e.preventDefault();close();return}
    if(covered)return;
    if(!inRoot&&t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;
    if(inRoot&&t.tagName==='INPUT')return;
    // Tippt man, soll nicht der zuletzt angeklickte Knopf bei Enter noch einmal auslösen: Fokus auf das Fenster selbst.
    const typed=()=>{if(inRoot&&t.tagName==='BUTTON')root.focus({preventScroll:true})};
    if(/^\d$/.test(e.key)){e.preventDefault();typed();key(e.key);return}
    if(e.key in KEYMAP){e.preventDefault();typed();key(KEYMAP[e.key]);return}
    if(e.key==='Enter'||e.key==='='){
      if(inRoot&&t.tagName==='BUTTON'&&e.key==='Enter')return; // Enter auf einem fokussierten Knopf löst diesen Knopf aus
      e.preventDefault();typed();key('=');return;
    }
    if(e.key==='Backspace'){e.preventDefault();typed();key('back');return}
    if(e.key==='Delete'||e.key==='c'||e.key==='C'){e.preventDefault();typed();key('clear');return}
  });
  return{open,close,toggle,get isOpen(){return isOpen}};
})();

/* ====================== Shop ====================== */
// Skins kauft man mit Coins. Coins gibt es bei jedem Level-Up (siehe src/lib/progress.js), nichts davon wird extra gespeichert.
const Shop=(()=>{
  let tab='all';
  const CROP={head:'96 8 208 140',face:'96 112 208 120',neck:'120 226 160 136',back:'10 190 380 220'};
  const card=k=>$(`#shopGrid [data-id="${k}"]`);
  function thumb(k){
    const sv=document.createElementNS('http://www.w3.org/2000/svg','svg');
    sv.setAttribute('viewBox',CROP[k.slot]);sv.setAttribute('aria-hidden','true');sv.setAttribute('class','sk-thumb');
    const u=document.createElementNS('http://www.w3.org/2000/svg','use');u.setAttribute('href','#sk-'+k.id);sv.append(u);return sv;
  }
  function refresh(){
    const c=coins(),l=levelOf(P.xp);
    $('#shopCoins').textContent=c.toLocaleString('de-DE');
    $('#shopNext').textContent=l>=MAX_LEVEL?'Höchstes Level erreicht.':`Nächstes Level-Up (Level ${l+1}): +${levelCoins(l+1)} Coins`;
    $('#shopRank').textContent=`Rang: ${RANKS[rankNow()-1].name}`;
    if(navName!=='shop')return;
    const g=$('#shopGrid');g.replaceChildren();
    SKINS.filter(k=>tab==='all'||k.slot===tab).forEach((k,i)=>{
      const own=P.owned.includes(k.id),worn=P.equip[k.slot]===k.id,tried=preview===k.id,chk=canBuy(k.id,{xp:P.xp,owned:P.owned,pro:isPro()});
      const it=el('div','skin'+(own?' own':'')+(worn?' worn':'')+(tried?' tried':'')+(!own&&!chk.ok&&chk.reason!=='coins'?' locked':''));
      it.dataset.id=k.id;it.style.setProperty('--i',Math.min(i,10));
      const th=el('div','sk-th');th.append(thumb(k));
      if(k.pro)th.append(el('span','sk-pro','PRO'));
      const body=el('div','sk-body');
      body.append(el('b','',k.name),el('span','sk-slot',SLOTS[k.slot]),el('span','sk-desc',k.desc));
      const price=el('div','sk-price');
      if(own)price.append(el('span','sk-state',worn?'Angezogen':'Im Besitz'));
      else{price.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.500 9.500h4a1.800 1.800 0 0 1 0 3.600h-3a1.800 1.800 0 0 0 0 3.600h4.500"/></svg>';price.append(el('b','',k.price.toLocaleString('de-DE')))}
      const note=!own&&!chk.ok?el('span','sk-note '+chk.reason,chk.text):null;
      const row=el('div','sk-row');
      if(own){const b=el('button','btn sm'+(worn?'':' blue'),worn?'Ausziehen':'Anziehen');b.type='button';b.dataset.act='wear';row.append(b)}
      else{
        const t=el('button','btn sm',tried?'Anprobe aus':'Anprobe');t.type='button';t.dataset.act='try';row.append(t);
        const b=el('button','btn sm primary','Kaufen');b.type='button';b.dataset.act='buy';b.disabled=!chk.ok;row.append(b);
      }
      body.append(price);if(note)body.append(note);body.append(row);
      it.append(th,body);g.append(it);
    });
    reveal();
  }
  async function buy(id){
    const k=SKIN_BY_ID[id],chk=canBuy(id,{xp:P.xp,owned:P.owned,pro:isPro()});
    if(!chk.ok){toast(chk.text,'bad');return}
    if(!await askConfirm(`${k.name} kaufen?`,`Das kostet ${k.price.toLocaleString('de-DE')} Coins. Danach hast du noch ${(coins()-k.price).toLocaleString('de-DE')} Coins.`,'Kaufen'))return;
    const again=canBuy(id,{xp:P.xp,owned:P.owned,pro:isPro()});if(!again.ok){toast(again.text,'bad');return}
    P.owned.push(id);P.equip[k.slot]=id;preview=null;save();hud();applyOutfit();refresh();
    sfx.coin();celebrate(2600,`${k.name}! Steht mir richtig gut.`);toast(`${k.name} gekauft und angezogen`,'ok');
  }
  function wear(id){
    const k=SKIN_BY_ID[id];if(!P.owned.includes(id))return;
    const on=P.equip[k.slot]===id;P.equip[k.slot]=on?'':id;preview=null;save();applyOutfit();refresh();sfx.pop();
    say(on?`${k.name} liegt im Schrank.`:`${k.name} sitzt perfekt.`);
  }
  function tryOn(id){
    const k=SKIN_BY_ID[id];preview=preview===id?null:id;applyOutfit();refresh();sfx.pop();
    if(preview)say(`So würde mir ${k.name} stehen. Gefällt es dir?`);
  }
  $('#shopGrid').addEventListener('click',e=>{
    const b=e.target.closest('button[data-act]');if(!b||b.disabled)return;
    const id=b.closest('.skin').dataset.id;
    if(b.dataset.act==='buy')buy(id);else if(b.dataset.act==='wear')wear(id);else tryOn(id);
  });
  $('#shopTabs').addEventListener('click',e=>{
    const b=e.target.closest('button[data-slot]');if(!b)return;tab=b.dataset.slot;
    $$('#shopTabs button').forEach(x=>x.setAttribute('aria-selected',x===b));refresh();
  });
  return{
    open(){refresh();say(coins()>=Math.min(...SKINS.map(k=>k.price))?'Willkommen im Shop! Du hast Coins zum Ausgeben.':'Willkommen im Shop! Coins bekommst du bei jedem Level-Up.')},
    leave(){if(preview){preview=null;applyOutfit()}},
    refresh,
  };
})();

/* ====================== Bestenliste ====================== */
const Board=(()=>{
  const SORTS={xp:{label:'XP',unit:'XP',val:r=>r.xp},race:{label:'Rennspiel',unit:'Punkte',val:r=>r.race_best},chess:{label:'Schach',unit:'Siege',val:r=>r.chess_wins}};
  let sort='xp',rows=[],seq=0,pollT=null,celebrated=false;
  const list=()=>$('#bdList');
  const rankTitle=x=>RANKS[rankOf(levelOf(x))-1].name;
  const initial=n=>(String(n||'?').replace(/^Fuchs-/,'F').trim().charAt(0)||'?').toUpperCase();
  const visible=()=>!acct||acct.show_on_board!==false;

  function paintTabs(){$$('#bdTabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.sort===sort))}
  function paintVis(){
    const on=visible(),b=$('#bdVis');
    b.setAttribute('aria-pressed',on);b.textContent=on?'In der Bestenliste anzeigen: an':'In der Bestenliste anzeigen: aus';
    $('#bdVisTxt').textContent=on
      ?'Andere sehen in der Liste deinen Anzeigenamen und deine Punkte. Wenn du keinen Namen gewählt hast, erscheint ein Fuchs-Name wie „Fuchs-7K2A“.'
      :'Du bist ausgeblendet: Niemand sieht dich in der Bestenliste. Du kannst die Liste trotzdem ansehen.';
  }
  function status(text,kind){
    const e=$('#bdEmpty');e.hidden=!text;e.textContent=text||'';e.dataset.kind=kind||'';
  }
  function loading(){
    status('');const l=list();l.textContent='';$('#bdTop').hidden=true;
    for(let i=0;i<5;i++){const li=el('li','bd-row sk');li.append(el('span','bd-rk'),el('span','bd-av'),el('span','bd-who'),el('span','bd-sc'));l.append(li)}
    $('#bdCount').textContent='Lade ...';$('#bdMe').textContent='';
  }
  function podium(top){
    const box=$('#bdPodium'),card=$('#bdTop');box.textContent='';
    if(!top.length){card.hidden=true;return}
    card.hidden=false;
    const order=top.length>=3?[1,0,2]:top.length===2?[1,0]:[0];
    order.forEach(i=>{
      const r=top[i],place=i+1,s=SORTS[sort];
      const p=el('div','pod p'+place);
      if(r.is_me)p.classList.add('me');
      if(place===1){const c=el('div','crown');c.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l4.500 4L12 5l4.500 7L21 8l-2 11H5L3 8z"/></svg>';p.append(c)}
      const av=el('div','pod-av',initial(r.name));
      const nm=el('b','pod-nm',r.name);
      const sc=el('span','pod-sc');const n=el('i','',''),u=el('small','',' '+s.unit);sc.append(n,u);
      const pil=el('div','pil');pil.append(el('span','pl',String(place)));
      p.append(av,nm,sc,pil);box.append(p);
      countUp(n,s.val(r),1000);
    });
  }
  function rowsView(){
    const s=SORTS[sort],l=list();l.textContent='';
    const max=Math.max(1,...rows.map(s.val));
    rows.forEach((r,i)=>{
      const li=el('li','bd-row');if(r.is_me)li.classList.add('me');li.style.setProperty('--i',Math.min(i,12));
      const rk=el('span','bd-rk'+(r.rank<=3?' top t'+r.rank:''),String(r.rank));
      const av=el('span','bd-av',initial(r.name));
      const who=el('span','bd-who');const nm=el('b','',r.name);if(r.is_me)nm.append(el('em','bd-you','Du'));
      who.append(nm,el('small','',`${rankTitle(r.xp)} · ${r.answered.toLocaleString('de-DE')} Aufgaben`+(sort!=='xp'?` · ${r.xp.toLocaleString('de-DE')} XP`:'')));
      const sc=el('span','bd-sc');sc.append(el('b','',s.val(r).toLocaleString('de-DE')),el('small','',s.unit));
      const bar=el('span','bd-bar');const f=el('i');f.style.setProperty('--w',(s.val(r)/max*100).toFixed(1)+'%');bar.append(f);
      li.append(rk,av,who,sc,bar);l.append(li);
    });
  }
  function paint(){
    paintTabs();paintVis();
    const total=rows.length?rows[0].total:0,me=rows.find(r=>r.is_me);
    $('#bdCount').textContent=total?`${total.toLocaleString('de-DE')} ${total===1?'Lernende(r)':'Lernende'} in dieser Wertung`:'';
    $('#bdMe').textContent=me?`Du bist Platz ${me.rank} von ${total}`:(!visible()?'Du bist ausgeblendet':(sort==='xp'?'':'Du hast hier noch keinen Eintrag'));
    $('#bdMe').classList.toggle('on',!!me);
    if(!rows.length){list().textContent='';podium([]);status(sort==='xp'?'Noch niemand in der Liste. Beantworte eine Aufgabe, dann bist du dabei.':'In dieser Wertung hat noch niemand einen Eintrag. Sei der Erste!','empty');return}
    status('');podium(rows.slice(0,3));rowsView();reveal();
    if(me&&me.rank===1&&sort==='xp'&&me.xp>0&&!celebrated){celebrated=true;celebrate(3200,'Du führst die Bestenliste an!')}
  }
  async function load(){
    if(!B||!userId)return;
    const my=++seq;loading();setAnim('think',1600);
    try{
      if(dirty)await wait(flush(),4000); // erst den eigenen Stand speichern, damit er in der Liste stimmt
      const data=await B.leaderboard(sort);
      if(my!==seq)return;
      rows=(data||[]).map(r=>({rank:+r.rank,name:String(r.name||''),xp:+r.xp||0,answered:+r.answered||0,race_best:+r.race_best||0,chess_wins:+r.chess_wins||0,is_me:!!r.is_me,total:+r.total||0}));
      paint();
    }catch(e){
      if(my!==seq)return;
      rows=[];$('#bdTop').hidden=true;list().textContent='';$('#bdCount').textContent='';$('#bdMe').textContent='';
      status('Die Bestenliste konnte nicht geladen werden. Prüfe deine Verbindung und tippe auf „Aktualisieren“.','err');setAnim('sad',1800);
    }
  }
  function open(){
    paintTabs();paintVis();load();
    clearInterval(pollT);pollT=setInterval(()=>{if(navName==='board'&&!document.hidden)load()},60000);
  }
  $('#bdTabs').addEventListener('click',e=>{const b=e.target.closest('button[data-sort]');if(!b||b.dataset.sort===sort)return;sort=b.dataset.sort;paintTabs();load()});
  $('#bdRefresh').addEventListener('click',load);
  $('#bdVis').addEventListener('click',async()=>{
    if(!userId||!acct)return;const next=!visible();
    try{await B.setShowOnBoard(userId,next);acct.show_on_board=next;try{localStorage.setItem(acctKey(userId),JSON.stringify(acct))}catch(e){}toast(next?'Du erscheinst jetzt in der Bestenliste.':'Du bist jetzt ausgeblendet.','ok');load()}
    catch(e){toast('Das konnte nicht gespeichert werden.','bad')}
  });
  $('#bdName').addEventListener('click',()=>{go('pro');setTimeout(()=>{const n=$('#accName');if(n){n.scrollIntoView({block:'center',behavior:reduce?'auto':'smooth'});n.focus({preventScroll:true})}},60)});
  return{open,stop(){clearInterval(pollT);seq++;celebrated=false;rows=[]}};
})();

/* ====================== Admin-Bereich ====================== */
const Admin=(()=>{
  const root=()=>$('#adminRoot');let tab='stats',search='',users=[],qs=[],editing=null,searchT=null;
  const fmtDate=s=>s?new Date(s).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'2-digit'}):'–';
  const ago=s=>{if(!s)return '–';const d=(Date.now()-new Date(s))/864e5;return d<1?'heute':d<2?'gestern':`vor ${Math.floor(d)} Tagen`};
  async function guard(fn,okMsg){try{const r=await fn();if(okMsg)toast(okMsg,'ok');return r}catch(e){toast(String(e&&e.message||e).replace(/^.*?: /,'')||'Das hat nicht geklappt','bad');return undefined}}
  function render(){
    const r=root();if(!isAdmin()){r.replaceChildren(el('p','','Kein Zugriff.'));return}
    const bar=el('div','tabs');bar.setAttribute('role','tablist');
    [['stats','Übersicht'],['users','Nutzer'],['questions','Aufgaben']].forEach(([k,t])=>{
      const b=el('button','',t);b.type='button';b.setAttribute('role','tab');b.setAttribute('aria-selected',k===tab);b.addEventListener('click',()=>{tab=k;render()});bar.append(b)});
    const body=el('div','adm-body');r.replaceChildren(bar,body);
    if(tab==='stats')stats(body);else if(tab==='users')usersTab(body);else questionsTab(body);
  }
  async function stats(body){
    body.append(el('p','muted','Lade …'));
    const s=await guard(()=>B.admin.stats());if(!s){body.replaceChildren(el('p','muted','Konnte die Statistik nicht laden.'));return}
    const grid=el('div','akpis');
    const k=(l,v,sub)=>{const c=el('div','akpi rv');c.style.setProperty('--i',grid.children.length);const b=el('b','','0');c.append(el('span','',l),b);if(sub)c.append(el('small','',sub));grid.append(c);countUp(b,v)};
    const rate=s.answered?Math.round(s.first_try/s.answered*100):0;
    k('Nutzer',s.users,`${s.new_7d} neu in 7 Tagen`);k('Aktiv (7 Tage)',s.active_7d);k('Pro und Admin',s.pro,`${s.admins} Admin${s.admins===1?'':'s'}`);
    k('Gesperrt',s.banned);k('Beantwortete Aufgaben',s.answered);k('Erstversuch-Quote',rate,'in Prozent');k('XP gesamt',s.xp_total);k('Eigene Aufgaben',s.questions);
    const card=el('div','card');card.append(el('h3','','Trefferquote je Thema (alle Nutzer)'));
    const list=el('div','tbars');
    Object.keys(QG.TOPICS).forEach(t=>{
      const v=(s.topics||{})[t]||{n:0,ok:0},p=v.n?Math.round(v.ok/v.n*100):0;
      const row=el('div','tbar');row.append(el('span','',QG.TOPICS[t].name));
      const bar=el('div','bar'),fi=el('i');fi.style.width=p+'%';bar.append(fi);row.append(bar,el('b','',v.n?`${p}% · ${v.n}`:'–'));list.append(row);
    });
    card.append(list);body.replaceChildren(grid,card);reveal();
  }
  async function usersTab(body){
    const head=el('div','row');
    const inp=el('input','gin');inp.type='search';inp.placeholder='Suche nach Name oder E-Mail';inp.value=search;inp.setAttribute('aria-label','Nutzer suchen');
    inp.addEventListener('input',()=>{search=inp.value;clearTimeout(searchT);searchT=setTimeout(()=>load(),300)});
    head.append(inp);
    const wrap=el('div','tblwrap');body.append(head,wrap);
    async function load(){
      users=await guard(()=>B.admin.users(search))||[];
      const t=el('table','cmp adm');
      t.innerHTML='<thead><tr><th>Nutzer</th><th>Rolle</th><th>Tarif</th><th>XP</th><th>Aufgaben</th><th>Zuletzt</th><th>Aktionen</th></tr></thead>';
      const tb=el('tbody');
      users.forEach(u=>{
        const tr=el('tr',u.banned?'banned':'');const me=u.id===userId;
        const c1=el('td');c1.append(el('b','',u.display_name||'–'),el('small','',u.email));
        const c2=el('td','',u.role==='admin'?'Admin':'Nutzer');
        const c3=el('td');const sel=el('select');sel.setAttribute('aria-label','Tarif von '+u.email);
        [['free','Free'],['pro','Pro']].forEach(([v,l])=>{const o=el('option','',l);o.value=v;if(u.plan===v)o.selected=true;sel.append(o)});
        sel.addEventListener('change',async()=>{await guard(()=>B.admin.setPlan(u.id,sel.value),'Tarif geändert');load()});c3.append(sel);
        const c4=el('td','',String(u.xp)),c5=el('td','',`${u.answered}`),c6=el('td','',ago(u.last_seen_at));
        const c7=el('td','acts');
        const btn=(txt,fn,cls='')=>{const b=el('button','btn sm '+cls,txt);b.type='button';b.addEventListener('click',fn);c7.append(b)};
        if(!me){
          btn(u.banned?'Entsperren':'Sperren',async()=>{if(u.banned||await askConfirm('Konto sperren?',`${u.email} kann sich danach nicht mehr nutzen und nichts mehr speichern.`,'Sperren',true)){await guard(()=>B.admin.setBanned(u.id,!u.banned),u.banned?'Entsperrt':'Gesperrt');load()}});
          btn('Zurücksetzen',async()=>{if(await askConfirm('Fortschritt zurücksetzen?',`Der gesamte Lernstand von ${u.email} (XP, Statistik, Prüfungen, Rekorde) wird gelöscht. Das lässt sich nicht rückgängig machen.`,'Zurücksetzen',true)){await guard(()=>B.admin.resetProgress(u.id),'Fortschritt zurückgesetzt');load()}});
          btn(u.role==='admin'?'Admin entziehen':'Zum Admin',async()=>{if(await askConfirm(u.role==='admin'?'Admin-Rechte entziehen?':'Zum Admin machen?',`${u.email}: ${u.role==='admin'?'verliert alle Admin-Rechte.':'bekommt vollen Zugriff auf alle Daten und den Admin-Bereich.'}`,'Bestätigen',u.role==='admin')){await guard(()=>B.admin.setRole(u.id,u.role==='admin'?'user':'admin'),'Rolle geändert');load()}});
        }else c7.append(el('small','','Das bist du'));
        tr.append(c1,c2,c3,c4,c5,c6,c7);tb.append(tr);
      });
      if(!users.length){const tr=el('tr'),td=el('td','','Keine Nutzer gefunden.');td.colSpan=7;tr.append(td);tb.append(tr)}
      t.append(tb);wrap.replaceChildren(t);
    }
    load();
  }
  async function questionsTab(body){
    qs=await guard(()=>B.admin.questions())||[];
    const form=el('form','card qform');form.noValidate=true;
    const e=editing||{topic:'inv',difficulty:1,kind:'wissen',question:'',options:['','',''],correct:0,hint:'',explanation:'',active:true};
    form.append(el('h3','',e.id?'Aufgabe bearbeiten':'Neue Aufgabe'));
    const sel=(label,key,opts)=>{const l=el('label','fld');l.append(el('span','',label));const s=el('select');opts.forEach(([v,t])=>{const o=el('option','',t);o.value=v;if(String(e[key])===String(v))o.selected=true;s.append(o)});s.addEventListener('change',()=>{e[key]=key==='difficulty'?+s.value:s.value});l.append(s);return l};
    const row1=el('div','frow');
    row1.append(sel('Thema','topic',Object.keys(QG.TOPICS).map(t=>[t,QG.TOPICS[t].name])),sel('Schwierigkeit','difficulty',[[1,'Leicht'],[2,'Mittel'],[3,'Schwer']]),sel('Art','kind',Object.entries(QG.KIND)));
    const qa=el('label','fld');qa.append(el('span','','Frage'));const ta=el('textarea');ta.rows=3;ta.maxLength=600;ta.value=e.question;ta.addEventListener('input',()=>e.question=ta.value);qa.append(ta);
    form.append(row1,qa);
    const opts=el('div','opts-ed');opts.append(el('span','lbl','Genau drei Antworten (die markierte ist richtig)'));
    e.options.forEach((o,i)=>{
      const r=el('label','optrow');const rd=el('input');rd.type='radio';rd.name='ok';rd.checked=e.correct===i;rd.setAttribute('aria-label','Antwort '+(i+1)+' ist richtig');rd.addEventListener('change',()=>e.correct=i);
      const t=el('input','gin');t.type='text';t.maxLength=300;t.placeholder='Antwort '+String.fromCharCode(65+i);t.value=o;t.addEventListener('input',()=>e.options[i]=t.value);r.append(rd,t);opts.append(r);
    });
    form.append(opts);
    const h=el('label','fld');h.append(el('span','','Hinweis (nach dem ersten Fehler)'));const hi=el('input','gin');hi.maxLength=400;hi.value=e.hint;hi.addEventListener('input',()=>e.hint=hi.value);h.append(hi);
    const x=el('label','fld');x.append(el('span','','Erklärung (nach der Antwort)'));const xt=el('textarea');xt.rows=2;xt.maxLength=800;xt.value=e.explanation;xt.addEventListener('input',()=>e.explanation=xt.value);x.append(xt);
    const ac=el('label','chk');const ai=el('input');ai.type='checkbox';ai.checked=e.active;ai.addEventListener('change',()=>e.active=ai.checked);ac.append(ai,document.createTextNode(' Aktiv (im Training verwenden)'));
    const msg=el('div','msg-err');msg.hidden=true;
    const acts=el('div','row');const sv=el('button','btn primary',e.id?'Speichern':'Aufgabe anlegen');sv.type='submit';acts.append(sv);
    if(e.id){const cn=el('button','btn','Abbrechen');cn.type='button';cn.addEventListener('click',()=>{editing=null;render()});acts.append(cn)}
    form.append(h,x,ac,msg,acts);
    form.addEventListener('submit',async ev=>{
      ev.preventDefault();
      const q={...e,question:e.question.trim(),options:e.options.map(s=>s.trim()),hint:e.hint.trim(),explanation:e.explanation.trim()};
      const err=q.question.length<5?'Die Frage ist zu kurz.':q.options.some(s=>!s)?'Alle drei Antworten müssen ausgefüllt sein.':new Set(q.options).size<3?'Die drei Antworten müssen sich unterscheiden.':/skonto|lieferantenkredit|kontokorrent/i.test(q.question+q.options.join(' '))?'Skonto, Lieferantenkredit und Kontokorrentkredit sind nicht Teil der Klassenarbeit.':'';
      if(err){msg.textContent=err;msg.hidden=false;return}
      msg.hidden=true;
      const ok=await guard(async()=>{await B.admin.saveQuestion(q,userId);return true},'Aufgabe gespeichert');
      if(ok){editing=null;QG.setCustom(await B.questions().catch(()=>[]));render()}
    });
    const list=el('div','card');list.append(el('h3','',`Alle Aufgaben (${qs.length})`));
    if(!qs.length)list.append(el('p','muted','Noch keine eigenen Aufgaben. Sie erscheinen im Training zusammen mit den eingebauten Aufgaben.'));
    qs.forEach(q=>{
      const it=el('div','qitem'+(q.active?'':' off'));
      const t=el('div');t.append(el('b','',q.question),el('small','',`${QG.TOPICS[q.topic]?QG.TOPICS[q.topic].name:q.topic} · ${DIFF[q.difficulty]} · richtig: ${q.options[q.correct]}${q.active?'':' · inaktiv'}`));
      const a=el('div','acts');
      const b1=el('button','btn sm','Bearbeiten');b1.type='button';b1.addEventListener('click',()=>{editing=JSON.parse(JSON.stringify(q));render();scrollTo({top:0,behavior:reduce?'auto':'smooth'})});
      const b2=el('button','btn sm danger','Löschen');b2.type='button';b2.addEventListener('click',async()=>{if(await askConfirm('Aufgabe löschen?','Die Aufgabe wird dauerhaft entfernt.','Löschen',true)){await guard(()=>B.admin.deleteQuestion(q.id),'Gelöscht');QG.setCustom(await B.questions().catch(()=>[]));render()}});
      a.append(b1,b2);it.append(t,a);list.append(it);
    });
    body.replaceChildren(form,list);
  }
  return{render};
})();

/* ====================== Anmeldung (E-Mail-Code über Supabase) ====================== */
const Auth=(()=>{
  const gate=$('#gate'),app=$('#app');
  let step='load',email='',cdT=null,pollT=null,busy=false;
  function lock(on){
    gate.hidden=!on;app.setAttribute('aria-hidden',on?'true':'false');
    if(on)app.setAttribute('inert','');else app.removeAttribute('inert');
    document.body.style.overflow=on?'hidden':'';
  }
  function setErr(t,ok){const e=$('#gateErr');e.hidden=!t;e.textContent=t||'';e.classList.toggle('msg-ok',!!ok&&!!t)}
  function show(s,msg){
    step=s;gate.dataset.step=s;lock(true);setErr(msg||'');Calc.close(false);Board.stop();
    $$('[data-gs]').forEach(n=>n.hidden=n.dataset.gs.split(' ').indexOf(s)<0);
    const f={email:'#gateMail',code:'#gateCode'}[s];if(f)setTimeout(()=>{const i=$(f);if(i&&!gate.hidden)i.focus()},80);
    setAnim(s==='load'?'think':s==='banned'?'sad':'wave');
  }
  function resendCooldown(){
    clearInterval(cdT);let n=30;const b=$('#gateResend');b.disabled=true;
    const t=()=>{b.textContent=n>0?`Neuen Code anfordern (${n})`:'Neuen Code anfordern';if(n<=0){clearInterval(cdT);b.disabled=false}n--};t();cdT=setInterval(t,1000);
  }
  async function sendCode(){
    if(busy)return;
    const v=$('#gateMail').value.trim().toLowerCase();
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v)){setErr('Bitte gib eine gültige E-Mail-Adresse ein.');$('#gateMail').focus();return}
    busy=true;const btn=$('#gateSend');btn.disabled=true;btn.textContent='Sende …';setErr('');
    try{
      const r=await B.sendCode(v);email=v;try{localStorage.setItem('finny-last-email',v)}catch(e){}
      $('#gateSentTo').textContent=v;$('#gateCodeIn').value='';
      const dh=$('#gateDemo');dh.hidden=!(r&&r.demoCode);if(r&&r.demoCode)dh.textContent='Demo-Vorschau: Es wird keine E-Mail verschickt. Dein Code lautet '+r.demoCode+'.';
      show('code');resendCooldown();
    }catch(e){setErr(e.message)}
    finally{busy=false;btn.disabled=false;btn.textContent='Code senden'}
  }
  async function verify(){
    if(busy)return;
    const c=$('#gateCodeIn').value.replace(/\D/g,'');
    if(c.length<6){setErr('Der Code hat 6 Ziffern.');return}
    busy=true;const btn=$('#gateVerify');btn.disabled=true;btn.textContent='Prüfe …';setErr('');
    try{
      const u=await B.verifyCode(email,c);
      await enter(u,true);
    }catch(e){setErr(e.message);setAnim('sad',1600);$('#gateCodeIn').select()}
    finally{busy=false;btn.disabled=false;btn.textContent='Anmelden'}
  }
  /* Lokale Profile dieses Geräts (aus der Zeit vor den Konten) finden */
  function localProfiles(){
    const out=[];let l=[];
    try{l=JSON.parse(localStorage.getItem('finny-v6-profiles')||'[]')}catch(e){}
    if(!Array.isArray(l))l=[];
    try{if(localStorage.getItem('finny-v6-guest'))l.push({key:'finny-v6-guest',name:'Gast'})}catch(e){}
    for(const p of l){
      if(!p||typeof p.key!=='string')continue;
      try{const raw=JSON.parse(localStorage.getItem(p.key)||'null');if(raw)out.push({name:String(p.name||'Profil'),key:p.key,profile:mergeProfile(raw)})}catch(e){}
    }
    return out;
  }
  async function adoptLocal(uid,remoteP){
    const flag='finny-adopted-'+uid;
    try{if(localStorage.getItem(flag))return remoteP}catch(e){}
    // Der alte lokale Fortschritt gehört dem ersten Konto, das ihn übernimmt (nicht jedem, der sich später am selben Gerät anmeldet).
    try{const c=localStorage.getItem('finny-legacy-claimed');if(c&&c!==uid){localStorage.setItem(flag,'1');return remoteP}}catch(e){}
    const best=bestLocal(localProfiles());
    if(!best){try{localStorage.setItem(flag,'1')}catch(e){}return remoteP}
    const lp=best.profile;let out=remoteP;
    if(isEmpty(remoteP)){
      out=mergeProfile({...lp,theme:remoteP.theme});toast(`Dein bisheriger Fortschritt von „${best.name}“ (${lp.xp} XP) wurde in dein Konto übernommen.`,'ok');
    }else{
      const yes=await askConfirm('Fortschritt von diesem Gerät übernehmen?',`Auf diesem Gerät liegt noch Fortschritt von „${best.name}“ (${lp.xp} XP, ${lp.answered} Aufgaben). Dein Konto hat bereits ${remoteP.xp} XP. Beim Zusammenführen bleibt von beiden jeweils das Beste erhalten.`,'Zusammenführen');
      if(yes)out=mergeBest(remoteP,lp);
    }
    try{localStorage.setItem(flag,'1');localStorage.setItem('finny-legacy-claimed',uid)}catch(e){}
    return out;
  }
  async function enter(user,fresh){
    show('load');
    let rem=null,P2=null;
    try{rem=await B.load(user.id);acct=rem.account;P2=rem.P;offline=false;try{localStorage.setItem(acctKey(user.id),JSON.stringify(acct))}catch(e){}}
    catch(e){
      let c=null,a=null;try{c=JSON.parse(localStorage.getItem(cacheKey(user.id)));a=JSON.parse(localStorage.getItem(acctKey(user.id)))}catch(x){}
      if(c&&a){P2=mergeProfile(c);acct=a;offline=true}
      else{show('email','Dein Konto konnte nicht geladen werden. Prüfe deine Verbindung und melde dich erneut an.');return}
    }
    if(!acct||acct.banned){userId=null;show('banned');return}
    // Ungespeicherte Änderungen aus dem Zwischenspeicher (z. B. nach einem Absturz) nicht verlieren
    try{const c=JSON.parse(localStorage.getItem(cacheKey(user.id)));if(c){const cp=mergeProfile(c);if(cp.updated>P2.updated+2000&&(cp.xp>=P2.xp))P2=cp}}catch(e){}
    P=P2;userId=user.id;
    if(!offline){P=await adoptLocal(user.id,P);dirty=true}
    if(!P.updated)P.updated=Date.now();
    if(fresh||dirty)flush();
    B.questions().then(r=>QG.setCustom(r)).catch(()=>{});
    B.touchSeen();
    start(fresh);
  }
  function start(fresh){
    lock(false);setErr('');applyTheme();
    const nm=acct&&acct.display_name?acct.display_name.split(' ')[0]:'';
    paintSound();applyPro();hud();T.active=false;selTopic='all';navName='learn';
    $$('#nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.nav==='learn'?'page':'false'));
    showView('home');buildHome();Lab.build();setSync(offline?'err':'ok');
    setAnim('wave',2600);say(P.answered?`Willkommen zurück${nm?', '+nm:''}! Wo machen wir weiter?`:`Hallo${nm?' '+nm:''}, ich bin Finny. Such dir ein Thema aus, dann geht es los.`);
    if(offline)toast('Kein Server erreichbar. Du arbeitest mit dem Stand dieses Geräts, gespeichert wird später.','bad');
    scrollTo(0,0);
  }
  /* Konto-Status (Rolle, Tarif, Sperre) neu vom Server lesen */
  async function checkAccount(){
    if(!B||!userId)return;
    try{
      const r=await B.load(userId);acct=r.account;offline=false;try{localStorage.setItem(acctKey(userId),JSON.stringify(acct))}catch(e){}
      if(acct.banned){clearInterval(pollT);userId=null;show('banned');return}
      applyPro();
      return r;
    }catch(e){}
  }
  /* Auf einem anderen Gerät Gelerntes übernehmen, sobald diese Seite wieder sichtbar wird */
  async function refresh(){
    if(!B||!userId||dirty||saving||document.hidden||T.active||view==='race'||view==='chess')return;
    const r=await checkAccount();if(!r||!userId||dirty||saving)return;
    if(r.P.updated>P.updated+3000){
      P=r.P;try{localStorage.setItem(cacheKey(userId),JSON.stringify(P))}catch(e){}
      applyTheme();paintSound();hud();if(view==='home')buildHome();if(view==='stats')renderStats('nav');setSync('ok');toast('Neuer Fortschritt von einem anderen Gerät geladen.');
    }
  }
  async function logout(){
    if(!B||!userId)return;
    const uid=userId;
    clearTimeout(saveT);dirty=true;saving=false;await wait(flush(),5000);
    clearInterval(T.timerId);T.active=false;Race.pause();cap(false);closeChat();
    userId=null;acct=null;P=DEF();streak=0;$('#timer').hidden=true;
    try{await wait(B.signOut(),5000)}catch(e){}
    try{localStorage.removeItem(cacheKey(uid));localStorage.removeItem(acctKey(uid))}catch(e){}
    $('#gateMail').value=localStorage.getItem('finny-last-email')||'';
    applyTheme();setSync('off');show('email');
  }
  async function removeAccount(){
    if(!await askConfirm('Konto endgültig löschen?','Dein Konto und dein gesamter Fortschritt werden unwiderruflich gelöscht.','Konto löschen',true))return;
    try{await B.deleteAccount()}catch(e){toast(/letzte Admin/i.test(String(e&&e.message))?'Der letzte Admin kann sein Konto nicht löschen.':'Konto konnte nicht gelöscht werden.','bad');return}
    const uid=userId;userId=null;acct=null;P=DEF();clearTimeout(saveT);dirty=false;
    try{localStorage.removeItem(cacheKey(uid));localStorage.removeItem(acctKey(uid))}catch(e){}
    toast('Dein Konto wurde gelöscht.');show('email');
  }
  async function boot(){
    show('load');
    try{B=await createBackend()}catch(e){B={mode:'none'}}
    if(B.mode==='none'){show('config');return}
    if(B.demoHint){const d=$('#demoBar');d.hidden=false;$('#demoTxt').textContent=B.demoHint;document.body.classList.add('has-demo')}
    $('#gateMail').value=localStorage.getItem('finny-last-email')||'';
    B.onAuth((ev,u)=>{if(ev==='SIGNED_OUT'&&userId){userId=null;acct=null;P=DEF();show('email','Du wurdest abgemeldet.')}});
    let s=null;try{s=await wait(B.getSession(),9000)}catch(e){}
    if(s)await enter(s,false);else show('email');
    pollT=setInterval(refresh,90000);
  }
  $('#gateMailForm').addEventListener('submit',e=>{e.preventDefault();sendCode()});
  $('#gateCodeForm').addEventListener('submit',e=>{e.preventDefault();verify()});
  $('#gateCodeIn').addEventListener('input',e=>{const v=e.target.value.replace(/\D/g,'').slice(0,6);e.target.value=v;if(v.length===6)verify()});
  $('#gateResend').addEventListener('click',()=>{if(!$('#gateResend').disabled)sendCode_resend()});
  async function sendCode_resend(){
    if(busy)return;busy=true;setErr('');
    try{const r=await B.sendCode(email);setErr('Ein neuer Code ist unterwegs.',true);const dh=$('#gateDemo');if(r&&r.demoCode){dh.hidden=false;dh.textContent='Demo-Vorschau: Dein Code lautet '+r.demoCode+'.'}resendCooldown()}
    catch(e){setErr(e.message)}finally{busy=false}
  }
  $('#gateBack').addEventListener('click',()=>show('email'));
  $('#bannedOut').addEventListener('click',async()=>{try{await B.signOut()}catch(e){}show('email')});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!gate.hidden)e.stopPropagation()},true);
  addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else refresh()});
  addEventListener('online',()=>{if(dirty)flush();else refresh()});
  $('#logoutBtn').addEventListener('click',logout);
  $('#delBtn').addEventListener('click',removeAccount);
  $('#accNameForm').addEventListener('submit',async e=>{
    e.preventDefault();const v=$('#accName').value.trim().replace(/\s+/g,' ').slice(0,40);if(!v||!userId)return;
    try{await B.setName(userId,v);acct.display_name=v;applyPro();toast('Name gespeichert','ok')}catch(err){toast('Name konnte nicht gespeichert werden.','bad')}
  });
  lock(true);
  return{boot,checkAccount,logout,get locked(){return !gate.hidden}};
})();

/* ====================== Start ====================== */
applyTheme();
paintSound();
Auth.boot();
