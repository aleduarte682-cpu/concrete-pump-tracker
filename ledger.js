'use strict';
const Ledger=(()=>{
    const initial={business:'Concrete Pump Tracker',currency:'USD',timezone:'America/New_York',
        start:1,end:6,settlement:6,operator:5000,owner:5000,extra:10000,fuel:5000,tax:null,
        helperMode:'custom',helperRate:0};
    function check(ok,message='Importe o distribución inválidos'){if(!ok)throw Error(message)}
    function amount(n){check(Number.isSafeInteger(n)&&n>=0);return n}
    function decimal(value){
        const parts=/^(\d+)(?:[.,](\d{1,2}))?$/.exec(String(value).trim());
        check(parts,'Usa una cantidad positiva o cero con hasta dos decimales.');
        return amount(Number(parts[1]+(parts[2]||'').padEnd(2,'0')));
    }
    const sum=list=>list.reduce((a,b)=>amount(a+amount(b)),0);
    function shape(x,keys){
        check(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)));
    }
    function config(x){
        shape(x,Object.keys(initial));
        check(typeof x.business==='string'&&x.business.trim()&&x.business.length<=100);
        check(typeof x.currency==='string'&&/^[A-Z]{3}$/.test(x.currency)&&Intl.supportedValuesOf('currency').includes(x.currency)&&
            new Intl.NumberFormat('en',{style:'currency',currency:x.currency}).resolvedOptions().maximumFractionDigits===2,'Moneda de dos decimales requerida');
        check(typeof x.timezone==='string'&&x.timezone.length<=80);
        new Intl.DateTimeFormat('en',{timeZone:x.timezone});
        for(const k of ['start','end','settlement'])check(amount(x[k])<7);
        check(sum([x.operator,x.owner])===10000,'Los porcentajes deben sumar 100 %.');
        check(amount(x.fuel)<=10000&&(x.tax===null||amount(x.tax)<=10000));
        amount(x.extra);amount(x.helperRate);
        check(['job','day','truck','percent','equal','custom'].includes(x.helperMode));
        if(x.helperMode==='percent')check(x.helperRate<=10000);
        return x;
    }
    // Largest remainders. Ties follow the participant order recorded in each line.
    function split(total,mode,parts){
        amount(total);
        check(Array.isArray(parts)&&parts.length>0&&parts.length<=40);
        const names=new Set();
        for(const p of parts){
            shape(p,['name','value']);
            check(typeof p.name==='string'&&p.name.trim()===p.name&&p.name.length>0&&p.name.length<=64&&!/[\x00-\x1f]/.test(p.name));
            check(!/[;=]/.test(p.name),'El nombre no puede incluir ; o =');
            const key=p.name.normalize('NFKC').toLowerCase();
            if(['operador','dueño'].includes(key))check(key===p.name,'Usa operador o dueño en minúsculas.');
            check(!names.has(key),'Participante repetido');names.add(key);amount(p.value);
        }
        check(['percent','fixed','equal','exclusive','weights'].includes(mode));
        if(mode==='exclusive')check(parts.length===1);
        const weights=parts.map(p=>mode==='equal'||mode==='exclusive'?1:p.value);
        const denominator=sum(weights);
        if(mode==='fixed'){
            check(denominator===total,'Los importes fijos deben sumar el precio final.');
            return weights;
        }
        if(mode==='percent')check(denominator===10000,'El reparto debe sumar 100 %.');
        check(denominator>0);
        const products=weights.map(w=>BigInt(w)*BigInt(total)),d=BigInt(denominator);
        const values=products.map(n=>Number(n/d)),left=total-sum(values);
        const order=products.map((n,i)=>({i,r:n%d})).sort((a,b)=>a.r===b.r?a.i-b.i:a.r>b.r?-1:1);
        for(let i=0;i<left;i++)values[order[i].i]++;
        return values;
    }
    function calculate(j){
        const p=j.plan;
        if(!p){
            const gross=j.rate+Math.max(0,j.trucks-1)*j.extra;
            const own=j.jobType==='helper'&&Number.isSafeInteger(j.helperPay)&&j.helperPay>=0&&j.helperPay<=gross?j.helperPay:
                j.jobType==='shared'&&Number.isInteger(j.pumps)&&j.pumps>=2&&j.pumps<=100?Math.floor(gross/(j.pumps+1)):Math.round(gross*j.share/100);
            return {gross,own:j.projectedOwn??own};
        }
        shape(p,['version','lines']);
        check(typeof p.version==='string'&&/^[1-9]\d{0,17}$/.test(p.version));
        const helper=j.jobType==='helper';
        check(helper?j.trucks===0:j.jobType==='pump'&&amount(j.trucks)>0);
        check(Array.isArray(p.lines)&&p.lines.length===(helper?1:j.trucks)&&p.lines.length<=200);
        const totals=new Map();let gross=0;
        for(const line of p.lines){
            shape(line,['price','charge','discount','done','note','mode','parts']);
            check(typeof line.note==='string'&&line.note.length<=300&&typeof line.done==='boolean');
            const total=amount(sum([line.price,line.charge])-amount(line.discount));
            const values=split(total,line.mode,line.parts);
            if(j.status!=='done'||!line.done)continue;
            gross=sum([gross,total]);
            line.parts.forEach(({name},i)=>totals.set(name,sum([totals.get(name)||0,values[i]])));
        }
        check(sum([...totals.values()])===gross);
        return {gross,own:totals.get('operador')||0,owner:totals.get('dueño')||0,totals};
    }
    function validPlan(j){
        if(!Object.hasOwn(j,'plan'))return true;
        if(!j.plan)return false;
        try{calculate(j);return true}catch{return false}
    }
    return {calculate,config,initial,decimal,split,validPlan};
})();
if(typeof module!=='undefined')module.exports=Ledger;
