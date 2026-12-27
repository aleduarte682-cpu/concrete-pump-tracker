'use strict';
if(localAccess){
    const field=id=>document.getElementById(id);
    const format=value=>value?new Date(value).toLocaleString('es-US',{
        dateStyle:'medium',timeStyle:'medium'
    }):'Sin registro';
    const states={
        unconfigured:'Sin memoria seleccionada',
        pending:'Pendiente de la primera copia',
        verified:'Conectada · integridad verificada',
        disconnected:'Desconectada · los respaldos internos continúan',
        full:'Espacio insuficiente en la memoria',
        checking:'Verificación en curso',
        error:'No se pudo completar la verificación'
    };
    const refresh=async()=>{
        const button=field('usbRefresh');
        if(button.disabled)return;
        button.disabled=true;
        try{
            const response=await apiFetch('/api/backup-status',{cache:'no-store',signal:AbortSignal.timeout(8000)});
            if(!response.ok)throw Error();
            const s=await response.json();
            field('usbCopy').textContent=format(s.copied);
            field('usbVerified').textContent=format(s.verified);
            field('usbState').textContent=(states[s.state]||states.error)+(s.device?' · '+s.device:'');
            field('usbLatest').textContent=s.latest||'Sin archivo verificado';
            field('usbChecked').textContent=s.checked?'Última consulta del dispositivo · '+format(s.checked):'';
            if(s.checked && Date.now()-Date.parse(s.checked)>15*60000)
                field('usbState').textContent='Estado sin actualizar · revisa la tarea de Windows';
        }catch{
            field('usbState').textContent='Estado no disponible. Comprueba la conexión y la sesión local.';
        }finally{button.disabled=false;}
    };
    field('adminnav').hidden=false;
    field('usbPanel').hidden=true;
    field('usbRefresh').onclick=refresh;
    field('adminstatus').textContent='Las funciones de empresa requieren la cuenta de Firebase autorizada.';
    const admin=field('admin');
    new MutationObserver(()=>{
        if(!admin.classList.contains('hidden')&&allowed('backups')&&!offlineLocal)refresh();
    }).observe(admin,{attributes:true,attributeFilter:['class']});
}
