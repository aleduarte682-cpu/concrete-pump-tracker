// CPT · Unión de registros entre dispositivos. Sin red ni pantalla: solo datos.
// base = última versión que este dispositivo y la nube compartieron.
export const LISTS=['jobs','fuel','payments','expenses'];
const NAMES={jobs:'trabajos',fuel:'combustible',payments:'pagos',expenses:'gastos'};

export function stable(v){
  if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
  if(v&&typeof v==='object')return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
  return JSON.stringify(v??null);
}
const list=(d,k)=>d&&Array.isArray(d[k])?d[k]:[];
const index=(d,k)=>new Map(list(d,k).map(x=>[x.id,x]));
// El orden de los registros no cuenta como cambio.
export function same(a,b){
  const norm=d=>{const o={...d};for(const k of LISTS)o[k]=[...list(d,k)].sort((x,y)=>x.id<y.id?-1:x.id>y.id?1:0);return stable(o)};
  return norm(a)===norm(b);
}
export const count=d=>LISTS.reduce((n,k)=>n+list(d,k).length,0);
export function describe(d){return LISTS.filter(k=>list(d,k).length).map(k=>list(d,k).length+' '+NAMES[k]).join(', ')||'ningún registro'}

export function valid(d){
  if(!d||typeof d!=='object'||d.version!==1||!['jobs','fuel','payments'].every(k=>Array.isArray(d[k])))throw Error('Formato de respaldo inválido');
  if(d.expenses!==undefined&&!Array.isArray(d.expenses))throw Error('Formato de respaldo inválido');
  for(const k of LISTS)for(const x of list(d,k))if(!x||typeof x.id!=='string'||!/^[a-z0-9]+$/.test(x.id))throw Error('Registro inválido');
  return d;
}

// ¿Desaparecieron demasiados registros de golpe respecto a la base?
export function massLoss(base,now){
  if(!base)return false;
  let lost=0;for(const k of LISTS){const n=index(now,k);for(const x of list(base,k))if(!n.has(x.id))lost++}
  const total=count(base);
  return lost>0&&((lost===total&&total>1)||(lost>=5&&lost>=total*0.2));
}

// Unión a tres bandas por registro. Una edición gana a un borrado: ante la duda, no se pierde.
// prefer: qué versión conservar cuando no hay base y el mismo registro difiere.
export function merge(base,local,remote,{prefer='remote'}={}){
  const out={...remote,...local},conflicts=[];
  for(const k of new Set([...Object.keys(remote),...Object.keys(local)])){
    if(LISTS.includes(k)||!base)continue;
    if(stable(local[k])===stable(base[k])&&remote[k]!==undefined)out[k]=remote[k];
  }
  for(const k of LISTS){
    if(!Array.isArray(local[k])&&!Array.isArray(remote[k])){delete out[k];continue}
    const b=index(base,k),l=index(local,k),r=index(remote,k),rows=[];
    for(const id of new Set([...r.keys(),...l.keys()])){
      const x=b.get(id),y=l.get(id),z=r.get(id);
      if(y&&z){
        if(stable(y)===stable(z))rows.push(z);
        else if(x&&stable(y)===stable(x))rows.push(z);
        else if(x&&stable(z)===stable(x))rows.push(y);
        else if(x){rows.push(y);conflicts.push({list:k,kept:y,other:z})}
        else if(prefer==='local')rows.push(y);
        else{rows.push(z);conflicts.push({list:k,kept:z,other:y})}
      }else if(y){if(!x||stable(y)!==stable(x))rows.push(y)}
      else if(!x||stable(z)!==stable(x))rows.push(z);
    }
    out[k]=rows;
  }
  return {data:out,conflicts};
}
