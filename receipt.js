(()=>{
'use strict';
const e=id=>document.getElementById(id);
let file=null,url=null,worker=null,busy=false,demo=false;
function parseReceipt(raw){
 const text=raw.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const lines=text.split(/\r?\n/);const totals=[];
 for(const line of lines){if(/subtotal|sub total|tax|change|saving|discount|balance|ahorro|cambio|impuesto/i.test(line))continue;if(/\b(?:grand total|total(?: sale| amount| paid| due| fuel)?|amount paid|importe total|fuel sale)\b/i.test(line)){const m=line.match(/(?:\$\s*)?(\d{1,6}(?:,\d{3})*\.\d{2})\s*$/);if(m)totals.push(Number(m[1].replace(/,/g,'')));}}
 const amounts=[...new Set(totals.filter(x=>x>0))];
 let date='';const m=text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/), us=text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2}|\d{2})\b/);
 if(m)date=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;else if(us)date=`${us[3].length===2?'20'+us[3]:us[3]}-${us[1].padStart(2,'0')}-${us[2].padStart(2,'0')}`;
 if(date&&(!Number.isFinite(Date.parse(date+'T12:00:00'))||shiftDate(date,0)!==date))date='';
 const diesel=/\b(?:diesel|ulsd|petroleo)\b/i.test(text),gas=/\b(?:gasoline|gasolina|unleaded|regular|premium|midgrade|87 octane|93 octane)\b/i.test(text);
 const station=text.match(/\b(?:Chevron|Shell|Mobil|Exxon|Sunoco|Wawa|RaceTrac|Speedway|Circle K|Marathon|BP|Texaco|7-Eleven|Costco)\b/i)?.[0]||'';
 return {amount:amounts.length===1?amounts[0]:'',date,type:diesel===gas?'Sin especificar':diesel?'Diésel':'Gasolina',station};
}
function prepare(){const p=parseReceipt(e('receiptText').value);e('receiptResult').textContent=(demo?'PRUEBA FICTICIA · ':'')+`Gasolinera: ${p.station||'No identificada'} · Fecha: ${p.date||'Revisar'} · Tipo: ${p.type} · Total: ${p.amount===''?'Revisar':money(p.amount)} · Reembolso: ${p.amount===''?'Pendiente':money(Math.round(p.amount*100/2)/100)}. `+(demo?'No se rellenó el formulario real.':'Verifica todos los campos antes de guardar.');if(demo)return;e('fdate').value=p.date;e('ftype').value=p.type;e('amount').value=p.amount;e('fuelform').scrollIntoView({block:'start',behavior:'smooth'});}
function select(ev){if(busy)return;const f=ev.target.files?.[0];if(!f)return;if(!f.type.startsWith('image/')||f.size>25*1024*1024){e('receiptStatus').textContent='Selecciona una imagen de hasta 25 MB.';return;}file=f;demo=false;if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f);e('receiptPreview').src=url;e('receiptPreview').hidden=false;e('receiptScan').disabled=false;e('receiptText').value='';e('receiptResult').textContent='';e('receiptStatus').textContent='Imagen lista para leer.';}
function load(){if(window.Tesseract)return Promise.resolve();return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('No se pudo cargar el lector. Comprueba internet.'));};document.head.append(s);});}
e('receiptCamera').onchange=select;e('receiptGallery').onchange=select;
e('receiptScan').onclick=async()=>{if(!file||busy)return;busy=true;demo=false;for(const id of ['receiptScan','receiptCamera','receiptGallery','receiptDemo','receiptApply'])e(id).disabled=true;try{e('receiptStatus').textContent='Cargando lector…';await load();worker=await Tesseract.createWorker('eng',1,{logger:m=>{e('receiptStatus').textContent='Procesando recibo… '+Math.round((m.progress||0)*100)+'%';}});const result=await worker.recognize(file);e('receiptText').value=result.data.text;e('receiptStatus').textContent='Lectura terminada. Revisa el texto y prepara el gasto.';prepare();}catch(err){e('receiptStatus').textContent='No se pudo leer el recibo. '+(err.message||'Intenta otra foto.');}finally{if(worker){try{await worker.terminate()}catch{}worker=null;}busy=false;for(const id of ['receiptScan','receiptCamera','receiptGallery','receiptDemo','receiptApply'])e(id).disabled=false;}};
e('receiptApply').onclick=prepare;e('receiptDemo').onclick=()=>{demo=true;e('receiptText').value='CHEVRON\n12/17/2026\nDIESEL\nGallons 15.000\nPrice/Gal $4.367\nTOTAL $65.50';prepare();};
})();
