/* CPT 4.3: local interpretation, never writes records directly. */
const plainCPT=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
// Quita "[29/12/26, 8:15 PM] Nombre:" y usa esa fecha para entender "hoy" y "mañana".
function headersCPT(raw,base){
 const re=/^[\u200e\u202a]*\[?(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4}),?\s+\d{1,2}:\d{2}(?::\d{2})?[\s\u202f]*(?:[ap]\.?[\s\u00a0]?m\.?)?\]?\s*(?:-\s*)?(?:[^:\n]{1,60}:\s*)?/gim;let sent='';
 const text=raw.replace(re,(all,a,b,y)=>{
  y=y.length===2?'20'+y:y;const p=n=>String(n).padStart(2,'0');
  const fits=[[a,b],[b,a]].filter(([m,d])=>+m>=1&&+m<=12&&+d>=1&&+d<=31).map(([m,d])=>y+'-'+p(m)+'-'+p(d)).filter(d=>shiftDate(d,0)===d&&d<=shiftDate(base,1)).sort();
  if(fits.length)sent=fits.at(-1);return '';
 });
 return {text:text.trim(),base:sent||base};
}
function interpretCPT(raw, selected='auto', now=today()) {
 const {text,base}=headersCPT(raw,now);
 // "en la mañana" es la hora del día, no el día siguiente.
 const plain=plainCPT(text).replace(/\b(?:(?:en|por|de|a)\s+la|esta|toda\s+la)\s+manana\b/g,m=>/^esta/.test(m)?'hoy temprano':'temprano');
 const words={un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10},num=w=>words[w]||Number(w);
 const fuel=/\b(gasolina|diesel|petroleo|combustible|gas|chevron)\b/.test(plain), payment=/\b(me pagaron|me pago|recibi|pago recibido|me depositaron|me mandaron)\b/.test(plain);
 const job=/\b(camion(?:es)?|trabajo|obra|bombeo|bomba|ayudante)\b/.test(plain)||/^\s*\d+\s+(?:[a-z]+\s+){1,}/im.test(text);
 let kind=selected==='auto'?(Number(fuel)+Number(payment)+Number(job)>1?'ambiguous':fuel?'fuel':payment?'payment':'job'):selected;
 let date=base, explicit=false; const iso=plain.match(/\b20\d{2}-\d{2}-\d{2}\b/), dm=plain.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
 const days=['domingo','lunes','martes','miercoles','jueves','viernes','sabado'], day=days.findIndex(x=>new RegExp('\\b'+x+'\\b').test(plain));
 if(iso){date=iso[0];explicit=true}else if(dm){date=dm[3]+'-'+dm[2].padStart(2,'0')+'-'+dm[1].padStart(2,'0');explicit=true}else if(/pasado manana/.test(plain)){date=shiftDate(base,2);explicit=true}else if(/\bmanana\b/.test(plain)){date=shiftDate(base,1);explicit=true}else if(/\bayer\b/.test(plain)){date=shiftDate(base,-1);explicit=true}else if(/\banoche\b/.test(plain)&&!/\bhoy\b/.test(plain)){date=shiftDate(base,-1);explicit=true}else if(/\bhoy\b/.test(plain)){explicit=true}else if(day>=0){date=shiftDate(base,(day-new Date(base+'T12:00:00').getDay()+7)%7);explicit=true}
 const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(new Date(d+'T12:00:00'))&&shiftDate(d,0)===d;
 if(!validDate(date))date='';
 const amounts=[...plain.matchAll(/\$\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)|(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:\$|dolares\b)/g)].map(m=>Number((m[1]||m[2]).replace(/,/g,'')));
 const bare=plain.match(/(?:gaste|eche|puse|recibi|me pagaron|me pago|me depositaron|me mandaron)\s+(\d+(?:\.\d{1,2})?)\b/);
 const amount=amounts.length===1?amounts[0]:amounts.length===0&&bare?Number(bare[1]):'';
 const type=/\b(diesel|petroleo)\b/.test(plain)&&/\b(gasolina|gas)\b/.test(plain)?'Sin especificar':/\b(diesel|petroleo)\b/.test(plain)?'Diésel':/\b(gasolina|gas)\b/.test(plain)?'Gasolina':'Sin especificar';
 let hour='';const h=plain.match(/\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?\b/)||plain.match(/\b(\d{1,2}):(\d{2})\b/);const part=!h&&plain.match(/\b(?:a las?|tipo|como a las?)\s+(\d{1,2})(?!\d|:|\s*(?:st|nd|rd|th)\b)/);if(h||part){let n=+(h||part)[1],m=+(h&&h[2]||0);const late=/\b(?:de|en|por) la (?:tarde|noche)\b/.test(plain);if(h&&h[3]&&n>=1&&n<=12)n=n%12+(h[3]==='p'?12:0);else if(h&&h[3])n=99;else if(n>=1&&n<12&&(late||n<5&&!/temprano|madrugada/.test(plain)))n+=12;if(plain.includes('y media')&& !h)m+=30;if(n<24&&m<60)hour=String(n).padStart(2,'0')+':'+String(m).padStart(2,'0')}
 const lines=text.split(/[\n|]+/).map(x=>x.trim()).filter(Boolean);let address='';let i=lines.findIndex(x=>/^\d{1,6}\s+[a-z]/i.test(x)&&!/^\d+\s+(camion|dolar)/i.test(x));if(i>=0){address=lines[i];if(lines[i+1]&&/\bFL\b|Florida|\b\d{5}\b/i.test(lines[i+1])&&!/^\d+\s+[a-z]/i.test(lines[i+1]))address+=', '+lines[i+1]}else{let a=text.match(/\b\d{2,6}\s+(?:(?:NW|NE|SW|SE|N|S|E|W)\s+)?[\w .'-]+?\b(?:ave(?:nue)?|st(?:reet)?|rd|road|dr(?:ive)?|ct|court|ln|lane|terr?(?:ace)?|blvd|way|cir(?:cle)?|pl(?:ace)?)\b[^\n|]*/i);if(a)address=a[0].trim()}
 // Corta lo que venga después del código postal o del estado.
 const cut=address.match(/^.*?\b(?:FL|Florida)\b[\s,.]*\d{5}(?:-\d{4})?|^.*?\b\d{5}(?=\s|$|,|\.)(?<=\D.*\d{5})|^.*?\b(?:FL|Florida)\b/i);if(cut)address=cut[0].trim();
 else address=address.replace(/[,.]?\s+(?:hoy|ayer|mañana|a las?|fue|fueron|son|un|uno|dos|solo|como|de ayudante|ayudante)\b.*$/i,'').trim();
 const places=new Set((text.match(/(?:^|[\n|])\s*\d{2,6}\s+(?:(?:NW|NE|SW|SE|N|S|E|W)\s+)?[\w .'-]*?\b(?:ave(?:nue)?|st(?:reet)?|rd|road|dr(?:ive)?|ct|court|ln|lane|terr?(?:ace)?|blvd|way|cir(?:cle)?|pl(?:ace)?)\b/gi)||[]).map(x=>plainCPT(x).replace(/[^a-z0-9]/g,'')));
 const labeled=text.match(/(?:^|[\n|])\s*direcci[oó]n\s*:\s*([^\n|]+)/i);if(labeled)address=labeled[1].trim().replace(/\.$/,'');
 const pm=plain.match(/\b(\d+)\s*bombas?\b/);const pumps=pm?Number(pm[1]):/\bdos bombas\b/.test(plain)?2:/\btres bombas\b/.test(plain)?3:/\bcuatro bombas\b/.test(plain)?4:'';
 const jobType=/\b(?:como ayudante|servicio de ayudante|trabajo de ayudante|trabajo como ayudante|tipo\s*:\s*ayudante|^ayudante|(?:fue|fui|es|era|voy|iba|soy)\s+(?:de\s+|el\s+)?ayudante|de ayudante|(?:el|hoy|tarde|temprano)\s*,?\s+ayudante|ayudante\s+(?:son|fueron|fue|a|por|\$?\d))\b/.test(plain)?'helper':/\bbombeo compartido\b/.test(plain)||pumps>=2?'shared':'pump';
 const hg=plain.match(/(?:importe total del servicio|total del servicio|importe del servicio|total)\s*[:=]?\s*\$?\s*(\d+(?:\.\d{1,2})?)/), hp=plain.match(/(?:pago acordado para mi|pago acordado|mi parte|para mi)\s*[:=]?\s*\$?\s*(\d+(?:\.\d{1,2})?)/);
 const W='\\d+|una?|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez',tr=plain.match(new RegExp('\\b('+W+')\\s+(?:sol[oa]\\s+|unico\\s+)?(?:camion(?:es)?|trucks?|trompos?)\\b'))||plain.match(new RegExp('\\bcamion(?:es)?\\s*[:=]\\s*('+W+')\\b'))||plain.match(new RegExp('\\b(?:fueron|fue|hice|eche|bombee)\\s+(?:solo\\s+)?('+W+')\\s+(?:nada mas|solamente)\\b'));
 const trucks=tr?num(tr[1]):'';
 const rate=plain.match(/\b(?:primer(?:o| camion)?|tarifa)\s*(?:a|de|:|por)?\s*\$?\s*(\d+(?:\.\d{1,2})?)/), extra=plain.match(/\b(?:segundo|adicional(?:es)?|extra)\s*(?:a|de|:|por)?\s*\$?\s*(\d+(?:\.\d{1,2})?)/), collect=plain.match(/\bcobr(?:a|ame|ar|ale|arle)\s*(?:ahi|al cliente)?\s*\$?\s*(\d+(?:\.\d{1,2})?)/);
 const done=/\b(termine|terminado|terminamos|finalice|finalizado|completado|fueron|fue|hice|hicimos|ayer|anoche)\b/.test(plain)&&!/\b(no termine|no finalice|pendiente|manana)\b/.test(plain);
 // Importe del trabajo: "$250", "250 dolares", "fueron 250", "son 100". Nunca camiones, horas ni direcciones.
 const loose=[...plain.matchAll(/\b(?:fueron|fue|son|pagan|pagaron|pago|cobre|cobramos|por|a|precio|total|ayudante)\s*:?\s+(\d{2,5}(?:\.\d{1,2})?)\b(?!\s*(?:camion|truck|trompo|bomba|yarda|:|a\.?\s*m\b|p\.?\s*m\b|st\b|nd\b|rd\b|th\b|nw\b|ne\b|sw\b|se\b))/g)].map(m=>Number(m[1])),mineAll=plain.match(/\b(\d{2,5}(?:\.\d{1,2})?)\s*(?:\$|dolares)?\s*(?:completos?|completamente|enteros?|todos?|limpios?)?\s*para mi\b/);
 const paid=[...new Set([...amounts,...loose,...(mineAll?[Number(mineAll[1])]:[])])].filter(n=>!(rate||extra||collect||hg||hp)||![rate,extra,collect,hg,hp].some(m=>m&&+m[1]===n));
 const single=paid.length===1?paid[0]:'',notes=[],more=extra?+extra[1]:100;
 let first=rate?+rate[1]:'',total=hg?+hg[1]:'',share=hp?+hp[1]:'';
 if(jobType==='helper'){
  if(total===''&&single!=='')total=single;
  if(total===''&&share!=='')total=share;
  if(share===''&&total!==''&&mineAll)share=total;
  if(share===''&&total!=='')notes.push('cuánto te toca a ti');
 }else if(first===''&&single!==''){
  // Un solo importe con varios camiones se toma como total.
  if(trucks>1&&single-(trucks-1)*more>0){first=single-(trucks-1)*more;notes.push('la tarifa: tomé $'+single+' como total de '+trucks+' camiones')}
  else first=single;
 }
 if(paid.length>1)notes.push('el precio, porque hay varios importes');
 if(places.size>1)notes.push('el resto del mensaje: hay '+places.size+' direcciones y solo tomé la primera');
 return {jobType,pumps,helpergross:jobType==='helper'?total:'',helperpay:jobType==='helper'?share:'',notes,kind,date,explicit,hour,address,trucks,rate:jobType==='helper'?'':first,extra:more,collect:collect?+collect[1]:'',done,amount,type,ambiguousAmount:amounts.length>1};
}
function assist(){$('assiststatus').textContent='';const raw=$('message').value.trim();if(!raw){alert('Escribe o pega un mensaje.');return}const p=interpretCPT(raw,$('intent').value);if(p.kind==='ambiguous'){$('assiststatus').textContent='Hay varios tipos de registro. Selecciona uno y separa los mensajes.';return}if(p.kind==='fuel'){$('fdate').value=p.date;$('ftype').value=p.type;$('amount').value=p.amount;show('fuel')}else if(p.kind==='payment'){$('pdate').value=p.date;$('pweek').value=p.date;$('pamount').value=p.amount;show('history');$('paymentform').scrollIntoView()}else{editing=null;$('jobform').reset();$('jobtype').value=p.jobType;jobMode();if(p.jobType==='shared')$('pumps').value=p.pumps;if(p.jobType==='helper'){$('helpergross').value=p.helpergross;$('helperpay').value=p.helperpay;}$('address').value=p.address;$('date').value=p.explicit?p.date:p.done?today():defaultDate(p.hour);$('hour').value=p.hour;$('status').value=p.done?'done':'planned';$('trucks').value=p.trucks;$('rate').value=p.rate;$('extra').value=p.extra;$('collect').value=p.collect;$('notes').value=raw.replace(/\n/g,' | ');const guessed=p.jobType!=='helper'&&p.rate==='';suggest(true);show('jobs');window.scrollTo(0,0);
 const usd=n=>'$'+n,got=[],need=[...p.notes];
 (p.address?got:need).push(p.address?'Dirección: '+p.address:'la dirección');got.push('Fecha: '+$('date').value+(p.explicit?'':' (no la decía el mensaje)'));if(!p.explicit)need.push('la fecha');
 if(p.hour)got.push('Hora: '+p.hour);got.push('Tipo: '+({pump:'Bombeo',shared:'Bombeo compartido',helper:'Ayudante'})[p.jobType]+' · '+(p.done?'Terminado':'Programado'));
 if(p.jobType==='helper'){if(p.helpergross!=='')got.push('Servicio: '+usd(p.helpergross)+(p.helperpay!==''?' · Para ti: '+usd(p.helperpay):''));else if(p.done)need.push('el importe')}
 else{if(p.trucks)got.push('Camiones: '+p.trucks);else if(p.done)need.push('los camiones');if(p.rate!=='')got.push('Primer camión: '+usd(p.rate));else if($('rate').value&&guessed)got.push('Tarifa sugerida por zona: '+usd($('rate').value));else if(p.done)need.push('la tarifa')}
 alert('Esto entendí:\n\n'+got.map(x=>'• '+x).join('\n')+(need.length?'\n\nRevisa o completa: '+need.join('; ')+'.':'')+'\n\nTodavía no está guardado. Revisa y pulsa Guardar trabajo.');return}
 alert('Revisa fecha, importe y demás campos antes de guardar.'+(p.kind==='payment'?' Confirma también la semana del pago.':'')+(p.ambiguousAmount?' Hay varios importes: introduce el correcto.':''));}
// Pegar directamente desde WhatsApp.
$('pastemessage').onclick=async()=>{
 try{const t=await navigator.clipboard.readText();if(!t.trim())throw Error();$('message').value=t;assist()}
 catch{$('message').focus();$('assiststatus').textContent='El navegador no permitió pegar solo. Mantén el dedo en el cuadro, elige Pegar y pulsa Leer mensaje.'}
};
