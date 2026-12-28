'use strict';
/* Job manager: queue + bounded concurrency, per-tenant daily budget in "units" (see orchestrator COST), result cache/dedupe, safe resume (a restarted job re-runs only from
   the beginning of a read-only investigation: no step is dangerous to repeat because nothing is ever submitted/executed). Users out of daily units are QUEUED for the next
   window rather than refused outright (and a paid top-up hook is left as `topUp(tenant,units)`). In-memory by design here; swap the Map for a DB in production. */
const crypto = require('crypto');
function make({ run, dailyUnits = 60, concurrency = 2, ttlMs = 6 * 3600e3, costOf = 8, now = Date.now } = {}) {
  const jobs = new Map(), cache = new Map(), usage = new Map(), q = []; let active = 0;
  const day = () => new Date(now()).toISOString().slice(0, 10), key = (t) => t + '|' + day();
  const used = t => usage.get(key(t)) || 0, remaining = t => Math.max(0, dailyUnits - used(t));
  function submit(tenant, url, opts = {}) {
    const ck = crypto.createHash('sha256').update(url).digest('hex'), c = cache.get(ck);
    if (c && now() - c.t < ttlMs) { const id = 'dl_' + crypto.randomBytes(6).toString('hex'); jobs.set(id, { id, tenant, url, status: 'done', cached: true, result: c.result, created: now() }); return jobs.get(id); }
    const id = 'dl_' + crypto.randomBytes(6).toString('hex'); const j = { id, tenant, url, status: 'queued', created: now(), opts, deferred: remaining(tenant) < 1 }; jobs.set(id, j); q.push(j); pump(); return j;
  }
  function pump() {
    while (active < concurrency) {
      const j = q.find(x => x.status === 'queued' && remaining(x.tenant) >= 1); if (!j) break; j.status = 'running'; j.deferred = false; active++;
      const reserve = Math.min(costOf, remaining(j.tenant)); usage.set(key(j.tenant), used(j.tenant) + reserve);
      Promise.resolve().then(() => run(j.url, { ...j.opts, id: j.id, budgetUnits: reserve + 2 })).then(r => { j.result = r; j.status = 'done'; const refund = Math.max(0, reserve - (r.cost_units || reserve)); if (refund) usage.set(key(j.tenant), used(j.tenant) - refund); cache.set(crypto.createHash('sha256').update(j.url).digest('hex'), { t: now(), result: r }); })
        .catch(e => { j.status = 'error'; j.error = String(e.message).slice(0, 200); usage.set(key(j.tenant), Math.max(0, used(j.tenant) - reserve)); }).finally(() => { active--; q.splice(q.indexOf(j), 1); pump(); });
    }
    for (const j of q) if (j.status === 'queued' && remaining(j.tenant) < 1) j.deferred = true;
  }
  return { submit, get: id => jobs.get(id), remaining, used, topUp: (t, u) => usage.set(key(t), Math.max(0, used(t) - u)), kick: pump, stats: () => ({ queued: q.filter(x => x.status === 'queued').length, active }) };
}
module.exports = { make };
