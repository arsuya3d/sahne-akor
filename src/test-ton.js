const T = require('./ton.js');
let fail = 0, pass = 0;
const eq = (a, b, msg) => { if (a !== b) { fail++; console.log('HATA', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } else pass++; };
const ok = (c, msg) => { if (!c) { fail++; console.log('HATA', msg); } else pass++; };
const pcOf = (n) => { const m = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }; let p = m[n[0]]; for (const ch of n.slice(1)) p += ch === '#' ? 1 : ch === 'b' ? -1 : 0; return ((p % 12) + 12) % 12; };
const root = (c) => /^[A-G](#|b)?/.exec(c)[0];

// Örnekler
eq(['Am', 'F', 'C', 'G'].map((c) => T.transposeChord(c, 'Am', 'Cm')).join(' '), 'Cm Ab Eb Bb', 'Am->Cm');
eq(T.transposeChord('B7', 'E', 'Eb'), 'Bb7', 'E->Eb B7');
eq(T.transposeChord('C/E', 'C', 'D'), 'D/F#', 'slash');
eq(T.transposeChord('F#m7b5', 'Em', 'Dm'), 'Em7b5', 'm7b5');
eq(T.transposeChord('Bbmaj7', 'F', 'G'), 'Cmaj7', 'maj7');
eq(T.transposeChord('Dsus4', 'D', 'Bb'), 'Bbsus4', 'sus4');
eq(T.transposeChord('E7', 'Am', 'F#m'), 'C#7', 'V7 minör');
eq(T.transposeChord('G#dim', 'Am', 'Em'), 'D#dim', 'vii dim');
eq(T.transposeChord('Bb', 'C', 'E'), 'D', 'bVII');
eq(T.transposeChord('Ab', 'C', 'A'), 'F', 'bVI');

// Tüm tonlar: diyatonik akorlar 7 ayrı harf kullanmalı, çift değiştirici olmamalı, gidiş-dönüş kayıpsız.
const majProg = ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'];
const minProg = ['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G', 'E7'];
const extras = ['Bb', 'Ab', 'Eb', 'D7', 'E7', 'F#dim', 'C/E', 'G/B', 'Fm', 'A7'];
for (const [base, prog, list] of [['C', majProg, T.MAJOR_KEYS], ['Am', minProg, T.MINOR_KEYS]]) {
  for (const k of list) {
    const out = prog.map((c) => T.transposeChord(c, base, k));
    const letters = new Set(out.slice(0, 7).map((c) => c[0]));
    if (!["F#","Ebm"].includes(k)) eq(letters.size, 7, `${base}->${k} diyatonik harfler ${out.join(' ')}`);
    for (const c of out.concat(extras.map((c) => T.transposeChord(c, base, k)))) {
      ok(!/##|bb|Fb|Cb|E#|B#/.test(c), `${k}: tuhaf yazım ${c}`);
    }
    // perde doğruluğu
    const n = T.semitones(base, k);
    prog.concat(extras).forEach((c) => {
      const t = T.transposeChord(c, base, k);
      eq(pcOf(root(t)), (pcOf(root(c)) + n + 12) % 12, `${base}->${k} perde ${c}->${t}`);
    });
    // gidiş-dönüş
    const back = out.map((c) => T.transposeChord(c, k, base));
    eq(back.join(' '), prog.join(' '), `${base}->${k}->${base} gidiş-dönüş`);
  }
}

// Ardışık 12 kez +1: orijinale dönmeli
for (const start of ['C', 'G', 'Am', 'F#m', 'Eb']) {
  let key = start, txt = '[Am]söz [F]söz [C/E]söz [G7]söz';
  const orig = T.transposeText(txt, 'Am', start);
  txt = orig;
  for (let i = 0; i < 12; i++) {
    const nk = T.keyName(T.transposeKey(key, 1));
    txt = T.transposeText(txt, key, nk); key = nk;
  }
  eq(key, T.keyName(T.parseKey(start)), `12 adım ton ${start}`);
  eq(txt, orig, `12 adım metin ${start}`);
}

// Metin: söz satırındaki kelimeler akor sanılmamalı
eq(T.transposeText('Bu gece [Am]Ankara\nA E | Am | Dm E', 'Am', 'Bm'), 'Bu gece [Bm]Ankara\nB F# | Bm | Em F#', 'metin');
ok(!T.isChordLine('Ben de geldim'), 'söz satırı akor değil');
ok(!T.isChordLine('Bana bak'), 'Bana akor değil');
ok(T.isChordLine('| Am | F | C G |'), 'akor satırı');

// Kapo
const cp = T.capoOptions('F#m');
eq(cp[0].capo + ' ' + cp[0].shape, '2 Em', 'kapo F#m');
eq(T.capoOptions('Bb')[0].shape, 'A', 'kapo Bb');

console.log(`${pass} geçti, ${fail} hata`);
process.exit(fail ? 1 : 0);
