const q = new URLSearchParams(location.search), u = q.get('u') || '', src = q.get('src');
let host = ''; try { host = new URL(u).hostname.toLowerCase(); } catch (e) {}
document.getElementById('url').textContent = u.slice(0, 300);
document.getElementById('why').textContent = src === 'feed' ? 'This address is on a public list of active phishing pages.' : src === 'personal' ? 'You added this site to your own blocklist.' : 'This address matches how scammers imitate real sites.';
const ul = document.getElementById('reasons'), a = analyzeURL(u);
if (a) a.flags.slice(0, 5).forEach(f => { const li = document.createElement('li'); li.innerHTML = f.text; ul.appendChild(li); });
document.getElementById('back').onclick = () => { history.length > 1 ? history.back() : window.close(); };
const ok = document.getElementById('ok'), go = document.getElementById('go');
ok.onchange = () => go.disabled = !ok.checked;
go.onclick = () => chrome.runtime.sendMessage({ type: 'allow', host }, () => { location.href = u; });

const rep=document.getElementById('rep');
[['Google Safe Browsing','https://safebrowsing.google.com/safebrowsing/report_phish/'],['Microsoft SmartScreen','https://www.microsoft.com/en-us/wdsi/support/report-unsafe-site'],['Anti-Phishing Working Group (forward phishing emails)','mailto:reportphishing@apwg.org']].forEach(x=>{const li=document.createElement('li'),a=document.createElement('a');a.href=x[1];a.textContent=x[0];a.target='_blank';a.rel='noopener';li.appendChild(a);rep.appendChild(li)});
