// Şarkı yapısı: nakarat şarkı başına elle belirlenir (spec), eşleşmeler BİREBİR (bulanık eşleşme yok).
const baseNorm = (l) => l.replace(/\[[^\]]*\]/g, '').replace(/\{[^}]*\}/g, '').replace(/\(x\d+\)\s*$/i, '').toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const CYR = { 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'х': 'x', 'у': 'y', 'і': 'i', 'А': 'A', 'Е': 'E', 'О': 'O', 'Р': 'P', 'С': 'C', 'Х': 'X' };
const norm = (l) => {
  const t = l.replace(/[аеорсхуіАЕОРСХ]/g, (c) => CYR[c]).replace(/\[[^\]]*\]/g, '').trim();
  const back = /^\(/.test(t) ? '§ ' : ''; // parantezli arka vokal satırı ana satırla birleşmesin
  return back + baseNorm(t.replace(/['’`]/g, '')).replace(/\bbi\b/g, 'bir');
};
const csig = (l) => (l.match(/\[[^\]]*\]/g) || []).join('');
// Birim anahtarı söz + akor sırası: aynı söz farklı akorla çalınıyorsa ayrı tutulur (akor kaybolmasın).
const nk = (l) => { const c = csig(l); return norm(l) + (c ? ' ¦' + c : ''); };
function units(lines) { // art arda aynı satırlar (söz ve akorlar birebir; akorsuz tekrar da sayılır) → tek birim, sayaçlı
  const u = [];
  for (const l of lines) { const p = u[u.length - 1]; if (p && (p.n === nk(l) || (!csig(l) && p.tn === norm(l)))) p.k++; else u.push({ t: l, n: nk(l), tn: norm(l), k: 1 }); }
  return u;
}
const key = (u) => u.n + '#' + u.k;
const show = (u) => u.k > 1 ? `${u.t.replace(/\s+$/, '')} (x${u.k})` : u.t;
function emitBlock(us) { // blok içinde art arda tekrar eden 2-4 satırlık grupları katla
  const out = []; let i = 0;
  while (i < us.length) {
    let done = false;
    for (let g = 4; g >= 2 && !done; g--) {
      if (i + 2 * g > us.length) continue;
      let r = 1;
      while (i + (r + 1) * g <= us.length && us.slice(i + r * g, i + (r + 1) * g).every((x, k) => key(x) === key(us[i + k]))) r++;
      if (r > 1) { us.slice(i, i + g).forEach((x) => out.push(show(x))); out.push(`{c: ↑ bu ${g} satır x${r}}`); i += r * g; done = true; }
    }
    if (!done) { out.push(show(us[i])); i++; }
  }
  return out;
}
function build(lyrics, spec) {
  const lines = expand(String(lyrics || '').replace(/\r/g, '')).filter((l) => norm(l) && !/^\s*\{/.test(l));
  const U = units(lines); const n = U.length; const K = U.map(key);
  const lab = new Array(n).fill(null); // {name, occ, start, len, kind}
  const blocks = [];
  const matchAt = (s, p, len) => { for (let k = 0; k < len; k++) if (p + k >= n || lab[p + k] || K[s + k] !== K[p + k]) return false; return true; };
  // 1) nakarat(lar)
  const specs = !spec ? [] : Array.isArray(spec[0]) ? spec : [spec];
  for (const sp of specs) {
    const name = sp[2] || 'Nakarat';
    const unitLen = (s) => { let len = 0, raw = 0; while (raw < sp[1] && s + len < n) { raw += U[s + len].k; len++; } return raw >= sp[1] ? len : -1; };
    const cnt = (s, len) => { let c = 0; for (let p = 0; p + len <= n; ) { let ok = true; for (let k = 0; k < len && ok; k++) ok = K[s + k] === K[p + k]; if (ok) { c++; p += len; } else p++; } return c; };
    let s = -1, len = 0, bc = -1;
    const pre = norm(sp[0]); U.forEach((u, i) => { if (lab[i] || !u.n.startsWith(pre)) return; const l = unitLen(i); if (l < 0) return; const c = cnt(i, l); if (c > bc) { bc = c; s = i; len = l; } });
    if (s < 0) throw new Error('nakarat bulunamadı: ' + sp[0]);
    const b = { name, start: s, len, occ: [] }; blocks.push(b);
    // birebir geçişler; sadece son satırın tekrar sayısı farklıysa da aynı nakarat sayılır
    const matchC = (p) => { for (let k = 0; k < len; k++) { if (p + k >= n || lab[p + k]) return false; if (k < len - 1 ? K[s + k] !== K[p + k] : U[s + k].n !== U[p + k].n) return false; } return true; };
    for (let p = 0; p + len <= n; ) {
      if (matchC(p)) { b.occ.push(p); const lk = U[p + len - 1].k; const note = lk !== U[s + len - 1].k ? lk : 0; for (let k = 0; k < len; k++) lab[p + k] = { b, first: p === b.occ[0], st: k === 0, lastK: note }; p += len; } else p++;
    }
    // Nakaratın diğer geçişleri: satır satır hizala (LCS). Kısa geçiş → "ilk N satır" atfı; sözü değişen geçiş → tam kutu.
    const CL = U.slice(s, s + len); const set = new Set(CL.map((u) => u.tn)); /* hizalama sözle; akor farkı ayrı kutu */ const vmap = new Map(); let vno = 0;
    for (let p = 0; p < n; p++) {
      if (lab[p] || !set.has(U[p].tn)) continue;
      const W = []; for (let q = p; q < n && !lab[q] && W.length < len + 2; q++) W.push(q);
      const A = CL.length, B = W.length; const dp = Array.from({ length: A + 1 }, () => new Array(B + 1).fill(0));
      for (let i = A - 1; i >= 0; i--) for (let j = B - 1; j >= 0; j--) dp[i][j] = CL[i].tn === U[W[j]].tn ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      const pairs = []; for (let i = 0, j = 0; i < A && j < B; ) { if (CL[i].tn === U[W[j]].tn) { pairs.push([i, j]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
      const need = len <= 2 ? len : Math.max(2, Math.ceil(len * 0.6));
      const headOk = pairs.length >= 2 && pairs[0][0] === 0 && pairs[1][0] === 1 && pairs[0][1] === 0 && pairs[1][1] === 1; // nakaratın ilk iki satırıyla başlıyor
      if ((pairs.length < need && !headOk) || pairs[0][1] !== 0) continue;
      let e = p + pairs[pairs.length - 1][1] + 1; const ciLast = pairs[pairs.length - 1][0];
      // sondaki sözü değişmiş satırlar da bu geçişe ait
      for (let x = 0; x < len - 1 - ciLast && e < n && !lab[e] && !set.has(U[e].tn); x++) e++;
      let st = p; const ciFirst = pairs[0][0];
      for (let x = 0; x < ciFirst && st > 0 && !lab[st - 1] && !set.has(U[st - 1].tn); x++) st--;
      const m = e - st; const keyW = K.slice(st, e).join('|');
      const isPrefix = st === p && m < len && K.slice(st, e).every((x, k) => x === K[s + k]);
      const isSuffix = !isPrefix && m < len && K.slice(st, e).every((x, k) => x === K[s + len - m + k]);
      let blk, first;
      if (isSuffix) { const raw = U.slice(st, e).reduce((t, u) => t + u.k, 0); blk = { name, suffixRaw: raw, start: st, len: m, occ: [st] }; first = false; }
      else if (isPrefix) { const raw = U.slice(st, e).reduce((t, u) => t + u.k, 0); blk = { name, prefixRaw: raw, start: st, len: m, occ: [st] }; first = false; }
      else if (vmap.has(keyW)) { blk = vmap.get(keyW); blk.occ.push(st); first = false; }
      else { vno++; const sameText = m === len && U.slice(st, e).every((u, k) => u.tn === CL[k].tn); const what = sameText ? 'akorlar farklı' : 'sözler farklı'; blk = { name: vno === 1 ? `${name} (${what})` : `${name} (${what} ${vno})`, variant: true, start: st, len: m, occ: [st] }; vmap.set(keyW, blk); first = true; }
      blocks.push(blk);
      for (let k = 0; k < m; k++) lab[st + k] = { b: blk, first, st: k === 0 };
      p = e - 1;
    }
    // ilk görünen geçiş "Nakarat" adını alsın (tam yazılan ilk nakarat), diğerleri "sözler farklı"
    const fam = blocks.filter((x) => x === b || (x.variant && x.name.startsWith(name + ' (')));
    const firstV = fam.filter((x) => x.variant).sort((x, y) => x.occ[0] - y.occ[0])[0];
    if (firstV && b.occ.length && firstV.occ[0] < b.occ[0]) { const t = firstV.name; firstV.name = b.name; b.name = t; }
  }
  // 2) diğer birebir tekrar eden bloklar (≥2 birim): A, B, C...
  let letter = 0;
  for (;;) {
    let best = null;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (lab[i] || lab[j] || K[i] !== K[j]) continue;
      if (i > 0 && !lab[i - 1] && !lab[j - 1] && K[i - 1] === K[j - 1]) continue; // sola doğru da uzayabiliyorsa bu başlangıç değil
      let k = 0; while (j + k < n && i + k < j && !lab[i + k] && !lab[j + k] && K[i + k] === K[j + k]) k++;
      if (k < 2) continue;
      // blok kendi içinde tekrar ediyorsa (ör. 4 satır x2) kısa döneme indir
      for (let per = 2; per < k; per++) { if (k % per) continue; let ok = true; for (let x = per; x < k && ok; x++) ok = K[i + x] === K[i + x % per]; if (ok) { k = per; break; } }
      const occ = []; for (let p = i; p + k <= n; ) { if (matchAt(i, p, k)) { occ.push(p); p += k; } else p++; }
      const sc = k * 1000 + occ.length;
      if (occ.length > 1 && (!best || sc > best.sc)) best = { start: i, len: k, occ, sc };
    }
    if (!best) break;
    const b = { name: String.fromCharCode(65 + letter++) + ' bölümü', start: best.start, len: best.len, occ: best.occ }; blocks.push(b);
    best.occ.forEach((p) => { for (let k = 0; k < b.len; k++) lab[p + k] = { b, first: p === best.occ[0], st: k === 0 }; });
  }
  // harfleri ilk görünüş sırasına göre ver
  const others = blocks.filter((b) => / bölümü$/.test(b.name)).sort((a, b) => a.occ[0] - b.occ[0]);
  others.forEach((b, i) => { b.name = String.fromCharCode(65 + i) + ' bölümü'; });
  // 3) yaz
  const out = []; let i = 0;
  const gap = () => { if (out.length && out[out.length - 1] !== '') out.push(''); };
  while (i < n) {
    const t = lab[i];
    if (t && t.st) {
      const b = t.b;
      // hemen ardından aynı blok tekrar ediyor mu?
      let r = 1; if (!t.lastK && !b.prefixRaw && !b.suffixRaw) while (b.occ.includes(i + r * b.len) && !lab[i + r * b.len].lastK) r++;
      const nm = r > 1 ? `${b.name} (x${r})` : b.name;
      gap();
      if (t.first) {
        if (/^Nakarat/.test(b.name)) { out.push(`{soc: ${nm}}`); out.push(...emitBlock(U.slice(i, i + b.len))); out.push('{eoc}'); }
        else { out.push(`[${nm}]`); out.push(...emitBlock(U.slice(i, i + b.len))); }
      } else out.push(b.suffixRaw ? `{c: ${b.name} (son ${b.suffixRaw} satır)}` : b.prefixRaw ? `{c: ${b.name} (ilk ${b.prefixRaw} satır)}` : t.lastK ? `{c: ${b.name} (son satır x${t.lastK})}` : `{c: ${nm}}`);
      out.push(''); i += r * b.len; continue;
    }
    let j = i + 1; while (j < n && !(lab[j] && lab[j].st)) j++;
    gap(); out.push(...emitBlock(U.slice(i, j))); out.push(''); i = j;
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
// açma (kontrol için): çıktıyı tekrar tam söze çevir
function expand(txt) {
  const L = txt.split('\n'); const defs = {}; const res = []; let cur = null, curName = null;
  const pushU = (arr, l) => { const m = /^(.*?)\s*((?:\[[^\]]*\])*)\s*\(x(\d+)\)\s*$/i.exec(l); if (m && m[1].trim()) for (let k = 0; k < +m[3]; k++) arr.push(k ? m[1].replace(/\[[^\]]*\]/g, '') : m[1] + (m[2] ? ' ' + m[2] : '')); else arr.push(l); };
  let block = null;
  for (let idx = 0; idx < L.length; idx++) {
    const l = L[idx]; let m;
    const startBlock = (name, times) => { block = { name, times, lines: [] }; };
    const endBlock = () => { if (!block) return; defs[block.name] = block.lines.slice(); for (let r = 0; r < block.times; r++) res.push(...block.lines); block = null; };
    if ((m = /^\{soc: (.*?)(?: \(x(\d+)\))?\}$/.exec(l))) { endBlock(); startBlock(m[1], +m[2] || 1); continue; }
    if (l === '{eoc}') { endBlock(); continue; }
    if ((m = /^\[(.+ bölümü)(?: \(x(\d+)\))?\]$/.exec(l))) { endBlock(); startBlock(m[1], +m[2] || 1); continue; }
    if (l === '') { if (block && !/^Nakarat/.test(block.name)) endBlock(); continue; }
    if ((m = /^\{c: ↑ bu (\d+) satır x(\d+)\}$/.exec(l))) { const arr = block ? block.lines : res; const g = arr.slice(-(+m[1])); for (let r = 1; r < +m[2]; r++) arr.push(...g); continue; }
    if ((m = /^\{c: (.*?) \(son (\d+) satır\)\}$/.exec(l))) { endBlock(); if (defs[m[1]]) res.push(...defs[m[1]].slice(-(+m[2]))); continue; }
    if ((m = /^\{c: (.*?) \(ilk (\d+) satır\)\}$/.exec(l))) { endBlock(); if (defs[m[1]]) res.push(...defs[m[1]].slice(0, +m[2])); continue; }
    if ((m = /^\{c: (.*?) \(son satır x(\d+)\)\}$/.exec(l))) { endBlock(); if (!defs[m[1]]) continue; const d = defs[m[1]].slice(); const last = d[d.length - 1]; let j = d.length - 1; while (j > 0 && d[j - 1] === last) j--; res.push(...d.slice(0, j)); for (let r = 0; r < +m[2]; r++) res.push(last); continue; }
    if ((m = /^\{c: (.*?)(?: \(x(\d+)\))?\}$/.exec(l))) { endBlock(); if (defs[m[1]]) for (let r = 0; r < (+m[2] || 1); r++) res.push(...defs[m[1]]); continue; }
    pushU(block ? block.lines : res, l);
  }
  if (block) { defs[block.name] = block.lines; for (let r = 0; r < block.times; r++) res.push(...block.lines); }
  return res;
}
const SozYapi = { build, expand, norm };
if (typeof module !== 'undefined' && module.exports) module.exports = SozYapi; else window.SozYapi = SozYapi;
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  const db = require('../snap/db_now.json'); const spec = require('./spec.json'); const fs = require('fs'); const out = {}; let bad = 0;
  for (const k of Object.keys(db).sort()) {
    const ly = db[k].data.lyrics || ''; const o = build(ly, spec[k]); out[k] = o;
    const orig = require('./old_struct.js').unroll(ly).filter((l) => norm(l) && !/^\s*\{/.test(l)).map(norm);
    const back = expand(o).map(norm).filter(Boolean);
    const ok = orig.length === back.length && orig.every((x, i) => x === back[i]);
    if (!ok) bad++;
    const ol = o.split('\n');
    console.log(k, db[k].data.title.slice(0, 16).padEnd(16), ok ? 'BİREBİR' : 'FARK', 'in', orig.length, 'out', ol.filter((l) => l && !/^[{[]/.test(l) || /^\[[^\]]*\]\S/.test(l)).length, '|', ol.filter((l) => /^\{(soc|c):|^\[.* bölümü/.test(l)).map((l) => l.replace(/^\{soc: |^\{c: |\}$/g, '')).join(' ; '));
  }
  fs.writeFileSync('out.json', JSON.stringify(out, null, 1)); console.log('fark', bad);
}
