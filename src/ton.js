// Ton motoru: akor ayrıştırma, tona duyarlı transpoz, kapo önerisi.
// Tarayıcıda window.Ton, Node'da module.exports.
(function (root) {
  const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const NAT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const ACC = { '': 0, '#': 1, 'b': -1, '##': 2, 'bb': -2 };

  // Her perde sınıfı için tercih edilen ton yazımı (gitarcı dostu).
  const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];

  // Tonikten yarım ses aralığı -> dizi derecesi (harf adımı).
  // 6 (triton) ayrı ele alınır.
  const DEGREE = { 0: 0, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 7: 4, 8: 5, 9: 5, 10: 6, 11: 6 };

  const mod = (n, m) => ((n % m) + m) % m;

  function parseNote(s) {
    const m = /^([A-G])(##|bb|#|b)?$/.exec(s);
    if (!m) return null;
    return { letter: m[1], acc: m[2] || '', pc: mod(NAT[m[1]] + ACC[m[2] || ''], 12) };
  }

  // Akor: kök + nitelik + (/bas). Kök ayrıştırılamazsa null.
  const CHORD_RE = /^([A-G](?:#|b)?)([^/\s]*)(?:\/([A-G](?:#|b)?))?$/;
  const QUALITY_OK = /^(?:m(?!aj)|maj|min|dim|aug|sus|add|M|\+|-|°|ø|Δ|[0-9]|\(|\)|b|#|,|no|alt|omit)*$/;

  function parseChord(s) {
    const m = CHORD_RE.exec(s);
    if (!m) return null;
    if (!QUALITY_OK.test(m[2])) return null;
    return { root: parseNote(m[1]), quality: m[2], bass: m[3] ? parseNote(m[3]) : null };
  }
  const isChord = (s) => parseChord(s) !== null;

  function parseKey(k) {
    const m = /^([A-G](?:#|b)?)(m?)$/.exec((k || '').trim());
    if (!m) return null;
    const n = parseNote(m[1]);
    return { tonic: n, minor: m[2] === 'm', name: m[1] + m[2] };
  }

  function keyName(k) { return k.tonic.letter + k.tonic.acc + (k.minor ? 'm' : ''); }

  // Bir tonu n yarım ses kaydır, standart yazımı seç.
  function transposeKey(key, n) {
    const k = typeof key === 'string' ? parseKey(key) : key;
    const pc = mod(k.tonic.pc + n, 12);
    return parseKey((k.minor ? MINOR_KEYS : MAJOR_KEYS)[pc]);
  }

  function keyUsesFlats(k) {
    const name = k.tonic.letter + k.tonic.acc;
    if (k.tonic.acc === 'b') return true;
    if (k.tonic.acc === '#') return false;
    // Doğal tonlar: majörde F, minörde D/G/C/F bemollü.
    return k.minor ? ['D', 'G', 'C', 'F'].includes(name) : name === 'F';
  }

  function simpleName(pc, flats) {
    const sharp = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const flat = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
    return (flats ? flat : sharp)[pc];
  }

  // Perde sınıfını hedef tona göre adlandır (derece mantığıyla).
  function spell(pc, key) {
    const interval = mod(pc - key.tonic.pc, 12);
    const flats = keyUsesFlats(key);
    let step;
    if (interval === 6) step = flats ? 4 : 3; // b5 ya da #4
    else step = DEGREE[interval];
    const li = mod(LETTERS.indexOf(key.tonic.letter) + step, 7);
    const letter = LETTERS[li];
    let diff = pc - NAT[letter];
    diff = mod(diff + 6, 12) - 6; // -6..5
    if (diff === 0) return letter;
    if (diff === 1) return letter + '#';
    if (diff === -1) return letter + 'b';
    // Çift değiştirici yerine sade enharmonik.
    return simpleName(pc, flats);
  }

  // Fb, Cb, E#, B# gibi tuhaf yazımları sadeleştir (Gb/Cb tonları hariç zaten listede yok).
  function tidy(name, flats) {
    const odd = { 'Fb': 'E', 'Cb': 'B', 'E#': 'F', 'B#': 'C' };
    return odd[name] || name;
  }

  function transposeChord(chord, fromKey, toKey) {
    const c = typeof chord === 'string' ? parseChord(chord) : chord;
    if (!c) return chord;
    const fk = typeof fromKey === 'string' ? parseKey(fromKey) : fromKey;
    const tk = typeof toKey === 'string' ? parseKey(toKey) : toKey;
    const n = mod(tk.tonic.pc - fk.tonic.pc, 12);
    const flats = keyUsesFlats(tk);
    const r = tidy(spell(mod(c.root.pc + n, 12), tk), flats);
    const b = c.bass ? '/' + tidy(spell(mod(c.bass.pc + n, 12), tk), flats) : '';
    return r + c.quality + b;
  }

  // ChordPro metnini transpoze et: [Akor] etiketleri ve sadece-akor satırları.
  function transposeText(text, fromKey, toKey) {
    if (!text) return text;
    const tx = (s) => transposeChord(s, fromKey, toKey);
    return text.split('\n').map((line) => {
      if (/^\s*\{/.test(line)) {
        return line.replace(/^(\s*\{\s*key\s*:\s*)([^}]+)(\})/i, (m, a, k, z) => {
          const nk = transposeKey(fromKey, mod(parseKey(toKey).tonic.pc - parseKey(fromKey).tonic.pc, 12));
          return a + keyName(nk) + z;
        });
      }
      if (isChordLine(line)) return line.replace(/[^\s|]+/g, (t) => (isChord(t) ? tx(t) : t));
      return line.replace(/\[([^\]]+)\]/g, (m, c) => '[' + tx(c) + ']');
    }).join('\n');
  }

  // Sadece akor, | ve tekrar işaretlerinden oluşan satır mı?
  function isChordLine(line) {
    const toks = line.trim().split(/\s+/).filter((t) => t && !/^\|+:?$|^:?\|+$|^x\d+$|^\(x\d+\)$|^-$|^\/$|^%$/.test(t));
    if (!toks.length) return /\|/.test(line);
    return toks.every(isChord);
  }

  // Kapo önerisi: hedef tonu kolay gitar şekilleriyle çalmak için.
  const EASY = { major: ['G', 'C', 'D', 'A', 'E'], minor: ['Em', 'Am', 'Dm'] };
  function capoOptions(key, max = 7) {
    const k = typeof key === 'string' ? parseKey(key) : key;
    const out = [];
    for (let capo = 0; capo <= max; capo++) {
      const shape = transposeKey(k, -capo);
      const nm = keyName(shape);
      const list = k.minor ? EASY.minor : EASY.major;
      if (list.includes(nm)) out.push({ capo, shape: nm, rank: list.indexOf(nm) });
    }
    return out.sort((a, b) => a.capo - b.capo);
  }

  function semitones(fromKey, toKey) {
    const d = mod(parseKey(toKey).tonic.pc - parseKey(fromKey).tonic.pc, 12);
    return d > 6 ? d - 12 : d;
  }

  const api = { parseChord, isChord, parseKey, keyName, transposeKey, transposeChord, transposeText, isChordLine, capoOptions, semitones, MAJOR_KEYS, MINOR_KEYS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ton = api;
})(typeof window !== 'undefined' ? window : globalThis);
