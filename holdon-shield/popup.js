const $ = s => document.querySelector(s), send = m => new Promise(r => chrome.runtime.sendMessage(m, x => { void chrome.runtime.lastError; r(x); }));
const lvl = s => s >= 65 ? 3 : s >= 40 ? 2 : s >= 15 ? 1 : 0, LBL = ['Looks fine', 'Be careful', 'Suspicious', 'Dangerous'];
let st = null;
async function load() {
  st = await send({ type: 'status' }); if (!st) return;
  $('#on').checked = st.cfg.on; $('#blk').checked = st.cfg.block;
  $('#sB').textContent = st.stats.blocked; $('#sL').textContent = st.stats.links; $('#sD').textContent = st.stats.downloads; $('#sF').textContent = st.feed.n.toLocaleString();
  $('#fi').textContent = st.feed.t ? 'Last updated ' + new Date(st.feed.t).toLocaleString() + '. Updates every 12 hours.' : 'Not downloaded yet. Tap Update now (needs internet once).';
  renderBL();
}
function renderBL() {
  const p = st.cfg.personal || [];
  $('#bl').innerHTML = p.length ? '' : '<p class="hint">Nothing here yet.</p>';
  p.forEach((d, i) => { const r = document.createElement('div'); r.className = 'bar'; const s = document.createElement('span'); s.className = 'host'; s.textContent = d; const b = document.createElement('button'); b.className = 'g'; b.textContent = 'Remove'; b.onclick = async () => { p.splice(i, 1); await send({ type: 'setCfg', patch: { personal: p } }); renderBL(); }; r.append(s, b); $('#bl').appendChild(r); });
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  ['page', 'text', 'ext', 'set'].forEach(t => $('#t-' + t).hidden = t !== b.dataset.t);
});
$('#on').onchange = e => send({ type: 'setCfg', patch: { on: e.target.checked } });
$('#blk').onchange = e => send({ type: 'setCfg', patch: { block: e.target.checked } });
$('#sync').onclick = async () => { $('#sync').textContent = 'Updating…'; const r = await send({ type: 'syncNow' }); $('#sync').textContent = r && r.ok ? 'Updated' : 'Could not reach the list (offline?)'; load(); };
$('#clr').onclick = async () => { await send({ type: 'setCfg', patch: { allow: {} } }); $('#clr').textContent = 'Cleared'; };
$('#ba').onclick = async () => {
  const h = $('#bi').value.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[\/?#]/)[0].replace(/^www\./, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h)) return; const p = st.cfg.personal || []; if (!p.includes(h)) p.unshift(h);
  await send({ type: 'setCfg', patch: { personal: p } }); $('#bi').value = ''; renderBL();
};
function render(el, r, extra) {
  el.innerHTML = ''; const top = document.createElement('div'); top.className = 'row'; top.style.margin = '0';
  const pill = document.createElement('span'); pill.className = 'pill v' + lvl(r.score); pill.textContent = r.score + ' ' + LBL[lvl(r.score)]; top.appendChild(pill); el.appendChild(top);
  if (extra) { const p = document.createElement('p'); p.className = 'host'; p.textContent = extra; el.appendChild(p); }
  return el;
}
(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab && tab.url || '';
  if (!/^https?:/.test(url)) { $('#pg').textContent = 'Open a website to check it.'; return; }
  const r = await send({ type: 'assess', url }); const a = analyzeURL(url);
  const score = r ? r.score : (a ? a.score : 0); const el = render($('#pg'), { score }, new URL(url).hostname);
  const ul = document.createElement('ul');
  if (r && r.src === 'feed') { const li = document.createElement('li'); li.textContent = 'On a public phishing list.'; ul.appendChild(li); }
  (a ? a.flags : []).forEach(f => { const li = document.createElement('li'); li.innerHTML = f.text; ul.appendChild(li); });
  if (!ul.children.length) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'No red flags in the address. New scam sites can look clean, so never enter passwords from a link you did not expect.'; el.appendChild(p); } else el.appendChild(ul);
})();
$('#txGo').onclick = () => {
  const t = $('#tx').value.trim(); if (t.length < 12) return; const r = analyzeText(t), el = render($('#txOut'), r, r.family ? 'Looks like: ' + r.family.n : '');
  el.className = 'card'; const ul = document.createElement('ul'); r.hits.slice(0, 5).forEach(h => { const li = document.createElement('li'); li.textContent = h.r.t + ': ' + h.r.why; ul.appendChild(li); }); el.appendChild(ul);
  if (r.family) { const p = document.createElement('p'); p.textContent = 'Verify: ' + r.family.verify; el.appendChild(p); }
};
$('#exGo').onclick = async () => {
  $('#exOut').textContent = 'Scanning…'; const list = await send({ type: 'audit' }) || []; $('#exOut').innerHTML = list.length ? '' : '<p class="hint">No other extensions found.</p>';
  list.forEach(e => {
    const c = document.createElement('div'); c.className = 'card'; const r = document.createElement('div'); r.className = 'row'; r.style.margin = '0';
    const pill = document.createElement('span'); pill.className = 'pill v' + (e.score >= 60 ? 3 : e.score >= 30 ? 2 : e.score >= 15 ? 1 : 0); pill.textContent = e.score; const n = document.createElement('b'); n.textContent = e.name; r.append(pill, n); c.appendChild(r);
    const ul = document.createElement('ul'); e.why.forEach(w => { const li = document.createElement('li'); li.textContent = w; ul.appendChild(li); }); c.appendChild(ul);
    if (e.enabled && e.score >= 30) { const b = document.createElement('button'); b.className = 'g r'; b.textContent = 'Turn off'; b.onclick = async () => { if (confirm('Turn off ' + e.name + '? You can turn it back on in the extensions page.')) { await send({ type: 'disableExt', id: e.id }); b.textContent = 'Turned off'; b.disabled = true; } }; c.appendChild(b); }
    $('#exOut').appendChild(c);
  });
};
load();
