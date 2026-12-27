'use strict';
function permittedOutput(kind){
    if(!localAccess)return true;
    const op=['json','png','reports','pdf'].includes(kind)?'export':kind==='imports'?'create':'read';
    if(!allowed(kind,op))return false;
    if(op==='export'){
        if(kind!=='json'&&!allowed('reports'))return false;
        if(['jobs','fuel','payments','expenses'].some(k=>db[k]?.length&&!allowed(k,'export')))return false;
    }
    return true;
}
async function output(kind,fn){
    if(!permittedOutput(kind))return alert('No tienes permiso para esta operación.');
    if(localAccess&&!offlineLocal&&!member.legacy){
        try{await api('output?kind='+kind);}catch(e){alert(e.message);return;}
    }
    return fn();
}
function applyAccess(){
    if(!localAccess||!member)return;
    const hide=(el,deny)=>{if(el)el.toggleAttribute('data-denied',!!deny);};
    const fields={a1:'jobs',a2:'fuel',a4:'history',a5:'jobs',a6:'finance',a7:'jobs',a10:'expenses',a12:'png',a13:'reports',a14:'pdf',a16:'zones',a17:'zones',a19:'json'};
    for(const [action,k] of Object.entries(fields))
        document.querySelectorAll('[data-click="'+action+'"]').forEach(el=>hide(el,!permittedOutput(k)));
    const financial=allowed('finance'),income=financial||allowed('earnings');
    for(const id of ['stats','summary','accumulated'])hide($(id),!income);
    for(const id of ['paymentform','jobform','fuelform','expenseform']){
        const k=({jobform:'jobs',fuelform:'fuel',expenseform:'expenses',paymentform:'payments'})[id];
        hide($(id),!allowed(k)||(!allowed(k,'create')&&!allowed(k,'edit'))||(k==='payments'&&!financial));
    }
    for(const id of ['rate','share','extra','collect','helperpay','helpergross'])hide($(id)?.closest('label'),!financial);
    hide($('mapratehint'),!financial||!allowed('zones'));
    hide($('merge')?.closest('label'),!allowed('imports','create'));
    hide($('restore')?.closest('label'),member.role!=='OWNER');
    hide($('adminstatus'),member.role!=='OWNER');
    hide($('adminstatus')?.previousElementSibling,member.role!=='OWNER');
    document.body.classList.toggle('noPrint21',!permittedOutput('pdf'));
    const dynamically=()=>{
        for(const [action,k,op] of [['a22','jobs','edit'],['a23','jobs','edit'],['a24','jobs','delete'],['a25','fuel','delete'],['a26','payments','delete']])
            document.querySelectorAll('[data-click="'+action+'"]').forEach(el=>hide(el,!allowed(k,op)));
        document.querySelectorAll('#expenselist button').forEach(el=>hide(el,!allowed('expenses',el.textContent==='Eliminar'?'delete':'edit')));
    };
    dynamically();
    const previous=render;
    render=function(){previous();dynamically();};
    for(const [id,k] of [['jobform','jobs'],['fuelform','fuel'],['expenseform','expenses'],['paymentform','payments']]){
        $(id).addEventListener('submit',e=>{
            if(!allowed(k)||(!allowed(k,'create')&&!allowed(k,'edit'))){e.preventDefault();e.stopImmediatePropagation();return;}
            if(k==='jobs'&&!financial){
                for(const key of ['rate','extra','collect','helpergross','helperpay'])if(!$(key).value)$(key).value='0';
            }
        },true);
    }
    if(!allowed('imports','create'))$('merge').disabled=true;
    if(member.role!=='OWNER')$('restore').disabled=true;
}
