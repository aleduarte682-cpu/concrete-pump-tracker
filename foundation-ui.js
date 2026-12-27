'use strict';
const Foundation=(()=>{
    let current,box,rows,preview,version;
    const el=(p,t,s)=>uiNode(t,p,s);
    function field(p,title,value,options){
        const label=el(p,'label',title),input=el(label,options?'select':'input');
        if(options)for(const [id,text] of Object.entries(options))input.add(new Option(text,id));
        else input.type='text';
        input.value=value;
        return input;
    }
    function button(p,title,fn){
        const b=el(p,'button',title);b.type='button';b.className='secondary';b.onclick=fn;return b;
    }
    const days=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
    const titles={business:'Nombre comercial',currency:'Moneda contable',timezone:'Zona horaria',start:'Inicio de semana',end:'Fin de semana laboral',
        settlement:'Día de liquidación',operator:'Operador (%)',owner:'Dueño (%)',extra:'Camión adicional ($)',fuel:'Reembolso de combustible (%)',
        tax:'Reserva estimada (%) · opcional',helperMode:'Regla para ayudantes',helperRate:'Valor de referencia ($ o % según modalidad)'};
    const rules={job:'Por trabajo',day:'Por día',truck:'Por camión',percent:'Porcentaje',equal:'Partes iguales',custom:'Personalizado'};
    const decimalKeys=['operator','owner','extra','fuel','tax','helperRate'];
    const fmt=n=>(n/100).toFixed(2);
    async function panel(body){
        const root=el(body,'div');
        if(allowed('financialConfig','manage')){
            current=await api('financial-config');
            const fields={},form=el(root,'form');form.id='settings41';
            el(form,'small','Versión '+current.id+' · Solo para nuevas operaciones. Los importes existentes siguen en USD.');
            for(const [k,title] of Object.entries(titles)){
                const v=current.settings[k];
                fields[k]=field(form,title,v===null?'':decimalKeys.includes(k)?fmt(v):v,
                    ['start','end','settlement'].includes(k)?days:k==='helperMode'?rules:null);
                fields[k].name=k;
            }
            fields.currency.readOnly=true;
            el(form,'button','Guardar nueva versión');
            const msg=el(form,'p');msg.setAttribute('role','status');
            let base=current.id;
            form.onsubmit=async e=>{
                e.preventDefault();
                try{
                    const settings={};
                    for(const [k,input] of Object.entries(fields)){
                        const v=input.value.trim();
                        settings[k]=k==='tax'&&!v?null:decimalKeys.includes(k)?Ledger.decimal(v):
                            ['start','end','settlement'].includes(k)?Number(v):v;
                    }
                    Ledger.config(settings);
                    current=await api('financial-config',{base,settings});
                    base=current.id;msg.textContent='Guardada la versión '+base+'.';
                    await remember();defaults();
                }catch(err){msg.textContent=err.message}
            };
        }
        if(allowed('finance')&&allowed('financialReview')){
            const section=el(root,'details');el(section,'summary','Revisión histórica');
            const list=await api('financial-review');
            el(section,'p',list.length+' registros para revisar. Una tarifa de cero puede ser válida. No se modifican ni clasifican registros.');
            const search=field(section,'Filtrar por fecha, tipo, motivo o ID','');
            const results=el(section,'div');
            const refresh=()=>{
                results.replaceChildren();
                for(const x of list){
                    const text=[x.date,x.kind,x.id,...x.reasons,x.zero?'Tarifa registrada $0':''].filter(Boolean).join(' · ');
                    if(text.toLowerCase().includes(search.value.trim().toLowerCase()))el(results,'article',text);
                }
            };
            search.oninput=refresh;refresh();
        }
        if(allowed('financialHistory')&&allowed('finance')&&(allowed('distribution')||allowed('distribution','manage'))&&['jobs','payments','expenses','fuel'].every(k=>member.rights[k].read==='all')){
            const log=el(root,'details');el(log,'summary','Historial financiero protegido');
            log.ontoggle=async()=>{
                if(!log.open||log.childElementCount>1)return;
                try{
                    for(const x of await api('financial-history')){
                        const entry=el(log,'details');
                        el(entry,'summary',[x.stamp,x.kind,x.rid,x.action].join(' · '));
                        el(entry,'p','Usuario '+x.actor+' · Revisión '+x.revision);
                        const pre=el(entry,'pre',JSON.stringify(x.snapshot,null,2));pre.style.overflow='auto';
                    }
                    if(log.childElementCount===1)el(log,'p','Aún no hay cambios.');
                }catch(e){el(log,'p',e.message)}
            };
        }
    }
    function defaults(){
        if(rows&&!editing&&current&&!rows.childElementCount){
            $('extra').value=fmt(current.settings.extra);
            $('share').step='0.01';$('share').value=fmt(current.settings.operator);
        }
    }
    function reset(){
        if(!rows)return;
        rows.replaceChildren();box.open=false;version=null;preview.textContent='';
        defaults();
    }
    const modes={percent:'Porcentaje',equal:'Partes iguales',fixed:'Importes fijos ($)',exclusive:'Exclusivo',weights:'Pesos personalizados'};
    function line(x,index){
        const block=el(rows,'article');
        el(block,'b',$('jobtype').value==='helper'?'Servicio sin camiones':'Camión '+(index+1));
        const inputs={};
        for(const [k,label] of Object.entries({price:'Precio ($)',charge:'Cargos ($)',discount:'Descuento ($)'})){
            inputs[k]=field(block,label,fmt(x[k]));inputs[k].inputMode='decimal';
        }
        inputs.mode=field(block,'Reparto',x.mode,modes);
        const people=field(block,'Participantes',x.parts.map(p=>p.name+(['percent','fixed','weights'].includes(x.mode)?'='+fmt(p.value):'')).join('; '));
        const hint=el(block,'small');
        const explain=()=>{hint.textContent=({percent:'operador=50; dueño=50',fixed:'operador=150; dueño=100',equal:'operador; dueño; Ana',exclusive:'operador',weights:'operador=2; dueño=1; Ana=1'})[inputs.mode.value]};
        inputs.mode.onchange=explain;explain();
        const done=field(block,'Estado',Number(x.done),['Pendiente','Finalizado']);
        const note=field(block,'Observaciones',x.note);note.maxLength=300;
        block.read=()=>{
            const mode=inputs.mode.value;
            const parts=people.value.split(';').map(text=>{
                const [name,value,...extra]=text.split('=').map(s=>s.trim());
                if(extra.length)throw Error('Revisa el formato de los participantes.');
                return {name:['operador','dueño'].includes(name.toLowerCase())?name.toLowerCase():name,
                    value:['equal','exclusive'].includes(mode)?0:Ledger.decimal(value)};
            });
            return {price:Ledger.decimal(inputs.price.value),charge:Ledger.decimal(inputs.charge.value),
                discount:Ledger.decimal(inputs.discount.value),mode,parts,note:note.value.trim(),done:done.value==='1'};
        };
    }
    function apply(j){
        const previous=db.jobs.find(x=>x.id===j.id);
        if(previous?.projectedOwn!==undefined)throw Error('Este reparto es de solo lectura.');
        if(!rows?.childElementCount){
            if(previous?.plan)throw Error('No se puede eliminar un reparto ya registrado.');
            if(current&&!previous&&j.jobType==='helper'&&j.status==='done'){
                const line=standard(j.rate,0);
                line.mode='fixed';
                line.parts[0].value=j.helperPay;
                line.parts[1].value=j.rate-j.helperPay;
                j.plan={version:current.id,lines:[line]};
            }else if(current&&!previous&&j.jobType==='pump'&&j.status==='done'){
                const share=Ledger.decimal($('share').value);
                if(!Number.isInteger(j.trucks)||j.trucks<1||j.trucks>200)throw Error('Revisa los camiones.');
                j.plan={version:current.id,lines:Array.from({length:j.trucks},(_,i)=>standard(i?j.extra:j.rate,share))};
            }else{
                if(!Number.isInteger(j.share))throw Error('Para porcentajes con decimales prepara un reparto detallado.');
                return;
            }
        }else{
            if($('jobtype').value==='shared')throw Error('Usa bombeo individual para definir los participantes de cada camión.');
            j.plan={version,lines:Array.from(rows.children,b=>b.read())};
        }
        const result=Ledger.calculate(j);
        j.rate=j.plan.lines[0].price;
        if(j.jobType==='helper')j.helperPay=result.own;
        j.share=Math.round(j.share);
        return result;
    }
    const standard=(price,share)=>({price,charge:0,discount:0,done:true,note:'',mode:'percent',
        parts:[{name:'operador',value:share},{name:'dueño',value:10000-share}]});
    function refresh(){
        try{
            if(!rows.childElementCount)return;
            const j={id:editing,status:$('status').value,jobType:$('jobtype').value,trucks:$('jobtype').value==='helper'?0:Number($('trucks').value)};
            const value=apply(j);
            preview.textContent='Facturación '+money(value.gross/100)+' · '+Array.from(value.totals,([k,n])=>k+' '+money(n/100)).join(' · ');
        }catch(e){preview.textContent=e.message}
    }
    function edit(j){
        if(!rows)return;
        reset();
        if(j.plan){
            version=j.plan.version;box.open=true;j.plan.lines.forEach(line);refresh();
        }
    }
    async function remember(){
        try{await vault.store(cacheName+'-config41',JSON.stringify(current))}catch{}
    }
    async function start(){
        if(!allowed('finance')||!allowed('distribution','manage')||member.legacy)return;
        try{
            if(offlineLocal)current=JSON.parse(await vault.read(cacheName+'-config41'));
            else {current=await api('financial-config');await remember()}
        }catch{return}
        if(!current)return;
        const form=$('jobform');
        box=document.createElement('details');box.id='lines41';form.insertBefore(box,$('notes').parentElement);
        el(box,'summary','Distribución por camión o servicio');
        el(box,'p','El detalle sustituye la tarifa y el reparto general. Usa operador y dueño para sus participaciones. Separa participantes con punto y coma.');
        if(current.settings.helperMode)button(box,'Sugerir pago por servicio de ayudante',()=>{
            try{
                if($('jobtype').value!=='helper')throw Error('Selecciona Ayudante en tipo de trabajo.');
                const {helperMode,helperRate}=current.settings;
                const price=Ledger.decimal($('helpergross').value);
                let pay;
                if(helperMode==='job')pay=helperRate;
                else if(helperMode==='percent'||helperMode==='equal'){
                    const v=helperMode==='equal'?5000:helperRate;
                    pay=Ledger.split(price,'percent',standard(price,v).parts)[0];
                }else throw Error('Acuerda el importe manualmente. No se imputan días o camiones a un servicio sin camión.');
                if(pay>price)throw Error('El pago supera el precio del servicio.');
                if(confirm('¿Usar '+money(pay/100)+' para el ayudante? Si ya hay líneas, vuelve a prepararlas.'))$('helperpay').value=fmt(pay);
            }catch(e){preview.textContent=e.message}
        });
        button(box,'Preparar detalle desde el formulario',()=>{
            try{
                if(!current)throw Error('Conecta para cargar la configuración.');
                if(rows.childElementCount&&!confirm('¿Reconstruir las líneas desde el formulario?'))return;
                const helper=$('jobtype').value==='helper',count=helper?1:Number($('trucks').value);
                if(!Number.isInteger(count)||count<1||count>200||$('jobtype').value==='shared')throw Error('Selecciona bombeo individual con 1 a 200 camiones o un servicio de ayudante.');
                const lines=Array.from({length:count},(_,i)=>{
                    const price=Ledger.decimal($(helper?'helpergross':i?'extra':'rate').value);
                    const x=standard(price,helper?0:Ledger.decimal($('share').value));
                    if(helper){
                        const pay=Ledger.decimal($('helperpay').value);
                        if(pay>price)throw Error('El pago supera el precio.');
                        x.mode='fixed';x.parts[0].value=pay;x.parts[1].value=price-pay;
                    }
                    return x;
                });
                version=db.jobs.find(x=>x.id===editing)?.plan?.version||current.id;
                rows.replaceChildren();lines.forEach(line);refresh();
            }catch(e){preview.textContent=e.message}
        });
        button(box,'Volver al cálculo general',()=>{if(!db.jobs.find(x=>x.id===editing)?.plan)reset();else alert('Este trabajo ya tiene un reparto registrado.')});
        rows=el(box,'div');preview=el(box,'p');preview.setAttribute('role','status');
        form.addEventListener('input',refresh);
        form.addEventListener('reset',()=>queueMicrotask(reset));defaults();
    }
    return {panel,start,edit,apply};
})();
