import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {getDatabase,ref,get,runTransaction} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js';
const app=initializeApp({apiKey:'AIzaSyBgD6RKqARtaUR_1Y9qJrwG0xcooNS7YqM',authDomain:'concrete-pump-tracker.firebaseapp.com',projectId:'concrete-pump-tracker',databaseURL:'https://concrete-pump-tracker-default-rtdb.firebaseio.com',appId:'1:355176704209:web:c901b0ec3f107f8404bdf0'});
const auth=getAuth(app), store=getDatabase(app), path=ref(store,'cptPersonal'), el=id=>document.getElementById(id), status=t=>el('cloudstatus').textContent=t;
let user=null, baseline=undefined, busy=false, dirty=false, timer, restoring=false;
const autoKey="cpt-auto-v1";
function autoWanted(){try{return localStorage.getItem(autoKey)==="1"}catch{return false}}
function rememberAuto(){try{localStorage.setItem(autoKey,el("cloudauto").checked?"1":"0")}catch{}}
const snapshot=()=>JSON.stringify(db);
function valid(s){let d=JSON.parse(s);if(d.version!==1||!['jobs','fuel','payments'].every(k=>Array.isArray(d[k])))throw Error('Formato de respaldo inválido');for(const k of ['jobs','fuel','payments'])for(const x of d[k]){if(!x||typeof x.id!=='string'||!/^[a-z0-9]+$/.test(x.id))throw Error('Registro inválido')}return d;}
function error(e){status('No sincronizado: '+(e.code||e.message||'error de conexión')+'. Tus datos locales siguen disponibles.');}
function controls(){el('cloudpush').disabled=busy||!user;el('cloudpull').disabled=busy||!user;el('cloudauto').disabled=busy||!user||baseline===undefined;}
async function inspect(){let v=(await get(path)).val();if(!v){baseline=null;status('Nube vacía. Pulsa Guardar en nube para crear el primer respaldo.');}else if(v.payload===snapshot()){baseline=v.revision;status('Respaldo local y nube coinciden.');}else{baseline=undefined;status('Existe un respaldo en la nube. Elige recuperar o guardar explícitamente.');}controls();}
async function push(manual=false){if(!user||busy||!navigator.onLine)return;if(!manual&&baseline===undefined)return;busy=true;controls();try{let current=(await get(path)).val();let expected=baseline;if(expected===undefined||((current?.revision??null)!==expected)){if(!manual||!confirm('La nube contiene otra versión. ¿Reemplazarla con los datos de este teléfono?')){el('cloudauto').checked=false;rememberAuto();baseline=undefined;status('Conflicto: no se sobrescribió la nube. Recupera o guarda manualmente.');return;}expected=current?.revision??null;}let payload=snapshot(),revision=crypto.randomUUID();
let result=await runTransaction(path,v=>{
    // Firebase may initially supply null before loading the server value.
    // Returning null lets the server compare and retry without overwriting a nonempty value.
    if(v===null&&expected!==null)return null;
    if((v?.revision??null)!==expected)return undefined;
    return {payload,revision,updatedAt:Date.now()};
},{applyLocally:false});
if(!result.committed||result.snapshot.val()?.revision!==revision){baseline=undefined;el('cloudauto').checked=false;rememberAuto();status('La nube cambió durante el guardado. No se sobrescribió.');return;}baseline=revision;dirty=snapshot()!==payload;status('Respaldo guardado en nube · '+new Date().toLocaleTimeString());}catch(e){error(e);}finally{busy=false;controls();if(dirty&&el('cloudauto').checked&&baseline!==undefined&&navigator.onLine){clearTimeout(timer);timer=setTimeout(()=>push(false),5000);}}}
async function pull(){if(!user||busy)return;busy=true;controls();try{let v=(await get(path)).val();if(!v){status('Todavía no hay respaldo en nube.');return;}let d=valid(v.payload);if(!confirm('¿Reemplazar los registros de este teléfono por el respaldo de la nube? Conserva primero tu JSON.'))return;restoring=true;db=d;save();baseline=v.revision;dirty=false;status('Respaldo recuperado correctamente.');}catch(e){error(e);}finally{restoring=false;busy=false;controls();}}
window.cptChanged=()=>{if(restoring)return;dirty=true;if(user){status('Cambios locales pendientes de respaldo.');if(el('cloudauto').checked){clearTimeout(timer);timer=setTimeout(()=>push(false),1200);}}};
el('cloudlogin').disabled=false;el('cloudlogin').onclick=()=>signInWithPopup(auth,new GoogleAuthProvider()).catch(error);el('cloudout').onclick=()=>signOut(auth).catch(error);el('cloudpush').onclick=()=>push(true);el('cloudpull').onclick=pull;el('cloudauto').onchange=()=>{rememberAuto();if(el('cloudauto').checked)push(false);else clearTimeout(timer)};
onAuthStateChanged(auth,async u=>{user=null;baseline=undefined;el('cloudauto').checked=false;el('cloudlogin').hidden=!!u;el('cloudout').hidden=!u;el('cloudactions').hidden=true;if(!u){status('Modo local · inicia sesión para respaldar.');return;}if(u.email?.toLowerCase()!=='aleduarte682@gmail.com'||!u.emailVerified){status('Cuenta no autorizada.');await signOut(auth);return;}user=u;el('cloudactions').hidden=false;controls();try{await inspect();if(baseline!==undefined){el("cloudauto").checked=autoWanted();controls()}}catch(e){error(e)}});
window.addEventListener('online',()=>{if(user&&dirty&&el('cloudauto').checked)push(false)});window.addEventListener('offline',()=>status('Sin internet · puedes seguir trabajando localmente.'));
