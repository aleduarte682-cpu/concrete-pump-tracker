
const $=id=>document.getElementById(id), money=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'}), cents=n=>Ledger.decimal(n===''?0:n), today=()=>{let d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}, uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let db={version:1,organizationId:'personal',operatorId:'owner',jobs:[],fuel:[]};try{let saved=!localAccess&&localStorage.getItem('cpt-v1');if(saved)db=JSON.parse(saved)}catch(e){};db.payments=Array.isArray(db.payments)?db.payments:[];function save(deleted){if(pgLocal){savePg(deleted);render();return}try{localStorage.setItem('cpt-v1',JSON.stringify(db))}catch(e){alert('No se pudo guardar permanentemente. Exporta un respaldo.')}render();window.cptChanged?.()}function show(id){document.querySelectorAll('main>section:not(#cloudpanel)').forEach(x=>x.classList.toggle('hidden',x.id!==id));document.querySelectorAll('nav button').forEach((b,i)=>b.classList.toggle('active',['home','jobs','fuel','import','history','agenda','finance','map','alerts','admin','expenses'][i]===id));render()}function monday(s){let d=new Date(s+'T12:00:00');d.setDate(d.getDate()-(d.getDay()+6)%7);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}function mine(x){return !localAccess||!x.operatorId||x.operatorId===db.operatorId}function whose(x){return mine(x)?'':' · '+esc(Work.name(x.operatorId))}function gross(j){return Ledger.calculate(j).gross}function jobType(j){return j.jobType||((j.status==='done'&&j.trucks===0&&/hibiscus/i.test(j.address))?'helper':'pump')}function own(j){return Ledger.calculate(j).own}function jobLabel(j){return jobType(j)==='helper'?'Servicio de ayudante':(j.trucks===1?'1 camión':j.trucks+' camiones')+(jobType(j)==='shared'?' · '+j.pumps+' bombas':'')}function jobMode(){let t=$('jobtype').value,h=t==='helper',sh=t==='shared';for(let id of ['helperfields','sharedfields','pumpfields','pumpfees','sharefield','suggestbutton']){let hide=id==='helperfields'?!h:id==='sharedfields'?!sh:id==='sharefield'?h||sh:h;$(id).hidden=hide;$(id).style.display=hide?'none':'';}for(let id of ['trucks','rate','extra','share'])$(id).disabled=h||(id==='share'&&sh);$('pumps').disabled=!sh;for(let id of ['helpergross','helperpay'])$(id).disabled=!h;}function expenseRows(){return Array.isArray(db.expenses)?db.expenses.filter(x=>x&&typeof x.id==='string'&&/^[a-z0-9]+$/.test(x.id)&&typeof x.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&Number.isSafeInteger(x.amount)&&x.amount>0&&['Camioneta','Bomba','Otro'].includes(x.equipment)&&typeof x.category==='string'&&typeof x.description==='string'):[]}function totals(w,of=mine){let jobs=db.jobs.filter(j=>of(j)&&monday(j.date)===w&&j.status==='done'),fuel=db.fuel.filter(f=>of(f)&&monday(f.date)===w),g=fuel.reduce((s,f)=>s+f.amount,0),o=jobs.reduce((s,j)=>s+own(j),0),r=Math.round(g/2),expenses=expenseRows().filter(x=>of(x)&&monday(x.date)===w),e=expenses.reduce((a,x)=>a+x.amount,0),er=Math.round(e/2);return {jobs,fuel,g,o,r,expenses,e,er,pay:o+r+er,net:o+r+er-g-e,trucks:jobs.reduce((s,j)=>s+j.trucks,0)}}
function card(j){let q=encodeURIComponent(j.address);return `<article><small>${esc(j.date)} ${esc(j.hour)} · ${esc({planned:'Programado',done:'Terminado',cancelled:'Cancelado'}[j.status])}${whose(j)}</small><p><b>${esc(j.address)}</b></p><p>${j.status==='planned'?'Camiones pendientes · '+(j.rate?money(j.rate/100)+' tarifa sugerida':'Tarifa pendiente'):jobLabel(j)+' · '+money(gross(j)/100)+' bruto · '+money(own(j)/100)+' personal'}</p>${j.status==='planned'?`<button data-click="a22" data-record="${j.id}">Finalizar trabajo</button>`:''}${j.collect?'<p>Cobro cliente: '+money(j.collect/100)+'</p>':''}<a class="btn secondary" target="_blank" rel="noopener" href="https://waze.com/ul?q=${q}&navigate=yes">Waze</a><a class="btn secondary" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${q}&travelmode=driving">Google Maps</a><a class="btn secondary" target="_blank" rel="noopener" href="https://maps.apple.com/?daddr=${q}&dirflg=d">Apple Maps</a><button data-click="a23" data-record="${j.id}">Editar</button><button class="secondary" data-click="a24" data-record="${j.id}">Eliminar</button></article>`}let editing=null;function edit(id){let j=db.jobs.find(x=>x.id===id);editing=id;for(let k of ['address','date','hour','trucks','share','status','notes'])$(k).value=j.status==='planned'&&k==='trucks'?'':j[k]??'';for(let k of ['rate','extra','collect'])$(k).value=j.status==='planned'&&k==='rate'&&!j[k]?'':j[k]/100;$('jobtype').value=jobType(j);$('pumps').value=j.pumps||2;$('helpergross').value=gross(j)/100;$('helperpay').value=own(j)/100;jobMode();Foundation.edit(j);show('jobs');window.scrollTo(0,0)}function remove(type,id){if(confirm('¿Eliminar registro?')){db[type]=db[type].filter(x=>x.id!==id);save(type+'/'+id)}}
function render(){let w=monday($('week').value||today()),t=totals(w);$('stats').innerHTML=[['A cobrar',money(t.pay/100)],['Neto antes de impuestos',money(t.net/100)],['Trabajos',t.jobs.length],['Camiones',t.trucks]].map(([a,b])=>`<div><small>${a}</small><strong>${b}</strong></div>`).join('');$('summary').textContent=`Mi parte ${money(t.o/100)} · combustible ${money(t.g/100)} · reembolso ${money(t.r/100)} · gastos operativos ${money(t.e/100)} · reembolso operativo ${money(t.er/100)}. Estimado. Recibido: ${money(received(w)/100)}.`;$('weekjobs').innerHTML=db.jobs.filter(j=>mine(j)&&monday(j.date)===w).map(card).join('')||'<p>Sin trabajos esta semana.</p>';$('alljobs').innerHTML=[...db.jobs].sort((a,b)=>b.date.localeCompare(a.date)).map(card).join('');$('fuellist').innerHTML=db.fuel.map(f=>`<article>${esc(f.date)} · ${esc(f.type)} · ${money(f.amount/100)}${whose(f)} <button class="secondary" data-click="a25" data-record="${f.id}">Eliminar</button></article>`).join('');let weeks=[...new Set([...db.jobs,...db.fuel,...expenseRows()].filter(mine).map(x=>monday(x.date)).concat(db.payments.filter(mine).map(x=>x.week)))].sort().reverse();$('historylist').innerHTML=weeks.map(w=>{let t=totals(w);return `<article><b>Semana ${w}</b><p>${t.jobs.length} trabajos · ${t.trucks} camiones</p><p>Estimado neto: ${money(t.net/100)}</p><p>Recibido: ${money(received(w)/100)} · Neto real (si el pago está completo): ${money((received(w)-t.g-t.e)/100)}</p></article>`}).join('')||'<p>Sin historial registrado.</p>'}
function received(w,of=mine){return db.payments.filter(p=>of(p)&&p.week===w).reduce((a,p)=>a+p.amount,0)}
$('jobform').addEventListener('reset',()=>queueMicrotask(jobMode));$('jobform').onsubmit=e=>{e.preventDefault();let mode=$('jobtype').value;if(mode!=='helper'&&$('status').value==='done'&&($('trucks').value===''||Number($('trucks').value)<1||$('rate').value==='')){alert('Confirma cantidad real de camiones y tarifa antes de finalizar.');return}if($('status').value==='planned'&&db.jobs.some(x=>x.id!==editing&&x.date===$('date').value&&x.address.toLowerCase().replace(/[^a-z0-9]/g,'')===$('address').value.toLowerCase().replace(/[^a-z0-9]/g,'')&&x.status!=='cancelled')&&!confirm('Ya existe un trabajo en esta dirección y fecha. ¿Guardar otro?'))return;let j={id:editing||uid(),organizationId:db.organizationId,operatorId:db.jobs.find(x=>x.id===editing)?.operatorId||db.operatorId};for(let k of ['address','date','hour','status','notes'])j[k]=$(k).value;for(let k of ['trucks','share'])j[k]=Number($(k).value);if(j.status==='planned')j.trucks=0;for(let k of ['rate','extra','collect'])j[k]=cents($(k).value);j.jobType=mode;let was=db.jobs.find(x=>x.id===editing);if(was?.collectHeld&&was.collect===j.collect)j.collectHeld=was.collectHeld;if(mode==='helper'){let a=$('helpergross').value,b=$('helperpay').value;if((j.status==='done'&&(a===''||b===''))||!Number.isSafeInteger(cents(a))||!Number.isSafeInteger(cents(b))||cents(b)<0||cents(a)<cents(b)){alert('Confirma el importe del servicio y tu pago acordado.');return}j.trucks=0;j.rate=cents(a);j.extra=0;j.helperPay=cents(b);j.share=j.rate?Math.round(100*j.helperPay/j.rate):0;}else if(mode==='shared'){j.pumps=Number($('pumps').value);if(!Number.isInteger(j.pumps)||j.pumps<2||j.pumps>100){alert('Indica entre 2 y 100 bombas.');return}j.share=Math.round(100/(j.pumps+1));}try{Foundation.apply(j)}catch(error){alert(error.message);return}db.jobs=db.jobs.filter(x=>x.id!==j.id);db.jobs.push(j);editing=null;e.target.reset();jobMode();$('date').value=defaultDate();save();show('home')};$('fuelform').onsubmit=e=>{e.preventDefault();db.fuel.push({id:uid(),date:$('fdate').value,type:$('ftype').value,amount:cents($('amount').value)});$('amount').value='';save()};function shiftDate(s,n){let d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function defaultDate(hour=''){let morning=db.jobs.filter(j=>mine(j)&&j.date===today()&&j.status!=='cancelled'&&j.hour&&j.hour<'12:00');return morning.length&&(!hour||morning.some(j=>j.hour<hour))?today():shiftDate(today(),1)}
function finish(id){edit(id);$('status').value='done';if($('jobtype').value==='helper')$('helperpay').focus();else{$('trucks').value='';$('trucks').focus()}}
function suggest(silent=false){if($('jobtype').value==='helper')return;let a=$('address').value.toLowerCase(),norm=x=>x.toLowerCase().replace(/[^a-z0-9]/g,''),j=[...db.jobs].filter(j=>j.status==='done'&&j.trucks>0&&j.rate>0&&norm(j.address)===norm(a)).sort((x,y)=>y.date.localeCompare(x.date))[0];let n=j?j.rate/100:/port st\.? lucie/.test(a)?500:/boca raton|delray|wellington|west palm/.test(a)?350:/miami beach|fort lauderdale|wilton manors|parkland/.test(a)?250:/margate/.test(a)?300:/miami|homestead|coral gables/.test(a)?200:null;if(n===null){if(!silent)alert('Zona desconocida: tarifa pendiente.');return}if(!silent||!$('rate').value)$('rate').value=n;if(!silent)alert('Tarifa sugerida: '+money(n)+'. Confirma al finalizar.')}
function report(){let w=monday($('week').value||today()),t=totals(w),s=`CPT · Semana ${w}\n`+t.jobs.map(j=>`${j.date} ${j.hour} — ${j.address} · ${jobLabel(j)} · ${money(gross(j)/100)} bruto · Pago operador ${money(own(j)/100)}`).join('\n')+`\nTrabajos: ${t.jobs.length} | Camiones: ${t.trucks}\nCombustible: ${money(t.g/100)}\n50% reembolso: ${money(t.r/100)}\nGastos operativos: ${money(t.e/100)}\n50% reembolso operativo: ${money(t.er/100)}\nTotal estimado a pagar: ${money(t.pay/100)}`;if(navigator.share)navigator.share({text:s}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(s).then(()=>alert('Cierre copiado')).catch(()=>prompt('Copia el cierre',s));else prompt('Copia el cierre',s)}
async function imageReport(){
 let w=monday($('week').value||today()),t=totals(w),jobs=[...t.jobs].sort((a,b)=>(a.date+' '+a.hour).localeCompare(b.date+' '+b.hour));
 let canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');canvas.width=1080;
 function wrap(text,max=940){ctx.font='28px system-ui';let lines=[],line='';for(let word of String(text).split(/\s+/)){let next=line?line+' '+word:word;if(ctx.measureText(next).width>max&&line){lines.push(line);line=word}else line=next}if(line)lines.push(line);return lines}
 let rows=jobs.map(j=>({j,lines:wrap(j.address)}));let expenseLines=t.expenses.flatMap(x=>wrap(x.date+' · '+x.equipment+' · '+x.category+' · '+x.description+' · '+money(x.amount/100)));let height=940+expenseLines.length*36+rows.reduce((a,r)=>a+110+r.lines.length*36,0);canvas.height=height;ctx.fillStyle='#17191c';ctx.fillRect(0,0,1080,height);ctx.fillStyle='#d83b35';ctx.fillRect(0,0,1080,12);let y=65;
 function txt(s,x,y,size=28,color='#ffffff',bold=false){ctx.fillStyle=color;ctx.font=(bold?'bold ':'')+size+'px system-ui';ctx.fillText(s,x,y)}
 let logo=document.querySelector('.companylogo');try{await logo.decode();let lw=160,lh=lw*logo.naturalHeight/logo.naturalWidth;ctx.drawImage(logo,48,35,lw,lh)}catch(e){};txt('MIX MIAMI CONCRETE',240,95,36,'#9bd55b',true);y=205;txt('CIERRE SEMANAL · CPT',48,y,38,'#fff',true);y+=42;txt(w+' al '+shiftDate(w,6),48,y,27,'#b4b7bd');y+=48;
 for(let {j,lines} of rows){let h=98+lines.length*36;ctx.fillStyle='#292d32';ctx.fillRect(40,y,1000,h);txt(j.date+'  '+(j.hour||''),60,y+32,25,'#b4b7bd');let ly=y+68;for(let l of lines){txt(l,60,ly,28,'#fff',true);ly+=36}txt(jobLabel(j)+' · '+money(gross(j)/100)+' bruto · Pago '+money(own(j)/100),60,ly,26,'#9bd55b');y+=h+12}
 y+=28;txt('Trabajos: '+jobs.length+'   |   Camiones: '+t.trucks,48,y,30,'#fff',true);y+=47;txt('COMBUSTIBLE',48,y,30,'#9bd55b',true);let types={Gasolina:0,'Diésel':0,'Sin especificar':0};for(let f of t.fuel){let k=f.type==='Gasolina'?'Gasolina':/diesel|diésel/i.test(f.type)?'Diésel':'Sin especificar';types[k]+=f.amount}for(let k of Object.keys(types)){y+=36;txt(k+': '+money(types[k]/100),48,y,27)}y+=42;txt('Total gastado: '+money(t.g/100),48,y,29,'#fff',true);y+=40;txt('Reembolso 50%: '+money(t.r/100),48,y,29);y+=42;txt('GASTOS OPERATIVOS: '+money(t.e/100),48,y,29,'#fff',true);for(let line of expenseLines){y+=36;txt(line,48,y,26)}y+=40;txt('Reembolso operativo 50%: '+money(t.er/100),48,y,29);y+=48;txt('TOTAL ESTIMADO A PAGAR: '+money(t.pay/100),48,y,35,'#9bd55b',true);y+=35;txt('Recibido registrado: '+money(received(w)/100),48,y,24,'#b4b7bd');
 canvas.toBlob(async blob=>{if(!blob){alert('No se pudo generar la imagen.');return}let file=new File([blob],'CPT-cierre-'+w+'.png',{type:'image/png'});if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:'Cierre semanal CPT'});return}catch(e){if(e.name==='AbortError')return}}let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)},'image/png');
}
function backup(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(db,null,2)],{type:'application/json'}));a.download='cpt-respaldo.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}$('restore').onchange=async e=>{try{const d=parseCpt(await e.target.files[0].text());if(confirm('¿Reemplazar todos los registros locales?')){db=d;save()}}catch(e){alert('Respaldo inválido')}};const originalRender=render;render=function(){originalRender();let paid=db.payments.filter(mine).reduce((a,p)=>a+p.amount,0),weeks=new Set(db.payments.filter(mine).map(p=>p.week)),fuel=db.fuel.filter(f=>mine(f)&&weeks.has(monday(f.date))).reduce((a,f)=>a+f.amount,0);$('accumulated').innerHTML='<article><b>Acumulado de semanas con pagos</b><p>Recibido: '+money(paid/100)+'</p><p>Neto recibido menos gastos de trabajo: '+money((paid-fuel-expenseRows().filter(x=>mine(x)&&weeks.has(monday(x.date))).reduce((a,x)=>a+x.amount,0))/100)+'</p><small>Incluye pagos parciales si existen.</small></article>';$('agendalist').innerHTML=[...db.jobs].filter(j=>j.status==='planned').sort((a,b)=>(a.date+' '+a.hour).localeCompare(b.date+' '+b.hour)).map(j=>(j.date<today()?'<p class="danger">Pendiente de fecha anterior</p>':'')+card(j)).join('')||'<p>No tienes trabajos programados.</p>';$('paymentslist').innerHTML=db.payments.map(p=>`<article>${esc(p.date)} · Semana ${esc(p.week)} · ${money(p.amount/100)}${whose(p)} <button class="secondary" data-click="a26" data-record="${p.id}">Eliminar</button></article>`).join('')};
$('paymentform').onsubmit=e=>{e.preventDefault();db.payments.push({id:uid(),week:monday($('pweek').value),date:$('pdate').value,amount:cents($('pamount').value)});$('pamount').value='';save()};
$('merge').onchange=async e=>{try{if(localAccess&&!offlineLocal)await api('output?kind=imports');const d=parseCpt(await e.target.files[0].text());db.expenses??=[];let norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');let add=0;for(let k of ['jobs','fuel','payments','expenses'])for(let x of d[k]){if(db[k].some(y=>y.id===x.id||(k==='jobs'&&y.date===x.date&&norm(y.address)===norm(x.address))||(k==='fuel'&&y.date===x.date&&y.amount===x.amount)||(k==='payments'&&y.week===x.week&&y.amount===x.amount)))continue;db[k].push(x);add++}importing=true;save();alert('Registros añadidos: '+add)}catch(err){alert('Archivo inválido')}finally{e.target.value=''}};

const pgLocal = ['localhost','127.0.0.1'].includes(location.hostname) &&
    location.pathname.startsWith('/app/');
const actions={
a0:id=>show('home'),
a1:id=>show('jobs'),
a2:id=>show('fuel'),
a3:id=>show('import'),
a4:id=>show('history'),
a5:id=>show('agenda'),
a6:id=>show('finance'),
a7:id=>show('map'),
a8:id=>show('alerts'),
a9:id=>show('admin'),
a10:id=>show('expenses'),
a11:id=>render(),
a12:id=>imageReport(),
a13:id=>report(),
a14:id=>window.print(),
a15:id=>jobMode(),
a16:id=>suggest(true),
a17:id=>suggest(),
a18:id=>assist(),
a19:id=>backup(),
a20:id=>renderFinance(),
a21:id=>saveTaxRate(),
a22:id=>finish(id),
a23:id=>edit(id),
a24:id=>remove('jobs',id),
a25:id=>remove('fuel',id),
a26:id=>remove('payments',id)
};
for (const event of ['click','change']) {
    document.addEventListener(event,e=>{
        const el=e.target.closest('[data-'+event+']');
        if(!el || (pgLocal && document.documentElement.classList.contains('locked')))return;
        const action=el.dataset[event];
        if(Object.hasOwn(actions,action)){
            const kind=({a12:'png',a13:'reports',a14:'pdf',a19:'json',a4:'history',a6:'finance',a17:'zones'})[action];
            if(kind)output(kind,()=>actions[action](el.dataset.record));
            else if(action!=='a16'||allowed('zones'))actions[action](el.dataset.record);
        }
    },true);
}
let draftPrefix='cpt-pg-draft-',cacheName='cpt-pg-cache',importing=false;
let pgData, revision, notice, draftKey, draftOwner, pending = 0;
let writes = Promise.resolve();

function reportPg(message) {
    notice.textContent = message;
    try {
        for (const key of Object.keys(localStorage).filter(k => k.startsWith(draftPrefix))) {
            const link = document.createElement('a');
            link.textContent = ' Descargar borrador ' + new Date(Number(key.slice(draftPrefix.length).split('-')[0])).toLocaleString();
            link.download = key + '.json';
            link.href = '#';
            link.onclick = async event => {
                event.preventDefault();
                if(!permittedOutput('json'))return alert('Sin permiso de exportacion');
                const a = document.createElement('a');
                a.download = link.download;
                a.href = URL.createObjectURL(new Blob([await vault.read(key)], {type:'application/json'}));
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 10000);
            };
            notice.append(link);
        }
    } catch {}
}

async function cachePg(body,id) {
    try {
        const old = JSON.parse(await vault.read(cacheName));
        if (!old || BigInt(old.id)<=BigInt(id))
            await vault.store(cacheName,JSON.stringify({id,body}));
    } catch { return false; }
    return true;
}
async function loadPg(offline) {
    notice = document.createElement('div');
    notice.className='noprint';
    notice.setAttribute('role','status');
    notice.style.cssText = 'padding:8px;text-align:center;background:#fff4d6;color:#253448';
    document.body.prepend(notice);
    reportPg('Cargando PostgreSQL...');
    document.body.inert = true;
    try {
        if(offline)throw Error();
        const response = await apiFetch('/api/data', {cache:'no-store',signal:AbortSignal.timeout(10000)});
        if([401,403].includes(response.status)) {await vault.lock();return;}
        const id = response.headers.get('X-Backup-Id');
        if (!response.ok || !id) throw Error();
        const data = await response.json();
        const groups = ['jobs','fuel','payments','expenses'];
        if (!validCpt(data)) throw Error();
        db = data;
        render();
        pgData = data;
        await cachePg(JSON.stringify(data), id);
        revision = id;
        reportPg('PostgreSQL conectado - respaldo ' + id);
    } catch {
        try {
            const cached = JSON.parse(await vault.read(cacheName));
            if (cached) {
                db = parseCpt(cached.body);
                render();
                reportPg('Sin conexi\u00f3n. Copia ' + cached.id + '. Guarda tus cambios en JSON para combinarlos al volver.');
                return;
            }
        } catch {}
        reportPg('Sin conexion a PostgreSQL. Solo datos locales. Exporta los cambios antes de recargar.');
    } finally {
        document.body.inert = false;
    }
}

function savePg(deleted) {
    const imported=importing;importing=false;
    const body = JSON.stringify(db);
    // A full restore from JSON or Firebase must never inherit the server revision.
    if (db !== pgData) {
        pgData = null;
        revision = null;
    }
    if (draftOwner !== db) {
        draftKey = null;
        draftOwner = db;
    }
    draftKey ??= draftPrefix + Date.now() + '-' + crypto.randomUUID();
    const key = draftKey;
    pending++;
    reportPg('Guardando...');
    writes = writes.then(async () => {
        try {
            try { await vault.store(key,body); }
            catch {alert('No se pudo guardar el borrador cifrado. Exporta un respaldo.');}
            if(!revision){
                reportPg('Solo local. Exporta el JSON para combinarlo tras recargar.');
                return;
            }
            const headers = {'Content-Type':'application/json','X-Backup-Id':revision};
            if (imported) headers['X-CPT-Import']='1';
            if (deleted) headers['X-Delete-Record'] = deleted;
            const response = await apiFetch('/api/data', {
                method:'POST',headers,body,signal:AbortSignal.timeout(15000)
            });
            if ([401,403].includes(response.status)) {revision=null;await vault.lock();return;}
            if (!response.ok) throw Error(String(response.status));
            const result = await response.json();
            if (!result.success || !result.backupId) throw Error();
            if (!revision) return;
            revision = String(result.backupId);
            await cachePg(body, revision);
            if (pending === 1) {
                try { localStorage.removeItem(key); } catch {}
                draftKey = null;
                window.cptChanged?.();
                reportPg('Guardado en PostgreSQL - respaldo ' + revision);
            }
        } catch (error) {
            revision = null;
            reportPg((error.message === '409' ? 'Otra ventana guardo cambios. ' : '') +
                'Guardado suspendido. Exporta el JSON y recarga para revisar los cambios.');
        } finally {
            pending--;
        }
    });
}
if (pgLocal) {
    window.addEventListener('beforeunload', e => {
        if ((pending || draftKey) && !document.documentElement.classList.contains('locked')) { e.preventDefault(); e.returnValue = ''; }
    });
    $('logoutLocal').hidden=false;
    vault.start();
}
for(let k of ['date','fdate','week','pweek','pdate'])$(k).value=today();$('date').value=defaultDate();jobMode();show('home');if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(console.warn);
