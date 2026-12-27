'use strict';
const localAccess=['localhost','127.0.0.1'].includes(location.hostname)&&location.pathname.startsWith('/app/');
let member=null,sessionRef='',offlineLocal=false;
const allowed=(k,op='read')=>{
    if(!localAccess)return true;
    const value=member?.rights?.[k]?.[op];
    return value===true||['own','assigned','all'].includes(value);
};
function loadCloudModules(){
    if(localAccess&&(!member||member.role!=='OWNER'||member.legacy||!member.confirmed||offlineLocal))return;
    import('./cloud.js').then(()=>import('./admin.js')).catch(()=>{
        window.addEventListener('online',loadCloudModules,{once:true});
    });
}
function apiFetch(route,options={}){
    return fetch(route,{...options,headers:{...options.headers,'X-CPT-Session':sessionRef}});
}
async function api(route,body){
    if(offlineLocal)throw Error('Conecta el equipo e inicia sesión para continuar.');
    const response=await apiFetch('/api/'+route,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
    const data=await response.json().catch(()=>({}));
    if(response.status===401&&member?.id&&!['manage'].includes(route))await vault.lock();
    if(!response.ok)throw Error(data.error||'Acceso no autorizado o sesión caducada.');
    return data;
}
const vault=(()=>{
    let key,rawKey,boxId,timer,absolute,opened=false;
    const enc=new TextEncoder();
    const b64=bytes=>{
        let value='';
        for(let i=0;i<bytes.length;i+=8192)value+=String.fromCharCode(...bytes.subarray(i,i+8192));
        return btoa(value);
    };
    const bytes=str=>Uint8Array.from(atob(str),s=>s.charCodeAt(0));
    const random=n=>crypto.getRandomValues(new Uint8Array(n));
    async function derive(password,salt){
        const raw=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
        return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:enc.encode(salt)},raw,
            {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    }
    async function seal(text,name,k=key){
        const iv=random(12);
        const buf=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(name)},k,enc.encode(text));
        return JSON.stringify({iv:b64(iv),cipher:b64(new Uint8Array(buf))});
    }
    async function read(name,k=key){
        const value=localStorage.getItem(name);
        if(!value)return null;
        const box=JSON.parse(value);
        const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(box.iv),additionalData:enc.encode(name)},k,bytes(box.cipher));
        return new TextDecoder().decode(clear);
    }
    async function store(name,text){localStorage.setItem(name,await seal(text,name));}
    const alias=async name=>'cpt21-login-'+b64(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(name))));
    const block=id=>'cpt21:'+id+':wrapper';
    async function unwrap(id,password){
        const salt=localStorage.getItem(block(id)+':salt');
        if(!salt)return null;
        const payload=JSON.parse(await read(block(id),await derive(password,id+':'+salt)));
        if(payload?.user?.id!==id)throw Error('Identidad');
        return payload;
    }
    async function wrap(password,user,raw){
        const name=block(user.id);
        let salt=localStorage.getItem(name+':salt');
        if(!salt){salt=b64(random(24));localStorage.setItem(name+':salt',salt);}
        return seal(JSON.stringify({user,raw}),name,await derive(password,user.id+':'+salt));
    }
    async function use(payload){
        member=payload.user;rawKey=payload.raw;
        key=await crypto.subtle.importKey('raw',bytes(rawKey),'AES-GCM',false,['encrypt','decrypt']);
        boxId='cpt21:'+member.id+':'+member.epoch+':';
        draftPrefix=boxId+'draft-';
        cacheName=boxId+'cache';
    }
    async function open(name,password,result){
        const token=await alias(name);
        let id=result?.profile.id||localStorage.getItem(token);
        if(!id)throw Error('Sin copia local');
        let existing;
        try{existing=await unwrap(id,password);}catch{
            if(!result)throw Error('Acceso denegado');
            const suffix=':archivo:'+crypto.randomUUID();
            const previous=localStorage.getItem(block(id));
            if(previous){
                localStorage.setItem(block(id)+suffix,previous);
                alert('Se conservó la copia cifrada de la clave anterior. Los borradores antiguos necesitan esa clave y sus permisos originales.');
            }
        }
        if(!result){
            if(!existing||existing.user.username!==name||existing.user.legacy||existing.user.force_change)throw Error('Sin acceso local');
            await use(existing);
            return;
        }
        const user=result.profile;
        if(user.legacy){
            await use({user,raw:b64(random(32))});
            boxId='cpt21:transition:';draftPrefix=boxId+'draft-';cacheName=boxId+'cache';
            return;
        }
        const raw=existing?.raw||b64(random(32));
        await use({user,raw});
        localStorage.setItem(block(id),await wrap(password,user,raw));
        localStorage.setItem(token,id);
        if(existing&&existing.user.epoch!==user.epoch){
            const old='cpt21:'+id+':'+existing.user.epoch+':draft-';
            if(Object.keys(localStorage).some(n=>n.startsWith(old)))alert('Hay borradores de permisos anteriores. Se conservan aislados. Consulta al propietario para revisar los cambios.');
        }
    }
    async function change(current,password){
        const next={...member,epoch:member.epoch+1,force_change:false};
        const wrapped=await wrap(password,next,rawKey);
        const staging=block(member.id)+':pending';
        localStorage.setItem(staging,wrapped);
        const previous=draftPrefix,newPrefix='cpt21:'+member.id+':'+next.epoch+':';
        const keys=Object.keys(localStorage).filter(n=>n.startsWith(previous)||n===cacheName);
        for(const n of keys)await store(newPrefix+n.slice(boxId.length),await read(n));
        await api('manage',{action:'password',current,password});
        localStorage.setItem(block(member.id),wrapped);
        localStorage.removeItem(staging);
        await lock();
    }
    async function legacyDrafts(password){
        if(member.role!=='OWNER'||member.legacy)throw Error('Solo propietario');
        const salt=localStorage.getItem('cpt-salt');
        if(!salt)throw Error('No hay almacén de la versión anterior en este perfil.');
        const original=await derive(password,'operador:'+salt);
        if(await read('cpt-unlock',original)!=='CPT')throw Error('Clave anterior incorrecta');
        const names=Object.keys(localStorage).filter(n=>n.startsWith('cpt-pg-draft-'));
        for(const n of names)await store(draftPrefix+Date.now()+'-'+crypto.randomUUID(),JSON.stringify(parseCpt(await read(n,original))));
        reportPg('Borradores anteriores recuperados: '+names.length+'. Revisa antes de combinar.');
    }
    async function lock(){
        document.documentElement.classList.add('locked');
        opened=false;
        clearTimeout(timer);
        try{await apiFetch('/api/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(3000)});}catch{}
        key=rawKey=member=null;
        location.replace('/app/');
    }
    function reset(){
        if(opened){clearTimeout(timer);timer=setTimeout(lock,Math.min(1800000,Math.max(0,absolute-Date.now())));}
    }
    function start(){
        const form=document.getElementById('localLogin'),msg=document.getElementById('accessMessage'),submit=form.querySelector('button[type=submit]');
        const secret=form.elements.password,eye=document.getElementById('showPassword');
        const reveal=on=>{
            secret.type=on?'text':'password';eye.textContent=on?'Ocultar':'Mostrar';
            eye.setAttribute('aria-label',eye.textContent+' contraseña');
        };
        eye.onclick=()=>{reveal(secret.type==='password');secret.focus();};
        form.onsubmit=async event=>{
            event.preventDefault();
            if(submit.disabled)return;
            submit.disabled=true;msg.textContent='Verificando…';
            const username=form.elements.username.value.trim().normalize('NFKC').toLowerCase(),password=form.elements.password.value;
            form.elements.password.value='';reveal(false);
            try{
                let response;
                try{response=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},
                    body:JSON.stringify({username,password}),signal:AbortSignal.timeout(15000)});}catch{}
                offlineLocal=!response;
                if(response&&!response.ok){
                    msg.textContent=response.status===429?'Demasiados intentos. Espera '+response.headers.get('Retry-After')+' segundos.':'Acceso denegado.';
                    return;
                }
                const result=response?await response.json():null;
                sessionRef=result?.session||'';
                if(result?.profile?.force_change){
                    member=result.profile;
                    await forceChange(password);
                    return;
                }
                await open(username,password,result);
                await loadPg(offlineLocal);
                opened=true;absolute=Date.now()+28800000;reset();
                management.start();
                loadCloudModules();
                document.documentElement.classList.remove('locked');
                form.reset();msg.textContent='';
            }catch{
                key=rawKey=null;
                msg.textContent='No se pudo abrir la sesión. Comprueba tus datos y el almacenamiento local.';
            }finally{submit.disabled=false;}
        };
        for(const n of ['pointerdown','keydown'])window.addEventListener(n,reset);
        window.addEventListener('pageshow',event=>{if(event.persisted)lock()});
        document.getElementById('logoutLocal').onclick=async()=>{await writes;await lock();};
    }
    return {start,read,store,lock,change,legacyDrafts};
})();
if(!localAccess)document.documentElement.classList.remove('locked');
