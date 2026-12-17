/* ===== Aufgaben-Generator: Investition und Finanzierung (HBFS Oberstufe) =====
   Alle Rechenaufgaben werden aus Parametern erzeugt und mit exakt den Formeln der Aufgabenvorgabe gelöst.
   Immer genau 3 Antwortmöglichkeiten. Runden: kaufmännisch auf 2 Nachkommastellen. */
const QG=(()=>{
const R=()=>Math.random();
const ri=(a,b)=>a+Math.floor(R()*(b-a+1));
const pick=a=>a[Math.floor(R()*a.length)];
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const r2=x=>{const s=x<0?-1:1;return s*Math.round(Math.abs(x)*100+1e-7)/100};
const nf=(x,d)=>x.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
const f2=x=>nf(r2(x),2);
const eur=x=>f2(x)+' €';
const pct=x=>f2(x)+' %';
const yrs=x=>f2(x)+' Jahre';
const e0=x=>nf(x,0)+' €';
const n0=x=>nf(x,0);

const TOPICS={
  inv:{name:'Investition',sub:'Arten, Chancen und Risiken'},
  stat:{name:'Statische Verfahren',sub:'KVR, GVR, Rentabilität, Amortisation'},
  kz:{name:'Bilanzkennzahlen',sub:'Deckungsgrade, Liquidität, Verschuldung'},
  fin:{name:'Finanzierung',sub:'Quellen, Formen, magisches Dreieck'},
  dar:{name:'Darlehen',sub:'Tilgungspläne, Disagio, Kreditkosten'}
};
const KIND={wissen:'Wissensfrage',rechnen:'Rechenaufgabe',fall:'Fallbeispiel',beurteilung:'Beurteilungsaufgabe'};

/* ---------- Optionen bauen ---------- */
function numOpts(correct,wrongs,fmt){
  const c=fmt(correct),seen=new Set([c]),out=[];
  for(const w of wrongs){if(!isFinite(w))continue;const s=fmt(w);if(!seen.has(s)){seen.add(s);out.push(s)}if(out.length===2)break}
  let k=1;while(out.length<2){const s=fmt(correct*(1+.12*k)+k);k++;if(!seen.has(s)){seen.add(s);out.push(s)}}
  const all=shuf([c,...out]);return{o:all,a:all.indexOf(c)};
}
function txtOpts(right,wrongs){
  const all=shuf([right,wrongs[0],wrongs[1]]);return{o:all,a:all.indexOf(right)};
}
/* ---------- Finanzmathematik ---------- */
const afaOf=(wbk,rw,nd)=>(wbk-rw)/nd;
const avgCap=(ak,rw)=>(ak+rw)/2;
function annuity(D,i,n){if(!i)return D/n;const q=1+i/100,qn=Math.pow(q,n);return D*qn*(i/100)/(qn-1)}
function plan(D,i,n,type){ // jährlich nachschüssig, Zeilen kaufmännisch gerundet
  const rows=[];let rs=D;const A=type==='ann'?r2(annuity(D,i,n)):0;const T=type==='abz'?r2(D/n):0;
  for(let y=1;y<=n;y++){
    const z=r2(rs*i/100);let t,a;
    if(y===n){t=rs;a=r2(t+z)}else if(type==='ann'){a=A;t=r2(A-z)}else{t=T;a=r2(t+z)}
    const end=r2(rs-t);rows.push({y,start:rs,z,t,a,end});rs=end;
  }
  return rows;
}
function machine(){
  const nd=pick([5,6,8,10]),afa=pick([12000,15000,16000,20000,24000]),rw=pick([10000,20000]);
  const wbk=afa*nd+rw,ak=wbk-pick([10000,20000]),i=pick([4,5,6,8]),fix=pick([6000,8000,10000,12000,15000]),kv=pick([18,20,22,25,28]);
  const z=avgCap(ak,rw)*i/100;
  return{nd,afa,rw,wbk,ak,i,fix,kv,z,kfix:afa+z+fix,avg:avgCap(ak,rw)};
}
const mTxt=(n,m)=>`Anlage ${n}: Wiederbeschaffungskosten ${e0(m.wbk)}, Anschaffungskosten ${e0(m.ak)}, Restwert ${e0(m.rw)}, Nutzungsdauer ${m.nd} Jahre, Zinssatz ${m.i} %, sonstige fixe Kosten ${e0(m.fix)} pro Jahr, variable Kosten ${nf(m.kv,2)} € je Stück.`;

const G=[];
const add=(id,t,d,k,f)=>G.push({id,t,d,k,f});
const S=(id,t,d,k,q,right,wrongs,h,e)=>{add(id,t,d,k,()=>({q,...txtOpts(right,wrongs),h,e}));G[G.length-1].s=true};

/* =================== INVESTITION =================== */
S('inv-def','inv',1,'wissen','Was versteht man betriebswirtschaftlich unter einer Investition?',
  'Die längerfristige Bindung finanzieller Mittel in Vermögensgegenständen des Unternehmens',
  ['Die Beschaffung von Fremdkapital bei einer Bank','Die Zahlung der laufenden Löhne und Gehälter'],
  'Geld wird in etwas umgewandelt, das dem Unternehmen über mehrere Jahre nützt.',
  'Bei einer Investition werden Zahlungsmittel in Vermögen umgewandelt (z. B. Maschinen, Beteiligungen, Patente). Die Beschaffung des Geldes dafür ist Finanzierung.');
S('inv-inv-fin','inv',1,'wissen','Wodurch unterscheiden sich Investition und Finanzierung?',
  'Die Investition betrifft die Mittelverwendung, die Finanzierung die Mittelherkunft',
  ['Die Investition betrifft die Mittelherkunft, die Finanzierung die Mittelverwendung','Es gibt keinen Unterschied, beide Begriffe bedeuten dasselbe'],
  'Denke an die Bilanz: Aktiva und Passiva.',
  'Investition = Aktivseite der Bilanz (wofür wird das Geld verwendet). Finanzierung = Passivseite (woher stammt das Geld).');
add('inv-obj','inv',1,'wissen',()=>{
  const c=pick([
    ['Ein Unternehmen kauft eine neue CNC-Fräsmaschine.','Sachinvestition'],
    ['Eine Spedition kauft drei neue Lkw.','Sachinvestition'],
    ['Ein Unternehmen erwirbt Aktien eines Zulieferers, um sich an ihm zu beteiligen.','Finanzinvestition'],
    ['Ein Unternehmen legt Geld langfristig in Anleihen an.','Finanzinvestition'],
    ['Ein Unternehmen bezahlt eine Software-Lizenz und Patentgebühren.','Immaterielle Investition'],
    ['Ein Unternehmen finanziert ein Forschungsprojekt und die Weiterbildung seiner Mitarbeitenden.','Immaterielle Investition']]);
  const o=shuf(['Sachinvestition','Finanzinvestition','Immaterielle Investition']);
  return{q:`Welche Investitionsart nach dem Investitionsobjekt liegt vor? ${c[0]}`,o,a:o.indexOf(c[1]),
    h:'Frag dich: Entsteht ein Gegenstand, ein Wertpapier/eine Beteiligung oder ein Recht/Wissen?',
    e:`${c[1]}: Sachinvestitionen betreffen Gegenstände (Maschinen, Gebäude, Fahrzeuge), Finanzinvestitionen Wertpapiere und Beteiligungen, immaterielle Investitionen Rechte, Forschung und Know-how.`};
});
add('inv-zweck','inv',2,'fall',()=>{
  const L=[
    ['Eine verschlissene Maschine wird durch ein baugleiches Modell ersetzt.','Ersatzinvestition'],
    ['Eine Bäckerei kauft eine zweite Backstraße, um die Produktionskapazität zu verdoppeln.','Erweiterungsinvestition'],
    ['Ein Betrieb ersetzt drei Arbeitsplätze durch einen Roboter, um Lohnkosten zu senken.','Rationalisierungsinvestition'],
    ['Eine Existenzgründerin kauft Maschinen und Büroausstattung für ihr neues Unternehmen.','Gründungsinvestition'],
    ['Ein Möbelhersteller nimmt zusätzlich Gartenmöbel ins Sortiment auf und kauft dafür neue Maschinen.','Diversifikationsinvestition']];
  const c=pick(L),others=shuf(L.filter(x=>x[1]!==c[1]).map(x=>x[1])).slice(0,2);
  const o=shuf([c[1],...others]);
  return{q:`Welche Investitionsart nach der Zwecksetzung liegt vor? ${c[0]}`,o,a:o.indexOf(c[1]),
    h:'Was ist das Ziel: ersetzen, vergrößern, Kosten senken, neu starten oder neue Produkte?',
    e:`${c[1]}: Ersatz = alter Bestand wird erneuert, Erweiterung = mehr Kapazität, Rationalisierung = niedrigere Kosten, Gründung = Erstausstattung, Diversifikation = neue Produkte oder Märkte.`};
});
S('inv-risk','inv',2,'wissen','Welche Aussage nennt ein typisches Risiko von Investitionen?',
  'Hohe Kapitalbindung: Sinkt die Nachfrage, drohen Fehlinvestition und Liquiditätsprobleme',
  ['Durch jede Investition sinken die fixen Kosten automatisch','Investitionen sind risikolos, wenn sie mit Eigenkapital finanziert werden'],
  'Investitionen sind langfristig und lassen sich kaum rückgängig machen.',
  'Investitionen binden Kapital für lange Zeit. Bleiben Absatz oder Erträge hinter der Planung zurück, entstehen Verluste. Zusätzlich erhöhen sich die fixen Kosten (Abschreibung, Zinsen).');
S('inv-chance','inv',2,'wissen','Welche Chance ist typischerweise mit einer Rationalisierungsinvestition verbunden?',
  'Sinkende Stückkosten und damit eine bessere Wettbewerbsfähigkeit',
  ['Geringere Kapitalbindung im Anlagevermögen','Der Wegfall jedes unternehmerischen Risikos'],
  'Rationalisierung heißt: günstiger produzieren.',
  'Rationalisierungsinvestitionen senken z. B. Lohn- und Materialkosten je Stück. Die Kapitalbindung steigt dabei, und ein Restrisiko bleibt immer.');
S('inv-fix-risk','inv',3,'beurteilung','Ein Betrieb mit stark schwankender Auftragslage plant eine teure Spezialmaschine mit hohen fixen Kosten. Welches Risiko steht im Vordergrund?',
  'Bei Auftragsrückgang bleiben die Fixkosten bestehen, der Gewinn sinkt überproportional',
  ['Die variablen Kosten steigen je Stück automatisch an','Die Abschreibung entfällt bei geringer Auslastung'],
  'Welche Kosten fallen an, auch wenn die Maschine stillsteht?',
  'Kalkulatorische Abschreibung und Zinsen laufen unabhängig von der Auslastung weiter. Bei schwacher Auslastung verteilen sich die Fixkosten auf wenige Stücke, die Stückkosten steigen.');
S('inv-entscheid','inv',2,'wissen','Warum sind Investitionsentscheidungen besonders sorgfältig zu planen?',
  'Sie binden Kapital langfristig und sind nur schwer rückgängig zu machen',
  ['Sie sind gesetzlich nur mit Genehmigung des Finanzamts erlaubt','Sie wirken sich nur auf die Bilanz, aber nie auf den Gewinn aus'],
  'Was passiert, wenn sich eine gekaufte Maschine als unnötig erweist?',
  'Eine Fehlinvestition lässt sich oft nur mit Verlust wieder verkaufen. Deshalb werden Rechenverfahren eingesetzt, die Kosten, Gewinne und Kapitalrückfluss vergleichen.');

/* =================== STATISCHE VERFAHREN =================== */
S('st-fix','stat',1,'wissen','Welche Kosten gehören bei der Kostenvergleichsrechnung zu den fixen Kosten einer Anlage?',
  'Kalkulatorische Abschreibungen und kalkulatorische Zinsen',
  ['Fertigungsmaterial je Stück','Akkordlöhne der Bediener'],
  'Fixe Kosten fallen unabhängig von der Produktionsmenge an.',
  'Abschreibungen, Zinsen, Raumkosten und Versicherung sind fix. Material und Akkordlöhne verändern sich mit der Menge und sind variabel.');
add('st-afa','stat',1,'rechnen',()=>{
  const nd=pick([5,6,8,10]),afa=pick([12000,15000,20000,24000]),rw=pick([4000,6000,10000]);
  const wbk=afa*nd+rw,ak=wbk-pick([10000,15000,20000]);
  const o=numOpts(afa,[afaOf(ak,rw,nd),wbk/nd,ak/nd],eur);
  return{q:`Eine Anlage wurde für ${e0(ak)} angeschafft (Anschaffungskosten). Ihre Wiederbeschaffungskosten betragen ${e0(wbk)}, der Restwert ${e0(rw)}, die Nutzungsdauer ${nd} Jahre. Wie hoch ist die kalkulatorische Abschreibung pro Jahr?`,
    ...o,h:'Kalkulatorisch wird vom Wiederbeschaffungswert abgeschrieben. Wird der Restwert abgezogen?',
    e:`Kalk. Abschreibung = (Wiederbeschaffungskosten − Restwert) ÷ Nutzungsdauer = (${f2(wbk)} − ${f2(rw)}) ÷ ${nd} = ${eur(afa)}. Die Anschaffungskosten sind hier nicht maßgeblich.`};
});
add('st-avg','stat',1,'rechnen',()=>{
  const ak=pick([120000,160000,200000,240000]),rw=pick([10000,20000,40000]);
  const c=avgCap(ak,rw);
  return{q:`Eine Anlage hat Anschaffungskosten von ${e0(ak)} und einen Restwert von ${e0(rw)} nach der Nutzungsdauer. Wie hoch ist das durchschnittlich gebundene Kapital?`,
    ...numOpts(c,[ak/2,ak+rw,ak],eur),h:'Das Kapital sinkt im Lauf der Nutzung vom Anfangswert auf den Restwert. Bilde den Mittelwert.',
    e:`Ø gebundenes Kapital = (Anschaffungskosten + Restwert) ÷ 2 = (${f2(ak)} + ${f2(rw)}) ÷ 2 = ${eur(c)}.`};
});
add('st-zins','stat',2,'rechnen',()=>{
  const ak=pick([120000,160000,200000,240000]),rw=pick([10000,20000,40000]),i=pick([4,5,6,8]),wbk=ak+pick([10000,20000]);
  const z=avgCap(ak,rw)*i/100;
  return{q:`Anschaffungskosten ${e0(ak)}, Wiederbeschaffungskosten ${e0(wbk)}, Restwert ${e0(rw)}, kalkulatorischer Zinssatz ${i} %. Wie hoch sind die kalkulatorischen Zinsen pro Jahr?`,
    ...numOpts(z,[ak*i/100,avgCap(wbk,rw)*i/100,wbk*i/100],eur),
    h:'Welches Kapital ist durchschnittlich gebunden, und auf welchen Wert (AK oder WBK) wird es bezogen?',
    e:`Kalk. Zinsen = (AK + Restwert) ÷ 2 × Zinssatz = (${f2(ak)} + ${f2(rw)}) ÷ 2 × ${i} % = ${eur(z)}. Für die Zinsen zählt das tatsächlich eingesetzte Kapital, also die Anschaffungskosten.`};
});
add('st-kges','stat',2,'rechnen',()=>{
  const afa=pick([16000,20000,24000]),z=pick([4000,5000,6000,7500]),fix=pick([8000,10000,12000]),kv=pick([20,22,25,30]),x=pick([3000,4000,5000]);
  const K=afa+z+fix+kv*x;
  return{q:`Für eine Anlage fallen pro Jahr an: kalkulatorische Abschreibung ${e0(afa)}, kalkulatorische Zinsen ${e0(z)}, sonstige fixe Kosten ${e0(fix)}. Die variablen Kosten betragen ${nf(kv,2)} € je Stück bei ${n0(x)} Stück. Wie hoch sind die Gesamtkosten pro Jahr?`,
    ...numOpts(K,[afa+fix+kv*x,afa+z+fix+kv,afa+z+fix],eur),h:'Gesamtkosten = alle fixen Kosten + variable Kosten für die gesamte Menge. Vergiss keine Kostenart.',
    e:`Gesamtkosten = ${f2(afa)} + ${f2(z)} + ${f2(fix)} + ${n0(x)} × ${f2(kv)} = ${eur(K)}.`};
});
add('st-stueck','stat',2,'rechnen',()=>{
  const x=pick([2000,2500,4000,5000]),Kf=pick([40000,48000,60000]),Kv=x*pick([20,24,28]);
  const Ktot=Kf+Kv;
  return{q:`Eine Anlage verursacht fixe Kosten von ${e0(Kf)} und variable Kosten von ${e0(Kv)} pro Jahr bei ${n0(x)} Stück. Wie hoch sind die Stückkosten (Gesamtkosten je Stück)?`,
    ...numOpts(Ktot/x,[Kv/x,Kf/x,Ktot/(x+1000)],eur),h:'Welche Kosten gehören zusammen? Danach durch die Menge teilen.',
    e:`Stückkosten = (Fixkosten + variable Kosten) ÷ Menge = (${f2(Kf)} + ${f2(Kv)}) ÷ ${n0(x)} = ${eur(Ktot/x)}.`};
});
add('st-gewinn','stat',2,'rechnen',()=>{
  const x=pick([3000,4000,5000]),p=pick([50,55,60]),kv=pick([22,25,28]),kfix=pick([30000,36000,44000]);
  const K=kfix+kv*x,G=p*x-K;
  return{q:`Bei einer Anlage betragen die fixen Kosten (inklusive kalkulatorischer Abschreibung und Zinsen) ${e0(kfix)} pro Jahr, die variablen Kosten ${nf(kv,2)} € je Stück. Es werden ${n0(x)} Stück zu je ${nf(p,2)} € verkauft. Wie hoch ist der Gewinn pro Jahr?`,
    ...numOpts(G,[p*x-kv*x,p*x-kfix,G+kfix],eur),h:'Gewinn = Erlöse − Gesamtkosten. Welche Kosten gehören zu den Gesamtkosten?',
    e:`Erlöse = ${n0(x)} × ${f2(p)} = ${f2(p*x)}. Kosten = ${f2(kfix)} + ${n0(x)} × ${f2(kv)} = ${f2(K)}. Gewinn = ${f2(p*x)} − ${f2(K)} = ${eur(G)}.`};
});
add('st-rent','stat',2,'rechnen',()=>{
  const ak=pick([160000,200000,240000]),rw=pick([20000,40000]),avg=avgCap(ak,rw),i=pick([5,6,8]);
  const z=avg*i/100,gnach=pick([12000,15000,18000,21000]);
  const gv=gnach+z,R_=gv/avg*100;
  return{q:`Eine Anlage hat Anschaffungskosten von ${e0(ak)} und einen Restwert von ${e0(rw)}. Bei einem kalkulatorischen Zinssatz von ${i} % beträgt der Gewinn nach kalkulatorischen Zinsen ${e0(gnach)} pro Jahr. Wie hoch ist die Rentabilität?`,
    ...numOpts(R_,[gnach/avg*100,gv/ak*100,gnach/ak*100],pct),
    h:'Für die Rentabilität nimmst du den Gewinn vor kalkulatorischen Zinsen und beziehst ihn auf das durchschnittlich gebundene Kapital.',
    e:`Ø Kapital = (${f2(ak)} + ${f2(rw)}) ÷ 2 = ${f2(avg)}. Kalk. Zinsen = ${f2(avg)} × ${i} % = ${f2(z)}. Gewinn vor kalk. Zinsen = ${f2(gnach)} + ${f2(z)} = ${f2(gv)}. Rentabilität = ${f2(gv)} ÷ ${f2(avg)} × 100 = ${pct(R_)}.`};
});
add('st-amort','stat',2,'rechnen',()=>{
  const ak=pick([120000,160000,200000]),afa=pick([15000,20000,25000]),z=pick([4000,5000,6000]),gnach=pick([10000,12000,16000]);
  const rueck=gnach+z+afa,d=ak/rueck;
  return{q:`Eine Anlage hat Anschaffungskosten von ${e0(ak)}. Pro Jahr fallen eine kalkulatorische Abschreibung von ${e0(afa)} und kalkulatorische Zinsen von ${e0(z)} an. Der Gewinn nach kalkulatorischen Zinsen beträgt ${e0(gnach)} pro Jahr. Nach wie vielen Jahren hat sich die Anlage amortisiert?`,
    ...numOpts(d,[ak/(gnach+afa),ak/(gnach+z),ak/gnach],yrs),
    h:'Rückfluss = Gewinn vor kalkulatorischen Zinsen + kalkulatorische Abschreibung.',
    e:`Gewinn vor kalk. Zinsen = ${f2(gnach)} + ${f2(z)} = ${f2(gnach+z)}. Jährlicher Rückfluss = ${f2(gnach+z)} + ${f2(afa)} = ${f2(rueck)}. Amortisationsdauer = ${f2(ak)} ÷ ${f2(rueck)} = ${yrs(d)}.`};
});
add('st-krit','stat',3,'rechnen',()=>{
  for(;;){
    const fa=pick([30000,36000,40000]),fb=fa+pick([12000,18000,24000]),va=pick([30,32,35]),vb=va-pick([4,6,8]);
    const x=(fb-fa)/(va-vb);if(!Number.isInteger(x))continue;
    return{q:`Anlage A: fixe Kosten ${e0(fa)} pro Jahr, variable Kosten ${nf(va,2)} € je Stück. Anlage B: fixe Kosten ${e0(fb)} pro Jahr, variable Kosten ${nf(vb,2)} € je Stück. Ab welcher Jahresmenge ist Anlage B kostengünstiger?`,
      ...numOpts(x,[(fb-fa)/va,(fb+fa)/(va+vb),(fb-fa)/(va+vb)],v=>n0(r2(v))+' Stück'),
      h:'Setze die Gesamtkosten beider Anlagen gleich und löse nach der Menge auf.',
      e:`Gleichsetzen: ${f2(fa)} + ${f2(va)}·x = ${f2(fb)} + ${f2(vb)}·x. Daraus x = (${f2(fb)} − ${f2(fa)}) ÷ (${f2(va)} − ${f2(vb)}) = ${n0(x)} Stück. Darüber ist B günstiger (niedrigere variable Kosten gleichen die höheren Fixkosten aus).`};
  }
});
S('st-grenz-kvr','stat',2,'wissen','Welche Einschränkung gilt für die Kostenvergleichsrechnung?',
  'Sie berücksichtigt keine Erlöse und eignet sich daher nur für Alternativen mit gleichen Erlösen',
  ['Sie berücksichtigt die kalkulatorischen Zinsen nicht','Sie ist nur bei Fremdfinanzierung anwendbar'],
  'Welche Größe fehlt in der Rechnung, wenn nur Kosten verglichen werden?',
  'Die Kostenvergleichsrechnung vergleicht nur Kosten pro Periode (oder je Stück). Unterscheiden sich die Erlöse der Alternativen, ist sie nicht aussagekräftig. Dann nimmt man die Gewinnvergleichsrechnung.');
S('st-grenz-gvr','stat',2,'wissen','Welchen Vorteil hat die Gewinnvergleichsrechnung gegenüber der Kostenvergleichsrechnung?',
  'Sie berücksichtigt auch unterschiedliche Erlöse der Alternativen',
  ['Sie berücksichtigt den Zeitwert des Geldes exakt','Sie vergleicht ausschließlich die Anschaffungskosten'],
  'Gewinn = Erlöse − Kosten.',
  'Die Gewinnvergleichsrechnung bezieht neben den Kosten die Erlöse ein. Wie alle statischen Verfahren rechnet sie mit Durchschnittswerten einer Periode.');
S('st-grenz-am','stat',2,'wissen','Was ist eine zentrale Schwäche der Amortisationsrechnung?',
  'Gewinne nach dem Rückfluss des eingesetzten Kapitals bleiben unberücksichtigt',
  ['Sie berücksichtigt die Anschaffungskosten nicht','Sie kann nur für Finanzinvestitionen verwendet werden'],
  'Was passiert in der Rechnung mit den Jahren nach der Amortisation?',
  'Die Amortisationsdauer zeigt nur, wann das Kapital zurückgeflossen ist (Risikoabschätzung). Ein langfristig sehr gewinnbringendes Projekt kann dadurch schlechter erscheinen als es ist.');
S('st-grenz-stat','stat',3,'wissen','Welche Grenze haben alle statischen Investitionsrechenverfahren gemeinsam?',
  'Sie rechnen mit Durchschnittswerten einer Periode und beachten den zeitlichen Anfall der Zahlungen nicht',
  ['Sie sind nur für Unternehmen ab 250 Beschäftigten zulässig','Sie berücksichtigen Zinseszinseffekte genauer als dynamische Verfahren'],
  'Zählt es, ob eine Einzahlung im ersten oder im fünften Jahr kommt?',
  'Statische Verfahren sind einfach und schnell, vernachlässigen aber den Zeitwert des Geldes und Schwankungen über die Nutzungsdauer. Für genauere Aussagen nutzt man dynamische Verfahren.');
S('st-rent-wis','stat',2,'wissen','Wozu dient die Rentabilitätsrechnung?',
  'Die Verzinsung des durchschnittlich gebundenen Kapitals wird mit einer geforderten Mindestverzinsung verglichen',
  ['Es wird berechnet, wie viele Stück produziert werden müssen','Es wird der Zeitpunkt bestimmt, an dem der Gewinn am höchsten ist'],
  'Rentabilität ist eine Verzinsung in Prozent.',
  'Rentabilität = Gewinn vor kalkulatorischen Zinsen ÷ Ø gebundenes Kapital × 100. Eine Investition ist vorteilhaft, wenn sie mindestens die geforderte Verzinsung erreicht.');
add('st-rent-ent','stat',3,'beurteilung',()=>{
  const r=pick([5.5,6.5,7.5,9.5,11.5,12.5]),m=pick([6,8,10]);
  const gut=r>=m;
  const o=txtOpts(
    gut?`Die Investition ist vorteilhaft, weil die Rentabilität die Mindestverzinsung von ${pct(m)} übertrifft`:`Die Investition ist nicht vorteilhaft, weil die Rentabilität unter der Mindestverzinsung von ${pct(m)} liegt`,
    [gut?`Die Investition ist nicht vorteilhaft, weil eine Rentabilität über ${pct(m)} auf zu hohe Kapitalbindung hindeutet`:`Die Investition ist vorteilhaft, weil jede positive Rentabilität ausreicht`,
     'Aus der Rentabilität allein lässt sich nie eine Entscheidung ableiten']);
  return{q:`Eine Anlage erzielt eine Rentabilität von ${pct(r)}. Das Unternehmen fordert eine Mindestverzinsung von ${pct(m)}. Welche Entscheidung ist fachlich begründet?`,...o,
    h:'Vergleiche den berechneten Wert mit der geforderten Verzinsung.',
    e:`Rentabilität (${pct(r)}) ${gut?'≥':'<'} Mindestverzinsung (${pct(m)}). Daher ist die Investition ${gut?'vorteilhaft':'nach diesem Verfahren abzulehnen'}. Ergänzend sollten Risiko und weitere Verfahren betrachtet werden.`};
});
add('st-am-ent','stat',3,'beurteilung',()=>{
  const a=pick([2.5,3,3.5]),b=a+pick([1.5,2,2.5]),nd=pick([8,10]);
  const o=txtOpts(
    `Anlage A, weil das Kapital schneller zurückfließt und das Risiko geringer ist; Gewinne nach der Amortisation sind aber nicht berücksichtigt`,
    [`Anlage B, weil eine längere Amortisationsdauer immer einen höheren Gesamtgewinn bedeutet`,`Beide gleich, da die Nutzungsdauer ${nd} Jahre beträgt und die Amortisationsdauer keine Aussage erlaubt`]);
  return{q:`Zwei Anlagen mit gleicher Nutzungsdauer (${nd} Jahre) haben die Amortisationsdauern: Anlage A ${yrs(a)}, Anlage B ${yrs(b)}. Welche Aussage ist fachlich begründet?`,...o,
    h:'Was sagt die Amortisationsdauer über Kapitalbindung und Risiko aus, und was sagt sie nicht?',
    e:'Eine kürzere Amortisationsdauer bedeutet schnelleren Kapitalrückfluss und geringeres Risiko. Wie viel Gewinn danach noch anfällt, zeigt das Verfahren nicht. Daher sollte man es mit der Rentabilitäts- oder Gewinnvergleichsrechnung ergänzen.'};
});

/* ---- Fallbeispiel 1: Kosten- und Gewinnvergleich ---- */
add('case-kvr','stat',3,'fall',()=>{
  const A=machine(),B=machine();
  const x=pick([3000,4000,5000]);
  const KA=A.kfix+A.kv*x,KB=B.kfix+B.kv*x;
  if(Math.abs(KA-KB)/Math.min(KA,KB)<.03)return null;
  const p=Math.ceil(Math.max(KA,KB)/x)+pick([5,8,10]);
  const GA=p*x-KA,GB=p*x-KB;
  const cs=['Zwei Anlagen stehen zur Wahl. Die Zinsen werden auf das durchschnittlich gebundene Kapital (Anschaffungskosten) berechnet, abgeschrieben wird vom Wiederbeschaffungswert.',
    mTxt('A',A),mTxt('B',B),`Geplanter Absatz: ${n0(x)} Stück pro Jahr zum Preis von ${nf(p,2)} € je Stück.`].join('\n');
  const afaAK=(m)=>afaOf(m.ak,m.rw,m.nd);
  const q1={case:cs,q:'Wie hoch sind die kalkulatorische Abschreibung und die kalkulatorischen Zinsen der Anlage A zusammen (pro Jahr)?',
    ...numOpts(A.afa+A.z,[afaAK(A)+A.z,A.afa+A.ak*A.i/100,A.afa+avgCap(A.wbk,A.rw)*A.i/100],eur),
    h:'AfA: Wiederbeschaffungskosten minus Restwert, geteilt durch die Nutzungsdauer. Zinsen: Ø gebundenes Kapital (aus den Anschaffungskosten) mal Zinssatz.',
    e:`AfA = (${f2(A.wbk)} − ${f2(A.rw)}) ÷ ${A.nd} = ${f2(A.afa)}. Ø Kapital = (${f2(A.ak)} + ${f2(A.rw)}) ÷ 2 = ${f2(A.avg)}; Zinsen = ${f2(A.avg)} × ${A.i} % = ${f2(A.z)}. Zusammen: ${eur(A.afa+A.z)}.`};
  const q2={case:cs,q:'Wie hoch sind die gesamten Kosten der Anlage B pro Jahr?',
    ...numOpts(KB,[KB-B.z,B.afa+B.z+B.kv*x,KB-B.afa],eur),
    h:'Alle fixen Kosten (AfA, Zinsen, sonstige) plus variable Kosten mal Menge.',
    e:`Fixkosten B = ${f2(B.afa)} + ${f2(B.z)} + ${f2(B.fix)} = ${f2(B.kfix)}. Variable Kosten = ${n0(x)} × ${f2(B.kv)} = ${f2(B.kv*x)}. Gesamtkosten = ${eur(KB)}.`};
  const q3={case:cs,q:'Wie hoch ist der Gewinn der Anlage A pro Jahr?',
    ...numOpts(GA,[p*x-(KA-A.z),p*x-A.kv*x,GA+A.z+A.afa],eur),
    h:'Erlöse minus die Gesamtkosten der Anlage A (inklusive kalkulatorischer Zinsen).',
    e:`Erlöse = ${n0(x)} × ${f2(p)} = ${f2(p*x)}. Gesamtkosten A = ${f2(A.kfix)} + ${f2(A.kv*x)} = ${f2(KA)}. Gewinn A = ${eur(GA)}. Zum Vergleich: Gewinn B = ${eur(GB)}.`};
  const better=GA>GB?'A':'B',other=better==='A'?'B':'A',gb=Math.max(GA,GB),go=Math.min(GA,GB);
  const q4={case:cs,q:'Welche Anlage sollte nach der Gewinnvergleichsrechnung gewählt werden? (Begründe fachlich.)',
    ...txtOpts(`Anlage ${better}, weil ihr Gewinn (${eur(gb)}) höher ist als der von Anlage ${other} (${eur(go)})`,
      [`Anlage ${other}, weil ihr Gewinn (${eur(gb)}) höher ist als der von Anlage ${better} (${eur(go)})`,`Beide Anlagen sind gleichwertig, da sie dieselbe Menge produzieren`]),
    h:'Bei gleichen Erlösen entscheidet der höhere Gewinn, also die niedrigeren Gesamtkosten.',
    e:`Gewinn A = ${eur(GA)}, Gewinn B = ${eur(GB)}. Anlage ${better} ist vorzuziehen. Die Aussagekraft ist begrenzt: Es wird mit Durchschnittswerten gerechnet, der Zeitpunkt der Zahlungen und das Risiko bleiben unberücksichtigt.`};
  return{chain:[q1,q2,q3,q4]};
});
/* ---- Fallbeispiel 2: Rentabilität und Amortisation ---- */
add('case-rent','stat',3,'fall',()=>{
  const ak=pick([160000,200000,240000]),rw=pick([20000,40000]),nd=pick([5,8,10]);
  if(!Number.isInteger((ak-rw)/nd))return null;
  const afa=(ak-rw)/nd,avg=avgCap(ak,rw),Kfix=pick([20000,24000,30000]),Kvar=pick([60000,72000,90000]);
  const gv=pick([20000,24000,28000,32000]),E=gv+afa+Kfix+Kvar,mind=pick([8,10,12]);
  const R_=gv/avg*100,rueck=gv+afa,dau=ak/rueck;
  const cs=`Ein Unternehmen prüft eine Investition: Anschaffungskosten ${e0(ak)} (gleich den Wiederbeschaffungskosten), Restwert ${e0(rw)}, Nutzungsdauer ${nd} Jahre. Pro Jahr: Erlöse ${e0(E)}, sonstige fixe Kosten ${e0(Kfix)}, variable Kosten ${e0(Kvar)}. Die kalkulatorische Abschreibung ist in den Kosten noch nicht enthalten. Kalkulatorische Zinsen bleiben bei der Gewinnermittlung außer Betracht (Gewinn vor kalkulatorischen Zinsen). Geforderte Mindestverzinsung: ${pct(mind)}.`;
  const q1={case:cs,q:'Wie hoch ist der jährliche Gewinn vor kalkulatorischen Zinsen?',...numOpts(gv,[gv+afa,E-Kfix-Kvar,gv-afa],eur),
    h:'Erlöse minus alle Kosten, auch die kalkulatorische Abschreibung.',
    e:`AfA = (${f2(ak)} − ${f2(rw)}) ÷ ${nd} = ${f2(afa)}. Gewinn vor kalk. Zinsen = ${f2(E)} − ${f2(afa)} − ${f2(Kfix)} − ${f2(Kvar)} = ${eur(gv)}.`};
  const q2={case:cs,q:'Wie hoch ist die Rentabilität der Investition?',...numOpts(R_,[gv/ak*100,(gv+afa)/avg*100,gv/rueck*100],pct),
    h:'Gewinn vor kalkulatorischen Zinsen durch das durchschnittlich gebundene Kapital.',
    e:`Ø Kapital = (${f2(ak)} + ${f2(rw)}) ÷ 2 = ${f2(avg)}. Rentabilität = ${f2(gv)} ÷ ${f2(avg)} × 100 = ${pct(R_)}.`};
  const q3={case:cs,q:'Nach wie vielen Jahren amortisiert sich die Investition?',...numOpts(dau,[ak/gv,ak/afa,(ak-rw)/rueck],yrs),
    h:'Jährlicher Rückfluss = Gewinn vor kalkulatorischen Zinsen + kalkulatorische Abschreibung.',
    e:`Rückfluss = ${f2(gv)} + ${f2(afa)} = ${f2(rueck)}. Amortisationsdauer = ${f2(ak)} ÷ ${f2(rueck)} = ${yrs(dau)}.`};
  const gut=R_>=mind;
  const q4={case:cs,q:'Beurteile die Investition mit beiden Ergebnissen.',
    ...txtOpts(
      gut?`Die Rentabilität (${pct(R_)}) erreicht die Mindestverzinsung, und das Kapital fließt nach ${yrs(dau)} zurück (Nutzungsdauer ${nd} Jahre). Die Investition ist vorteilhaft.`:`Die Rentabilität (${pct(R_)}) verfehlt die Mindestverzinsung von ${pct(mind)}. Auch wenn das Kapital nach ${yrs(dau)} zurückfließt, ist die Investition nach diesem Kriterium nicht vorteilhaft.`,
      [gut?`Die Rentabilität (${pct(R_)}) liegt über der Mindestverzinsung, daher ist die Investition abzulehnen.`:`Die Amortisationsdauer ist kürzer als die Nutzungsdauer, daher ist die Rentabilität unwichtig und die Investition vorteilhaft.`,
       'Aus beiden Kennzahlen kann keine Entscheidung abgeleitet werden, weil statische Verfahren nie aussagekräftig sind.']),
    h:'Vergleiche die Rentabilität mit der Mindestverzinsung und die Amortisationsdauer mit der Nutzungsdauer.',
    e:`Rentabilität ${pct(R_)} ${gut?'≥':'<'} ${pct(mind)}; Amortisation ${yrs(dau)} bei ${nd} Jahren Nutzungsdauer. Statische Verfahren liefern gute Anhaltspunkte, sollten aber um Risiko und dynamische Verfahren ergänzt werden.`};
  return{chain:[q1,q2,q3,q4]};
});

/* =================== BILANZKENNZAHLEN =================== */
function bilanz(){
  for(let t=0;t<500;t++){
    const u=10000,AV=ri(40,80)*u,V=ri(10,30)*u,F=ri(8,25)*u,Z=ri(2,12)*u,S_=AV+V+F+Z;
    const EK=Math.round(S_*pick([.2,.25,.3,.35,.4])/u)*u,lFK=ri(8,40)*u,kFK=S_-EK-lFK;
    if(kFK<10*u)continue;
    const UV=V+F+Z,FK=lFK+kFK;
    const k={AV,V,F,Z,EK,lFK,kFK,S:S_,UV,FK,dg1:EK/AV*100,dg2:(EK+lFK)/AV*100,l1:Z/kFK*100,l2:(Z+F)/kFK*100,l3:UV/kFK*100,vg:FK/EK*100};
    if(Math.abs(k.dg2-100)<8||Math.abs(k.l2-100)<8)continue;
    const vals=[k.dg1,k.dg2,k.l1,k.l2,k.l3,k.vg].map(v=>f2(v));if(new Set(vals).size<6)continue;
    return k;
  }
  return null;
}
const bTxt=k=>`Bilanz zum 31.12. (in €): Anlagevermögen ${n0(k.AV)}; Vorräte ${n0(k.V)}; Forderungen ${n0(k.F)}; Flüssige Mittel ${n0(k.Z)}; Eigenkapital ${n0(k.EK)}; langfristiges Fremdkapital ${n0(k.lFK)}; kurzfristiges Fremdkapital ${n0(k.kFK)}.`;
const KZ=[
  ['kz-dg1',1,'Deckungsgrad I',k=>k.dg1,k=>[k.dg2,k.EK/k.S*100,k.AV/k.EK*100],'Deckungsgrad I = Eigenkapital ÷ Anlagevermögen × 100.',k=>`Deckungsgrad I = ${n0(k.EK)} ÷ ${n0(k.AV)} × 100 = ${pct(k.dg1)}. Er zeigt, wie viel des Anlagevermögens durch Eigenkapital gedeckt ist.`],
  ['kz-dg2',2,'Deckungsgrad II',k=>k.dg2,k=>[k.dg1,(k.EK+k.kFK)/k.AV*100,(k.EK+k.lFK)/k.S*100],'Deckungsgrad II = (Eigenkapital + langfristiges Fremdkapital) ÷ Anlagevermögen × 100.',k=>`Deckungsgrad II = (${n0(k.EK)} + ${n0(k.lFK)}) ÷ ${n0(k.AV)} × 100 = ${pct(k.dg2)}. Richtwert (goldene Bilanzregel): mindestens 100 %.`],
  ['kz-l1',1,'Liquiditätsgrad I',k=>k.l1,k=>[k.l2,k.Z/k.FK*100,k.Z/k.lFK*100],'Liquidität I = Flüssige Mittel ÷ kurzfristiges Fremdkapital × 100.',k=>`Liquidität I = ${n0(k.Z)} ÷ ${n0(k.kFK)} × 100 = ${pct(k.l1)}.`],
  ['kz-l2',2,'Liquiditätsgrad II',k=>k.l2,k=>[k.l1,k.UV/k.kFK*100,(k.Z+k.F)/k.FK*100],'Liquidität II = (Flüssige Mittel + Forderungen) ÷ kurzfristiges Fremdkapital × 100.',k=>`Liquidität II = (${n0(k.Z)} + ${n0(k.F)}) ÷ ${n0(k.kFK)} × 100 = ${pct(k.l2)}. Richtwert: mindestens 100 %.`],
  ['kz-l3',2,'Liquiditätsgrad III',k=>k.l3,k=>[k.l2,k.UV/k.FK*100,(k.Z+k.V)/k.kFK*100],'Liquidität III = Umlaufvermögen (Vorräte + Forderungen + Flüssige Mittel) ÷ kurzfristiges Fremdkapital × 100.',k=>`Liquidität III = (${n0(k.V)} + ${n0(k.F)} + ${n0(k.Z)}) ÷ ${n0(k.kFK)} × 100 = ${pct(k.l3)}. Richtwert: mindestens etwa 120 %.`],
  ['kz-vg',2,'Verschuldungsgrad',k=>k.vg,k=>[k.EK/k.FK*100,k.FK/k.S*100,k.kFK/k.EK*100],'Verschuldungsgrad = Fremdkapital (langfristig + kurzfristig) ÷ Eigenkapital × 100.',k=>`Verschuldungsgrad = (${n0(k.lFK)} + ${n0(k.kFK)}) ÷ ${n0(k.EK)} × 100 = ${pct(k.vg)}. Je höher, desto abhängiger ist das Unternehmen von Gläubigern.`]
];
KZ.forEach(([id,d,name,val,wr,h,e])=>add(id,'kz',d,'rechnen',()=>{
  const k=bilanz();if(!k)return null;
  return{q:`${bTxt(k)} Berechne den ${name}.`,...numOpts(val(k),wr(k),pct),h,e:e(k)};
}));
S('kz-gold','kz',1,'wissen','Was besagt die goldene Bilanzregel?',
  'Langfristig gebundenes Vermögen soll durch langfristig verfügbares Kapital finanziert sein',
  ['Das Eigenkapital muss immer mindestens doppelt so hoch sein wie das Fremdkapital','Kurzfristige Schulden dürfen nie höher sein als der Gewinn'],
  'Fristen müssen zueinander passen: lange Bindung, langes Kapital.',
  'Die goldene Bilanzregel verlangt Fristenkongruenz. Sie wird mit dem Deckungsgrad II geprüft: (Eigenkapital + langfristiges Fremdkapital) ÷ Anlagevermögen soll mindestens 100 % betragen.');
S('kz-richt','kz',1,'wissen','Welcher Richtwert gilt üblicherweise für den Deckungsgrad II?',
  'Mindestens 100 %',['Höchstens 50 %','Mindestens 300 %'],
  'Das Anlagevermögen soll vollständig durch langfristiges Kapital gedeckt sein.',
  'Ein Deckungsgrad II von mindestens 100 % bedeutet: Das gesamte Anlagevermögen ist durch Eigenkapital und langfristiges Fremdkapital finanziert.');
S('kz-liq-richt','kz',1,'wissen','Welcher Richtwert gilt üblicherweise für die Liquidität II (Liquidität 2. Grades)?',
  'Mindestens 100 %',['Höchstens 20 %','Mindestens 500 %'],
  'Flüssige Mittel und Forderungen sollen die kurzfristigen Schulden decken.',
  'Bei einer Liquidität II unter 100 % reichen flüssige Mittel und Forderungen nicht aus, um das kurzfristige Fremdkapital zu begleichen. Dann kann das Unternehmen auf den Verkauf von Vorräten angewiesen sein.');
add('kz-interp','kz',3,'beurteilung',()=>{
  const k=pick(['dg2','l2','vg']);
  if(k==='dg2'){const v=pick([78,85,92,112,124,138]),ok=v>=100;
    return{q:`Ein Unternehmen hat einen Deckungsgrad II von ${pct(v)}. Wie ist das zu beurteilen?`,
      ...txtOpts(ok?'Die goldene Bilanzregel ist erfüllt: Das Anlagevermögen ist langfristig finanziert':'Die goldene Bilanzregel ist verletzt: Ein Teil des Anlagevermögens ist kurzfristig finanziert, es droht ein Liquiditätsengpass',
        [ok?'Die goldene Bilanzregel ist verletzt, weil der Wert über 100 % liegt':'Die goldene Bilanzregel ist erfüllt, da der Wert unter 100 % liegt','Der Wert sagt nichts über die Finanzierung des Anlagevermögens aus']),
      h:'Vergleiche mit dem Richtwert von 100 %.',e:`Deckungsgrad II ${ok?'≥':'<'} 100 %. ${ok?'Langfristiges Vermögen wird mit langfristigem Kapital finanziert.':'Läuft kurzfristiges Kapital aus, muss anlagegebundenes Vermögen verkauft oder neu finanziert werden.'}`};}
  if(k==='l2'){const v=pick([62,74,88,106,135,150]),ok=v>=100;
    return{q:`Die Liquidität II (Liquiditätsgrad 2) eines Unternehmens beträgt ${pct(v)}. Welche Aussage trifft zu?`,
      ...txtOpts(ok?'Die kurzfristigen Verbindlichkeiten sind durch flüssige Mittel und Forderungen gedeckt, die Zahlungsfähigkeit ist gesichert':'Flüssige Mittel und Forderungen decken die kurzfristigen Verbindlichkeiten nicht, Zahlungsschwierigkeiten sind möglich',
        [ok?'Die Liquidität ist zu hoch und bedeutet automatisch Zahlungsunfähigkeit':'Die Liquidität ist ausreichend, da sie größer als 0 % ist','Die Kennzahl misst nur die Verschuldung des Unternehmens']),
      h:'Richtwert für Liquidität II: mindestens 100 %.',e:`Liquidität II ${ok?'≥':'<'} 100 %. ${ok?'Hohe Werte sichern die Zahlungsfähigkeit, können aber auf ungenutzte Mittel hinweisen (Zielkonflikt mit der Rentabilität).':'Ein Wert unter 100 % ist ein Warnsignal.'}`};}
  const v=pick([60,95,140,320,410]),ok=v<=200;
  return{q:`Ein Unternehmen hat einen Verschuldungsgrad von ${pct(v)}. Wie ist das zu beurteilen?`,
    ...txtOpts(ok?'Das Fremdkapital ist im üblichen Rahmen (höchstens etwa das Doppelte des Eigenkapitals), die Abhängigkeit von Gläubigern ist gering bis mäßig':'Das Fremdkapital ist sehr hoch (mehr als das Doppelte des Eigenkapitals): hohe Abhängigkeit von Gläubigern, geringere Kreditwürdigkeit',
      [ok?'Der Wert ist zu hoch, weil Eigenkapital immer größer als Fremdkapital sein muss':'Der Wert ist unproblematisch, da hohe Verschuldung immer die Rentabilität sichert','Der Verschuldungsgrad misst die Zahlungsfähigkeit innerhalb eines Monats']),
    h:'Verschuldungsgrad = Fremdkapital ÷ Eigenkapital. Üblicher Richtwert: höchstens etwa 200 %.',e:`Bei ${pct(v)} entspricht das Fremdkapital dem ${nf(v/100,2)}-fachen des Eigenkapitals. Richtwerte weichen je nach Branche und Lehrbuch leicht ab.`};
});
/* ---- Fallbeispiel 3: Bilanzanalyse ---- */
add('case-bilanz','kz',3,'fall',()=>{
  const k=bilanz();if(!k)return null;
  const cs=bTxt(k);
  const q1={case:cs,q:'Wie hoch ist der Deckungsgrad II?',...numOpts(k.dg2,[k.dg1,(k.EK+k.kFK)/k.AV*100,(k.EK+k.lFK)/k.S*100],pct),
    h:'(Eigenkapital + langfristiges Fremdkapital) ÷ Anlagevermögen × 100.',e:`Deckungsgrad II = (${n0(k.EK)} + ${n0(k.lFK)}) ÷ ${n0(k.AV)} × 100 = ${pct(k.dg2)}.`};
  const q2={case:cs,q:'Wie hoch ist die Liquidität II?',...numOpts(k.l2,[k.l1,k.UV/k.kFK*100,(k.Z+k.F)/k.FK*100],pct),
    h:'(Flüssige Mittel + Forderungen) ÷ kurzfristiges Fremdkapital × 100.',e:`Liquidität II = (${n0(k.Z)} + ${n0(k.F)}) ÷ ${n0(k.kFK)} × 100 = ${pct(k.l2)}.`};
  const dOk=k.dg2>=100,lOk=k.l2>=100;
  const d=b=>b?'erfüllt':'verfehlt',l=b=>b?'ausreichend':'zu niedrig';
  const q3={case:cs,q:'Welche Beurteilung der finanziellen Situation ist zutreffend?',
    ...txtOpts(`Die goldene Bilanzregel ist ${d(dOk)} (Deckungsgrad II ${pct(k.dg2)}), die Liquidität II ist ${l(lOk)} (${pct(k.l2)}).`,
      [`Die goldene Bilanzregel ist ${d(!dOk)} (Deckungsgrad II ${pct(k.dg2)}), die Liquidität II ist ${l(lOk)} (${pct(k.l2)}).`,`Die goldene Bilanzregel ist ${d(dOk)} (Deckungsgrad II ${pct(k.dg2)}), die Liquidität II ist ${l(!lOk)} (${pct(k.l2)}).`]),
    h:'Richtwerte: Deckungsgrad II mindestens 100 %, Liquidität II mindestens 100 %.',
    e:`Deckungsgrad II ${pct(k.dg2)} ${dOk?'≥':'<'} 100 %, Liquidität II ${pct(k.l2)} ${lOk?'≥':'<'} 100 %. Eine Gesamtbeurteilung bezieht außerdem den Verschuldungsgrad (${pct(k.vg)}) und die Branche ein.`};
  return{chain:[q1,q2,q3]};
});

/* =================== FINANZIERUNG =================== */
S('fin-ek-fk','fin',1,'wissen','Welche Finanzierungsform ist eine Eigenfinanzierung?',
  'Die Gesellschafter zahlen zusätzliche Einlagen in das Unternehmen ein',
  ['Das Unternehmen nimmt ein Bankdarlehen auf','Das Unternehmen gibt eine Anleihe aus'],
  'Eigenkapital kommt von den Eigentümern und ist nicht zurückzuzahlen.',
  'Eigenfinanzierung führt dem Unternehmen Eigenkapital zu (Einlagen, Gewinnthesaurierung). Darlehen und Anleihen sind Fremdkapital, das zurückgezahlt werden muss.');
add('fin-art','fin',1,'fall',()=>{
  const L=[
    ['Der Gewinn wird nicht ausgeschüttet, sondern im Unternehmen einbehalten.','Selbstfinanzierung'],
    ['Zwei neue Gesellschafter bringen zusammen 300.000 € in die GmbH ein.','Beteiligungsfinanzierung'],
    ['Das Unternehmen nimmt bei der Bank ein Investitionsdarlehen auf.','Kreditfinanzierung'],
    ['Das Unternehmen bildet Pensionsrückstellungen, die erst in vielen Jahren ausgezahlt werden.','Rückstellungsfinanzierung']];
  const c=pick(L),others=shuf(L.filter(x=>x[1]!==c[1]).map(x=>x[1])).slice(0,2),o=shuf([c[1],...others]);
  return{q:`Welche Finanzierungsart liegt vor? ${c[0]}`,o,a:o.indexOf(c[1]),h:'Woher kommt das Geld: von außen oder aus dem Betrieb? Eigentümer oder Gläubiger?',
    e:`${c[1]}. Beteiligungs- und Kreditfinanzierung sind Außenfinanzierung (Kapital kommt von außen). Selbst- und Rückstellungsfinanzierung sind Innenfinanzierung (Mittel stammen aus dem Umsatzprozess).`};
});
add('fin-2d','fin',2,'wissen',()=>{
  const L={Selbstfinanzierung:'Innenfinanzierung und Eigenfinanzierung',Beteiligungsfinanzierung:'Außenfinanzierung und Eigenfinanzierung',Kreditfinanzierung:'Außenfinanzierung und Fremdfinanzierung',Rückstellungsfinanzierung:'Innenfinanzierung mit Fremdkapitalcharakter'};
  const name=pick(Object.keys(L)),right=L[name],wrongs=shuf(Object.keys(L).filter(x=>x!==name).map(x=>L[x])).slice(0,2),o=shuf([right,...wrongs]);
  return{q:`Wie ist die ${name} einzuordnen?`,o,a:o.indexOf(right),h:'Zwei Fragen: Von wo kommt das Kapital (innen/außen) und wem gehört es (Eigentümer/Gläubiger)?',
    e:`${name} = ${right}. Außen/innen beschreibt die Mittelherkunft, Eigen/Fremd die Rechtsstellung der Kapitalgeber.`};
});
S('fin-selbst','fin',2,'wissen','Wie unterscheiden sich offene und stille Selbstfinanzierung?',
  'Offen: Gewinne werden als Rücklagen in der Bilanz einbehalten; still: Gewinne werden durch Unterbewertung von Vermögen oder Überbewertung von Schulden verdeckt',
  ['Offen: Gewinne werden an die Gesellschafter ausgezahlt; still: sie werden an die Bank überwiesen','Offen: Das Geld kommt von außen; still: Das Geld stammt aus dem Verkauf von Anleihen'],
  'Offen heißt: Man sieht es in der Bilanz.',
  'Offene Selbstfinanzierung: Gewinnrücklagen in der Bilanz. Stille Selbstfinanzierung: stille Reserven durch niedrige Bewertung, wodurch Gewinn und Steuern sinken und Mittel im Unternehmen bleiben.');
S('fin-rst','fin',3,'wissen','Warum entsteht bei der Rückstellungsfinanzierung ein Finanzierungseffekt?',
  'Der Aufwand mindert den Gewinn, die Auszahlung erfolgt erst später, und die Mittel bleiben bis dahin im Unternehmen',
  ['Die Bank überweist bei der Bildung der Rückstellung Geld an das Unternehmen','Rückstellungen erhöhen das Eigenkapital und werden nie ausgezahlt'],
  'Wann wird der Aufwand gebucht, und wann fließt das Geld tatsächlich ab?',
  'Bei der Bildung wird Aufwand gebucht, ohne dass sofort Geld abfließt. Gewinn, Steuern und mögliche Ausschüttungen sinken, die Mittel stehen bis zur Auszahlung zur Verfügung.');
S('fin-bet','fin',1,'wissen','Welche Aussage zur Beteiligungsfinanzierung ist richtig?',
  'Die neuen Gesellschafter erhalten Anspruch auf Gewinnanteile und häufig Mitspracherechte, das Kapital muss nicht zurückgezahlt werden',
  ['Das Kapital ist zu einem festen Termin mit Zinsen zurückzuzahlen','Sie zählt zur Innenfinanzierung'],
  'Es geht um Eigenkapital von außen.','Bei der Beteiligungsfinanzierung wird Eigenkapital von außen zugeführt. Es gibt keine Rückzahlungspflicht, dafür Mitsprache und Gewinnbeteiligung.');
S('fin-kred','fin',1,'wissen','Was kennzeichnet die Kreditfinanzierung?',
  'Die Gläubiger haben Anspruch auf Zinsen und Rückzahlung, aber keine Beteiligung an der Geschäftsführung',
  ['Die Gläubiger werden Miteigentümer des Unternehmens','Es entstehen keine Zinskosten, weil das Kapital nur geliehen ist'],
  'Gläubiger leihen Geld, Eigentümer haften mit Kapital.','Kreditgeber sind Gläubiger: Zinsen und Tilgung sind unabhängig vom Gewinn zu zahlen, Mitspracherechte gibt es in der Regel nicht.');
S('fin-dreieck','fin',1,'wissen','Welche Ziele bilden das magische Dreieck der Finanzierung?',
  'Rentabilität, Liquidität und Sicherheit',['Kosten, Qualität und Zeit','Umsatz, Gewinn und Kapital'],
  'Es geht um Ertrag, Zahlungsfähigkeit und Risiko.','Rentabilität (hoher Ertrag auf das Kapital), Liquidität (jederzeitige Zahlungsfähigkeit) und Sicherheit (geringes Verlustrisiko) lassen sich nie gleichzeitig vollständig erreichen.');
add('fin-konflikt','fin',3,'beurteilung',()=>{
  const L=[['Ein Unternehmen hält dauerhaft sehr hohe Beträge auf dem Girokonto.','Liquidität und Rentabilität','Flüssige Mittel sichern die Zahlungsfähigkeit, bringen aber kaum Zinsen.'],
    ['Ein Unternehmen legt Geld in hochriskante Anlagen mit hoher Renditechance an.','Rentabilität und Sicherheit','Hohe Renditechancen sind meist mit höherem Verlustrisiko verbunden.'],
    ['Ein Unternehmen investiert sein gesamtes Geld in langfristig gebundene Beteiligungen mit hoher Verzinsung.','Liquidität und Rentabilität','Gebundenes Kapital rentiert gut, steht aber nicht kurzfristig für Zahlungen zur Verfügung.']];
  const c=pick(L),pairs=['Liquidität und Rentabilität','Rentabilität und Sicherheit','Liquidität und Umsatz'];
  const right=c[1],wrongs=pairs.filter(p=>p!==right);
  const o=shuf([right,...wrongs]);
  return{q:`${c[0]} Welcher Zielkonflikt des magischen Dreiecks steht im Vordergrund?`,o,a:o.indexOf(right),h:'Welches Ziel wird gestärkt und welches dadurch geschwächt?',e:`${right}: ${c[2]}`};
});
add('fin-entsch','fin',3,'beurteilung',()=>({
  q:'Ein junges Technologie-Unternehmen hat noch keine Gewinne, keine Sicherheiten und plant starkes Wachstum. Welche Finanzierung ist fachlich am besten begründet?',
  ...txtOpts('Beteiligungsfinanzierung, weil keine festen Zins- und Tilgungszahlungen anfallen und keine Sicherheiten verlangt werden',
    ['Kreditfinanzierung, weil Banken Unternehmen ohne Sicherheiten stets günstig finanzieren','Selbstfinanzierung, weil das Unternehmen bereits hohe Gewinne einbehalten kann']),
  h:'Welche Finanzierung belastet die Liquidität in der Wachstumsphase nicht und verlangt keine Sicherheiten?',
  e:'Ohne Gewinne ist Selbstfinanzierung nicht möglich, und ohne Sicherheiten sind Kredite kaum zu bekommen. Beteiligungskapital belastet die Liquidität nicht, kostet aber Mitspracherechte und Gewinnanteile.'}));
add('fin-selbstrech','fin',2,'rechnen',()=>{
  const g=pick([240000,300000,360000,420000]),a=pick([25,30,40,45]);
  const einb=g*(100-a)/100;
  return{q:`Ein Unternehmen erzielt einen Jahresüberschuss von ${e0(g)} und schüttet ${a} % davon an die Gesellschafter aus. Wie hoch ist der Betrag der Selbstfinanzierung?`,
    ...numOpts(einb,[g*a/100,g,g-a],eur),h:'Selbstfinanzierung = der nicht ausgeschüttete Teil des Gewinns.',
    e:`Einbehalten werden ${100-a} %: ${f2(g)} × ${100-a} % = ${eur(einb)}.`};
});

/* =================== DARLEHEN =================== */
S('dar-abz','dar',1,'wissen','Welche Aussage zum Abzahlungsdarlehen (Ratentilgung) ist richtig?',
  'Die Tilgungsraten sind gleich hoch, die Zinsen und damit die Annuität sinken von Jahr zu Jahr',
  ['Die Annuität ist konstant, der Tilgungsanteil steigt','Die Zinsen steigen, weil die Restschuld wächst'],
  'Was bleibt bei der Ratentilgung gleich?','Beim Abzahlungsdarlehen ist die Tilgung konstant (D ÷ n). Die Zinsen werden von der sinkenden Restschuld berechnet, daher nimmt die Annuität (Tilgung + Zinsen) ab.');
S('dar-ann','dar',1,'wissen','Welche Aussage zum Annuitätendarlehen ist richtig?',
  'Die Annuität ist konstant, der Zinsanteil sinkt und der Tilgungsanteil steigt',
  ['Die Tilgung ist konstant, die Annuität sinkt','Der Zinsanteil steigt von Jahr zu Jahr'],
  'Was bleibt bei der Annuität gleich: Rate oder Tilgung?','Annuität = Zinsen + Tilgung bleibt gleich. Da die Restschuld sinkt, sinken die Zinsen, und der Tilgungsanteil wächst (Tilgungsersparnis).');
S('dar-vergl','dar',2,'wissen','Bei gleichem Zinssatz, gleicher Laufzeit und gleichem Darlehensbetrag: Welche Darlehensart verursacht insgesamt niedrigere Zinskosten?',
  'Das Abzahlungsdarlehen, weil die Restschuld schneller sinkt',
  ['Das Annuitätendarlehen, weil die Rate gleich bleibt','Beide Darlehen verursachen immer exakt dieselben Zinskosten'],
  'Wann wird mehr getilgt, und auf welche Restschuld werden Zinsen berechnet?','Beim Abzahlungsdarlehen wird anfangs mehr getilgt. Die Restschuld und damit die Zinsen sinken schneller. Dafür ist die Anfangsbelastung höher.');
add('dar-abz-t','dar',1,'rechnen',()=>{
  const D=pick([60000,80000,120000,200000]),n=pick([4,5,8,10]),i=pick([4,5,6]);
  if(!Number.isInteger(D/n))return null;
  return{q:`Ein Abzahlungsdarlehen über ${e0(D)} wird in ${n} Jahren mit gleichbleibender Tilgung zurückgezahlt (Zinssatz ${i} %). Wie hoch ist die jährliche Tilgung?`,
    ...numOpts(D/n,[D*i/100,D/n+D*i/100,D/(n+1)],eur),h:'Bei der Ratentilgung wird der Darlehensbetrag gleichmäßig auf die Jahre verteilt.',e:`Tilgung = ${f2(D)} ÷ ${n} = ${eur(D/n)} pro Jahr.`};
});
add('dar-abz-z','dar',2,'rechnen',()=>{
  const D=pick([60000,80000,120000,200000]),n=pick([4,5,8,10]),i=pick([4,5,6]),k=ri(2,Math.min(n-1,4));
  if(!Number.isInteger(D/n))return null;
  const T=D/n,rs=D-(k-1)*T,z=rs*i/100;
  return{q:`Abzahlungsdarlehen über ${e0(D)}, Laufzeit ${n} Jahre, Zinssatz ${i} % (Zinsen auf die Restschuld zu Jahresbeginn). Wie hoch sind die Zinsen im ${k}. Jahr?`,
    ...numOpts(z,[D*i/100,(D-k*T)*i/100,rs*i/100+T],eur),h:`Welche Restschuld besteht zu Beginn des ${k}. Jahres, nachdem ${k-1} Raten getilgt wurden?`,
    e:`Tilgung ${f2(T)} pro Jahr. Restschuld zu Beginn Jahr ${k} = ${f2(D)} − ${k-1} × ${f2(T)} = ${f2(rs)}. Zinsen = ${f2(rs)} × ${i} % = ${eur(z)}.`};
});
add('dar-abz-a','dar',2,'rechnen',()=>{
  const D=pick([60000,80000,120000,200000]),n=pick([4,5,8,10]),i=pick([4,5,6]),k=ri(1,3);
  if(!Number.isInteger(D/n))return null;
  const T=D/n,rs=D-(k-1)*T,z=rs*i/100,A=T+z;
  return{q:`Abzahlungsdarlehen über ${e0(D)}, Laufzeit ${n} Jahre, Zinssatz ${i} %. Wie hoch ist die Annuität (Tilgung plus Zinsen) im ${k}. Jahr?`,
    ...numOpts(A,[T,D*i/100+T,z,(D-k*T)*i/100+T],eur),h:'Annuität = Tilgung + Zinsen auf die Restschuld zu Jahresbeginn.',
    e:`Tilgung = ${f2(T)}; Restschuld Jahresbeginn = ${f2(rs)}; Zinsen = ${f2(z)}. Annuität = ${f2(T)} + ${f2(z)} = ${eur(A)}.`};
});
add('dar-abz-ges','dar',3,'rechnen',()=>{
  const D=pick([60000,80000,120000,200000]),n=pick([4,5,8,10]),i=pick([4,5,6]);
  if(!Number.isInteger(D/n))return null;
  const rows=plan(D,i,n,'abz'),sum=rows.reduce((s,r)=>s+r.z,0);
  return{q:`Ein Abzahlungsdarlehen über ${e0(D)} hat eine Laufzeit von ${n} Jahren und einen Zinssatz von ${i} %. Wie hoch sind die gesamten Zinsen über die Laufzeit?`,
    ...numOpts(sum,[D*i/100*n,D*i/100*(n-1)/2,D*i/100*(n+1)],eur),h:'Erstelle die Zinsen jedes Jahres aus der jeweiligen Restschuld und addiere. Oder nutze: Zinsen insgesamt = D × i × (n + 1) ÷ 2.',
    e:`Gesamtzinsen = D × i × (n + 1) ÷ 2 = ${f2(D)} × ${i} % × ${n+1} ÷ 2 = ${eur(sum)}.`};
});
add('dar-ann-a','dar',2,'rechnen',()=>{
  const D=pick([50000,80000,100000,150000]),n=pick([5,6,8,10]),i=pick([4,5,6]);
  const A=r2(annuity(D,i,n));
  return{q:`Ein Annuitätendarlehen über ${e0(D)} wird in ${n} Jahren bei einem Zinssatz von ${i} % getilgt. Wie hoch ist die jährliche Annuität?`,
    ...numOpts(A,[D/n+D*i/100,(D+D*i/100*n)/n,D/n],eur),h:'A = D · (qⁿ · i) ÷ (qⁿ − 1) mit q = 1 + i. Rechne mit dem Taschenrechner.',
    e:`q = ${nf(1+i/100,2)}; qⁿ = ${nf(Math.pow(1+i/100,n),4)}. Annuität = ${f2(D)} × (${nf(Math.pow(1+i/100,n),4)} × ${nf(i/100,2)}) ÷ (${nf(Math.pow(1+i/100,n),4)} − 1) = ${eur(A)}.`};
});
add('dar-ann-t1','dar',2,'rechnen',()=>{
  const D=pick([50000,80000,100000,150000]),n=pick([5,6,8,10]),i=pick([4,5,6]);
  const A=r2(annuity(D,i,n)),z=r2(D*i/100),t=r2(A-z);
  return{q:`Ein Annuitätendarlehen über ${e0(D)} (Zinssatz ${i} %, Laufzeit ${n} Jahre) hat eine Annuität von ${eur(A)}. Wie hoch ist die Tilgung im 1. Jahr?`,
    ...numOpts(t,[A/n,D/n,A],eur),h:'Annuität = Zinsen + Tilgung. Wie hoch sind die Zinsen im ersten Jahr?',
    e:`Zinsen 1. Jahr = ${f2(D)} × ${i} % = ${f2(z)}. Tilgung = ${f2(A)} − ${f2(z)} = ${eur(t)}.`};
});
add('dar-ann-rs','dar',2,'rechnen',()=>{
  const D=pick([50000,80000,100000,150000]),n=pick([5,6,8,10]),i=pick([4,5,6]);
  const rows=plan(D,i,n,'ann'),r=rows[0];
  return{q:`Annuitätendarlehen über ${e0(D)}, Zinssatz ${i} %, Laufzeit ${n} Jahre, Annuität ${eur(r.a)}. Wie hoch ist die Restschuld nach dem 1. Jahr?`,
    ...numOpts(r.end,[D-r.a,D-D/n,D-r.z],eur),h:'Nur der Tilgungsanteil verringert die Restschuld, nicht die gesamte Annuität.',
    e:`Zinsen = ${f2(r.z)}, Tilgung = ${f2(r.a)} − ${f2(r.z)} = ${f2(r.t)}. Restschuld = ${f2(D)} − ${f2(r.t)} = ${eur(r.end)}.`};
});
add('dar-ann-t2','dar',3,'rechnen',()=>{
  const D=pick([50000,80000,100000,150000]),n=pick([6,8,10]),i=pick([4,5,6]);
  const rows=plan(D,i,n,'ann'),r1=rows[0],r2_=rows[1];
  return{q:`Ein Annuitätendarlehen über ${e0(D)} (Zinssatz ${i} %, Laufzeit ${n} Jahre) hat eine Annuität von ${eur(r1.a)} und im 1. Jahr eine Tilgung von ${eur(r1.t)}. Wie hoch ist die Tilgung im 2. Jahr?`,
    ...numOpts(r2_.t,[r1.t,r1.a-r1.z,r1.a-r2_.z-r2_.z],eur),h:'Die Zinsen im 2. Jahr werden von der Restschuld nach dem 1. Jahr berechnet.',
    e:`Restschuld nach Jahr 1 = ${f2(r1.end)}. Zinsen Jahr 2 = ${f2(r1.end)} × ${i} % = ${f2(r2_.z)}. Tilgung = ${f2(r1.a)} − ${f2(r2_.z)} = ${eur(r2_.t)}. Sie ist höher als im 1. Jahr (Tilgungsersparnis).`};
});
add('dar-disagio','dar',1,'rechnen',()=>{
  const D=pick([50000,80000,120000,200000]),d=pick([2,3,4,5]),a=D*(100-d)/100;
  return{q:`Ein Darlehen über ${e0(D)} wird mit einem Disagio von ${d} % ausgezahlt. Wie hoch ist der tatsächliche Auszahlungsbetrag?`,
    ...numOpts(a,[D*(100+d)/100,D*d/100,D-d],eur),h:'Das Disagio mindert den Auszahlungsbetrag, zurückzuzahlen ist aber der volle Nennbetrag.',
    e:`Disagio = ${f2(D)} × ${d} % = ${f2(D*d/100)}. Auszahlung = ${f2(D)} − ${f2(D*d/100)} = ${eur(a)}.`};
});
add('dar-disagio-rev','dar',3,'rechnen',()=>{
  const D=pick([100000,200000,250000]),d=pick([2,4,5]),need=D*(100-d)/100;
  return{q:`Ein Unternehmen benötigt für eine Investition einen tatsächlichen Auszahlungsbetrag von ${e0(need)}. Die Bank zahlt mit ${d} % Disagio aus. Auf welchen Darlehensbetrag (Nennbetrag) muss der Kredit lauten?`,
    ...numOpts(D,[need*(100+d)/100,need/(1+d/100),need+D*d/100],eur),
    h:`Der Auszahlungsbetrag entspricht ${100-d} % des Nennbetrags. Stelle nach dem Nennbetrag um.`,
    e:`Nennbetrag × ${100-d} % = ${f2(need)}. Nennbetrag = ${f2(need)} ÷ ${nf((100-d)/100,2)} = ${eur(D)}. (Nicht einfach ${d} % aufschlagen.)`};
});
add('dar-kosten','dar',3,'rechnen',()=>{
  for(;;){
    const D=pick([100000,200000]),n=pick([4,5]),iA=pick([4,5,6]),dA=pick([0,1,2]),iB=pick([3,4,5]),dB=pick([3,4,5]);
    const KA=D*iA/100*n+D*dA/100,KB=D*iB/100*n+D*dB/100;
    if(Math.abs(KA-KB)<500)continue;
    return{q:`Zwei Angebote für ein endfälliges Darlehen über ${e0(D)} mit ${n} Jahren Laufzeit (Zinsen jährlich gezahlt): Angebot A: ${iA} % Zinsen, ${dA} % Disagio. Angebot B: ${iB} % Zinsen, ${dB} % Disagio. Wie hoch sind die gesamten Kreditkosten (Zinsen plus Disagio) von Angebot A?`,
      ...numOpts(KA,[D*iA/100*n,D*iA/100*n+D*dA/100+D*iA/100,D*iA/100],eur),h:'Kreditkosten = Zinsen über die gesamte Laufzeit + Disagio in Euro.',
      e:`Zinsen = ${f2(D)} × ${iA} % × ${n} = ${f2(D*iA/100*n)}. Disagio = ${f2(D)} × ${dA} % = ${f2(D*dA/100)}. Summe = ${eur(KA)}. Zum Vergleich: Angebot B kostet ${eur(KB)} (${f2(D*iB/100*n)} Zinsen + ${f2(D*dB/100)} Disagio).`};
  }
});
add('dar-vergl-ent','dar',3,'beurteilung',()=>{
  for(;;){
    const D=pick([100000,200000]),n=pick([4,5]),iA=pick([4,5,6]),dA=pick([0,1,2]),iB=pick([3,4,5]),dB=pick([3,4,5]);
    const KA=D*iA/100*n+D*dA/100,KB=D*iB/100*n+D*dB/100;
    if(Math.abs(KA-KB)<500)continue;
    const good=KA<KB?'A':'B',bad=good==='A'?'B':'A',kg=Math.min(KA,KB),kb=Math.max(KA,KB);
    return{q:`Endfälliges Darlehen über ${e0(D)}, ${n} Jahre Laufzeit. Angebot A: ${iA} % Zinsen, ${dA} % Disagio. Angebot B: ${iB} % Zinsen, ${dB} % Disagio. Für welches Angebot sollte sich das Unternehmen allein nach den Kreditkosten entscheiden?`,
      ...txtOpts(`Für Angebot ${good}, weil die Kreditkosten (${eur(kg)}) niedriger sind als bei Angebot ${bad} (${eur(kb)})`,
        [`Für Angebot ${bad}, weil die Kreditkosten (${eur(kg)}) niedriger sind als bei Angebot ${good} (${eur(kb)})`,'Für das Angebot mit dem niedrigeren Disagio, weil nur der Nominalzins zählt']),
      h:'Berechne für beide Angebote Zinsen über die Laufzeit plus Disagio in Euro.',
      e:`Angebot A: ${f2(D*iA/100*n)} + ${f2(D*dA/100)} = ${eur(KA)}. Angebot B: ${f2(D*iB/100*n)} + ${f2(D*dB/100)} = ${eur(KB)}. Außerdem zu beachten: Das Disagio verringert die verfügbare Auszahlung, die Liquidität zu Beginn ist niedriger.`};
  }
});
S('dar-entsch','dar',3,'beurteilung','Ein Unternehmen mit schwankenden Umsätzen wählt zwischen Abzahlungs- und Annuitätendarlehen. Welche Begründung ist fachlich am besten?',
  'Das Annuitätendarlehen, weil die gleichbleibende Rate die Liquidität besser planbar macht; das Abzahlungsdarlehen belastet anfangs stärker, spart aber insgesamt Zinsen',
  ['Das Abzahlungsdarlehen, weil die jährliche Belastung konstant ist','Das Annuitätendarlehen, weil es insgesamt immer die niedrigsten Zinskosten hat'],
  'Welche Darlehensart hat eine konstante Gesamtbelastung, und welche die niedrigeren Gesamtzinsen?',
  'Annuität = konstante Belastung (gut planbar). Ratentilgung = anfangs hohe Belastung, dafür insgesamt weniger Zinsen. Die Wahl hängt von Liquiditätslage und Planbarkeit ab.');
S('dar-disagio-wis','dar',2,'wissen','Welche Wirkung hat ein Disagio für den Darlehensnehmer?',
  'Er erhält weniger Geld ausgezahlt als er zurückzahlen muss, die effektiven Kreditkosten steigen',
  ['Er erhält mehr Geld ausgezahlt als den Nennbetrag','Die Rückzahlung verringert sich um den Disagiobetrag'],
  'Auszahlung und Rückzahlung stimmen nicht überein.','Bei einem Disagio wird das Darlehen mit einem Abschlag ausgezahlt, aber in voller Höhe zurückgezahlt. Das Disagio ist daher zusätzlicher Zins.');
/* ---- Fallbeispiel 4: Zins- und Tilgungsplan ---- */
add('case-plan','dar',3,'fall',()=>{
  const D=pick([40000,60000,80000]),i=pick([4,5,6]),n=4;
  const rows=plan(D,i,n,'ann'),A=rows[0].a;
  const cs=`Ein Unternehmen nimmt ein Annuitätendarlehen über ${e0(D)} auf. Zinssatz ${i} %, Laufzeit ${n} Jahre, jährliche Zahlung am Jahresende. Die Annuität beträgt ${eur(A)} (jede Zeile des Plans wird kaufmännisch auf 2 Nachkommastellen gerundet).`;
  const r1=rows[0],r2_=rows[1],r3=rows[2];
  const q1={case:cs,q:'Wie hoch sind die Zinsen im 2. Jahr?',...numOpts(r2_.z,[D*i/100,r1.end*i/100+r1.t,r2_.end*i/100],eur),
    h:'Zinsen werden auf die Restschuld zu Jahresbeginn berechnet. Wie hoch ist sie nach dem 1. Jahr?',
    e:`Jahr 1: Zinsen ${f2(r1.z)}, Tilgung ${f2(r1.t)}, Restschuld ${f2(r1.end)}. Jahr 2: Zinsen = ${f2(r1.end)} × ${i} % = ${eur(r2_.z)}.`};
  const q2={case:cs,q:'Wie hoch ist die Restschuld nach dem 3. Jahr?',...numOpts(r3.end,[r2_.end,D-3*A,D-3*r1.t],eur),
    h:'Führe den Plan Jahr für Jahr fort: Zinsen, Tilgung = Annuität − Zinsen, neue Restschuld.',
    e:`Jahr 2: Tilgung ${f2(r2_.t)}, Restschuld ${f2(r2_.end)}. Jahr 3: Zinsen ${f2(r3.z)}, Tilgung ${f2(r3.t)}, Restschuld ${eur(r3.end)}.`};
  const tot=rows.reduce((s,r)=>s+r.z,0);
  const q3={case:cs,q:'Wie hoch sind die gesamten Zinsen über die Laufzeit?',...numOpts(tot,[D*i/100*n,rows[0].a*n,rows[0].z*n],eur),
    h:'Addiere die Zinsen aller vier Jahre. Oder: Summe aller Annuitäten minus Darlehensbetrag.',
    e:`Zinsen: ${rows.map(r=>f2(r.z)).join(' + ')} = ${eur(tot)}. Kontrolle: Summe der Zahlungen ${f2(rows.reduce((s,r)=>s+r.a,0))} − Darlehen ${f2(D)}.`};
  return{chain:[q1,q2,q3]};
});

/* ---------- Zugriff ---------- */
function build(g){
  for(let t=0;t<40;t++){
    const r=g.f();if(!r)continue;
    const list=r.chain?r.chain:[r];
    return list.map((q,i)=>({id:g.id+(r.chain?'#'+(i+1):''),gid:g.id,t:g.t,d:g.d,k:g.k,...q,chainLen:list.length,chainPos:i}));
  }
  return null;
}
/* Von Admins gepflegte Zusatzaufgaben (immer genau 3 Antworten) in den Trainer einhängen. */
function setCustom(rows){
  for(let i=G.length-1;i>=0;i--)if(G[i].custom)G.splice(i,1);
  let n=0;
  for(const r of rows||[]){
    try{
      if(!r||!TOPICS[r.topic]||!Array.isArray(r.options)||r.options.length!==3||!(r.correct>=0&&r.correct<=2))continue;
      const right=String(r.options[r.correct]),wr=r.options.filter((_,i)=>i!==r.correct).map(String);
      const d=Math.min(3,Math.max(1,r.difficulty|0)),k=KIND[r.kind]?r.kind:'wissen';
      G.push({id:'cq-'+r.id,t:r.topic,d,k,s:true,custom:true,f:()=>({q:String(r.question),...txtOpts(right,wr),h:String(r.hint||'Lies die Frage noch einmal genau.'),e:String(r.explanation||'Richtig ist: '+right+'.')})});n++;
    }catch(e){}
  }
  return n;
}
const REGISTRY=G;
return{TOPICS,KIND,G,setCustom,build,plan,annuity,r2,f2,eur,pct,shuf,pick,numOpts};
})();
export default QG;
