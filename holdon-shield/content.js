/* HoldOn Shield: page guard. Marks deceptive links, pauses clicks on dangerous ones, warns on suspicious login pages. */
(() => {
  if (window.top !== window) return;
  const host = location.hostname.toLowerCase();
  const seen = new WeakSet();
  const plain = t => new DOMParser().parseFromString(t, 'text/html').body.textContent;
  const ask = m => new Promise(r => { try { chrome.runtime.sendMessage(m, x => { void chrome.runtime.lastError; r(x); }); } catch (e) { r(null); } });
  const CSS = `*{box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,sans-serif}
  .ov{position:fixed;inset:0;background:rgba(10,20,26,.72);display:grid;place-items:center;padding:16px}
  .box{background:#fff;color:#12202A;border-radius:18px;max-width:460px;width:100%;padding:22px;border-top:6px solid #CC3326;box-shadow:0 20px 60px rgba(0,0,0,.4)}
  h2{margin:0 0 6px;font-size:1.25rem}p{margin:6px 0;line-height:1.45;font-size:.95rem}ul{padding-left:20px;margin:8px 0}li{margin:4px 0;font-size:.92rem}
  .u{background:#F2F6F7;border-radius:8px;padding:8px;word-break:break-all;font-size:.85rem}
  .r{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}button{border:0;border-radius:10px;padding:11px 16px;font-weight:700;cursor:pointer;font-size:.95rem}
  .p{background:#0B7A75;color:#fff}.g{background:#fff;border:1.5px solid #D8E1E5;color:#12202A}
  .bn{position:fixed;top:0;left:0;right:0;background:#CC3326;color:#fff;padding:12px 16px;display:flex;gap:12px;align-items:flex-start;font-size:.95rem;line-height:1.4}
  .bn b{display:block;font-size:1rem}.bn button{margin-left:auto;background:#fff;color:#12202A;padding:6px 12px;flex:none}`;
  let root = null;
  function ui() {
    if (root) return root;
    const h = document.createElement('div'); h.style.cssText = 'all:initial;position:fixed;z-index:2147483647;top:0;left:0';
    root = h.attachShadow({ mode: 'closed' });
    const st = document.createElement('style'); st.textContent = CSS; root.appendChild(st);
    document.documentElement.appendChild(h); return root;
  }
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt) e.textContent = txt; return e; };

  function modal(a) {
    const r = ui(); const ov = el('div', 'ov'), box = el('div', 'box');
    box.appendChild(el('h2', '', 'HoldOn paused this link'));
    box.appendChild(el('p', '', 'This link looks dangerous. It goes to:'));
    box.appendChild(el('div', 'u', a._hh.href));
    const ul = el('ul'); a._hh.why.slice(0, 4).forEach(w => ul.appendChild(el('li', '', w))); box.appendChild(ul);
    const row = el('div', 'r'), no = el('button', 'p', 'Stay safe'), go = el('button', 'g', 'Open anyway');
    no.onclick = () => ov.remove();
    go.onclick = () => { ov.remove(); a.dataset.holdonOk = '1'; a.click(); };
    row.append(no, go); box.appendChild(row); ov.appendChild(box); r.appendChild(ov); no.focus();
  }
  function banner(title, lines) {
    const r = ui(); const b = el('div', 'bn'); const d = el('div');
    d.appendChild(el('b', '', title)); lines.slice(0, 2).forEach(l => d.appendChild(el('span', '', l + ' ')));
    const x = el('button', '', 'Dismiss'); x.onclick = () => b.remove(); b.append(d, x); r.appendChild(b);
  }
  function mark(a) {
    const h = a._hh; if (!h || h.risk < 45) return;
    a.dataset.holdonRisk = h.risk; a.style.outline = '2px solid #CC3326'; a.style.outlineOffset = '2px';
    a.title = 'HoldOn warning: ' + (h.why[0] || 'suspicious link');
  }
  const guard = e => {
    const a = e.target.closest && e.target.closest('a[data-holdon-risk]');
    if (!a || a.dataset.holdonOk || +a.dataset.holdonRisk < 65) return;
    e.preventDefault(); e.stopPropagation(); modal(a);
  };
  document.addEventListener('click', guard, true); document.addEventListener('auxclick', guard, true);

  async function scan() {
    const list = [...document.querySelectorAll('a[href]')].filter(a => !seen.has(a)).slice(0, 400);
    const ext = []; let flagged = 0;
    for (const a of list) {
      seen.add(a); let u; try { u = new URL(a.href); } catch (e) { continue; }
      if (!/^https?:$/.test(u.protocol)) continue;
      const info = analyzeURL(a.href); let risk = info ? info.score : 0; const why = info ? info.flags.map(f => plain(f.text)) : [];
      const m = (a.textContent || '').trim().match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[\/?#]\S*)?$/i);
      if (m && info) {
        const shown = regDomain(m[1].toLowerCase().replace(/^www\./, ''));
        if (shown !== info.reg) { risk = Math.max(risk, info.score >= 25 ? 70 : 50); why.unshift('The link says ' + m[1] + ' but goes to ' + info.host); }
      }
      a._hh = { risk, why, href: a.href };
      if (u.hostname.toLowerCase() !== host) ext.push(a);
      if (risk >= 45) { flagged++; mark(a); }
    }
    const urls = [...new Set(ext.map(a => a.href))].slice(0, 200);
    if (urls.length) {
      const res = await ask({ type: 'feedCheck', urls });
      if (res && res.hits && res.hits.length) for (const a of ext) if (res.hits.includes(a.href)) { a._hh.risk = 100; a._hh.why.unshift('On a known phishing list'); flagged++; mark(a); }
    }
    if (flagged) ask({ type: 'stat', k: 'links', n: flagged });
  }
  async function loginGuard() {
    if (!document.querySelector('input[type=password]')) return;
    const r = await ask({ type: 'assess', url: location.href });
    if (r && r.score >= 35 && !r.allowed) {
      const a = analyzeURL(location.href);
      banner('HoldOn: this page asks for a password, but its address looks suspicious', a ? a.flags.map(f => plain(f.text)) : []);
    } else if (location.protocol === 'http:') {
      banner('HoldOn: this page asks for a password without encryption', ['Anyone on the network can read what you type. Do not enter a password here.']);
    }
  }
  chrome.runtime.sendMessage({ type: 'status' }, st => {
    void chrome.runtime.lastError;
    if (!st || !st.cfg || !st.cfg.on) return;
    scan(); setTimeout(loginGuard, 1200);
    let t = null; new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 800); }).observe(document.documentElement, { childList: true, subtree: true });
  });
})();
