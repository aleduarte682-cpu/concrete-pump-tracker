function validCpt(data) {
    const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
        Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
    const num = v => Number.isSafeInteger(v) && v >= 0;
    const text = v => typeof v === 'string';
    // Classification is optional. Historic rows without it stay valid.
    const cost = x => (x.payer === undefined && x.refundPercent === undefined) ||
        (['operator','owner'].includes(x.payer) && num(x.refundPercent) && x.refundPercent<=100 &&
            (x.payer==='operator' || x.refundPercent===0));
    const rules = {
        jobs: j => text(j.address) && ['planned','done','cancelled'].includes(j.status) &&
            (!Object.hasOwn(j,'plan') || (typeof module!=='undefined'?require('./ledger'):Ledger).validPlan(j)) &&
            ['rate','extra','collect','trucks','share'].every(k => num(j[k])) && j.share<=100 &&
            (j.collectHeld===undefined || (['operator','owner'].includes(j.collectHeld) && j.collect>0)) &&
            (j.jobType!=='shared' || (num(j.pumps) && j.pumps>=2 && j.pumps<=100)) &&
            (j.jobType!=='helper' || (num(j.helperPay) && j.helperPay<=j.rate)),
        fuel: f => num(f.amount) && text(f.type) && cost(f),
        payments: p => num(p.amount) && date(p.week) &&
            (p.type===undefined || ['settlement','partial','advance','other'].includes(p.type)),
        expenses: e => num(e.amount) && cost(e) && text(e.description) &&
            text(e.category) && ['Camioneta','Bomba','Otro'].includes(e.equipment)
    };
    return data?.version===1 && Object.entries(rules).every(([key,check]) => {
        const rows = data[key];
        return Array.isArray(rows) && rows.every(x => text(x?.id) && /^[a-z0-9]+$/.test(x.id) &&
            date(x.date) && check(x)) && new Set(rows.map(x=>x.id)).size===rows.length;
    });
}
function parseCpt(json) {
    const data = JSON.parse(json);
    data.expenses ??= [];
    data.payments ??= [];
    if (!validCpt(data)) throw Error('Respaldo invalido');
    return data;
}
if (typeof module !== 'undefined') module.exports = validCpt;
