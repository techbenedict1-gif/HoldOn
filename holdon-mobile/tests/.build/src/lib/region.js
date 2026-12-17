const REGIONS = [['GL', 'Global'], ['NG', 'Nigeria'], ['US', 'United States'], ['UK', 'United Kingdom'], ['IN', 'India'], ['AU', 'Australia'], ['CA', 'Canada'], ['ZA', 'South Africa'], ['KE', 'Kenya']];
const HOMES = { NG: '234', UK: '44', IN: '91', AU: '61', CA: '1', US: '1', ZA: '27', KE: '254' };
const CUR = { NG: ['\u20A6', 1000], IN: ['\u20B9', 80], UK: ['\u00A3', 1], ZA: ['R', 18], KE: ['KSh', 130] };
function guessRegion() {
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  const m = { 'Africa/Lagos': 'NG', 'Europe/London': 'UK', 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Africa/Johannesburg': 'ZA', 'Africa/Nairobi': 'KE', 'America/Toronto': 'CA', 'America/Vancouver': 'CA' };
  if (m[tz]) return m[tz]; if (tz.startsWith('Australia/')) return 'AU'; if (tz.startsWith('America/')) return 'US'; return 'GL';
}
function money(txt, region) { const c = CUR[region] || ['$', 1]; return String(txt).replace(/\{(\d+)\}/g, (_, n) => c[0] + (+n * c[1]).toLocaleString('en-US')); }

module.exports.guessRegion = guessRegion;
module.exports.money = money;
module.exports.REGIONS = REGIONS;
module.exports.HOMES = HOMES;
module.exports.CUR = CUR;
module.exports.__esModule = true;
