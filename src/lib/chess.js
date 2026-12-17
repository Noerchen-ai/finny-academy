/* ===== Schach-Engine: vollständige Regeln (Rochade, en passant, Umwandlung, Matt/Patt/50-Züge/Wiederholung) + KI ===== */
const Chess=(()=>{
const P=1,N=2,B=3,R=4,Q=5,K=6;
const KN=[],KG=[];
for(let s=0;s<64;s++){
  const r=s>>3,c=s&7;KN[s]=[];KG[s]=[];
  for(const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]){const rr=r+dr,cc=c+dc;if(rr>=0&&rr<8&&cc>=0&&cc<8)KN[s].push(rr*8+cc)}
  for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){if(!dr&&!dc)continue;const rr=r+dr,cc=c+dc;if(rr>=0&&rr<8&&cc>=0&&cc<8)KG[s].push(rr*8+cc)}
}
const ORTH=[[-1,0],[1,0],[0,-1],[0,1]],DIAG=[[-1,-1],[-1,1],[1,-1],[1,1]];
const MASK=new Int8Array(64);MASK[60]=3;MASK[63]=1;MASK[56]=2;MASK[4]=12;MASK[7]=4;MASK[0]=8;

function blank(){return{b:new Int8Array(64),turn:1,castle:0,ep:-1,half:0,full:1,kp:{1:60,'-1':4},st:[],keys:[]}}
function newGame(){return fromFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')}
function fromFEN(fen){
  const g=blank(),[pl,tn,ca,ep,hm,fm]=fen.trim().split(/\s+/);
  const map={p:P,n:N,b:B,r:R,q:Q,k:K};let s=0;
  for(const ch of pl){
    if(ch==='/')continue;
    if(/\d/.test(ch)){s+=+ch;continue}
    const lower=ch.toLowerCase(),col=ch===lower?-1:1;g.b[s]=map[lower]*col;if(lower==='k')g.kp[col]=s;s++;
  }
  g.turn=tn==='w'?1:-1;g.castle=(ca.includes('K')?1:0)|(ca.includes('Q')?2:0)|(ca.includes('k')?4:0)|(ca.includes('q')?8:0);
  g.ep=ep&&ep!=='-'?(8-+ep[1])*8+(ep.charCodeAt(0)-97):-1;g.half=+(hm||0);g.full=+(fm||1);
  g.keys=[key(g)];return g;
}
function key(g){let k='';for(let i=0;i<64;i++)k+=String.fromCharCode(g.b[i]+7);return k+g.turn+g.castle+(g.ep>=0&&epPossible(g)?g.ep:'')}
function epPossible(g){ // nur relevant, wenn ein Bauer wirklich schlagen kann
  const t=g.turn,s=g.ep,r=s>>3,c=s&7,pr=t===1?r+1:r-1;
  for(const dc of[-1,1]){const cc=c+dc;if(cc>=0&&cc<8&&g.b[pr*8+cc]===P*t)return true}return false;
}
function attacked(g,sq,by){
  const b=g.b,r=sq>>3,c=sq&7;
  const pr=by===1?r+1:r-1;
  if(pr>=0&&pr<8){if(c>0&&b[pr*8+c-1]===P*by)return true;if(c<7&&b[pr*8+c+1]===P*by)return true}
  for(const s of KN[sq])if(b[s]===N*by)return true;
  for(const s of KG[sq])if(b[s]===K*by)return true;
  for(const [dr,dc] of ORTH){let rr=r+dr,cc=c+dc;while(rr>=0&&rr<8&&cc>=0&&cc<8){const v=b[rr*8+cc];if(v){if(v===R*by||v===Q*by)return true;break}rr+=dr;cc+=dc}}
  for(const [dr,dc] of DIAG){let rr=r+dr,cc=c+dc;while(rr>=0&&rr<8&&cc>=0&&cc<8){const v=b[rr*8+cc];if(v){if(v===B*by||v===Q*by)return true;break}rr+=dr;cc+=dc}}
  return false;
}
const inCheck=g=>attacked(g,g.kp[g.turn],-g.turn);
const enc=(f,t,p=0,fl=0)=>f|(t<<6)|(p<<12)|(fl<<15);
const mFrom=m=>m&63,mTo=m=>(m>>6)&63,mPromo=m=>(m>>12)&7,mFlag=m=>m>>15;

function pseudo(g,capsOnly){
  const out=[],b=g.b,t=g.turn;
  for(let s=0;s<64;s++){
    const v=b[s];if(!v||(v>0?1:-1)!==t)continue;
    const p=Math.abs(v),r=s>>3,c=s&7;
    if(p===P){
      const dir=t===1?-1:1,start=t===1?6:1,last=t===1?0:7,r1=r+dir;
      if(r1<0||r1>7)continue;
      const pushP=(to,fl)=>{if((to>>3)===last){for(const pr of[Q,R,B,N])out.push(enc(s,to,pr,fl))}else out.push(enc(s,to,0,fl))};
      if(!capsOnly||r1===last){
        if(!b[r1*8+c]){pushP(r1*8+c,0);if(!capsOnly&&r===start&&!b[(r+2*dir)*8+c])out.push(enc(s,(r+2*dir)*8+c,0,1))}
      }
      for(const dc of[-1,1]){const cc=c+dc;if(cc<0||cc>7)continue;const to=r1*8+cc,tv=b[to];
        if(tv&&(tv>0?1:-1)===-t)pushP(to,0);else if(to===g.ep&&!tv)out.push(enc(s,to,0,2));}
    }else if(p===N||p===K){
      for(const to of (p===N?KN[s]:KG[s])){const tv=b[to];if(tv&&(tv>0?1:-1)===t)continue;if(capsOnly&&!tv)continue;out.push(enc(s,to))}
      if(p===K&&!capsOnly){
        if(t===1&&s===60){
          if((g.castle&1)&&!b[61]&&!b[62]&&b[63]===R&&!attacked(g,60,-1)&&!attacked(g,61,-1)&&!attacked(g,62,-1))out.push(enc(60,62,0,4));
          if((g.castle&2)&&!b[59]&&!b[58]&&!b[57]&&b[56]===R&&!attacked(g,60,-1)&&!attacked(g,59,-1)&&!attacked(g,58,-1))out.push(enc(60,58,0,8));
        }else if(t===-1&&s===4){
          if((g.castle&4)&&!b[5]&&!b[6]&&b[7]===-R&&!attacked(g,4,1)&&!attacked(g,5,1)&&!attacked(g,6,1))out.push(enc(4,6,0,4));
          if((g.castle&8)&&!b[3]&&!b[2]&&!b[1]&&b[0]===-R&&!attacked(g,4,1)&&!attacked(g,3,1)&&!attacked(g,2,1))out.push(enc(4,2,0,8));
        }
      }
    }else{
      const dirs=p===R?ORTH:p===B?DIAG:ORTH.concat(DIAG);
      for(const [dr,dc] of dirs){let rr=r+dr,cc=c+dc;
        while(rr>=0&&rr<8&&cc>=0&&cc<8){const to=rr*8+cc,tv=b[to];
          if(tv){if((tv>0?1:-1)===-t)out.push(enc(s,to));break}
          if(!capsOnly)out.push(enc(s,to));rr+=dr;cc+=dc}}
    }
  }
  return out;
}
function make(g,m){
  const b=g.b,f=mFrom(m),to=mTo(m),pr=mPromo(m),fl=mFlag(m),t=g.turn,piece=b[f];
  const u={m,piece,cap:b[to],castle:g.castle,ep:g.ep,half:g.half,kpW:g.kp[1],kpB:g.kp[-1],capSq:to};
  if(fl&2){const cs=to+(t===1?8:-8);u.cap=b[cs];u.capSq=cs;b[cs]=0}
  b[to]=pr?pr*t:piece;b[f]=0;
  if(fl&4){const rf=t===1?63:7,rt=t===1?61:5;b[rt]=b[rf];b[rf]=0}
  else if(fl&8){const rf=t===1?56:0,rt=t===1?59:3;b[rt]=b[rf];b[rf]=0}
  if(Math.abs(piece)===K)g.kp[t]=to;
  g.castle&=~(MASK[f]|MASK[to]);
  g.ep=(fl&1)?(f+to)>>1:-1;
  g.half=(Math.abs(piece)===P||u.cap)?0:g.half+1;
  if(t===-1)g.full++;
  g.turn=-t;g.st.push(u);if(!g.fast)g.keys.push(key(g));
}
function unmake(g){
  const u=g.st.pop();if(!g.fast)g.keys.pop();const m=u.m,b=g.b,f=mFrom(m),to=mTo(m),fl=mFlag(m);
  g.turn=-g.turn;const t=g.turn;if(t===-1)g.full--;
  b[f]=u.piece;b[to]=0;
  if(fl&2)b[u.capSq]=u.cap;else b[to]=u.cap;
  if(fl&4){const rf=t===1?63:7,rt=t===1?61:5;b[rf]=b[rt];b[rt]=0}
  else if(fl&8){const rf=t===1?56:0,rt=t===1?59:3;b[rf]=b[rt];b[rt]=0}
  g.castle=u.castle;g.ep=u.ep;g.half=u.half;g.kp[1]=u.kpW;g.kp[-1]=u.kpB;
}
function legal(g){
  const out=[],t=g.turn;
  for(const m of pseudo(g)){make(g,m);if(!attacked(g,g.kp[t],-t))out.push(m);unmake(g)}
  return out;
}
function perft(g,d){const f=g.fast;g.fast=true;const r=perft0(g,d);g.fast=f;return r}
function perft0(g,d){
  if(d===0)return 1;let n=0;const t=g.turn;
  for(const m of pseudo(g)){make(g,m);if(!attacked(g,g.kp[t],-t))n+=d===1?1:perft0(g,d-1);unmake(g)}
  return n;
}
function insufficient(g){
  const minors=[];for(let i=0;i<64;i++){const v=Math.abs(g.b[i]);if(v===P||v===R||v===Q)return false;if(v===N||v===B)minors.push(v)}
  return minors.length<=1;
}
function status(g){
  const moves=legal(g),chk=inCheck(g);
  if(!moves.length)return{over:true,result:chk?'mate':'stalemate',winner:chk?-g.turn:0,moves};
  if(insufficient(g))return{over:true,result:'insufficient',winner:0,moves};
  if(g.half>=100)return{over:true,result:'fifty',winner:0,moves};
  const k=g.keys[g.keys.length-1];let n=0;for(const x of g.keys)if(x===k)n++;
  if(n>=3)return{over:true,result:'repetition',winner:0,moves};
  return{over:false,check:chk,moves};
}
const sqName=s=>String.fromCharCode(97+(s&7))+(8-(s>>3));
const sqIdx=n=>(8-+n[1])*8+(n.charCodeAt(0)-97);
function san(g,m,moves){
  const f=mFrom(m),to=mTo(m),fl=mFlag(m),pr=mPromo(m),v=Math.abs(g.b[f]);
  let s;
  if(fl&4)s='O-O';else if(fl&8)s='O-O-O';
  else{
    const cap=g.b[to]||(fl&2);
    if(v===P)s=(cap?String.fromCharCode(97+(f&7))+'x':'')+sqName(to)+(pr?'='+'??NBRQ'[pr]:'');
    else{
      s='?PNBRQK'[v];
      const others=(moves||legal(g)).filter(x=>x!==m&&mTo(x)===to&&Math.abs(g.b[mFrom(x)])===v);
      if(others.length){const sameFile=others.some(x=>(mFrom(x)&7)===(f&7)),sameRank=others.some(x=>(mFrom(x)>>3)===(f>>3));
        if(!sameFile)s+=String.fromCharCode(97+(f&7));else if(!sameRank)s+=(8-(f>>3));else s+=sqName(f)}
      s+=(cap?'x':'')+sqName(to);
    }
  }
  make(g,m);const st=status(g);unmake(g);
  return s+(st.result==='mate'?'#':st.check?'+':'');
}
/* ---------- KI ---------- */
const VAL=[0,100,320,330,500,900,0];
const PST={
  [P]:[0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  [N]:[-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  [B]:[-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  [R]:[0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  [Q]:[-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  [K]:[-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20]
};
function evaluate(g){ // aus Sicht des Spielers am Zug
  let s=0;
  for(let i=0;i<64;i++){const v=g.b[i];if(!v)continue;const p=Math.abs(v);
    if(v>0)s+=VAL[p]+PST[p][i];else s-=VAL[p]+PST[p][(7-(i>>3))*8+(i&7)];}
  return g.turn===1?s:-s;
}
const MATE=100000;
let nodes=0,deadline=0,aborted=false;
function orderKey(g,m){
  const to=mTo(m),victim=Math.abs(g.b[to])||((mFlag(m)&2)?P:0),att=Math.abs(g.b[mFrom(m)]);
  return (victim?10*VAL[victim]-att:0)+(mPromo(m)?VAL[mPromo(m)]:0);
}
function qs(g,alpha,beta){
  nodes++;
  const stand=evaluate(g);if(stand>=beta)return stand;if(stand>alpha)alpha=stand;
  const t=g.turn,ms=pseudo(g,true).sort((a,b)=>orderKey(g,b)-orderKey(g,a));
  for(const m of ms){make(g,m);if(attacked(g,g.kp[t],-t)){unmake(g);continue}
    const sc=-qs(g,-beta,-alpha);unmake(g);
    if(sc>=beta)return sc;if(sc>alpha)alpha=sc}
  return alpha;
}
function search(g,depth,alpha,beta,ply){
  if((++nodes&2047)===0&&Date.now()>deadline){aborted=true;return 0}
  if(g.half>=100)return 0;
  if(depth<=0)return qs(g,alpha,beta);
  const t=g.turn,ms=pseudo(g).sort((a,b)=>orderKey(g,b)-orderKey(g,a));
  let legalN=0,best=-Infinity;
  for(const m of ms){
    make(g,m);if(attacked(g,g.kp[t],-t)){unmake(g);continue}
    legalN++;const sc=-search(g,depth-1,-beta,-alpha,ply+1);unmake(g);
    if(aborted)return 0;
    if(sc>best)best=sc;if(sc>alpha)alpha=sc;if(alpha>=beta)break;
  }
  if(!legalN)return inCheck(g)?-MATE+ply:0;
  return best;
}
const LEVELS={easy:{depth:1,noise:140,ms:300},medium:{depth:2,noise:25,ms:600},hard:{depth:5,noise:0,ms:1400}};
function bestMove(g,level='medium',moves){
  const cfg=LEVELS[level]||LEVELS.medium;moves=moves||legal(g);
  if(!moves.length)return null;
  const rootOrder=moves.slice().sort((a,b)=>orderKey(g,b)-orderKey(g,a));
  g.fast=true;deadline=Date.now()+cfg.ms;let best=rootOrder[0],bestScore=-Infinity;
  const scored=new Map();
  for(let d=1;d<=cfg.depth;d++){
    aborted=false;nodes=0;let curBest=null,curScore=-Infinity;const cur=new Map();
    for(const m of rootOrder){
      make(g,m);const sc=-search(g,d-1,-MATE*2,MATE*2,1);unmake(g);
      if(aborted)break;cur.set(m,sc);if(sc>curScore){curScore=sc;curBest=m}
    }
    if(aborted)break;
    best=curBest;bestScore=curScore;for(const [m,s] of cur)scored.set(m,s);
    rootOrder.sort((a,b)=>(cur.get(b)||0)-(cur.get(a)||0));
    if(bestScore>MATE-100)break;
  }
  g.fast=false;
  if(cfg.noise){
    let pickM=best,pickS=-Infinity;
    for(const m of moves){const s=(scored.get(m)??-1e6)+Math.random()*cfg.noise;if(s>pickS){pickS=s;pickM=m}}
    return pickM;
  }
  return best;
}
return{newGame,fromFEN,legal,make,unmake,status,perft,inCheck,san,bestMove,sqName,sqIdx,mFrom,mTo,mPromo,mFlag,enc,P,N,B,R,Q,K};
})();
export default Chess;
