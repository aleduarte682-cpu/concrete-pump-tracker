import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {getDatabase,ref,onValue,runTransaction} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js';
import {merge,same,massLoss,valid,describe,count,LISTS,stable} from './sync.js';
import firebaseWeb from './firebase-web.config.js';
const app=initializeApp(firebaseWeb);
const auth=getAuth(app),store=getDatabase(app),path=ref(store,'cptPersonal'),el=id=>document.getElementById(id);
const autoKey='cpt-auto-v2',baseKey='cpt-sync-base-v1',copiesKey='cpt-copias-v1';
let user=null,stop=null,remote,base=pgLocal?null:readBase(),first=false,seenPg='',busy=false,again=false,paused='',notice='',restoring=false,timer;
// remote: undefined = aún no se conoce la nube; null = nube vacía.

const status=t=>{el('cloudstatus').textContent=t};
const clone=x=>JSON.parse(JSON.stringify(x));
const parse=v=>valid(parseCpt(v.payload));
const auto=()=>el('cloudauto').checked;
const clock=()=>new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
function fail(e){status('No sincronizado: '+(e.code||e.message||'error de conexión')+'. Tus datos de este dispositivo siguen guardados.')}
function readBase(){try{const s=localStorage.getItem(baseKey);return s?valid(JSON.parse(s)):null}catch{return null}}
// En la PC los datos viven en PostgreSQL y en el navegador solo se guarda cifrado.
const baseBox=()=>cacheName.replace(/cache$/,'')+'cloud-base';
async function setBase(d){
  try{
    if(pgLocal)await vault.store(baseBox(),JSON.stringify(d));
    // La base solo avanza si los registros de este dispositivo quedaron guardados de verdad.
    else{if(localStorage.getItem('cpt-v1')!==JSON.stringify(db))return;localStorage.setItem(baseKey,JSON.stringify(d))}
    base=clone(d);
  }catch{}
}
const pgReady=()=>!!revision&&!pending&&!draftKey&&db===pgData;
// Un guardado fallido no debe dejar en pantalla datos que PostgreSQL no tiene.
async function pgReload(){
  if(pending||draftKey)return;
  const r=await apiFetch('/api/data',{cache:'no-store',signal:AbortSignal.timeout(10000)}).catch(()=>null);if(!r?.ok)return;
  const id=r.headers.get('X-Backup-Id'),d=await r.json().catch(()=>null);
  if(!id||!d||!validCpt(d)||pending||draftKey)return;
  db=pgData=d;revision=id;await cachePg(JSON.stringify(d),id);render();
}
async function pgFresh(){
  if(!pgReady())return false;
  const r=await apiFetch('/api/data',{method:'HEAD',cache:'no-store',signal:AbortSignal.timeout(8000)}).catch(()=>null);
  return !!r?.ok&&r.headers.get('X-Backup-Id')===revision&&pgReady();
}
function copies(){try{const a=JSON.parse(localStorage.getItem(copiesKey)||'[]');return Array.isArray(a)?a:[]}catch{return[]}}
function keepCopy(d,why){if(pgLocal||!count(d))return;try{localStorage.setItem(copiesKey,JSON.stringify([{at:Date.now(),why,data:clone(d)},...copies()].slice(0,3)))}catch{}controls()}
function controls(){
  const ready=!!user&&remote!==undefined&&!busy;
  el('cloudsync').disabled=!ready;el('cloudpush').disabled=!ready;el('cloudpull').disabled=!ready||!remote;el('cloudpull').hidden=pgLocal;
  el('cloudauto').disabled=!user;el('cloudsync').hidden=!!paused;
  el('cloudmanual').hidden=!paused;el('cloudcopy').hidden=pgLocal||!copies().length;
  if(paused)el('cloudDetails').open=true;
}
async function apply(d){
  restoring=true;
  try{
    if(!pgLocal){db=clone(d);save();return}
    // PostgreSQL admite un borrado por guardado y comprueba la revisión en cada uno.
    for(const k of LISTS){
      const keep=new Set((d[k]||[]).map(x=>x.id));
      for(const x of [...db[k]])if(!keep.has(x.id)){
        db[k]=db[k].filter(y=>y.id!==x.id);
        if(!await pgCommit(k+'/'+x.id)){db[k].push(x);render();throw Error('PostgreSQL no permitió borrar un registro')}
      }
    }
    const put=(k,x)=>{const i=db[k].findIndex(y=>y.id===x.id),old=db[k][i];if(i<0)db[k].push(clone(x));else db[k][i]=clone(x);
      return()=>{db[k]=old?db[k].map(y=>y.id===x.id?old:y):db[k].filter(y=>y.id!==x.id);return !old}};
    const rows=LISTS.flatMap(k=>(d[k]||[]).filter(x=>stable(db[k].find(y=>y.id===x.id))!==stable(x)).map(x=>[k,x]));
    if(rows.length){
      const undo=rows.map(([k,x])=>put(k,x));
      if(!await pgCommit()){
        undo.forEach(f=>f());const no=[];
        // El servidor rechaza los que ya se habían borrado en la PC: se omiten y se borran también de la nube.
        for(const [k,x] of rows){const back=put(k,x);if(!await pgCommit()){if(!back()){throw Error('PostgreSQL rechazó un cambio en '+label(k,x))}no.push(label(k,x))}}
        if(no.length)notice=' Ya estaban borrados en la PC y no se volvieron a agregar: '+no.join('; ')+'.';
      }
      render();
    }
  }finally{restoring=false}
}
// Guarda db en PostgreSQL en la misma fila que los demás guardados. false = el servidor lo rechazó (403).
function pgCommit(removed){
  const body=JSON.stringify(db);pending++;let ok=false,error;
  const task=writes.then(async()=>{
    try{
      if(!revision||db!==pgData)throw Error('PostgreSQL no está listo');
      const headers={'Content-Type':'application/json','X-Backup-Id':revision};if(removed)headers['X-Delete-Record']=removed;
      const r=await apiFetch('/api/data',{method:'POST',headers,body,signal:AbortSignal.timeout(15000)});
      if(r.status===403)return;
      if(!r.ok)throw Error('PostgreSQL no guardó ('+r.status+')');
      const saved=await r.json();if(!saved.success||!saved.backupId)throw Error('PostgreSQL no confirmó');
      revision=String(saved.backupId);await cachePg(body,revision);ok=true;reportPg('Guardado en PostgreSQL - respaldo '+revision);
    }catch(e){error=e}finally{pending--}
  });
  writes=task;
  return task.then(()=>{if(error)throw error;return ok});
}
const label=(k,x)=>({jobs:'Trabajo',fuel:'Combustible',payments:'Pago',expenses:'Gasto'})[k]+' '+x.date+' · '+(x.address||x.description||money((x.amount||0)/100));
// Primera unión en la PC: se muestra lo que entraría en PostgreSQL y se pide permiso.
function firstJoin(mine,cloud){
  const lines=[],plain=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');let up=0;
  for(const k of LISTS){
    const a=mine[k]||[],b=cloud[k]||[],ids=new Set(a.map(x=>x.id)),far=new Set(b.map(x=>x.id));
    up+=a.filter(x=>!far.has(x.id)).length;
    for(const x of b)if(!ids.has(x.id))lines.push('• '+label(k,x)+(a.some(y=>y.date===x.date&&(k==='jobs'?plain(y.address)===plain(x.address):y.amount===x.amount))?' (¡posible repetido!)':''));
  }
  if(!lines.length&&!up)return true;
  return confirm('Primera sincronización de la PC con la nube.\n\nSe agregarán a PostgreSQL: '+(lines.length||'ninguno')+'\n'+lines.slice(0,15).join('\n')+(lines.length>15?'\n… y '+(lines.length-15)+' más':'')+'\n\nSe agregarán a la nube: '+(up||'ninguno')+'\n\n¿Continuar?');
}
function pause(t){paused=t;status(t);controls()}
function schedule(ms=1200){clearTimeout(timer);timer=setTimeout(()=>sync(),ms)}

async function sync(manual=false){
  if(!user||remote===undefined||paused)return;
  if(!manual&&!auto()){status('Sincronización automática apagada.');return}
  if(busy){again=true;return}
  if(!navigator.onLine){status('Sin internet · se sincronizará al volver la conexión.');return}
  busy=true;controls();
  try{
    if(pgLocal&&!await pgFresh()){await pgReload();if(!await pgFresh()){status('Esperando a PostgreSQL antes de sincronizar.');schedule(15000);return}}
    const start=clone(db),cloud=remote?parse(remote):null,opt={prefer:pgLocal?'local':'remote'};
    if(!count(start)&&!cloud){status('Todavía no hay registros para sincronizar.');return}
    if(pgLocal&&!base&&cloud&&!first){
      if(!firstJoin(start,cloud)){el('cloudauto').checked=false;try{localStorage.setItem(autoKey,'0')}catch{}status('Sincronización apagada. No se cambió nada.');return}
      first=true;
    }
    if(massLoss(base,start)){pause('Pausado: en este dispositivo faltan muchos registros. Tiene '+describe(start)+'; la nube tiene '+describe(cloud)+'. Elige cuál conservar.');return}
    if(base&&count(base)&&massLoss(base,cloud||{})){pause('Pausado: en la nube faltan muchos registros. Tiene '+describe(cloud)+'; este dispositivo tiene '+describe(start)+'. Elige cuál conservar.');return}
    let m=cloud?merge(base,start,cloud,opt):{data:start,conflicts:[]};
    if(!cloud||!same(m.data,cloud)){
      status('Sincronizando…');
      const known=remote,stamp=crypto.randomUUID();let blocked=false,seen=cloud;
      const result=await runTransaction(path,v=>{
        blocked=false;
        // Firebase puede dar null antes de leer el servidor: se devuelve null para que compare y reintente.
        if(v===null&&known)return null;
        if(v){const now=parse(v);if(massLoss(base,now)){blocked=true;return undefined}seen=now;m=merge(base,start,now,opt)}
        else m={data:start,conflicts:[]};
        return {payload:JSON.stringify(m.data),revision:stamp,updatedAt:Date.now()};
      },{applyLocally:false});
      const v=result.snapshot.val();
      if(blocked||!result.committed||v?.revision!==stamp){remote=v;again=true;return}
      remote=v;
      if(m.conflicts.length&&base)keepCopy(seen,'nube antes de resolver un conflicto');
    }
    // Conserva lo que se haya anotado mientras se sincronizaba.
    const local=clone(db),next=merge(start,local,m.data).data;
    if(!same(next,local)){if(!base||m.conflicts.length||count(next)<count(local))keepCopy(local,'antes de sincronizar');await apply(next)}
    await setBase(m.data);if(pgLocal)seenPg=revision;
    if(!same(db,m.data))again=true;
    if(m.conflicts.length)notice=' Revisa, se editó en dos dispositivos: '+m.conflicts.map(c=>((c.kept.date||'')+' '+(c.kept.address||c.kept.description||'')).trim()).join('; ')+'.';
    status('Sincronizado · '+clock()+'.'+notice);
  }catch(e){if(pgLocal)await pgReload();fail(e)}
  finally{busy=false;controls();if(again){again=false;schedule(600)}}
}

// Solo aparecen cuando la sincronización se detiene por seguridad.
async function useMine(){
  if(!user||busy||remote===undefined)return;
  let cloud=null;try{cloud=remote?parse(remote):null}catch{}
  if(!confirm('La nube tiene '+describe(cloud)+'.\nEste dispositivo tiene '+describe(db)+'.\n¿Reemplazar la nube con los datos de este dispositivo?'))return;
  busy=true;controls();
  try{
    if(pgLocal&&!await pgFresh()){status('PostgreSQL tiene cambios sin confirmar. Recarga la página.');return}
    if(cloud)pgLocal?saveFile(cloud,'nube'):keepCopy(cloud,'nube antes de reemplazar');
    const mine=clone(db),expected=remote?.revision??null,stamp=crypto.randomUUID();
    const result=await runTransaction(path,v=>{
      if(v===null&&expected!==null)return null;
      if((v?.revision??null)!==expected)return undefined;
      return {payload:JSON.stringify(mine),revision:stamp,updatedAt:Date.now()};
    },{applyLocally:false});
    const v=result.snapshot.val();
    if(!result.committed||v?.revision!==stamp){status('La nube cambió mientras elegías. No se reemplazó nada; inténtalo otra vez.');remote=v;return}
    remote=v;await setBase(mine);paused='';status('Sincronizado · '+clock());again=true;
  }catch(e){fail(e)}
  finally{busy=false;controls();if(again){again=false;schedule(600)}}
}
async function useCloud(){
  if(!user||busy||!remote||pgLocal)return;
  try{
    const cloud=parse(remote);
    if(!confirm('Este dispositivo tiene '+describe(db)+'.\nLa nube tiene '+describe(cloud)+'.\n¿Reemplazar los datos de este dispositivo con los de la nube?'))return;
    keepCopy(db,'dispositivo antes de reemplazar');await apply(cloud);await setBase(cloud);paused='';status('Sincronizado · '+clock());
  }catch(e){fail(e)}finally{controls()}
}
function saveFile(d,name,at=Date.now()){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));
  a.download='cpt-'+name+'-'+new Date(at).toISOString().slice(0,16).replace(/[:T]/g,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function downloadCopy(){const c=copies()[0];if(c)saveFile(c.data,'copia',c.at)}

window.cptChanged=()=>{if(restoring||!user||paused)return;if(auto()){status('Cambios por sincronizar…');schedule()}else status('Cambios sin sincronizar. La sincronización automática está apagada.')};
// Otra pestaña del mismo navegador guardó cambios: usar esos datos y no los viejos.
window.addEventListener('storage',e=>{
  if(pgLocal)return;
  try{
    if(e.key==='cpt-v1'&&e.newValue){const d=JSON.parse(e.newValue);d.payments=Array.isArray(d.payments)?d.payments:[];db=d;render()}
    if(e.key===baseKey)base=readBase();
  }catch{}
});
// Cambios guardados en PostgreSQL desde otra ventana o por otro trabajador.
if(pgLocal)setInterval(()=>{if(user&&remote!==undefined&&!busy&&pgReady()&&revision!==seenPg)sync()},30000);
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
  if(pgLocal)try{const t=await vault.read(baseBox());base=t?valid(parseCpt(t)):null}catch{base=null}
  status('Conectando con la nube…');controls();
  stop=onValue(path,s=>{remote=s.val();paused='';controls();if(busy)again=true;else sync()},fail);
});
