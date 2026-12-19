/**
 * Phonetic English/Tanglish-to-Tamil Transliteration + Shop Glossary.
 * Converts typed Latin words into Tamil Unicode without needing to tap individual Tamil letters.
 */

const SHOP_AND_COMMON_WORD_MAP: Record<string, string[]> = {
  // Electrical & Plumbing core shop terms
  copper: ['காப்பர்'],
  wire: ['வயர்'],
  wires: ['வயர்கள்'],
  cable: ['கேபிள்'],
  cables: ['கேபிள்கள்'],
  pipe: ['பைப்'],
  pipes: ['பைப்'],
  pvc: ['பிவிசி'],
  cpvc: ['சிபிவிசி'],
  upvc: ['யுபிவிசி'],
  gi: ['ஜிஐ'],
  hdpe: ['எச்டிபிஇ'],
  swr: ['எஸ்.டபிள்யூ.ஆர்'],
  switch: ['சுவிட்ச்'],
  switches: ['சுவிட்ச்'],
  socket: ['சாக்கெட்'],
  plug: ['பிளக்'],
  bulb: ['பல்ப்'],
  led: ['எல்.இ.டி'],
  tube: ['டியூப்'],
  light: ['லைட்'],
  lights: ['லைட்கள்', 'விளக்குகள்'],
  fan: ['ஃபேன்'],
  ceiling: ['சீலிங்'],
  exhaust: ['எக்ஸாஸ்ட்'],
  table: ['டேபிள்'],
  wall: ['வால்'],
  pedestal: ['பெடஸ்டல்'],
  motor: ['மோட்டார்'],
  pump: ['பம்ப்'],
  submersible: ['சப்மர்சிபிள்'],
  starter: ['ஸ்டார்ட்டர்'],
  mcb: ['எம்சிபி'],
  rccb: ['ஆர்சிசிபி'],
  elcb: ['இஎல்சிபி'],
  db: ['டிபி'],
  box: ['பாக்ஸ்'],
  board: ['போர்டு'],
  panel: ['பேனல்'],
  holder: ['ஹோல்டர்'],
  batten: ['பேட்டன்'],
  angle: ['ஆங்கிள்'],
  pendant: ['பென்டன்ட்'],
  regulator: ['ரெகுலேட்டர்'],
  dimmer: ['டிம்மர்'],
  bell: ['பெல்'],
  buzzer: ['பஸ்ஸர்'],
  tape: ['டேப்'],
  tap: ['டேப்'],
  taps: ['டேப்'],
  cock: ['காக்'],
  bib: ['பிப்'],
  stop: ['ஸ்டாப்'],
  pillar: ['பில்லர்'],
  mix: ['மிக்ஸ்'],
  mixer: ['மிக்ஸர்'],
  shower: ['ஷவர்'],
  valve: ['வால்வு'],
  valves: ['வால்வு'],
  gate: ['கேட்'],
  ball: ['பால்'],
  check: ['செக்'],
  nonreturn: ['நான்-ரிட்டர்ன்'],
  elbow: ['எல்போ'],
  tee: ['டீ'],
  bend: ['பெண்ட்'],
  coupler: ['கப்ளர்'],
  coupling: ['கப்ளிங்'],
  socketpipe: ['சாக்கெட்'],
  reducer: ['ரெடியூசர்'],
  bush: ['புஷ்'],
  nipple: ['நிப்பிள்'],
  union: ['யூனியன்'],
  flange: ['ஃபிளேன்ஜ்'],
  clamp: ['கிளாம்ப்'],
  clip: ['கிளிப்'],
  saddle: ['சேடில்'],
  tank: ['டேங்க்'],
  water: ['வாட்டர்'],
  sink: ['சிங்க்'],
  basin: ['பேசின்'],
  closet: ['கிளாசெட்'],
  flush: ['ஃபிளஷ்'],
  hose: ['ஹோஸ்'],
  flexible: ['ஃபிளெக்ஸிபிள்'],
  geyser: ['கீசர்'],
  heater: ['ஹீட்டர்'],
  inverter: ['இன்வெர்ட்டர்'],
  battery: ['பேட்டரி'],
  ups: ['யுபிஎஸ்'],
  fuse: ['பியூஸ்'],
  kitkat: ['கிட்கேட்'],
  relay: ['ரிலே'],
  capacitor: ['கெப்பாசிட்டர்'],
  condenser: ['கண்டென்சர்'],
  coil: ['காயில்'],
  choke: ['சோக்'],
  driver: ['டிரைவர்'],
  adapter: ['அடாப்டர்'],
  tester: ['டெஸ்டர்'],
  cutter: ['கட்டர்'],
  plier: ['பிளையர்'],
  pliers: ['பிளையர்'],
  screwdriver: ['ஸ்க்ரூடிரைவர்'],
  screw: ['ஸ்க்ரூ'],
  nail: ['நெயில்', 'ஆணி'],
  glue: ['குளூ', 'பசை'],
  solvent: ['சால்வென்ட்'],
  cement: ['சிமெண்ட்'],
  teflon: ['டெஃப்லான்'],
  earthing: ['எர்திங்'],
  earth: ['எர்த்'],
  rod: ['ராடு'],
  strip: ['ஸ்ட்ரிப்'],
  heavy: ['ஹெவி'],
  normal: ['நார்மல்'],
  medium: ['மீடியம்'],
  mini: ['மினி'],
  modular: ['மாடுலர்'],
  metal: ['மெட்டல்'],
  plastic: ['பிளாஸ்டிக்'],
  nylon: ['நைலான்'],
  brass: ['பித்தளை'],
  steel: ['ஸ்டீல்'],
  iron: ['இரும்பு'],
  ss: ['எஸ்.எஸ்'],
  cp: ['சி.பி'],
  chrome: ['குரோம்'],
  ceramic: ['செராமிக்'],
  concealed: ['கன்சீல்டு'],
  open: ['ஓபன்'],
  surface: ['சர்ஃபேஸ்'],
  flushmounted: ['ஃபிளஷ்'],
  single: ['சிங்கிள்'],
  double: ['டபுள்'],
  triple: ['டிரிபிள்'],
  four: ['ஃபோர்'],
  way: ['வே'],
  two: ['டூ'],
  three: ['த்ரீ'],
  pin: ['பின்'],
  core: ['கோர்'],
  amp: ['ஆம்பியர்'],
  watt: ['வாட்'],
  volt: ['வோல்ட்'],
  inch: ['இன்ச்'],
  inches: ['இன்ச்'],
  mm: ['மி.மீ'],
  cm: ['செ.மீ'],
  meter: ['மீட்டர்'],
  feet: ['அடி'],
  ft: ['அடி'],
  roll: ['ரோல்', 'சுருள்'],
  piece: ['பீஸ்', 'துண்டு'],
  pieces: ['பீஸ்கள்'],
  boxs: ['பாக்ஸ்'],
  packet: ['பாக்கெட்'],
  bundle: ['பண்டில்'],
  set: ['செட்'],
  pair: ['ஜோடி'],
  kg: ['கிலோ'],
  liter: ['லிட்டர்'],
  litre: ['லிட்டர்'],
  length: ['லெந்த்', 'நீளம்'],
  coilunit: ['காயில்'],
  electrical: ['மின்சார'],
  plumbing: ['குழாய்', 'பிளம்பிங்'],
  sanitary: ['சானிட்டரி'],
  hardware: ['ஹார்டுவேர்'],
  accessories: ['உதிரி பாகங்கள்'],
  fittings: ['ஃபிட்டிங்ஸ்'],
  tools: ['கருவிகள்'],
  shop: ['கடை'],

  // Colours & modifiers
  white: ['வெள்ளை'],
  black: ['கருப்பு'],
  red: ['சிவப்பு'],
  blue: ['நீலம்'],
  green: ['பச்சை'],
  yellow: ['மஞ்சள்'],
  grey: ['சாம்பல்'],
  gray: ['சாம்பல்'],

  // Tanglish natural words & variants
  vanakkam: ['வணக்கம்'],
  namaskaram: ['நமஸ்காரம்'],
  kaapar: ['காப்பர்'],
  vayar: ['வயர்'],
  vair: ['வயர்'],
  kambi: ['கம்பி'],
  kuzhai: ['குழாய்'],
  kulai: ['குழாய்'],
  paip: ['பைப்'],
  thanni: ['தண்ணி', 'தண்ணீர்'],
  thanneer: ['தண்ணீர்'],
  minsaaram: ['மின்சாரம்'],
  minsaram: ['மின்சாரம்'],
  suvich: ['சுவிட்ச்'],
  balp: ['பல்ப்'],
  vilakku: ['விளக்கு'],
  visiri: ['விசிறி'],
  surul: ['சுருள்'],
  thundu: ['துண்டு'],
  petti: ['பெட்டி'],
  vellai: ['வெள்ளை'],
  karuppu: ['கருப்பு'],
  sivappu: ['சிவப்பு'],
  pachai: ['பச்சை'],
  neelam: ['நீலம்'],
  manjal: ['மஞ்சள்'],
  periya: ['பெரிய'],
  chinna: ['சின்ன'],
  puthiya: ['புதிய'],
  puthu: ['புது'],
  nalla: ['நல்ல'],
  tharam: ['தரம்'],
  vilai: ['விலை'],
  porul: ['பொருள்'],
  porutkal: ['பொருட்கள்'],
  iruppu: ['இருப்பு'],
  alavu: ['அளவு'],
  alagu: ['அலகு'],
  vagai: ['வகை'],
  palam: ['பழம்', 'பலம்'],
  pazham: ['பழம்'],
  kal: ['கல்', 'கள்'],
  thangam: ['தங்கம்'],
};

const VOWELS: Array<[string, string, string]> = [
  ['aa', 'ஆ', 'ா'],
  ['ai', 'ஐ', 'ை'],
  ['au', 'ஔ', 'ௌ'],
  ['ou', 'ஔ', 'ௌ'],
  ['ow', 'ஔ', 'ௌ'],
  ['ee', 'ஈ', 'ீ'],
  ['ii', 'ஈ', 'ீ'],
  ['oo', 'ஊ', 'ூ'],
  ['uu', 'ஊ', 'ூ'],
  ['ae', 'ஏ', 'ே'],
  ['ea', 'ஏ', 'ே'],
  ['A', 'ஆ', 'ா'],
  ['I', 'ஈ', 'ீ'],
  ['U', 'ஊ', 'ூ'],
  ['E', 'ஏ', 'ே'],
  ['O', 'ஓ', 'ோ'],
  ['a', 'அ', ''],
  ['i', 'இ', 'ி'],
  ['u', 'உ', 'ு'],
  ['e', 'எ', 'ெ'],
  ['o', 'ஒ', 'ொ'],
];

const CONSONANTS: Array<[string, string]> = [
  ['ksh', 'க்ஷ'],
  ['ndh', 'ந்த'],
  ['nth', 'ந்த'],
  ['ngk', 'ங்க'],
  ['nch', 'ஞ்ச'],
  ['sh', 'ஷ'],
  ['ch', 'ச'],
  ['th', 'த'],
  ['dh', 'த'],
  ['nh', 'ந'],
  ['ng', 'ங'],
  ['nj', 'ஞ'],
  ['zh', 'ழ'],
  ['ph', 'ப'],
  ['bh', 'ப'],
  ['kh', 'க'],
  ['gh', 'க'],
  ['tr', 'ற்ற'],
  ['tt', 'ட்ட'],
  ['dd', 'ட்ட'],
  ['pp', 'ப்ப'],
  ['kk', 'க்க'],
  ['ss', 'ஸ்'],
  ['cc', 'ச்ச'],
  ['mm', 'ம்ம'],
  ['nn', 'ன்ன'],
  ['ll', 'ல்ல'],
  ['LL', 'ள்ள'],
  ['rr', 'ர்ர'],
  ['RR', 'ற்ற'],
  ['vv', 'வ்வ'],
  ['yy', 'ய்ய'],
  ['N', 'ண'],
  ['L', 'ள'],
  ['R', 'ற'],
  ['S', 'ஸ'],
  ['J', 'ஜ'],
  ['H', 'ஹ'],
  ['z', 'ழ'],
  ['k', 'க'],
  ['g', 'க'],
  ['c', 'ச'],
  ['s', 'ச'],
  ['t', 'ட'],
  ['d', 'ட'],
  ['n', 'ந'],
  ['p', 'ப'],
  ['b', 'ப'],
  ['m', 'ம'],
  ['y', 'ய'],
  ['r', 'ர'],
  ['l', 'ல'],
  ['v', 'வ'],
  ['w', 'வ'],
  ['j', 'ஜ'],
  ['h', 'ஹ'],
  ['f', 'ஃப'],
];

const CONSONANT_START_LETTERS = new Set([
  'க',
  'ங',
  'ச',
  'ஞ',
  'ட',
  'ண',
  'த',
  'ந',
  'ப',
  'ம',
  'ய',
  'ர',
  'ல',
  'வ',
  'ழ',
  'ள',
  'ற',
  'ன',
  'ஜ',
  'ஷ',
  'ஸ',
  'ஹ',
]);

function matchVowel(input: string, pos: number): { len: number; standalone: string; sign: string } | null {
  for (const [pat, standalone, sign] of VOWELS) {
    if (input.startsWith(pat, pos)) {
      return { len: pat.length, standalone, sign };
    }
  }
  return null;
}

function matchConsonant(input: string, pos: number): { len: number; base: string; token: string } | null {
  for (const [pat, base] of CONSONANTS) {
    if (input.startsWith(pat, pos)) {
      return { len: pat.length, base, token: pat };
    }
  }
  return null;
}

function transliteratePhoneticCore(rawWord: string, preferRetroflexN: boolean): string {
  if (!rawWord) return '';
  let out = '';
  let i = 0;

  while (i < rawWord.length) {
    const ch = rawWord[i];

    // Ayudha ezhuthu `q` (when standalone or before p/k)
    if (ch === 'q') {
      out += 'ஃ';
      i++;
      continue;
    }

    // Preserve non-Latin characters, digits, and punctuation untouched
    if (!/[A-Za-z]/.test(ch)) {
      out += ch;
      i++;
      continue;
    }

    // Check contextual clusters first (word-initial vs middle)
    if (rawWord.startsWith('ng', i) && i > 0) {
      const nextAfterNg = matchVowel(rawWord, i + 2);
      if (nextAfterNg) {
        out += `ங்க${nextAfterNg.sign}`;
        i += 2 + nextAfterNg.len;
        continue;
      }
      if (i + 2 >= rawWord.length) {
        out += 'ங்';
        i += 2;
        continue;
      }
    }

    if (rawWord.startsWith('nj', i) && i > 0) {
      const nextAfterNj = matchVowel(rawWord, i + 2);
      if (nextAfterNj) {
        out += `ஞ்ச${nextAfterNj.sign}`;
        i += 2 + nextAfterNj.len;
        continue;
      }
    }

    const vowelFirst = matchVowel(rawWord, i);
    if (vowelFirst) {
      out += vowelFirst.standalone;
      i += vowelFirst.len;
      continue;
    }

    const cons = matchConsonant(rawWord, i);
    if (cons) {
      let base = cons.base;
      // Contextual `n`: `ந` at word start, `ன்`/`ன` or `ண` in middle/end
      if (cons.token === 'n' && i > 0) {
        base = preferRetroflexN ? 'ண' : 'ன';
      }
      if (cons.token === 'nn') {
        base = preferRetroflexN ? 'ண்ண' : 'ன்ன';
      }

      i += cons.len;
      const followingVowel = matchVowel(rawWord, i);
      if (followingVowel) {
        out += `${base}${followingVowel.sign}`;
        i += followingVowel.len;
      } else if (base.length === 1 || CONSONANT_START_LETTERS.has(base[base.length - 1])) {
        out += `${base}்`;
      } else {
        out += base;
      }
      continue;
    }

    // Fallback single ASCII character
    out += ch;
    i++;
  }

  return out;
}

/**
 * Returns ordered transliteration candidates for a single English/Tanglish token.
 * Candidate 0 is the primary/best match.
 */
export function getTamilTransliterationCandidates(word: string): string[] {
  const clean = word.trim();
  if (!clean || !/[A-Za-z]/.test(clean)) return [];

  const lower = clean.toLowerCase();
  const candidates: string[] = [];

  if (SHOP_AND_COMMON_WORD_MAP[lower]) {
    for (const c of SHOP_AND_COMMON_WORD_MAP[lower]) {
      if (!candidates.includes(c)) candidates.push(c);
    }
  }

  const primaryPhonetic = transliteratePhoneticCore(clean, false);
  if (primaryPhonetic && !candidates.includes(primaryPhonetic)) {
    candidates.push(primaryPhonetic);
  }

  if (/n/i.test(clean.slice(1))) {
    const altN = transliteratePhoneticCore(clean, true);
    if (altN && !candidates.includes(altN)) candidates.push(altN);
  }

  if (/l/i.test(clean)) {
    const altL = transliteratePhoneticCore(clean.replace(/l/g, 'L'), false);
    if (altL && !candidates.includes(altL)) candidates.push(altL);
  }

  return candidates.slice(0, 5);
}

/**
 * Transliterates a single English/Tanglish token to its best Tamil representation.
 */
export function transliterateWordToTamil(word: string): string {
  const candidates = getTamilTransliterationCandidates(word);
  return candidates[0] || word;
}

/**
 * Transliterates an entire phrase word-by-word while keeping spaces, numbers,
 * SKUs containing digits (e.g. CW-101 stays untouched unless pure letters), and Tamil text intact.
 */
export function transliteratePhraseToTamil(phrase: string): string {
  return phrase.replace(/[A-Za-z]+/g, (token, offset, full) => {
    // Keep tokens inside alphanumeric codes like CW-101 or 1.5mm intact
    const before = offset > 0 ? full[offset - 1] : '';
    const after = offset + token.length < full.length ? full[offset + token.length] : '';
    if (/\d/.test(before) || /\d/.test(after) || before === '-' || after === '-') {
      return token;
    }
    return transliterateWordToTamil(token);
  });
}

/**
 * Finds the active Latin word touching or right before cursorIndex.
 */
export function getActiveLatinWordAtCursor(
  value: string,
  cursorIndex: number
): { word: string; start: number; end: number } | null {
  const safeCursor = Math.max(0, Math.min(cursorIndex, value.length));
  let start = safeCursor;
  while (start > 0 && /[A-Za-z]/.test(value[start - 1])) {
    start--;
  }
  // Do not transliterate alphanumeric SKU/model sequences mixed with digits or hyphens
  if (start > 0 && (value[start - 1] === '-' || /\d/.test(value[start - 1]))) {
    return null;
  }
  const end = safeCursor;
  const word = value.slice(start, end);
  if (!word || !/^[A-Za-z]+$/.test(word)) return null;
  if (end < value.length && (value[end] === '-' || /\d/.test(value[end]))) {
    return null;
  }
  return { word, start, end };
}
