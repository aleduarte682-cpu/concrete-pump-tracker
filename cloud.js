import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {getDatabase,ref,onValue,runTransaction} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js';
import {merge,same,massLoss,valid,describe,count} from './sync.js';
const app=initializeApp({apiKey:'AIzaSyBgD6RKqARtaUR_1Y9qJrwG0xcooNS7YqM',authDomain:'concrete-pump-tracker.firebaseapp.com',projectId:'concrete-pump-tracker',databaseURL:'https://concrete-pump-tracker-default-rtdb.firebaseio.com',appId:'1:355176704209:web:c901b0ec3f107f8404bdf0'});
const auth=getAuth(app),store=getDatabase(app),path=ref(store,'cptPersonal'),el=id=>document.getElementById(id);
const autoKey='cpt-auto-v2',baseKey='cpt-sync-base-v1',copiesKey='cpt-copias-v1';
let user=null,stop=null,remote,base=readBase(),busy=false,again=false,paused='',notice='',restoring=false,timer;
// remote: undefined = aún no se conoce la nube; null = nube vacía.

const status=t=>{el('cloudstatus').textContent=t};
const clone=x=>JSON.parse(JSON.stringify(x));
const parse=v=>valid(JSON.parse(v.payload));
const auto=()=>el('cloudauto').checked;
const clock=()=>new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
function fail(e){status('No sincronizado: '+(e.code||e.message||'error de conexión')+'. Tus datos de este dispositivo siguen guardados.')}
function readBase(){try{const s=localStorage.getItem(baseKey);return s?valid(JSON.parse(s)):null}catch{return null}}
function setBase(d){
  // La base solo avanza si los registros de este dispositivo quedaron guardados de verdad.
  try{if(localStorage.getItem('cpt-v1')!==JSON.stringify(db))return;localStorage.setItem(baseKey,JSON.stringify(d));base=clone(d)}catch{}
}
function copies(){try{const a=JSON.parse(localStorage.getItem(copiesKey)||'[]');return Array.isArray(a)?a:[]}catch{return[]}}
function keepCopy(d,why){if(!count(d))return;try{localStorage.setItem(copiesKey,JSON.stringify([{at:Date.now(),why,data:clone(d)},...copies()].slice(0,3)))}catch{}controls()}
function controls(){
  const ready=!!user&&remote!==undefined&&!busy;
  el('cloudsync').disabled=!ready;el('cloudpush').disabled=!ready;el('cloudpull').disabled=!ready||!remote;
  el('cloudauto').disabled=!user;el('cloudsync').hidden=!!paused;
  el('cloudmanual').hidden=!paused;el('cloudcopy').hidden=!copies().length;
  if(paused)el('cloudDetails').open=true;
}
function apply(d){restoring=true;try{db=clone(d);save()}finally{restoring=false}}
function pause(t){paused=t;status(t);controls()}
function schedule(ms=1200){clearTimeout(timer);timer=setTimeout(()=>sync(),ms)}

async function sync(manual=false){
  if(!user||remote===undefined||paused)return;
  if(!manual&&!auto()){status('Sincronización automática apagada.');return}
  if(busy){again=true;return}
  if(!navigator.onLine){status('Sin internet · se sincronizará al volver la conexión.');return}
  busy=true;controls();
  try{
    const start=clone(db),cloud=remote?parse(remote):null;
    if(massLoss(base,start)){pause('Pausado: en este dispositivo faltan muchos registros. Tiene '+describe(start)+'; la nube tiene '+describe(cloud)+'. Elige cuál conservar.');return}
    if(base&&count(base)&&massLoss(base,cloud||{})){pause('Pausado: en la nube faltan muchos registros. Tiene '+describe(cloud)+'; este dispositivo tiene '+describe(start)+'. Elige cuál conservar.');return}
    let m=cloud?merge(base,start,cloud):{data:start,conflicts:[]};
    if(!cloud||!same(m.data,cloud)){
      status('Sincronizando…');
      const known=remote,revision=crypto.randomUUID();let blocked=false,seen=cloud;
      const result=await runTransaction(path,v=>{
        blocked=false;
        // Firebase puede dar null antes de leer el servidor: se devuelve null para que compare y reintente.
        if(v===null&&known)return null;
        if(v){const now=parse(v);if(massLoss(base,now)){blocked=true;return undefined}seen=now;m=merge(base,start,now)}
        else m={data:start,conflicts:[]};
        return {payload:JSON.stringify(m.data),revision,updatedAt:Date.now()};
      },{applyLocally:false});
      const v=result.snapshot.val();
      if(blocked||!result.committed||v?.revision!==revision){remote=v;again=true;return}
      remote=v;
      if(m.conflicts.length&&base)keepCopy(seen,'nube antes de resolver un conflicto');
    }
    // Conserva lo que se haya anotado mientras se sincronizaba.
    const local=clone(db),next=merge(start,local,m.data).data;
    if(!same(next,local)){if(!base||m.conflicts.length||count(next)<count(local))keepCopy(local,'antes de sincronizar');apply(next)}
    setBase(m.data);
    if(!same(next,m.data))again=true;
    if(m.conflicts.length)notice=' Revisa, se editó en dos dispositivos: '+m.conflicts.map(c=>((c.kept.date||'')+' '+(c.kept.address||c.kept.description||'')).trim()).join('; ')+'.';
    status('Sincronizado · '+clock()+'.'+notice);
  }catch(e){fail(e)}
  finally{busy=false;controls();if(again){again=false;schedule(600)}}
}

// Solo aparecen cuando la sincronización se detiene por seguridad.
async function useMine(){
  if(!user||busy||remote===undefined)return;
  let cloud=null;try{cloud=remote?parse(remote):null}catch{}
  if(!confirm('La nube tiene '+describe(cloud)+'.\nEste dispositivo tiene '+describe(db)+'.\n¿Reemplazar la nube con los datos de este dispositivo?'))return;
  busy=true;controls();
  try{
    if(cloud)keepCopy(cloud,'nube antes de reemplazar');
    const mine=clone(db),expected=remote?.revision??null,revision=crypto.randomUUID();
    const result=await runTransaction(path,v=>{
      if(v===null&&expected!==null)return null;
      if((v?.revision??null)!==expected)return undefined;
      return {payload:JSON.stringify(mine),revision,updatedAt:Date.now()};
    },{applyLocally:false});
    const v=result.snapshot.val();
    if(!result.committed||v?.revision!==revision){status('La nube cambió mientras elegías. No se reemplazó nada; inténtalo otra vez.');remote=v;return}
    remote=v;setBase(mine);paused='';status('Sincronizado · '+clock());again=true;
  }catch(e){fail(e)}
  finally{busy=false;controls();if(again){again=false;schedule(600)}}
}
function useCloud(){
  if(!user||busy||!remote)return;
  try{
    const cloud=parse(remote);
    if(!confirm('Este dispositivo tiene '+describe(db)+'.\nLa nube tiene '+describe(cloud)+'.\n¿Reemplazar los datos de este dispositivo con los de la nube?'))return;
    keepCopy(db,'dispositivo antes de reemplazar');apply(cloud);setBase(cloud);paused='';status('Sincronizado · '+clock());
  }catch(e){fail(e)}finally{controls()}
}
function downloadCopy(){
  const c=copies()[0];if(!c)return;
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(c.data,null,2)],{type:'application/json'}));
  a.download='cpt-copia-'+new Date(c.at).toISOString().slice(0,16).replace(/[:T]/g,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

window.cptChanged=()=>{if(restoring||!user||paused)return;if(auto()){status('Cambios por sincronizar…');schedule()}else status('Cambios sin sincronizar. La sincronización automática está apagada.')};
// Otra pestaña del mismo navegador guardó cambios: usar esos datos y no los viejos.
window.addEventListener('storage',e=>{
  try{
    if(e.key==='cpt-v1'&&e.newValue){const d=JSON.parse(e.newValue);d.payments=Array.isArray(d.payments)?d.payments:[];db=d;render()}
    if(e.key===baseKey)base=readBase();
  }catch{}
});
window.addEventListener('online',()=>schedule(300));
window.addEventListener('offline',()=>status('Sin internet · puedes seguir trabajando; se sincronizará después.'));

el('cloudlogin').disabled=false;
el('cloudlogin').onclick=()=>signInWithPopup(auth,new GoogleAuthProvider()).catch(fail);
el('cloudout').onclick=()=>signOut(auth).catch(fail);
el('cloudsync').onclick=()=>{notice='';sync(true)};
el('cloudpush').onclick=useMine;el('cloudpull').onclick=useCloud;el('cloudcopy').onclick=downloadCopy;
el('cloudauto').onchange=()=>{try{localStorage.setItem(autoKey,auto()?'1':'0')}catch{}if(auto())sync();else{clearTimeout(timer);status('Sincronización automática apagada.')}};

onAuthStateChanged(auth,async u=>{
  if(stop){stop();stop=null}
  user=null;remote=undefined;paused='';notice='';clearTimeout(timer);
  el('cloudlogin').hidden=!!u;el('cloudout').hidden=!u;el('cloudactions').hidden=true;
  if(!u){status('Solo en este dispositivo · entra con Google para sincronizar.');return}
  if(u.email?.toLowerCase()!=='aleduarte682@gmail.com'||!u.emailVerified){status('Cuenta no autorizada.');await signOut(auth);return}
  user=u;el('cloudactions').hidden=false;
  try{el('cloudauto').checked=localStorage.getItem(autoKey)!=='0'}catch{el('cloudauto').checked=true}
  status('Conectando con la nube…');controls();
  stop=onValue(path,s=>{remote=s.val();paused='';controls();if(busy)again=true;else sync()},fail);
});
