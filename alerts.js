(()=>{
const key='cpt-alert-seen-v1';let seen={};try{if(!localAccess)seen=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
function mark(id){seen[id]=Date.now();try{localStorage.setItem(localAccess?key+':'+member.id:key,JSON.stringify(seen))}catch{}}
function items(now=new Date()){
 const day=today(), tomorrow=shiftDate(day,1), w=monday(day), mins=now.getHours()*60+now.getMinutes(), sat=now.getDay()===6, planned=db.jobs.filter(j=>j.status==='planned'), t=totals(w), pending=t.pay-received(w);
 let a=[{id:'tomorrow-'+day,title:'Trabajos de mañana · 8:00 p. m.',detail:planned.filter(j=>j.date===tomorrow).length+' trabajos programados',due:mins>=1200&&planned.some(j=>j.date===tomorrow)}];
 for(const j of planned.filter(j=>j.date===day&&j.hour)){let time=new Date(j.date+'T'+j.hour),diff=time-now;a.push({id:'job-'+j.id+'-'+j.date+'-'+j.hour,title:'Próxima obra · '+j.hour,detail:j.address,due:diff>=0&&diff<=3600000})}
 a.push({id:'close-'+w,title:'Cierre semanal · sábado 12:00 p. m.',detail:'Revisa los trabajos antes de enviar el cierre.',due:sat&&mins>=720},{id:'pay-'+w,title:'Pago pendiente · sábado 6:00 p. m.',detail:pending>0?'Diferencia estimada: '+money(pending/100):'Sin diferencia pendiente estimada.',due:sat&&mins>=1080&&pending>0},{id:'backup-'+w,title:'Respaldo JSON · sábado 7:00 p. m.',detail:'Exporta una copia de seguridad.',due:sat&&mins>=1140});return a;
}
const banner=document.createElement('div');banner.className='noprint';banner.setAttribute('role','status');banner.style.cssText='position:fixed;bottom:12px;left:12px;right:12px;z-index:1000;max-width:650px;margin:auto;background:#30343a;border:2px solid #9bd55b;border-radius:12px;padding:14px;display:none';document.body.append(banner);
function notify(title,detail){banner.replaceChildren();const b=document.createElement('b'),p=document.createElement('p'),close=document.createElement('button');b.textContent=title;p.textContent=detail;close.textContent='Cerrar';close.onclick=()=>banner.style.display='none';banner.append(b,p,close);banner.style.display='block'}
function refresh(){const a=items();$('alertlist').innerHTML=a.map(x=>`<article><b>${esc(x.title)}</b><p>${esc(x.detail)}</p><small>${x.due?'Disponible ahora':'Programado / sin condición activa'}</small></article>`).join('');if(document.visibilityState==='visible'){const due=a.filter(x=>x.due&&!seen[x.id]);if(due.length){notify(due.length===1?due[0].title:'Recordatorios pendientes',due.map(x=>x.detail).join(' · '));due.forEach(x=>mark(x.id))}}}
$('alerttest').onclick=()=>notify('Aviso de prueba','Los recordatorios locales funcionan. No se modificaron tus registros.');const previous=render;render=function(){previous();refresh()};setInterval(refresh,30000);document.addEventListener('visibilitychange',refresh);refresh();
})();
