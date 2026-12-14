// Contrast challenges: small groups of words that are easy to confuse.
//
//   focus   ids of the phonemes the challenge trains (see phonemes.js)
//   l1      who usually finds it hard: 'ja' Japanese speakers, 'zh' Chinese speakers
//   groups  each group is one row of similar words; every word is in lexicon.js

export const CATEGORIES = [
  { id: 'vowels', title: 'Vowels' },
  { id: 'consonants', title: 'Consonants' },
  { id: 'endings', title: 'Word endings and clusters' },
];

export const CONTRASTS = [
  // ---- vowels -------------------------------------------------------------
  {
    id: 'ee-i', cat: 'vowels', label: 'Long /iː/ or short /ɪ/', focus: ['ee', 'i'], l1: ['ja', 'zh'],
    note: 'The difference is not only length. For /ɪ/ the mouth is more relaxed and slightly more open.',
    groups: [['sheep', 'ship'], ['seat', 'sit'], ['feet', 'fit'], ['heat', 'hit'], ['sleep', 'slip'], ['green', 'grin']],
  },
  {
    id: 'oo-u', cat: 'vowels', label: 'Long /uː/ or short /ʊ/', focus: ['oo', 'u', 'ure'], l1: ['ja', 'zh'],
    note: 'For /uː/ the lips are tight and pushed forward; for /ʊ/ they are loose. "poor" starts like "pull" but has no /l/.',
    groups: [['pool', 'pull', 'poor'], ['fool', 'full'], ['luke', 'look'], ['suit', 'soot']],
  },
  {
    id: 'a-u', cat: 'vowels', label: 'Open /æ/ or relaxed /ʌ/', focus: ['a', 'uh'], l1: ['ja'],
    note: 'Both often become ア. Open wide and spread the lips for /æ/; keep the mouth half closed for /ʌ/.',
    groups: [['cat', 'cut'], ['cap', 'cup'], ['hat', 'hut'], ['bag', 'bug'], ['ran', 'run'], ['match', 'much']],
  },
  {
    id: 'a-e', cat: 'vowels', label: 'Open /æ/ or half-open /e/', focus: ['a', 'e'], l1: ['zh'],
    note: 'Drop your jaw clearly further for /æ/ than for /e/.',
    groups: [['bad', 'bed'], ['man', 'men'], ['pan', 'pen'], ['sad', 'said'], ['bag', 'beg'], ['sand', 'send']],
  },
  {
    id: 'er-ar', cat: 'vowels', label: 'Closed /ɜː/ or open /ɑː/', focus: ['er', 'ah'], l1: ['ja'],
    note: 'Both often become アー. Keep the mouth nearly closed for /ɜː/ and wide open for /ɑː/.',
    groups: [['heard', 'hard'], ['firm', 'farm'], ['fur', 'far'], ['hurt', 'heart'], ['stir', 'star'], ['burn', 'barn']],
  },
  {
    id: 'aw-oh', cat: 'vowels', label: 'Steady /ɔː/ or gliding /əʊ/', focus: ['aw', 'oh'], l1: ['ja', 'zh'],
    note: 'For /ɔː/ the lips stay still. For /əʊ/ they move and close at the end.',
    groups: [['caught', 'coat'], ['law', 'low'], ['bought', 'boat'], ['walk', 'woke'], ['saw', 'so'], ['ball', 'bowl'], ['called', 'cold']],
  },
  {
    id: 'e-ay', cat: 'vowels', label: 'Steady /e/ or gliding /eɪ/', focus: ['e', 'ay'], l1: ['ja', 'zh'],
    note: '/e/ is short and does not move. /eɪ/ glides up towards /ɪ/, even before a consonant.',
    groups: [['pen', 'pain'], ['wet', 'wait'], ['get', 'gate'], ['sell', 'sail'], ['test', 'taste'], ['let', 'late']],
  },
  {
    id: 'o-u', cat: 'vowels', label: 'Back /ɒ/ or central /ʌ/', focus: ['o', 'uh'], l1: ['ja', 'zh'],
    note: 'For "hot" the jaw is open and the sound sits at the back. For "hut" the mouth is half closed and relaxed.',
    groups: [['hot', 'hut'], ['lock', 'luck'], ['cop', 'cup'], ['boss', 'bus'], ['not', 'nut'], ['shot', 'shut']],
  },
  {
    id: 'eye-l', cat: 'vowels', label: '/aɪ/ before /l/ and /r/', focus: ['eye', 'l'], l1: ['zh'],
    note: 'Say "tie" first, then lift the tongue tip to the ridge behind the top teeth: "tie-l". Without the glide, "tile" turns into "tall"; without the tongue tip, it turns into "tie". "tired" is "tie" plus a weak "uhd".',
    groups: [['tile', 'tie', 'tall'], ['smile', 'small', 'smell'], ['mile', 'my'], ['pile', 'pie'], ['file', 'fall', 'fell'], ['tired', 'tied'], ['fire', 'far', 'fear']],
  },

  // ---- consonants ---------------------------------------------------------
  {
    id: 'r-l', cat: 'consonants', label: '/r/ or /l/', focus: ['r', 'l'], l1: ['ja', 'zh'],
    note: 'For /l/ the tongue tip presses on the ridge behind the teeth. For /r/ the tongue touches nothing and the lips are rounded.',
    groups: [['right', 'light'], ['rock', 'lock'], ['road', 'load'], ['grass', 'glass'], ['pray', 'play'], ['fry', 'fly'], ['wrong', 'long'], ['correct', 'collect']],
  },
  {
    id: 'l-n', cat: 'consonants', label: '/l/ or /n/', focus: ['l', 'n'], l1: ['zh'],
    note: 'Hold your nose: /n/ becomes impossible, /l/ still works. For /n/ the air goes through the nose.',
    groups: [['light', 'night'], ['low', 'no'], ['line', 'nine'], ['lot', 'not'], ['life', 'knife'], ['slow', 'snow']],
  },
  {
    id: 'th-s', cat: 'consonants', label: '/θ/ or /s/', focus: ['th', 's'], l1: ['ja', 'zh'],
    note: 'For /θ/ the tongue tip touches the top teeth. For /s/ it stays behind them.',
    groups: [['think', 'sink'], ['thick', 'sick'], ['thing', 'sing'], ['mouth', 'mouse'], ['path', 'pass'], ['thumb', 'some']],
  },
  {
    id: 'th-f-t', cat: 'consonants', label: '/θ/, /f/ or /t/', focus: ['th', 'f', 't'], l1: ['zh'],
    note: '/θ/ uses the tongue and teeth, /f/ uses the teeth and lip, and /t/ is a short stop with no hiss.',
    groups: [['three', 'free', 'tree'], ['thin', 'fin', 'tin'], ['thought', 'fought', 'taught']],
  },
  {
    id: 'dh-d-z', cat: 'consonants', label: '/ð/, /d/ or /z/', focus: ['dh', 'd', 'z'], l1: ['ja', 'zh'],
    note: '/ð/ is a soft buzz with the tongue tip on the teeth. /d/ is a stop; /z/ hisses behind the teeth.',
    groups: [['they', 'day'], ['then', 'den', 'zen'], ['there', 'dare'], ['though', 'dough'], ['breathe', 'breeze']],
  },
  {
    id: 'v-b', cat: 'consonants', label: '/v/ or /b/', focus: ['v', 'b'], l1: ['ja'],
    note: 'For /b/ the lips close completely. For /v/ they never close: the top teeth rest on the bottom lip.',
    groups: [['very', 'berry'], ['vest', 'best'], ['vote', 'boat'], ['van', 'ban'], ['vet', 'bet'], ['curve', 'curb']],
  },
  {
    id: 'v-w', cat: 'consonants', label: '/v/ or /w/', focus: ['v', 'w'], l1: ['zh'],
    note: 'For /w/ the lips are round and the teeth touch nothing. For /v/ the teeth touch the bottom lip.',
    groups: [['vest', 'west'], ['vine', 'wine'], ['vet', 'wet'], ['veil', 'whale'], ['verse', 'worse'], ['vent', 'went']],
  },
  {
    id: 'f-h', cat: 'consonants', label: '/f/ or /h/', focus: ['f', 'h'], l1: ['ja'],
    note: '/f/ needs the top teeth on the bottom lip. /h/ is only breath, with the lips doing nothing.',
    groups: [['fat', 'hat'], ['feet', 'heat'], ['fall', 'hall'], ['fold', 'hold'], ['fair', 'hair'], ['funny', 'honey']],
  },
  {
    id: 's-sh', cat: 'consonants', label: '/s/ or /ʃ/', focus: ['s', 'sh'], l1: ['ja'],
    note: 'Flat lips and a thin hiss for /s/. Rounded lips and a darker sound for /ʃ/.',
    groups: [['see', 'she'], ['sip', 'ship'], ['sock', 'shock'], ['sell', 'shell'], ['sort', 'short'], ['sign', 'shine'], ['save', 'shave']],
  },
  {
    id: 'ch-sh', cat: 'consonants', label: '/tʃ/ or /ʃ/', focus: ['ch', 'sh'], l1: ['zh'],
    note: '/tʃ/ starts with a stop — the tongue blocks the air first. /ʃ/ is smooth from the start.',
    groups: [['chip', 'ship'], ['cheap', 'sheep'], ['chair', 'share'], ['watch', 'wash'], ['chop', 'shop'], ['catch', 'cash']],
  },
  {
    id: 'n-ng', cat: 'consonants', label: 'Final /n/, /ŋ/ or /m/', focus: ['n', 'ng', 'm'], l1: ['ja', 'zh'],
    note: 'Tongue tip up for /n/, back of the tongue up for /ŋ/, lips closed for /m/.',
    groups: [['thin', 'thing'], ['sin', 'sing'], ['ran', 'rang'], ['win', 'wing'], ['sun', 'sung', 'some'], ['ban', 'bang']],
  },
  {
    id: 'y-ear', cat: 'consonants', label: 'With or without /j/', focus: ['y', 'ee'], l1: ['ja', 'zh'],
    note: 'Before /iː/ and /ɪ/ the /j/ is easy to lose. Squeeze the tongue even higher first, then release.',
    groups: [['year', 'ear'], ['yeast', 'east']],
  },

  // ---- endings and clusters ----------------------------------------------
  {
    id: 'plural-s', cat: 'endings', label: 'The final -s', focus: ['s', 'z'], l1: ['ja', 'zh'],
    note: 'The ending carries meaning. Finish the last consonant, then add /s/ or /z/ — with no vowel in between.',
    groups: [['goal', 'goals'], ['ghost', 'ghosts'], ['test', 'tests'], ['desk', 'desks'], ['month', 'months']],
  },
  {
    id: 'dark-l', cat: 'endings', label: 'The final /l/', focus: ['l'], l1: ['ja', 'zh'],
    note: 'At the end of a word the tongue tip must still reach the ridge. Without it, "goal" turns into "go".',
    groups: [['go', 'goal'], ['so', 'soul'], ['code', 'cold'], ['word', 'world'], ['fee', 'feel'], ['two', 'tool']],
  },
  {
    id: 'final-voicing', cat: 'endings', label: 'Voiced or unvoiced ending', focus: ['g', 'b', 'd', 'z', 'v'], l1: ['zh', 'ja'],
    note: 'Before a voiced ending the vowel is longer: "bag" is longer than "back". Keep the last consonant light, with no extra vowel.',
    groups: [['back', 'bag'], ['cap', 'cab'], ['seat', 'seed'], ['bet', 'bed'], ['rice', 'rise'], ['leaf', 'leave'], ['pick', 'pig']],
  },
  {
    id: 'past-ed', cat: 'endings', label: 'The final -ed', focus: ['t', 'd'], l1: ['ja', 'zh'],
    note: 'The -ed ending is usually just /t/ or /d/ added to the last consonant. It is not an extra syllable.',
    groups: [['ask', 'asked'], ['walk', 'walked'], ['stop', 'stopped'], ['play', 'played'], ['call', 'called'], ['watch', 'watched']],
  },
  {
    id: 'extra-vowel', cat: 'endings', label: 'No extra vowel', focus: ['schwa'], l1: ['ja', 'zh'],
    note: 'English lets consonants sit side by side. Adding a small vowel between them can make a different word.',
    groups: [['sport', 'support'], ['blow', 'below'], ['prayed', 'parade'], ['claps', 'collapse'], ['train', 'terrain']],
  },
];

export const contrastById = (id) => CONTRASTS.find((c) => c.id === id) ?? null;
