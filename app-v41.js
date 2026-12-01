const BASE_BONDS={funding:.0654,bonds:[
["M27","270304",.0671,99.90154199548631,99.883232000756,.00418607362857415],
["J27","270603",.0671,102.96297835206319,102.94410725604814,.006647784313955185],
["M28","280302",.0759,101.84798877251431,101.82691973301326,.013563308429894505],
["MZ29","290301",.0808,101.54435525063876,101.52201983534937,.022008680965001304],
["MY29","290531",.0819,103.50492492730092,103.48185456594715,.023983004583911338],
["F30","300228",.0859,100.36127210166906,100.33783292682487,.029395405148633813],
["M31","310529",.0882,98.45675421517917,98.43315746570238,.0370551400001915],
["AB32","320415",.091,98.7881282554666,98.76371720992681,.04197847822707956],
["M33","330526",.0931,93.51742777064584,93.49379801129936,.04650634394317876],
["N34","341123",.0949,92.70533340673329,92.68146646010958,.05279518040302378],
["F36","360221",.0962,90.62727124285686,90.60362718850776,.05738084871921956],
["N36","361120",.0959,105.89451054080345,105.86696750178814,.06565646082549392],
["N38","381118",.0987,93.12241239764495,93.09750122068627,.06556687762316926],
["N42","421113",.1004,84.3061581899547,84.2832265151695,.06852641333875908],
["N47","471107",.1009,84.40425409916983,84.38118422034299,.07412553678145173],
["J53","530731",.1012,81.06498707906043,81.0427656555963,.07643929988431353],
["AB55","550429",.1012,82.84827757714287,82.8255673205247,.07690961618706638]
].map(x=>({bond:x[0],code:x[1],valuation:x[2],yesterday:null,q:x[3],r:x[4],u:x[5],coupon:({M27:5.5,J27:7.5,M28:8.5,MZ29:8.5,MY29:8.5,F30:8.5,M31:7.75,AB32:8,M33:7.5,N34:7.75,F36:8,N36:10,N38:8.5,N42:7.75,N47:8,J53:8,AB55:8})[x[0]]}))};

let bonds=[], bondFunding=BASE_BONDS.funding, selectedBond="AB55";
let cetes=[], selectedCete="261008";
let udibonos=[], selectedUdi="261203";
let valuationDate=null, valuationName="Sin Excel cargado", lastValuation=null;
let banxico={sourceDate:null,items:{}}, udiData={sourceDate:null,values:{},udibonos:{}};

const $=id=>document.getElementById(id);
const n=s=>Number(String(s).replace(",",".").replace("%","").trim());
const pctDec=x=>Number.isFinite(x)?(x*100).toFixed(2)+"%":"—";
const pctNum=x=>Number.isFinite(x)?x.toFixed(2):"—";
const loanFmt=x=>Number.isFinite(x)?Number(x).toFixed(5):"—";
const udiLoanFmt=x=>Number.isFinite(x)?Number(x).toFixed(4):"—";
const money=x=>Number.isFinite(x)?x.toLocaleString("es-MX",{maximumFractionDigits:1})+" MM":"—";
const dateFmt=d=>d?new Intl.DateTimeFormat("es-MX",{day:"2-digit",month:"2-digit",year:"numeric"}).format(d):"—";
// CNBV/DOF, artículo 1: 2026 (5775684), 2027 (5805364).
const financialHolidays=new Set([
 "2026-01-01","2026-02-02","2026-03-16","2026-04-02","2026-04-03","2026-05-01","2026-09-16","2026-11-02","2026-11-16","2026-12-12","2026-12-25",
 "2027-01-01","2027-02-01","2027-03-15","2027-03-25","2027-03-26","2027-05-01","2027-09-16","2027-11-02","2027-11-15","2027-12-12","2027-12-25"
]);
const mxCalendar=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"});
function dateShift(d,days){const x=new Date(d);x.setDate(x.getDate()+days);return x}
function isoDate(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
function closed(d){return d.getDay()===0||d.getDay()===6||financialHolidays.has(isoDate(d))}
function operationDate(now=new Date()){
  const fields=Object.fromEntries(mxCalendar.formatToParts(now).map(p=>[p.type,p.value]));
  let d=new Date(+fields.year,+fields.month-1,+fields.day,12);
  while(closed(d))d=dateShift(d,1);
  return d;
}
function previousBusinessDay(d){do{d=dateShift(d,-1)}while(closed(d));return d}
function operationPair(){const md=operationDate();return {md,d24:dateShift(md,1)}}
function emissionDate(e){let yy=2000+Number(e.slice(0,2)),m=Number(e.slice(2,4))-1,d=Number(e.slice(4,6));return new Date(yy,m,d,12)}
function dateKey(e){const d=emissionDate(e);return [String(d.getDate()).padStart(2,"0"),String(d.getMonth()+1).padStart(2,"0"),d.getFullYear()].join("/")}
function atFunding(b,f){return((b.q-b.r)-(b.r*f/360))/b.u}
function atLoan(b,l){return 360*((b.q-b.r)-l*b.u)/b.r}
function rebuildBondMath(b){
  const daysCurrent=Number.isFinite(b.days)?b.days:calendarDays(valuationDate,emissionDate(b.code));
  const B=daysCurrent-3, H=b.valuation, L=(b.coupon||0)/100;
  if(!Number.isFinite(B)||!Number.isFinite(H)||!Number.isFinite(L)||H===0)return b;
  const N=((B/182)-Math.floor(B/182))*182, O=Math.floor(B/182)+1;
  const price=(y,add)=>100*(((((1+(y*182/360))**(1-O))*(1-(L/y)))+(L/y)+(L*182/360))/((1+y*182/360)**((N+add)/182)));
  const q=price(H,1), r=price(H,2), s=price(H+0.0001,2), u=r-s;
  return {...b,days:daysCurrent,q,r,u};
}
function rebuildAllBondMath(){bonds=bonds.map(rebuildBondMath)}

function selectedB(){return bonds.find(x=>x.bond.toUpperCase()===selectedBond.toUpperCase())}
function selectedC(){return cetes.find(x=>x.emission===selectedCete)}
function selectedU(){return udibonos.find(x=>x.emission===selectedUdi)}
function udiLabel(e){return "UDI-"+String(e).slice(0,2)}
function dmy(d){return [String(d.getDate()).padStart(2,"0"),String(d.getMonth()+1).padStart(2,"0"),d.getFullYear()].join("/")}
function calendarDays(a,b){return Math.round((b-a)/86400000)}
function udiDirtyPrice(u, settle, yieldPct){
  const meta=udiData.udibonos[u.emission]; if(!meta)return NaN;
  const mat=emissionDate(u.emission), days=Math.max(0,calendarDays(settle,mat));
  const N=Number(meta.couponDays)||182, K=Math.max(1,Math.ceil(days/N)), d=K*N-days;
  const VN=100, tc=Number(meta.coupon)/100, y=yieldPct/100, C=VN*N*tc/360, R=y*N/360;
  if(!Number.isFinite(R)||R<=-1)return NaN;
  if(Math.abs(R)<1e-12){
    let pv=VN+C*K; return pv;
  }
  return (C + C*(1/R - 1/(R*Math.pow(1+R,K-1))) + VN/Math.pow(1+R,K-1))/Math.pow(1+R,1-d/N);
}
function udiCalc(u,fundingPct){
  const {md,d24}=operationPair();
  const uv0=udiData.values[dmy(md)], uv1=udiData.values[dmy(d24)];
  if(!Number.isFinite(uv0)||!Number.isFinite(uv1))return null;
  const r=udiDirtyPrice(u,md,u.close)*uv0, q=udiDirtyPrice(u,d24,u.close)*uv1;
  const up=udiDirtyPrice(u,md,u.close+0.01)*uv0, pv01=r-up;
  if(!Number.isFinite(pv01)||Math.abs(pv01)<1e-12)return null;
  const loan=((q-r)-r*(fundingPct/100)/360)/pv01;
  return {loan,r,q,pv01,udi:uv0,udi24:uv1,md,d24};
}
function udiFundingFromLoan(u,loan){
  const {md,d24}=operationPair();
  const uv0=udiData.values[dmy(md)], uv1=udiData.values[dmy(d24)];
  if(!Number.isFinite(uv0)||!Number.isFinite(uv1))return NaN;
  const r=udiDirtyPrice(u,md,u.close)*uv0, q=udiDirtyPrice(u,d24,u.close)*uv1;
  const up=udiDirtyPrice(u,md,u.close+0.01)*uv0, pv01=r-up;
  return 36000*((q-r)-loan*pv01)/r;
}
function showError(m){$("error").hidden=!m;$("error").textContent=m||""}
function ceteLoan(c,fundingPct){
  const {md,d24}=operationPair(), mat=emissionDate(c.emission);
  const e=Math.round((mat-md)/86400000), f=Math.round((mat-d24)/86400000);
  const rate=c.close/100, rateUp=rate+0.0001;
  const g=10/((rate*e/360)+1), h=10/((rate*f/360)+1);
  const k=10/((rateUp*e/360)+1), pv01=g-k;
  if(!Number.isFinite(pv01)||pv01===0)return NaN;
  return ((h-(g*(1+(fundingPct/36000))))/pv01)/100;
}
function ceteFundingFromLoan(c,loan){
  const {md,d24}=operationPair(), mat=emissionDate(c.emission);
  const e=Math.round((mat-md)/86400000), f=Math.round((mat-d24)/86400000);
  const rate=c.close/100, rateUp=rate+0.0001;
  const g=10/((rate*e/360)+1), h=10/((rate*f/360)+1);
  const k=10/((rateUp*e/360)+1), pv01=g-k;
  if(!Number.isFinite(pv01)||pv01===0||!Number.isFinite(loan))return NaN;
  return 36000*((h-g)-(loan*100)*pv01)/g;
}
function clearMarket(ids,select,edit,body,count){
  $(select).innerHTML="";$(select).disabled=true;
  if(edit){$(edit).value="";$(edit).disabled=true}
  $(body).innerHTML="";$(count).textContent="Sin datos en este Excel";
  for(const id of ids)$(id).textContent="—";
}
function renderBond(){
  const b=selectedB()||bonds[0]; if(!b){clearMarket(["bondLevelUsed","currentLoan","loanResult","fundingResult","bondInverseLevel"],"bondInput","currentYieldInput","curveBody","bondCount");return}
  $("bondInput").disabled=false;$("currentYieldInput").disabled=false;selectedBond=b.bond;
  $("bondInput").innerHTML=bonds.map(x=>'<option value="'+x.bond+'">'+x.bond+'</option>').join("");$("bondInput").value=b.bond;
  $("bondLevelUsed").textContent=pctNum(b.valuation*100);$("currentLoan").textContent=loanFmt(atFunding(b,bondFunding));if(document.activeElement!==$("currentFundingInput"))$("currentFundingInput").value=(bondFunding*100).toFixed(2);if(document.activeElement!==$("currentYieldInput"))$("currentYieldInput").value=pctNum(b.valuation*100);
  $("loanResult").textContent=loanFmt(atFunding(b,n($("fundingInput").value)/100));$("fundingResult").textContent=pctDec(atLoan(b,n($("loanInput").value)));$("bondInverseLevel").textContent="Valuación usada: "+pctNum(b.valuation*100);
  $("bondCount").textContent=bonds.length+" bonos";
  $("curveBody").innerHTML=bonds.map(x=>'<tr class="'+(x.bond===b.bond?"sel":"")+'" data-bond="'+x.bond+'"><td>'+x.bond+'</td><td>'+pctNum(x.valuation*100)+'</td><td>'+(x.yesterday==null?"—":pctNum(x.yesterday))+'</td><td>'+loanFmt(atFunding(x,bondFunding))+'</td></tr>').join("");
  document.querySelectorAll("#curveBody tr").forEach(tr=>tr.onclick=()=>{selectedBond=tr.dataset.bond;renderBond()});
}
function renderCete(){
  const c=selectedC()||cetes[0];if(!c){clearMarket(["ceteLevelUsed","ceteDays","ceteWindow","ceteLoanResult","ceteFundingResult","ceteInverseLevel"],"ceteInput","ceteCloseInput","ceteBody","ceteCount");return}
  $("ceteInput").disabled=false;$("ceteCloseInput").disabled=false;selectedCete=c.emission;
  $("ceteInput").innerHTML=cetes.map(x=>'<option value="'+x.emission+'">'+x.emission+'</option>').join("");$("ceteInput").value=c.emission;
  const bx=banxico.items[c.emission]||null;$("ceteLevelUsed").textContent=pctNum(c.close);
  if(document.activeElement!==$("ceteCloseInput"))$("ceteCloseInput").value=pctNum(c.close);$("ceteDays").textContent=c.days+" días";
  $("ceteWindow").textContent=bx?money(bx.window):"—";
  $("ceteLoanResult").textContent=loanFmt(ceteLoan(c,n($("ceteFundingInput").value)));
  $("ceteFundingResult").textContent=pctNum(ceteFundingFromLoan(c,n($("ceteLoanInput").value)))+"%";$("ceteInverseLevel").textContent="Valuación usada: "+pctNum(c.close);
  $("ceteCount").textContent=cetes.length+" emisiones";
  $("ceteBody").innerHTML=cetes.map(x=>{const q=banxico.items[x.emission];return '<tr class="'+(x.emission===c.emission?"sel":"")+'" data-cete="'+x.emission+'"><td>'+x.emission+'</td><td>'+x.days+'</td><td>'+pctNum(x.close)+'</td><td>'+(q?money(q.window):"—")+'</td></tr>'}).join("");
  document.querySelectorAll("#ceteBody tr").forEach(tr=>tr.onclick=()=>{selectedCete=tr.dataset.cete;renderCete()});
}
function renderUdi(){
  const {md,d24}=operationPair(), uv0=udiData.values[dmy(md)], uv1=udiData.values[dmy(d24)];
  $("udiValue").textContent=Number.isFinite(uv0)?uv0.toFixed(6):"—";$("udiValue24").textContent=Number.isFinite(uv1)?uv1.toFixed(6):"—";
  $("udiSameDate").textContent="Fecha: "+dmy(md);$("udiDate24").textContent="Fecha: "+dmy(d24);$("udiLastUpdate").textContent=udiData.latestUdiDate||"—";
  const u=selectedU()||udibonos[0];if(!u){clearMarket(["udiLevelUsed","udiClose","udiDays","udiLoanResult","udiFundingResult","udiInverseLevel"],"udiInput",null,"udiBody","udiCount");return}
  $("udiInput").disabled=false;selectedUdi=u.emission;
  $("udiInput").innerHTML=udibonos.map(x=>'<option value="'+x.emission+'">'+udiLabel(x.emission)+'</option>').join("");$("udiInput").value=u.emission;
  const calc=udiCalc(u,n($("udiFundingInput").value));$("udiLevelUsed").textContent=pctNum(u.close);
  $("udiClose").textContent=pctNum(u.close);$("udiDays").textContent=u.days+" días";
  $("udiLoanResult").textContent=calc?udiLoanFmt(calc.loan):"—";
  $("udiFundingResult").textContent=pctNum(udiFundingFromLoan(u,n($("udiLoanInput").value)))+"%";$("udiInverseLevel").textContent="Valuación usada: "+pctNum(u.close);
  $("udiCount").textContent=udibonos.length+" emisiones";
  $("udiBody").innerHTML=udibonos.map(x=>{const c=udiCalc(x,n($("udiFundingInput").value));return '<tr class="'+(x.emission===u.emission?"sel":"")+'" data-udi="'+x.emission+'"><td>'+x.emission+'</td><td>'+x.days+'</td><td>'+pctNum(x.close)+'</td><td>'+(c?udiLoanFmt(c.loan):"—")+'</td></tr>'}).join("");
  document.querySelectorAll("#udiBody tr").forEach(tr=>tr.onclick=()=>{selectedUdi=tr.dataset.udi;renderUdi()});
}
const VALUATION_KEY="prestamosMD.valuation.v40";
let originalExcel=null, uploadStamp=0, uploadPending=false, dbReady=null;
function excelDb(){
  if(!dbReady)dbReady=new Promise((resolve,reject)=>{
    const req=indexedDB.open("prestamosMD.archivo",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("archivos");
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(Error("Almacenamiento local ocupado"));
  }).catch(error=>{dbReady=null;throw error});
  return dbReady;
}
async function withExcel(mode,action){
  const db=await excelDb();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("archivos",mode), req=action(tx.objectStore("archivos"));
    tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });
}
function showOriginal(){$("downloadValuation").hidden=!originalExcel}
async function restoreOriginal(){
  try{
    const record=await withExcel("readonly",store=>store.get("ultimo"));
    if(!record||uploadPending||!record.blob||!record.valuation||record.stamp<uploadStamp)return;
    installValuation(record.valuation);uploadStamp=record.stamp;originalExcel=record;
    showOriginal();renderAll();
  }catch(e){}
}
$("downloadValuation").onclick=()=>{
  if(!originalExcel)return;
  const url=URL.createObjectURL(originalExcel.blob), a=document.createElement("a");
  a.href=url;a.download=originalExcel.valuation.name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
function renderHeader(){
  $("valuationName").textContent=valuationName;
  const md=operationDate(), expected=previousBusinessDay(md);
  $("operationDate").textContent=dmy(md);
  const activeUdi=!$("udisView").hidden;
  $("banxicoDate").textContent=activeUdi?(Number.isFinite(udiData.values[dmy(md)])?dmy(md):"—"):(banxico.sourceDate||"—");
  const note=$("valuationNotice");
  const warnings=[];
  if(!lastValuation)warnings.push("Carga el Excel diario. No se usan valuaciones de ejemplo.");
  else if(!valuationDate)warnings.push("No pude identificar la fecha de valuación en el nombre del Excel.");
  else if(isoDate(valuationDate)!==isoDate(expected))warnings.push("Excel del "+dmy(valuationDate)+". Para esta operación se esperaba el cierre del "+dmy(expected)+".");
  if(md.getFullYear()>2027)warnings.push("Calendario financiero sin verificar para "+md.getFullYear()+".");
  note.textContent=warnings.join(" ");note.hidden=!warnings.length;
}
function saveLocal(){
  try{
    localStorage.setItem(VALUATION_KEY,JSON.stringify({valuation:lastValuation,uploadStamp,bondFunding,selectedBond,selectedCete,selectedUdi}));
    return true;
  }catch(e){return false}
}
function restoreLocal(){
  try{
    const raw=localStorage.getItem(VALUATION_KEY);if(!raw)return;
    const s=JSON.parse(raw);
    if(Number.isFinite(s.bondFunding))bondFunding=s.bondFunding;
    if(typeof s.selectedBond==="string")selectedBond=s.selectedBond;
    if(typeof s.selectedCete==="string")selectedCete=s.selectedCete;
    if(typeof s.selectedUdi==="string")selectedUdi=s.selectedUdi;
    if(s.valuation){installValuation(s.valuation);uploadStamp=Number.isFinite(s.uploadStamp)?s.uploadStamp:0;}
  }catch(e){}
}
function renderAll(){renderHeader();renderBond();renderCete();renderUdi()}
const FEED_KEY="prestamosMD.banxico.verificado";
const feedError={cetes:false,udi:false};
let checkingFeeds=false, lastFeedCheck=0;
function readFeedCache(){
  try{
    const stored=JSON.parse(localStorage.getItem(FEED_KEY));
    if(stored?.cetes?.sourceDate&&stored.cetes.items)banxico=stored.cetes;
    if(stored?.udi?.latestUdiDate&&stored.udi.values)udiData=stored.udi;
  }catch(e){}
}
function showFeedStatus(){
  const expected=previousBusinessDay(operationDate()), {md,d24}=operationPair();
  const cetesDate=parseFilenameDate((banxico.sourceDate||"").replaceAll("/","-"));
  const incomplete=!Number.isFinite(udiData.values[dmy(md)])||!Number.isFinite(udiData.values[dmy(d24)]);
  const messages=[];
  if(feedError.cetes||feedError.udi)messages.push("No se pudo consultar toda la actualización de Banxico. Se conservan los últimos datos verificados.");
  if(!cetesDate)messages.push("Ventana CETES sin fecha verificada.");
  else if(isoDate(cetesDate)<isoDate(expected))messages.push("Ventana CETES al "+dmy(cetesDate)+"; falta el cierre del "+dmy(expected)+".");
  if(incomplete)messages.push("Falta confirmar UDI para "+dmy(md)+" o "+dmy(d24)+".");
  $("banxicoNotice").textContent=messages.join(" ");$("banxicoNotice").hidden=!messages.length;
}
async function refreshBanxico(force=false){
  const now=Date.now();
  if(checkingFeeds||(!force&&now-lastFeedCheck<60000))return;
  checkingFeeds=true;lastFeedCheck=now;
  async function load(name,path){
    try{
      const r=await fetch(path+"?ts="+now,{cache:"no-store",signal:AbortSignal.timeout(15000)});
      if(!r.ok)throw Error("HTTP "+r.status);
      const data=await r.json();
      if(name==="cetes"){
        const current=parseFilenameDate((banxico.sourceDate||"").replaceAll("/","-"));
        const received=parseFilenameDate((data.sourceDate||"").replaceAll("/","-"));
        if(!received||Object.keys(data.items||{}).length<5||(current&&received<current))throw Error("CETES sin fecha nueva verificable");
        banxico=data;
      }else{
        const current=parseFilenameDate((udiData.latestUdiDate||"").replaceAll("/","-"));
        const received=parseFilenameDate((data.latestUdiDate||"").replaceAll("/","-"));
        if(!received||Object.keys(data.values||{}).length<2||(current&&received<current))throw Error("UDI sin fecha nueva verificable");
        udiData=data;
      }
      feedError[name]=false;
    }catch(e){feedError[name]=true;}
  }
  await Promise.all([load("cetes","./banxico.json"),load("udi","./udi.json")]);
  checkingFeeds=false;
  try{localStorage.setItem(FEED_KEY,JSON.stringify({cetes:banxico,udi:udiData}));}catch(e){}
  renderHeader();renderCete();renderUdi();showFeedStatus();
}
function parseFilenameDate(name){
  const ymd=name.match(/(?:^|[^0-9])(20[0-9]{2})[-_. ]?([0-9]{2})[-_. ]?([0-9]{2})(?![0-9])/);
  const dmyMatch=name.match(/(?:^|[^0-9])([0-9]{2})[-_. ]([0-9]{2})[-_. ](20[0-9]{2})(?![0-9])/);
  if(!ymd&&!dmyMatch)return null;
  const [y,m,d]=(ymd?[ymd[1],ymd[2],ymd[3]]:[dmyMatch[3],dmyMatch[2],dmyMatch[1]]).map(Number);
  const result=new Date(y,m-1,d,12);
  return result.getFullYear()===y&&result.getMonth()===m-1&&result.getDate()===d?result:null;
}
function sheetNumber(v){return typeof v==="number"||typeof v==="string"&&v.trim()?Number(v):NaN}
function installValuation(s){
  if(typeof s.name!=="string"||!Array.isArray(s.cetes)||!Array.isArray(s.udibonos)||!s.bondMap)throw Error("Valuación inválida.");
  const newBonds=BASE_BONDS.bonds.filter(b=>Object.prototype.hasOwnProperty.call(s.bondMap,b.code));
  if(!s.cetes.length&&!s.udibonos.length&&!newBonds.length)throw Error("No encontré CETES, Bonos M reconocidos ni UDIBONOS en el archivo.");
  valuationName=s.name;valuationDate=parseFilenameDate(s.name);
  cetes=s.cetes.map(c=>({...c}));udibonos=s.udibonos.map(u=>({...u}));
  bonds=newBonds.map(b=>rebuildBondMath({...b,days:s.bondMap[b.code].days,valuation:s.bondMap[b.code].close/100,yesterday:s.bondMap[b.code].yesterday}));
  lastValuation=s;
}
function parseValuation(wb,file){
  const ws=wb.Sheets["RESUMEN"]||wb.Sheets[wb.SheetNames[0]], rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:null});
  const newCetes=[], newUdis=[], bondMap={};
  for(const row of rows){
    for(let i=0;i<row.length;i++){
      const v=String(row[i]??"").trim();
      if(v.startsWith("BI_CETES_")){
        const em=v.replace("BI_CETES_",""); const days=sheetNumber(row[i+1]), close=sheetNumber(row[i+2]), y=sheetNumber(row[i+3]);
        if(/^\d{6}$/.test(em)&&[days,close].every(Number.isFinite))newCetes.push({emission:em,days,close,yesterday:Number.isFinite(y)?y:null});
      }
      if(v.startsWith("S_UDIBONO_")){
        const em=v.replace("S_UDIBONO_",""); const days=sheetNumber(row[i+1]), close=sheetNumber(row[i+2]), y=sheetNumber(row[i+3]);
        if(/^\d{6}$/.test(em)&&[days,close].every(Number.isFinite))newUdis.push({emission:em,days,close,yesterday:Number.isFinite(y)?y:null});
      }
      if(v.startsWith("M_BONOS_")){
        const code=v.replace("M_BONOS_",""); const days=sheetNumber(row[i+1]), close=sheetNumber(row[i+2]), y=sheetNumber(row[i+3]);
        if(/^\d{6}$/.test(code)&&Number.isFinite(close)&&Number.isFinite(days))bondMap[code]={days,close,yesterday:Number.isFinite(y)?y:null};
      }
    }
  }
  installValuation({name:file.name,cetes:newCetes,udibonos:newUdis,bondMap});
}
document.querySelectorAll(".tab").forEach(btn=>btn.onclick=()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===btn));$("bonosView").hidden=btn.dataset.tab!=="bonos";$("cetesView").hidden=btn.dataset.tab!=="cetes";$("udisView").hidden=btn.dataset.tab!=="udis";renderHeader()});
$("bondInput").onchange=e=>{selectedBond=e.target.value.trim().toUpperCase();if(selectedB())renderBond()};$("currentFundingInput").oninput=e=>{const v=n(e.target.value);if(Number.isFinite(v)){bondFunding=v/100;saveLocal();renderBond()}};$("currentYieldInput").oninput=e=>{const v=n(e.target.value),b=selectedB();if(!b||!Number.isFinite(v)||v<=0)return;const updated=rebuildBondMath({...b,valuation:v/100});const i=bonds.findIndex(x=>x.code===b.code);if(i>=0)bonds[i]=updated;saveLocal();renderBond()};$("currentYieldInput").onchange=renderBond;$("fundingInput").oninput=renderBond;$("loanInput").oninput=renderBond;
$("ceteInput").onchange=e=>{selectedCete=e.target.value.trim();if(selectedC())renderCete()};$("ceteFundingInput").oninput=renderCete;$("ceteLoanInput").oninput=renderCete;$("ceteCloseInput").oninput=e=>{const c=selectedC();const v=n(e.target.value);if(!c||!Number.isFinite(v))return;c.close=v;saveLocal();$("ceteLoanResult").textContent=loanFmt(ceteLoan(c,n($("ceteFundingInput").value)));$("ceteFundingResult").textContent=pctNum(ceteFundingFromLoan(c,n($("ceteLoanInput").value)))+"%";};$("ceteCloseInput").onchange=renderCete;
$("udiInput").onchange=e=>{selectedUdi=e.target.value.trim();if(selectedU())renderUdi()};$("udiFundingInput").oninput=renderUdi;$("udiLoanInput").oninput=renderUdi;
$("valuationFile").onchange=async e=>{
  showError("");const file=e.target.files?.[0];if(!file||uploadPending)return;
  uploadPending=true;e.target.disabled=true;
  try{
    const bytes=await file.arrayBuffer();
    const wb=XLSX.read(bytes,{type:"array",cellFormula:true,cellDates:true});
    parseValuation(wb,file);
    uploadStamp=Math.max(Date.now(),uploadStamp+1);
    const record={blob:new Blob([bytes],{type:file.type}),valuation:lastValuation,stamp:uploadStamp};
    originalExcel=null;showOriginal();
    const cached=saveLocal();renderAll();
    try{
      await withExcel("readwrite",store=>store.put(record,"ultimo"));
      originalExcel=record;showOriginal();
    }catch(error){
      showError(cached?"Valuación guardada. El navegador no pudo conservar una copia del archivo original.":"El navegador no pudo guardar el archivo ni la valuación para la próxima visita.");
    }
  }catch(error){showError("No pude leer la valuación: "+error.message)}
  finally{uploadPending=false;e.target.disabled=false;e.target.value=""}
};
restoreLocal();readFeedCache();renderAll();showFeedStatus();restoreOriginal();refreshBanxico(true);
let lastOperationDate=isoDate(operationDate());
function refreshIfNewDate(){
  const current=isoDate(operationDate());
  if(current!==lastOperationDate){lastOperationDate=current;renderAll();showFeedStatus();refreshBanxico(true)}
}
function wakeFeeds(){refreshIfNewDate();refreshBanxico()}
window.addEventListener("focus",wakeFeeds);
window.addEventListener("pageshow",wakeFeeds);
window.addEventListener("online",()=>refreshBanxico(true));
document.addEventListener("visibilitychange",()=>{if(!document.hidden)wakeFeeds()});
setInterval(refreshIfNewDate,60000);
setInterval(()=>{if(!document.hidden)refreshBanxico()},300000);
