'use strict';
// Daily screens for people who pump. Every account that can read jobs gets the parts its rights allow.
const Work=(()=>{
    let root,tabs,body,msg,tab,people=[],busy=false,week=null,person='',who;
    const el=(p,t,s,c)=>uiNode(t,p,s,c);
    const name=id=>people.find(p=>p.id===id)?.name||'Otro trabajador';
    const isWorker=()=>['OWNER','OPERATOR'].includes(member.role);
    // byMe marks a job this account added for somebody else. It may be corrected until it is finished.
    const mayEdit=j=>allowed('jobs','edit')&&(mine(j)||member.role==='OWNER'||j.byMe&&j.status==='planned');
    const mayFinish=j=>allowed('jobs','edit')&&(mine(j)||member.role==='OWNER');
    const plural=(n,one,many)=>n+' '+(n===1?one:many);
    const short=d=>new Date(d+'T12:00:00').toLocaleDateString('es-US',{day:'numeric',month:'short'});
    const span=w=>'Del '+short(w)+' al '+short(shiftDate(w,6));
    const unpriced=j=>!j.plan&&!j.rate&&jobType(j)!=='helper';
    const usd=n=>money(n/100);
    const nice=d=>d===today()?'Hoy':d===shiftDate(today(),1)?'Mañana':
        new Date(d+'T12:00:00').toLocaleDateString('es-US',{weekday:'long',day:'numeric',month:'long'});
    const tell=(text,bad)=>{msg.textContent=text;msg.className=bad?'warn41':'ok41'};
    const btn=(p,text,fn,cls='secondary')=>{const b=el(p,'button',text,cls);b.type='button';b.onclick=fn;return b};
    function field(p,title,attrs={}){
        const i=el(el(p,'label',title),'input');Object.assign(i,attrs);return i;
    }
    // Several people save at once, so read the latest copy first and only replace an idle one.
    async function pull(){
        if(offlineLocal||pending||draftKey)return false;
        const r=await apiFetch('/api/data',{cache:'no-store',signal:AbortSignal.timeout(10000)}).catch(()=>null);
        if(r?.status===401){await vault.lock();return false}
        if(!r?.ok)return false;
        const d=await r.json().catch(()=>null);
        if(!d||!validCpt(d)||pending||draftKey)return false;
        db=pgData=d;revision=r.headers.get('X-Backup-Id');
        await cachePg(JSON.stringify(d),revision);render();
        return true;
    }
    async function commit(change){
        for(let n=0;n<4;n++){
            if(!await pull())throw Error(draftKey||pending?'Hay otro cambio sin guardar. Recarga la página.':'Sin conexión con la app. No se guardó. Inténtalo otra vez.');
            const next=structuredClone(db);change(next);
            const r=await apiFetch('/api/data',{method:'POST',headers:{'Content-Type':'application/json','X-Backup-Id':revision},
                body:JSON.stringify(next),signal:AbortSignal.timeout(15000)}).catch(()=>null);
            if(!r)throw Error('Se cortó la conexión. Pulsa guardar otra vez.');
            if(r.status===409)continue;
            if(r.status===401){await vault.lock();return}
            if(!r.ok)throw Error((r.status===422&&(await r.json().catch(()=>({}))).error)||'No se pudo guardar este cambio. Avisa al dueño.');
            await pull();
            return;
        }
        throw Error('Otra persona está guardando a la vez. Inténtalo de nuevo.');
    }
    async function run(done,change,form){
        if(busy)return;
        busy=true;tell('Guardando…');
        for(const b of form?.querySelectorAll('button')||[])b.disabled=true;
        try{await commit(change);draw();tell(done)}
        catch(e){tell(e.message,true);for(const b of form?.querySelectorAll('button')||[])b.disabled=false}
        finally{busy=false;msg.scrollIntoView({block:'nearest'})}
    }
    const update=(id,fn)=>d=>{const j=d.jobs.find(x=>x.id===id);if(!j)throw Error('Ese trabajo ya no existe.');fn(j)};
    function form(title,save){
        body.replaceChildren();tell('');
        const f=el(body,'form');el(f,'h2',title);
        f.onsubmit=e=>{e.preventDefault();try{save(f)}catch(x){tell(x.message,true)}};
        return f;
    }
    function buttons(f,text){
        const g=el(f,'button',text,'big41');g.type='submit';
        btn(f,'Volver',()=>{tell('');draw()});
        window.scrollTo(0,0);
    }
    function jobForm(j){
        const id=j?.id||uid();let who,address,date,hour,notes;
        const f=form(j?'Cambiar trabajo':'Añadir trabajo',()=>{
            const v={address:address.value.trim(),date:date.value,hour:hour.value,notes:notes.value.trim()};
            if(!v.address)throw Error('Escribe la dirección.');
            const plain=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
            if(db.jobs.some(x=>x.id!==id&&x.date===v.date&&x.status!=='cancelled'&&plain(x.address)===plain(v.address))&&
                !confirm('Ya hay un trabajo en esa dirección ese día. ¿Guardar otro?'))return;
            if(j)return run('Trabajo actualizado.',update(id,x=>Object.assign(x,v)),f);
            const operatorId=who?who.value:db.operatorId;
            run('Trabajo añadido'+(operatorId===db.operatorId?'.':' para '+name(operatorId)+'.')+' Ya lo ven las demás cuentas.',d=>{
                // The same id on a retry never creates a second job.
                if(!d.jobs.some(x=>x.id===id))d.jobs.push({id,organizationId:d.organizationId,operatorId,...v,
                    status:'planned',jobType:'pump',trucks:0,rate:0,extra:0,share:50,collect:0});
            },f);
        });
        if(!j&&allowed('jobs','assign')){
            who=el(el(f,'label','¿Para quién es?'),'select');who.required=true;
            if(!isWorker())el(who,'option','Elige un trabajador').value='';
            const list=people.filter(p=>p.active).sort((a,b)=>(b.id===db.operatorId)-(a.id===db.operatorId));
            for(const p of list)el(who,'option',p.id===db.operatorId?'Para mí':p.name).value=p.id;
        }
        address=field(f,'Dirección',{required:true,maxLength:200,value:j?.address||'',autocomplete:'off'});
        const two=el(f,'div',null,'two');
        date=field(two,'Día',{type:'date',required:true,value:j?.date||today()});
        hour=field(two,'Hora',{type:'time',value:j?.hour||''});
        notes=field(f,'Notas (opcional)',{maxLength:500,value:j?.notes||''});
        buttons(f,'Guardar trabajo');
    }
    function finishForm(j){
        if(j.date>today()&&!confirm('Este trabajo es para '+nice(j.date)+'. ¿Ya está terminado?'))return;
        if(jobType(j)==='helper')return run('Trabajo terminado.',update(j.id,x=>{x.status='done'}));
        let n;
        const f=form('¿Cuántos camiones fueron?',()=>{
            const trucks=Number(n.value);
            if(!Number.isInteger(trucks)||trucks<1||trucks>200)throw Error('Escribe cuántos camiones fueron.');
            run('Trabajo terminado. ¡Buen trabajo!',update(j.id,x=>{x.status='done';x.trucks=trucks;x.jobType??='pump'}),f);
        });
        el(f,'p',j.address,'where41');
        const c=el(f,'div',null,'count41'),step=k=>()=>{n.value=Math.max(1,Math.min(200,(Number(n.value)||0)+k))};
        btn(c,'−',step(-1)).setAttribute('aria-label','Un camión menos');
        n=el(c,'input');Object.assign(n,{type:'number',min:1,max:200,step:1,required:true,value:j.trucks||1});n.setAttribute('aria-label','Camiones');
        btn(c,'+',step(1)).setAttribute('aria-label','Un camión más');
        buttons(f,j.status==='done'?'Guardar camiones':'Terminar trabajo');
    }
    function priceForm(j){
        let first,extra,share,out;
        const read=()=>({rate:cents(first.value),extra:cents(extra.value),share:Number(share.value)});
        const f=form('Poner precio',()=>{
            const v=read();
            if(!v.rate)throw Error('Escribe el precio del primer camión.');
            if(!Number.isInteger(v.share)||v.share<0||v.share>100)throw Error('La parte del trabajador va de 0 a 100.');
            run('Precio guardado.',update(j.id,x=>Object.assign(x,v)),f);
        });
        el(f,'p',nice(j.date)+' · '+j.address+(j.status==='done'?' · '+jobLabel(j):''));
        first=field(f,'Primer camión ($)',{type:'number',min:0.01,step:0.01,required:true});
        extra=field(f,'Cada camión adicional ($)',{type:'number',min:0,step:0.01,value:$('extra').defaultValue});
        share=field(f,'Parte del trabajador (%)',{type:'number',min:0,max:100,step:1,value:j.share});
        out=el(f,'p',null,'ok41');
        f.oninput=()=>{try{const x={...j,...read(),trucks:j.trucks||1};out.textContent=x.rate?'Total '+usd(gross(x))+' · trabajador '+usd(own(x)):''}catch{out.textContent=''}};
        buttons(f,'Guardar precio');
    }
    function card(p,j,team){
        const a=el(p,'article');
        el(a,'small',[j.hour,team&&(mine(j)?'Tú':name(j.operatorId)),j.status==='done'&&'Terminado'].filter(Boolean).join(' · ')||'Sin hora');
        el(a,'p',j.address,'where41');
        if(j.notes)el(a,'p',j.notes,'muted');
        if(j.status==='done'){
            const sees=allowed('finance')||(mine(j)&&allowed('earnings'));
            el(a,'p',jobLabel(j)+(!sees?'':unpriced(j)?' · Precio pendiente':
                mine(j)?' · Te tocan '+usd(own(j)):' · Total '+usd(gross(j))+' · trabajador '+usd(own(j))),sees&&unpriced(j)?'warn41':'ok41');
        }
        const acts=el(a,'div',null,'acts41'),edit=mayEdit(j);
        if(j.status==='planned'){
            if(mayFinish(j))btn(acts,mine(j)?'Terminé':'Marcar terminado',()=>finishForm(j),j.date>today()?'secondary':'');
            for(const [text,url] of [['Google Maps','https://www.google.com/maps/dir/?api=1&travelmode=driving&destination='],['Waze','https://waze.com/ul?navigate=yes&q=']]){
                const l=el(acts,'a',text,'btn secondary');l.href=url+encodeURIComponent(j.address);l.target='_blank';l.rel='noopener';
            }
            if(edit){
                btn(acts,'Cambiar',()=>jobForm(j));
                btn(acts,'Cancelar trabajo',()=>{if(confirm('¿Cancelar el trabajo de '+j.address+'?'))run('Trabajo cancelado.',update(j.id,x=>{x.status='cancelled'}))});
            }
        }else if(mayFinish(j)&&unpriced(j))btn(acts,'Corregir camiones',()=>finishForm(j));
        if(allowed('finance')&&edit&&unpriced(j))btn(acts,'Poner precio',()=>priceForm(j));
    }
    const byDay=(a,b)=>(a.date+(a.hour||'99')).localeCompare(b.date+(b.hour||'99'));
    function days(p,list,team){
        let last;
        for(const j of list){
            if(j.date!==last)el(p,'h3',(last=j.date)<today()&&j.status==='planned'?nice(j.date)+' · sin terminar':nice(j.date),j.date<today()&&j.status==='planned'?'warn41':'');
            card(p,j,team);
        }
    }
    const seesPay=()=>allowed('earnings')||allowed('finance');
    function detail(w,of,self){
        const t=totals(w,of),now=w===monday(today()),missing=t.jobs.filter(unpriced).length,a=el(body,'article');
        el(a,'p',now?(self?'Esta semana te tocan':'Esta semana le tocan'):span(w)+(self?' te tocaron':' le tocaron'));
        el(a,'p',usd(t.pay),'sum41');
        el(a,'small','Cálculo estimado, de lunes a domingo.');
        if(missing)el(a,'p','Falta poner precio a '+plural(missing,'trabajo','trabajos')+'. El total subirá.','warn41');
        const line=(k,v)=>{const l=el(a,'div',null,'line41');el(l,'span',k);el(l,'strong',v)};
        for(const j of [...t.jobs].sort(byDay))line(nice(j.date)+' · '+j.address+' · '+jobLabel(j),unpriced(j)?'Pendiente':usd(own(j)));
        for(const x of [...t.fuel,...t.expenses])line(nice(x.date)+' · '+(x.description||x.type)+' · pagado '+usd(x.amount)+', se devuelve la mitad',usd(Math.round(x.amount/2)));
        if(!t.jobs.length&&!t.g&&!t.e)el(a,'p','Sin trabajos ni gastos en esta semana.');
        const paid=db.payments.filter(p=>of(p)&&p.week===w);
        el(a,'h3','Pagos recibidos');
        for(const p of paid)line(nice(p.date),usd(p.amount));
        if(!paid.length)el(a,'p','Sin pago registrado.','muted');
        if(allowed('finance')&&allowed('payments','create'))btn(a,'Registrar pago',()=>payForm(w,t.pay-received(w,of),self),'big41');
    }
    function payForm(w,due,self){
        const id=uid(),worker=who;let amount,date,type;
        const f=form(self?'Registrar pago recibido':'Registrar pago a '+name(worker),()=>{
            const v={date:date.value,amount:cents(amount.value),type:type.value};
            if(!v.amount)throw Error('Escribe el importe.');
            run('Pago guardado.',d=>{
                if(!d.payments.some(x=>x.id===id))d.payments.push({id,week:w,...v,...(self?{}:{operatorId:worker})});
            },f);
        });
        el(f,'p','Semana: '+span(w)+'. Esto solo anota el pago; no envía dinero.','muted');
        amount=field(f,'Importe pagado ($)',{type:'number',min:0.01,step:0.01,required:true,value:due>0?due/100:''});amount.inputMode='decimal';
        date=field(f,'Día del pago',{type:'date',required:true,value:today()});
        type=el(el(f,'label','Tipo de pago'),'select');
        for(const [k,text] of [['settlement','Liquidación semanal'],['partial','Pago parcial'],['advance','Adelanto'],['other','Otro']])el(type,'option',text).value=k;
        buttons(f,'Guardar pago');
    }
    const add=()=>{if(allowed('jobs','create'))btn(body,'+ Añadir trabajo',()=>jobForm(),'big41')};
    const views={
        home(){
            if(seesPay()){
                const w=monday(today()),t=totals(w),missing=t.jobs.filter(unpriced).length,a=el(body,'article');
                el(a,'p','Esta semana llevas ganado');
                el(a,'p',usd(t.pay),'sum41');
                el(a,'p',plural(t.jobs.length,'trabajo terminado','trabajos terminados')+' · '+plural(t.trucks,'camión','camiones'));
                if(missing)el(a,'p','Falta poner precio a '+plural(missing,'trabajo','trabajos')+'. El total subirá.','warn41');
                btn(el(a,'div',null,'acts41'),'Ver detalle',()=>{who=db.operatorId;week=w;tab='history';draw()});
            }
            add();
            const planned=db.jobs.filter(j=>mine(j)&&j.status==='planned').sort(byDay);
            if(!planned.some(j=>j.date<=today()))el(body,'p','No tienes trabajos para hoy.');
            days(body,planned);
            const done=db.jobs.filter(j=>mine(j)&&j.status==='done'&&monday(j.date)===monday(today())).sort(byDay).reverse();
            if(done.length){el(body,'h2','Terminados esta semana');days(body,done)}
        },
        team(){
            add();
            const pick=el(el(body,'label','Ver trabajos de'),'select');
            el(pick,'option','Todos').value='';
            for(const p of people)if(p.active||db.jobs.some(j=>j.operatorId===p.id))el(pick,'option',p.id===db.operatorId?'Yo':p.name).value=p.id;
            pick.value=person;pick.onchange=()=>{person=pick.value;draw()};
            const list=db.jobs.filter(j=>!person||(person===db.operatorId?mine(j):j.operatorId===person));
            const planned=list.filter(j=>j.status==='planned').sort(byDay);
            if(!planned.length)el(body,'p','No hay trabajos programados.');
            days(body,planned,true);
            const done=list.filter(j=>j.status==='done'&&j.date>=shiftDate(today(),-14)).sort(byDay).reverse();
            if(done.length){el(body,'h2','Terminados · últimos 14 días');days(body,done,true)}
        },
        costs(){
            let old,id=uid(),kind,what,amount,date;
            const f=el(body,'form'),title=el(f,'h2','Anotar un gasto');
            el(f,'p','Anota solo lo que pagaste tú. Se te devuelve la mitad.','muted');
            kind=el(el(f,'label','¿Qué pagaste?'),'select');
            for(const t of ['Gasolina','Diésel',...(allowed('expenses','create')?['Otro gasto del trabajo']:[])])el(kind,'option',t);
            what=field(f,'¿Qué fue?',{maxLength:200});
            amount=field(f,'Importe ($)',{type:'number',min:0.01,max:100000,step:0.01,required:true});amount.inputMode='decimal';
            date=field(f,'Día',{type:'date',required:true,value:today()});
            const other=()=>kind.selectedIndex===2;
            kind.onchange=()=>{what.closest('label').hidden=!other();what.required=other()};kind.onchange();
            const go=el(f,'button','Guardar gasto','big41');go.type='submit';
            f.onsubmit=e=>{
                e.preventDefault();
                try{
                    const k=other()?'expenses':'fuel',v={date:date.value,amount:cents(amount.value)};
                    if(!v.amount)throw Error('Escribe el importe.');
                    if(k==='fuel')v.type=kind.value;
                    else{v.description=what.value.trim();if(!v.description)throw Error('Escribe qué fue.')}
                    run('Gasto guardado.',d=>{
                        const row=d[k].find(x=>x.id===id);
                        if(row)Object.assign(row,v);
                        else d[k].push({id,...(k==='expenses'?{equipment:'Otro',category:'Otro'}:{}),payer:'operator',refundPercent:50,...v});
                    },f);
                }catch(x){tell(x.message,true)}
            };
            const w=monday(today()),rows=[...db.fuel.map(x=>['fuel',x]),...expenseRows().map(x=>['expenses',x])].filter(([,x])=>mine(x)&&monday(x.date)===w);
            el(body,'h2','Esta semana');
            if(!rows.length)el(body,'p','Todavía no anotaste gastos.');
            for(const [k,x] of rows.sort((a,b)=>b[1].date.localeCompare(a[1].date))){
                const a=el(body,'div',null,'line41');el(a,'span',nice(x.date)+' · '+(x.description||x.type)+' · '+usd(x.amount));
                if(allowed(k,'edit'))btn(a,'Corregir',()=>{
                    old=x;id=x.id;title.textContent='Corregir gasto';
                    kind.selectedIndex=k==='expenses'?2:/di[eé]sel/i.test(x.type)?1:0;kind.disabled=k==='expenses';
                    if(kind.options[2])kind.options[2].disabled=k==='fuel';
                    kind.onchange();what.value=old.description||'';amount.value=old.amount/100;date.value=old.date;amount.focus();
                });
            }
        },
        history(){
            const self=who===db.operatorId,of=self?mine:x=>x.operatorId===who;
            if(allowed('finance')&&people.length>1){
                const pick=el(el(body,'label','Ver la cuenta de'),'select');
                for(const p of people)el(pick,'option',p.id===db.operatorId?'Yo':p.name).value=p.id;
                pick.value=who;pick.onchange=()=>{who=pick.value;week=null;draw()};
            }
            if(week){
                btn(body,'‹ Todas las semanas',()=>{week=null;draw()});
                detail(week,of,self);
                return;
            }
            const rows=[...db.jobs.filter(j=>j.status==='done'),...db.fuel,...expenseRows()].filter(of).map(x=>monday(x.date));
            const paid=db.payments.filter(of),weeks=[...new Set([...rows,...paid.map(p=>p.week)])].sort().reverse();
            el(body,'h2',self?'Mi historial':'Historial de '+name(who));
            if(!weeks.length)el(body,'p','Todavía no hay nada en el historial.');
            else el(body,'p','Pagos recibidos hasta hoy: '+usd(paid.reduce((n,p)=>n+p.amount,0)),'ok41');
            for(const w of weeks){
                const t=totals(w,of),got=received(w,of),a=el(body,'article');
                el(a,'small',w===monday(today())?'Esta semana':span(w));
                el(a,'p',usd(t.pay),'where41');
                el(a,'p',plural(t.jobs.length,'trabajo','trabajos')+' · '+plural(t.trucks,'camión','camiones')+(t.jobs.some(unpriced)?' · Falta poner precio':''));
                el(a,'p',got?'Recibido '+usd(got):'Sin pago registrado',got?'ok41':'muted');
                btn(el(a,'div',null,'acts41'),'Ver detalle',()=>{week=w;draw();window.scrollTo(0,0)});
            }
        }
    };
    function draw(){
        body.replaceChildren();
        for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
        views[tab]();
    }
    async function check(){
        if(busy||pending||draftKey||document.hidden||offlineLocal||!member||!revision||document.documentElement.classList.contains('locked'))return;
        const r=await apiFetch('/api/data',{method:'HEAD',cache:'no-store',signal:AbortSignal.timeout(8000)}).catch(()=>null);
        if(r?.status===401)return vault.lock();
        const latest=r?.ok&&r.headers.get('X-Backup-Id');
        if(latest&&latest!==revision&&!busy&&await pull()&&!body.querySelector('form'))draw();
    }
    function start(){
        if(!allowed('jobs')||member.legacy)return;
        const list=[['home','Inicio',isWorker()&&allowed('jobs','create')],['team','Equipo',true],
            ['costs','Gastos',isWorker()&&allowed('fuel','create')],['history','Historial',isWorker()&&seesPay()]].filter(x=>x[2]);
        root=document.createElement('section');root.id='work';root.className='hidden';$('home').before(root);
        tabs=el(root,'div',null,'tabs41');msg=el(root,'p');msg.setAttribute('role','status');body=el(root,'div');
        for(const [k,text] of list)btn(tabs,text,()=>{tab=k;week=null;tell('');draw();check()}).dataset.tab=k;
        tab=list[0][0];who=db.operatorId;
        const title=tab==='home'?'Mi trabajo':'Trabajos del equipo';
        const nav=el($('mainMenu'),'button',title);nav.id='worknav';nav.type='button';nav.onclick=()=>show('work');
        const previous=show;
        show=function(id){
            previous(id);nav.classList.toggle('active',id==='work');
            if(id==='work'){$('screenTitle').textContent=title;draw()}
        };
        if(['OPERATOR','SUPERVISOR'].includes(member.role)){
            document.body.classList.add('simple41');
            document.querySelector('header small').textContent='Hola, '+(member.display||member.username);
            if(revision)notice.hidden=true;
            const pass=el($('mainMenu'),'button','Cambiar contraseña');pass.id='passnav';pass.type='button';
            pass.onclick=()=>management.password().catch(e=>alert(e.message));
            show('work');
        }else if(isWorker()){
            const go=btn(null,'★ Ir a Mi trabajo',()=>show('work'));go.id='workgo';$('home').prepend(go);
        }
        if(!offlineLocal)api('workers').then(r=>{people=r;render();if(!root.classList.contains('hidden')&&!body.querySelector('form'))draw()}).catch(()=>{});
        setInterval(check,20000);
        document.addEventListener('visibilitychange',check);
    }
    return {start,name};
})();
