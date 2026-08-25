#!/usr/bin/env node
/**
 * cdp-run.mjs v3 — zero-dependency CDP driver (Node >= 22, native WebSocket).
 * Stage-based: navigate / settle / pre+exprs evaluate / real key & mouse
 * input dispatch / screenshot. Captures Runtime.consoleAPICalled across the
 * whole run.
 *
 * v3 additions (bug-hunt lane): stage-level `keys` — a list of CDP
 * Input.dispatchKeyEvent descriptors executed with inter-key delays, so the
 * driver can HOLD movement keys (rawKeyDown → delay → keyUp) and press UI
 * keys exactly like a player. Also `click` {x,y} for pointerdown/up, and
 * per-stage `keyDelayMs`.
 *
 * v3.1 (fix-round lane, gatekeeper — captain-approved): stage-level
 * `click:{x,y}` is now ACTUALLY implemented (v3 header claimed it; the loop
 * never did). Dispatches trusted events via CDP Input domain:
 * Input.dispatchMouseEvent mousePressed→mouseReleased, button:left,
 * clickCount:1. Trusted CDP input beats synthetic PointerEvent dispatch.
 * Backward compatible: stages without `click` are unaffected. Stage
 * execution order: navigate/settle → keys → click → pre → exprs → shot;
 * the click is recorded into the stage's `keys` log as `click x,y`.
 *
 * Usage: node tools/cdp-run.mjs [port] <plan.json>
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [, , portArg, planPath] = process.argv;
const port = /^\d+$/.test(portArg ?? '') ? portArg : '9222';
if (!planPath) { console.error('usage: node tools/cdp-run.mjs [port] <plan.json>'); process.exit(2); }
const plan = JSON.parse(readFileSync(planPath, 'utf8'));

const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = targets.find((t) => t.type === 'page');
if (!page) throw new Error('no page target on port ' + port);

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws open failed')); });

let seq = 0;
const pending = new Map();
const consoleLog = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
  } else if (msg.method === 'Runtime.consoleAPICalled') {
    const { type, args } = msg.params;
    consoleLog.push({ type, text: args.map((a) => a.value ?? a.description ?? '').join(' ') });
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    const e = d.exception ?? {};
    consoleLog.push({ type: 'EXCEPTION', text: `${e.description ?? d.text} @ ${d.url ?? ''}:${d.lineNumber}:${d.columnNumber}` });
  } else if (msg.method === 'Runtime.promiseRejected') {
    const d = msg.params.exceptionDetails ?? {};
    const e = d.exception ?? {};
    consoleLog.push({ type: 'UNHANDLED-REJECTION', text: String(e.description ?? d.text ?? e) });
  } else if (msg.method === 'Log.entryAdded') {
    const en = msg.params.entry;
    consoleLog.push({ type: `browser:${en.level}`, text: `${en.text} (${en.url ?? ''})` });
  }
};
const send = (method, params = {}) =>
  new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await send('Page.enable');
await send('Runtime.enable');
try { await send('Log.enable'); } catch {}

async function dispatchKey(k) {
  // k: { code, key, windowsVirtualKeyCode?, nativeVirtualKeyCode?, text?,
  //      down:boolean, up:boolean, delayMs? } or shorthand string 'KeyW+500'
  let code, holdMs = 0, press = true;
  if (typeof k === 'string') {
    const m = /^([A-Za-z0-9]+)(?:\+(\d+))?$/.exec(k);
    if (!m) throw new Error('bad key spec: ' + k);
    code = m[1]; if (m[2]) holdMs = parseInt(m[2], 10);
  } else { code = k.code; holdMs = k.holdMs ?? 0; press = k.press !== false; }
  const map = KEY_ALIASES[code] ?? {};
  const base = {
    key: map.key ?? code,
    code,
    windowsVirtualKeyCode: map.vk ?? 0,
    nativeVirtualKeyCode: map.vk ?? 0,
  };
  if (press && holdMs > 0) {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
    if (map.text) await send('Input.dispatchKeyEvent', { type: 'char', text: map.text, ...base });
    await sleep(holdMs);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    return `hold ${code} ${holdMs}ms`;
  }
  if (press) {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
    if (map.text) await send('Input.dispatchKeyEvent', { type: 'char', text: map.text, ...base });
    await sleep(30);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    return `tap ${code}`;
  }
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  return `up ${code}`;
}

const KEY_ALIASES = {
  Enter: { key: 'Enter', vk: 13, text: '\r' },
  Space: { key: ' ', code: 'Space', vk: 32, text: ' ' },
  Escape: { key: 'Escape', vk: 27 },
  KeyW: { key: 'w', vk: 87 },
  KeyA: { key: 'a', vk: 65 },
  KeyS: { key: 's', vk: 83 },
  KeyD: { key: 'd', vk: 68 },
  KeyP: { key: 'p', vk: 80 },
  ArrowUp: { key: 'ArrowUp', vk: 38 },
  ArrowDown: { key: 'ArrowDown', vk: 40 },
  ArrowLeft: { key: 'ArrowLeft', vk: 37 },
  ArrowRight: { key: 'ArrowRight', vk: 39 },
};

async function evaluate(item) {
  try {
    const r = await send('Runtime.evaluate', {
      expression: item.expr, returnByValue: true, awaitPromise: true, userGesture: true,
    });
    if (r.exceptionDetails) {
      return { name: item.name, error: r.exceptionDetails.exception?.description ?? JSON.stringify(r.exceptionDetails) };
    }
    return { name: item.name, value: r.result?.value !== undefined ? r.result.value : (r.result?.description ?? null) };
  } catch (e) {
    return { name: item.name, error: String(e) };
  }
}

const stageReports = [];
for (const st of plan.stages ?? []) {
  if (st.navigate) { await send('Page.navigate', { url: st.navigate }); await sleep(st.settleMs ?? 6000); }
  else if (st.settleMs) await sleep(st.settleMs);
  const mark = consoleLog.length;
  const keyLog = [];
  for (const k of st.keys ?? []) keyLog.push(await dispatchKey(k));
  // v3.1 (captain-approved): stage-level `click:{x,y}` — trusted mouse
  // pressed/released pair via Input domain (button:left, clickCount:1).
  if (st.click && Number.isFinite(st.click.x) && Number.isFinite(st.click.y)) {
    const base = { x: st.click.x, y: st.click.y, button: 'left', clickCount: 1 };
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...base });
    await sleep(30);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...base });
    keyLog.push(`click ${st.click.x},${st.click.y}`);
  }
  for (const item of st.pre ?? []) await evaluate(item);
  const results = [];
  for (const item of st.exprs ?? []) results.push(await evaluate(item));
  let shotSaved = null;
  if (st.shot) {
    await sleep(300);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    mkdirSync(dirname(st.shot), { recursive: true });
    writeFileSync(st.shot, Buffer.from(shot.data, 'base64'));
    shotSaved = st.shot;
  }
  stageReports.push({
    name: st.name ?? '(unnamed)',
    keys: keyLog.length ? keyLog : undefined,
    consoleSinceStageStart: consoleLog.slice(mark),
    results,
    shot: shotSaved,
  });
}

console.log(JSON.stringify({ stages: stageReports, consoleFull: consoleLog }, null, 2));
ws.close();
process.exit(0);
