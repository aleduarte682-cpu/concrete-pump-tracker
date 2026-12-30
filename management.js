'use strict';
function uiNode(tag,parent,text,cls){
    const node=document.createElement(tag);
    if(text!=null)node.textContent=text;
    if(cls)node.className=cls;
    if(parent)parent.append(node);
    return node;
}
function confidential(title,inputs=[],value=''){
    return new Promise(resolve=>{
        const d=uiNode('dialog',document.body);d.id='secure21';
        const form=uiNode('form',d);
        uiNode('h2',form,title);
        const fields=inputs.map(label=>{
            const i=uiNode('input',uiNode('label',form,label));
            i.type='password';i.required=true;i.maxLength=256;i.autocomplete='off';return i;
        });
        if(fields.length){
            const see=uiNode('label',form,null,'tick21'),box=uiNode('input',see);box.type='checkbox';see.append('Mostrar lo que escribo');
            box.onchange=()=>fields.forEach(i=>i.type=box.checked?'text':'password');
        }
        if(value)uiNode('output',form,value);
        const go=uiNode('button',form,value?'Cerrar':'Confirmar');
        go.type='submit';
        const finish=result=>{d.close();d.remove();resolve(result);};
        if(!value){
            const cancel=uiNode('button',form,'Cancelar','secondary');cancel.type='button';cancel.onclick=()=>finish(null);
        }
        form.onsubmit=e=>{e.preventDefault();finish(fields.map(i=>i.value));};
        d.oncancel=e=>{e.preventDefault();finish(null);};
        d.showModal();
    });
}
async function forceChange(current){
    const pair=await confidential('Cambia tu contraseña inicial',['Nueva contraseña · mínimo 15 caracteres','Confirmar contraseña']);
    if(!pair||pair[0]!==pair[1]){alert('Cambio cancelado o claves diferentes.');return;}
    try{await api('manage',{action:'password',current,password:pair[0]});alert('Contraseña actualizada. Inicia sesión de nuevo.');await vault.lock();}
    catch(e){alert(e.message);}
}
const management=(()=>{
    const by=id=>document.getElementById(id);
    const resource={financialReview:'Revisión financiera',distribution:'Repartos',financialConfig:'Configuración financiera',financialHistory:'Historial financiero',jobs:'Trabajos',fuel:'Combustible',expenses:'Gastos',payments:'Pagos',earnings:'Ganancias',finance:'Información financiera',zones:'Tarifas por zona',reports:'Informes semanales',history:'Historial',png:'PNG',pdf:'PDF',json:'JSON',imports:'Importación',users:'Usuarios',roles:'Roles',permissions:'Permisos',backups:'Respaldos',audit:'Auditoría',settings:'Configuración'};
    const verbs={read:'Consultar',create:'Crear',edit:'Editar',delete:'Eliminar',export:'Exportar',assign:'Asignar a otros',manage:'Administrar'};
    const roles={OWNER:'Propietario',ADMIN:'Administrador',SUPERVISOR:'Supervisor',OPERATOR:'Operador'};
    const labels={foundation:'Finanzas del negocio',overview:'Resumen',users:'Gestión de usuarios',roles:'Roles y permisos',sessions:'Sesiones activas',audit:'Auditoría',backups:'Respaldos internos',usb:'USB externo',security:'Seguridad',settings:'Configuración',assignment:'Asignar registros'};
    const date=v=>v?new Date(v).toLocaleString('es-US'):'Sin registro';
    let root,body,notice,tabs,model,current,sequence=0;
    const div=(parent,cls)=>uiNode('div',parent,null,cls);
    const row=parent=>div(parent,'row21'),grid=parent=>div(parent,'grid21');
    const tell=(text,bad=false)=>{notice.textContent=text;notice.className=bad?'warn21':'ok21';};
    const tile=(p,k,v)=>{const a=div(p,'cell21');uiNode('small',a,k);uiNode('strong',a,v);};
    const btn=(parent,text,fn,cls='secondary')=>{
        const b=uiNode('button',parent,text,cls);b.type='button';
        b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){tell(e.message,true);}finally{b.disabled=false;}};return b;
    };
    function input(parent,title,value='',type='text'){
        const label=uiNode('label',parent,title,type==='checkbox'?'tick21':'');
        const field=uiNode('input',label);field.type=type;
        if(type==='checkbox')field.checked=!!value;else field.value=value;
        if(type==='password')field.autocomplete='new-password';
        return field;
    }
    function select(parent,title,options,value){
        const field=uiNode('select',title?uiNode('label',parent,title):parent);
        for(const [v,text] of Object.entries(options)){const x=uiNode('option',field,text);x.value=v;}
        if(value!==undefined)field.value=value;
        return field;
    }
    function table(parent,columns){
        const t=uiNode('table',div(parent,'scroll21')),head=uiNode('tr',uiNode('thead',t));
        columns.forEach(s=>uiNode('th',head,s));
        const list=uiNode('tbody',t);
        return (...values)=>{
            const tr=uiNode('tr',list);
            values.forEach(v=>{const cell=uiNode('td',tr);if(typeof v==='function')v(cell);else cell.textContent=v;});
            return tr;
        };
    }
    async function commit(values,next=current){
        if(!confirm('¿Confirmas esta operación? Puede cerrar las sesiones afectadas.'))return;
        const result=await api('manage',values);
        if(result.temporary)await confidential('Clave temporal · visible solo ahora',[],result.temporary);
        if(result.logout)return vault.lock();
        await open(next);tell('Cambios guardados.');
    }
    function matrix(parent,rights,individual,role){
        const columns=Object.keys(verbs),add=table(parent,['Área',...Object.values(verbs)]);
        const fields=[];
        for(const [key,ops] of Object.entries(model.schema)){
            add(resource[key],...columns.map(op=>cell=>{
                if(!ops.split(' ').includes(op)||['permissions','roles','settings'].includes(key)||
                    (role!=='ADMIN'&&['users','backups','audit','financialConfig','financialHistory'].includes(key))){
                    cell.textContent='—';return;
                }
                const scoped=['jobs','fuel','expenses','payments'].includes(key)&&op==='read';
                const options=scoped?{none:'Ninguno',own:'Propios',assigned:'Asignados',all:'Todos'}:{false:'No',true:'Sí'};
                const v=rights?.[key]?.[op];
                const field=select(cell,null,individual?{'':'Heredar',...options}:options,v===undefined?(individual?'':Object.keys(options)[0]):String(v));
                field.setAttribute('aria-label',resource[key]+' · '+verbs[op]);
                fields.push({field,key,op,scoped});
            }));
        }
        return ()=>{
            const out={};
            for(const {field,key,op,scoped} of fields){
                if(field.value!=='')(out[key]??={})[op]=scoped?field.value:field.value==='true';
            }
            return out;
        };
    }
    function users(){
        const controls=grid(body),search=input(controls,'Buscar nombre o usuario','','search');
        const type=select(controls,'Rol',{'':'Todos',...roles}),state=select(controls,'Estado',{'':'Todos',enabled:'Activo',off:'Inactivo',locked:'Bloqueado'});
        btn(row(body),'Crear usuario',()=>editUser(), '');
        const box=div(body);
        function draw(){
            box.replaceChildren();
            const add=table(box,['Usuario','Rol','Estado','Fallos','Creación','Último acceso','Acciones']);
            for(const u of model.users){
                const status=!u.active?'off':new Date(u.blocked_until)>new Date()?'locked':'enabled';
                if(type.value&&u.role!==type.value||state.value&&state.value!==status||
                    ![u.username,u.display].join(' ').toLowerCase().includes(search.value.toLowerCase()))continue;
                add(p=>{uiNode('b',p,u.username);uiNode('small',p,u.display);},roles[u.role],
                    ({off:'Inactivo',locked:'Bloqueado',enabled:'Activo'})[status]+(u.force_change?' · Temporal':''),u.failed,date(u.created),date(u.last_login),p=>{
                    const r=row(p);
                    if(u.id!==member.id||u.role==='OWNER')btn(r,'Editar',()=>editUser(u));
                    btn(r,'Actividad',()=>open('audit',u.id));
                    if(u.id===member.id||u.role==='OWNER')return;
                    btn(r,'Desbloquear',()=>commit({action:'unlock',id:u.id}));
                    btn(r,'Restablecer',async()=>{
                        const generate=confirm('¿Generar una contraseña temporal aleatoria? Selecciona Cancelar para escribir una manualmente.');
                        const values=generate?[]:await confidential('Establecer clave temporal',['Nueva clave · mínimo 15 caracteres']);
                        if(values)await commit({action:'reset',id:u.id,generate,password:values[0]});
                    });
                });
            }
        }
        search.oninput=type.onchange=state.onchange=draw;draw();
    }
    function editUser(u){
        body.replaceChildren();
        btn(body,'Volver a usuarios',()=>open('users'));
        uiNode('h3',body,u?'Editar usuario':'Crear usuario');
        const form=grid(body),username=input(form,'Usuario',u?.username),display=input(form,'Nombre visible',u?.display);
        const isOwner=u?.role==='OWNER';
        const role=select(form,'Rol',isOwner?{OWNER:roles.OWNER}:member.role==='OWNER'?{OPERATOR:roles.OPERATOR,SUPERVISOR:roles.SUPERVISOR,ADMIN:roles.ADMIN}:{OPERATOR:roles.OPERATOR,SUPERVISOR:roles.SUPERVISOR},u?.role||'OPERATOR');
        const active=input(form,'Cuenta activa',u?.active??true,'checkbox');active.disabled=isOwner;
        let generate,password,force;
        if(!u){
            generate=input(form,'Generar temporal',true,'checkbox');
            password=input(form,'Clave inicial · mínimo 15','','password');password.disabled=true;
            force=input(form,'Cambiar al entrar',true,'checkbox');force.disabled=true;
            generate.onchange=()=>{password.disabled=generate.checked;force.disabled=generate.checked||member.role!=='OWNER';if(force.disabled)force.checked=true;};
        }
        const scope=div(body),custom=div(body);
        let rights,operators;
        role.onchange=()=>{
            scope.replaceChildren();custom.replaceChildren();operators=[];
            if(!isOwner&&role.value!=='OPERATOR'){
                uiNode('h3',scope,'Operadores asignados');
                for(const x of model.users.filter(x=>x.role==='OPERATOR'&&x.id!==u?.id))
                    operators.push([x.id,input(scope,x.username,u?.assigned.includes(x.id),'checkbox')]);
            }
            if(!isOwner&&member.role==='OWNER'){
                uiNode('h3',custom,'Excepciones individuales');
                uiNode('small',custom,'Heredar mantiene el permiso del rol. Los cambios de alcance cierran las sesiones afectadas.');
                rights=matrix(custom,u?.overrides,true,role.value);
            }
        };
        role.onchange();
        btn(row(body),'Guardar usuario',()=>commit({action:u?'edit':'create',id:u?.id,username:username.value.trim(),display:display.value,role:role.value,active:active.checked,
            assigned:operators.filter(([,el])=>el.checked).map(([id])=>id),overrides:rights?.(),generate:generate?.checked,force:force?.checked,password:password?.value}),'');
    }
    function roleEditor(){
        const role=select(body,'Rol',{OPERATOR:roles.OPERATOR,SUPERVISOR:roles.SUPERVISOR,ADMIN:roles.ADMIN});
        uiNode('small',body,'Las acciones de datos requieren también alcance de consulta. Los guiones indican acciones no aplicables o reservadas al propietario.');
        const box=div(body);
        role.onchange=()=>{
            box.replaceChildren();
            const get=matrix(box,model.roles.find(r=>r.role===role.value).rights,false,role.value);
            btn(row(box),'Guardar permisos',()=>commit({action:'role',role:role.value,rights:get()}),'');
        };role.onchange();
    }
    function sessions(){
        const add=table(body,['Usuario','Dispositivo','Inicio','Actividad','Expiración','Acción']);
        for(const s of model.active){
            const user=model.users.find(x=>x.id===s.user);
            add(user?.username+(s.id===sessionRef?' · actual':''),s.client,date(s.start),date(s.last),date(s.expires),p=>{
                const close=async all=>{
                    if(!confirm('¿Cerrar '+(all?'todas las sesiones del usuario':'esta sesión')+'?'))return;
                    await api('manage',{action:all?'sessions':'session',id:s.user,session:s.id});
                    if(s.user===member.id&&(all||s.id===sessionRef))return vault.lock();
                    await open('sessions');
                };
                btn(p,'Cerrar',()=>close(false));btn(p,'Cerrar todas',()=>close(true),'btnDanger');
            });
        }
    }
    async function audit(target,before){
        const entries=await api('audit?'+new URLSearchParams({user:target||'',before:before||''}));
        const filter=input(body,'Filtrar usuario, evento o resultado','','search');
        const add=table(body,['Fecha','Responsable','Afectado','Acción','Resultado']);
        const rows=entries.map(e=>add(date(e.stamp),e.who||'Sistema',e.affected||'—',e.event,e.result));
        filter.oninput=()=>rows.forEach(r=>r.hidden=!r.textContent.toLowerCase().includes(filter.value.toLowerCase()));
        if(entries.length===100)btn(body,'Anteriores',()=>open('audit',target,entries.at(-1).id));
    }
    async function backups(usb){
        const s=await api('backups'),g=grid(body),x=s.external;
        if(usb){
            const space=n=>Number.isFinite(n)?(n/1e9).toFixed(2)+' GB':'Sin lectura';
            tile(g,'Capacidad',space(x.capacity));tile(g,'Libre en la última lectura',space(x.free));
            tile(g,'Pendientes',x.pending??'Sin lectura');
        }else{
            tile(g,'PostgreSQL','Conectado');tile(g,'Cifrado','AES-256-GCM');
            tile(g,'Último respaldo',date(s.files[0]?.at));tile(g,'Revisión',s.files[0]?.revision||'—');
            const last=s.history.find(x=>x.event==='verify');
            tile(g,'Verificación',last?(last.status===200?'Correcta · ':'Falló · ')+date(last.at):'Sin registro');
            if(s.history[0]?.status>=400)uiNode('p',body,'La última operación informó un error. Revisa Docker, clave y espacio.','warn21');
        }
        if(!s.tasks.length)uiNode('p',body,'No se pudo consultar el programador de Windows.','warn21');
        for(const t of s.tasks)tile(g,t.task,t.state+' · resultado '+t.result+' · '+date(t.next));
        async function execute(action,file){
            if(!confirm('¿Ejecutar esta tarea local ahora?'))return;
            tell('Ejecutando…');await api('backups',{action,file});await open(current);tell('Operación completada.');
            if(usb)by('usbRefresh').click();
        }
        if(allowed('backups','manage')){
            const r=row(body);
            if(usb){btn(r,'Consultar memoria',()=>execute('refresh'));btn(r,'Copiar a USB autorizada',()=>execute('replicate'),'');}
            else{
                btn(r,'Generar respaldo',()=>execute('backup'),'');
                if(s.files.length){
                    const file=select(body,'Archivo a verificar',Object.fromEntries(s.files.map(f=>[f.file,f.file])));
                    btn(row(body),'Verificar integridad',()=>execute('verify',file.value));
                }
            }
        }
        const add=table(body,['Fecha','Tarea','Resultado','Revisión']);
        s.history.filter(e=>usb?e.event==='replicate':e.event!=='replicate').forEach(e=>add(date(e.at),e.event,e.status,e.revision||'—'));
        uiNode('p',body,'Para restaurar en una base nueva, sigue RECUPERACION.md en el equipo autorizado. La clave nunca se envía al navegador.');
    }
    async function password(){
        const p=await confidential('Cambiar contraseña',['Contraseña actual','Nueva contraseña · mínimo 15 caracteres','Repite la nueva contraseña']);
        if(!p)return;
        if(p[1]!==p[2])throw Error('Las contraseñas nuevas no coinciden.');
        await writes;await vault.change(p[0],p[1]);
    }
    function security(){
        uiNode('p',body,'Utiliza una frase de 15 a 256 caracteres. Guarda los borradores de otros perfiles antes de cambiar tu contraseña.');
        btn(row(body),'Cambiar mi contraseña',password);
        if(member.role==='OWNER'){
            if(!member.confirmed)btn(row(body),'Confirmar OWNER y retirar acceso anterior',async()=>{
                const p=await confidential('Confirmar el nuevo acceso',['Tu nueva clave OWNER']);
                if(!p||!confirm('¿Has iniciado sesión con OWNER y deseas retirar el acceso anterior?'))return;
                await api('manage',{action:'confirm',current:p[0]});member.confirmed=true;
                loadCloudModules();await open('overview');tell('Acceso anterior retirado.');
            },'');
            btn(row(body),'Recuperar borradores anteriores',async()=>{
                const p=await confidential('Solo en este navegador',['Contraseña original de operador']);
                if(p)await vault.legacyDrafts(p[0]);
            });
            uiNode('small',body,'Recuperación de emergencia desde Windows mediante Recuperar propietario.cmd.');
        }
    }
    async function open(tab,target,before){
        const seq=++sequence;
        current=tab;body.replaceChildren();tell('');
        for(const el of tabs.children)el.setAttribute('aria-selected',String(el.dataset.tab===tab));
        by('usbPanel').hidden=tab!=='usb'||!allowed('backups');
        if(tab==='usb')by('usbRefresh').click();
        uiNode('h3',body,labels[tab]);
        if(offlineLocal||member.legacy){tell('Administración no disponible en este modo.',true);return;}
        try{
            model=await api('manage');
            if(seq!==sequence)return;
            if(tab==='foundation')await Foundation.panel(body);
            else if(tab==='users')users();
            else if(tab==='roles')roleEditor();
            else if(tab==='sessions')sessions();
            else if(tab==='security')security();
            else if(tab==='audit')await audit(target,before);
            else if(tab==='usb'||tab==='backups')await backups(tab==='usb');
            else if(tab==='settings'){
                const label=input(body,'Nombre del espacio',model.label);
                btn(row(body),'Guardar nombre',()=>commit({action:'settings',label:label.value}));
            }else if(tab==='assignment'){
                const records=await api('metadata');
                const users=Object.fromEntries(model.users.filter(x=>['OPERATOR','OWNER'].includes(x.role)&&x.active).map(x=>[x.id,x.username]));
                const add=table(body,['Registro','Operador','Creado por','Modificado por','Modificación','Asignar']);
                for(const r of records){
                    const item=db[r.kind].find(x=>x.id===r.rid);
                    const who=id=>model.users.find(x=>x.id===id)?.username||'—';
                    add(resource[r.kind]+' · '+(item?.date||'')+' · '+(item?.address||r.rid),who(r.operator_id),who(r.creator),who(r.modifier),date(r.modified),p=>{
                        const dest=select(p,null,users,r.operator_id);
                        btn(p,'Asignar',async()=>{if(confirm('¿Reasignar y revocar las sesiones afectadas?')){await api('assign',{user:dest.value,kind:r.kind,id:r.rid});await open(tab);}});
                    });
                }
            }else{
                const g=grid(body);
                tile(g,'Espacio',model.label);tile(g,'Sesiones visibles',model.active.length);
                tile(g,'Base de datos','Conectada');tile(g,'Revisión',revision||'Local');
                if(member.role==='OWNER'&&!member.confirmed){
                    uiNode('p',body,'El acceso anterior continúa activo. Confirma tu nueva cuenta en Seguridad.','warn21');
                    btn(row(body),'Revisar acceso',()=>open('security'));
                }
            }
        }catch(e){tell(e.message,true);}
    }
    function start(){
        Foundation.start();
        root=by('control21');
        uiNode('p',root,member.username+' · '+roles[member.role],'badge');
        uiNode('h2',root,member.role==='OPERATOR'?'Mi cuenta':'Administración');
        tabs=div(root,'tabs21');
        notice=uiNode('p',root);notice.setAttribute('role','status');body=div(root);
        for(const [k,label] of Object.entries(labels)){
            if(k==='foundation'&&!allowed('financialConfig','manage')&&!(allowed('finance')&&(allowed('financialReview')||allowed('financialHistory'))))continue;
            if(k==='users'&&!allowed('users','manage')||['roles','settings','assignment'].includes(k)&&member.role!=='OWNER'||
                k==='audit'&&!allowed('audit')||['usb','backups'].includes(k)&&!allowed('backups'))continue;
            btn(tabs,label,()=>open(k)).dataset.tab=k;
        }
        by('adminnav').hidden=false;
        if(['OPERATOR','SUPERVISOR'].includes(member.role))by('adminnav').textContent='Mi cuenta';
        new MutationObserver(()=>{if(!by('admin').classList.contains('hidden'))open('overview');}).observe(by('admin'),{attributes:true,attributeFilter:['class']});
        applyAccess();
        Work.start();
    }
    return {start,open,password};
})();
