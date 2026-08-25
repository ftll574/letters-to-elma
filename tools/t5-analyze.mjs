// t5-analyze.mjs — compact verdict extraction from .art-shots/fixround/raw.json
// Usage: node tools/t5-analyze.mjs [rawJsonPath]
import fs from 'node:fs';
import crypto from 'node:crypto';

const path = process.argv[2] || '.art-shots/fixround/raw.json';
const raw = JSON.parse(fs.readFileSync(path, 'utf8'));
const stages = raw.stages || [];
const consoleFull = raw.consoleFull || [];

const trunc = (s, n = 220) => {
  if (s == null) return String(s);
  const str = typeof s === 'string' ? s : JSON.stringify(s);
  return str.length > n ? str.slice(0, n) + `…(+${str.length - n})` : str;
};
const compactVal = (r) => {
  // result items vary: try common shapes
  const val = r && typeof r === 'object' && ('result' in r) ? r.result : (r && r.value !== undefined ? r.value : r);
  if (val && typeof val === 'object') return trunc(JSON.stringify(val));
  return trunc(String(val));
};

console.log('=== STAGE REPORT ===');
for (const st of stages) {
  const cons = st.consoleSinceStageStart || [];
  const errs = cons.filter(c => c.type === 'error' || /browser:(error|warning)/i.test(c.type || '')).length;
  const warns = cons.filter(c => c.type === 'warning').length;
  const keyStr = Array.isArray(st.keys) && st.keys.length ? ` keys=[${st.keys.join(',')}]` : '';
  const shotStr = st.shot ? ` shot=${st.shot}` : '';
  console.log(`\n# ${st.name}${keyStr}${shotStr} | console(err=${errs},warn=${warns},total=${cons.length})`);
  for (const c of cons) {
    if (c.type === 'error' || /browser:/i.test(c.type || '')) console.log(`   ! [${c.type}] ${trunc(c.text, 180)}`);
  }
  for (const r of (st.results || [])) {
    const label = r && r.name ? r.name : (r && r.expr ? r.expr.slice(0, 60) : '?');
    if (r && r.error) console.log(`   - ${label}: ERROR ${trunc(r.error, 200)}`);
    else console.log(`   - ${label}: ${compactVal(r)}`);
  }
}

console.log('\n=== GLOBAL CONSOLE SCAN ===');
const cats = { EXCEPTION: 0, 'UNHANDLED-REJECTION': 0, browserError: 0, browserWarning: 0, favicon404: 0 };
const errLines = [];
for (const c of consoleFull) {
  const t = `${c.type || ''}`;
  const x = `${c.text || ''}`;
  if (t === 'EXCEPTION' || /exceptionthrown/i.test(t)) { cats.EXCEPTION++; errLines.push(`[EXC] ${trunc(x, 240)}`); }
  if (/unhandledrejection/i.test(t)) { cats['UNHANDLED-REJECTION']++; errLines.push(`[REJ] ${trunc(x, 240)}`); }
  if (/^browser:error$/i.test(t)) { cats.browserError++; errLines.push(`[B-ERR] ${trunc(x, 240)}`); }
  if (/^browser:warning$/i.test(t)) cats.browserWarning++;
  if (/favicon/i.test(x) && /\b404\b|failed to load resource/i.test(x)) { cats.favicon404++; errLines.push(`[FAVICON] ${trunc(x, 200)}`); }
}
console.log(JSON.stringify(cats));
if (errLines.length === 0) console.log('zero exception/error lines in consoleFull');
else for (const l of [...new Set(errLines)].slice(0, 40)) console.log(l);

console.log('\n=== SCREENSHOT SHA256 ===');
for (const st of stages) {
  if (!st.shot) continue;
  try {
    const h = crypto.createHash('sha256').update(fs.readFileSync(st.shot)).digest('hex').slice(0, 16);
    console.log(`${h}  ${st.shot}`);
  } catch (e) {
    console.log(`MISSING  ${st.shot} (${e.message})`);
  }
}
