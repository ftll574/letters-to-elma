// t5 delta static check: verify built bundle contains new hint literal, old one gone, byte size ledger.
import fs from 'node:fs';
const p = 'dist/assets/index-zUQ6zj7U.js';
const buf = fs.readFileSync(p);
const s = buf.toString('utf8');
const NEW = '\u6309 Enter \u5C55\u4FE1'; // 按 Enter 展信
const OLD = '\u9EDE\u64CA\u95B1\u8B80'; // 點擊閱讀
console.log(JSON.stringify({
  file: p,
  bytes: buf.length,
  expectBytes: 730119,
  sizeOk: buf.length === 730119,
  hasNewLiteral: s.includes(NEW),
  newLiteralCount: s.split(NEW).length - 1,
  oldLiteralGone: !s.includes(OLD),
}));
