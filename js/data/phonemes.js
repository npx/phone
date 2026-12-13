// The 44 phonemes of English (the standard learner's chart), in teaching order.
//
//   sym    IPA symbol            us     symbol shown for an American accent
//   words  practice words; [brackets] mark the letters that spell the sound
//   ja/zh  advice for Japanese / Chinese speakers

const VOWELS = [
  {
    id: 'ee', sym: 'iː', kind: 'Long vowel',
    chips: ['Long', 'Lips spread', 'Tongue high, front'],
    how: 'Smile a little and push the front of your tongue high, close to the roof of your mouth. Hold the sound — it is long and tense.',
    ja: 'Longer and tighter than イ. Stretch your lips as if smiling and hold it: "seat" must sound clearly longer than "sit".',
    zh: 'Very close to pinyin i in 衣 (yī). Keep it long and tense so that it does not sound like the short /ɪ/ in "ship".',
    words: ['s[ee]', 'gr[ee]n', 't[ea]ch', 'k[ey]'],
  },
  {
    id: 'i', sym: 'ɪ', kind: 'Short vowel',
    chips: ['Short', 'Lips relaxed', 'Tongue a little lower'],
    how: 'Start from /iː/, then relax: let your jaw drop a little and your lips go loose. Keep it short.',
    ja: 'This is not イ. It sits between イ and エ — relax your mouth and cut it short. "ship", not "sheep".',
    zh: 'Mandarin has no short /ɪ/, so it often turns into 衣 (yī). Relax your tongue, open your mouth slightly more, and keep it very short.',
    words: ['s[i]t', 'f[i]sh', 'b[i]g', 'qu[i]ck'],
  },
  {
    id: 'u', sym: 'ʊ', kind: 'Short vowel',
    chips: ['Short', 'Lips loosely rounded', 'Tongue high, back'],
    how: 'Round your lips loosely and keep the sound short and relaxed. The back of your tongue is raised, but not tight.',
    ja: 'Japanese ウ is made with flat lips. Round your lips a little and keep the sound short: "book", "good".',
    zh: 'Shorter and more relaxed than pinyin u in 乌 (wū). Do not push your lips far forward: "full" is not "fool".',
    words: ['b[oo]k', 'g[oo]d', 'l[oo]k', 'p[u]sh'],
  },
  {
    id: 'oo', sym: 'uː', kind: 'Long vowel',
    chips: ['Long', 'Lips tightly rounded', 'Tongue high, back'],
    how: 'Push your lips forward into a small, tight circle and hold the sound. The back of your tongue is high.',
    ja: 'Round your lips strongly and push them forward — much more than for ウ — and hold the sound: "food", "moon".',
    zh: 'Like pinyin u in 乌 (wū), held long. Keep your lips tightly rounded to the end.',
    words: ['f[oo]d', 'm[oo]n', 'bl[ue]', 'sh[oe]'],
  },
  {
    id: 'e', sym: 'e', kind: 'Short vowel',
    chips: ['Short', 'Lips slightly spread', 'Jaw half open'],
    how: 'Open your mouth a little more than for /ɪ/ and spread your lips slightly. Keep the sound short and steady — do not glide.',
    ja: 'Close to エ, with the mouth slightly more open. Keep it short: "bed", "head".',
    zh: 'Like the ê in 也 (yě) — not pinyin e in 饿 (è). Keep it steady: if it slides into "ei", "pen" becomes "pain".',
    words: ['b[e]d', 'r[e]d', 't[e]n', 'h[ea]d'],
  },
  {
    id: 'schwa', sym: 'ə', kind: 'Weak vowel',
    chips: ['Very short', 'Mouth relaxed', 'Never stressed'],
    how: 'The most common vowel in English. Relax everything — lips, tongue and jaw — and make a short, weak "uh". It only appears in unstressed syllables.',
    ja: 'Do not pronounce the letter you see (ア, オ, エ…). Make it weak, short and unclear: "about" is ə-BOUT, not ア-baut.',
    zh: 'Like the neutral-tone e in 的 (de) or 了 (le): light and short. Put the stress on the other syllable.',
    words: ['[a]bout', 'sof[a]', 'teach[er]', 't[o]day'],
  },
  {
    id: 'er', sym: 'ɜː', us: 'ɜːr', kind: 'Long vowel',
    chips: ['Long', 'Lips neutral', 'Tongue in the middle'],
    how: 'Keep your mouth almost closed, lips relaxed and tongue in the middle of your mouth, then hold the sound. In American English the tongue also curls back for an r-sound.',
    ja: 'This is not アー. Keep your mouth nearly closed and do not open your jaw: "heard" and "hard" are different words.',
    zh: 'Close to pinyin e in 饿 (è) but longer, with the tongue in the centre. For an American accent add the r-colour of 儿 (ér).',
    words: ['b[ir]d', 'w[or]k', 'g[ir]l', 'l[ear]n'],
  },
  {
    id: 'aw', sym: 'ɔː', kind: 'Long vowel',
    chips: ['Long', 'Lips rounded', 'Jaw open'],
    how: 'Round your lips, drop your jaw and hold one steady sound. Your lips do not move while you say it.',
    ja: 'Hold one steady sound with rounded lips, more open than オー. Do not say オウ: "caught" and "coat" are different words.',
    zh: 'More open than pinyin o. Hold your lips still — if they close at the end it becomes "ou", and "law" turns into "low".',
    words: ['s[aw]', 'c[a]ll', 'f[our]', 'w[al]k'],
  },
  {
    id: 'a', sym: 'æ', kind: 'Short vowel',
    chips: ['Short', 'Lips spread wide', 'Jaw open'],
    how: 'Open your mouth wide and spread your lips, with the front of your tongue low. It is a bright, open sound.',
    ja: 'Between ア and エ. Open your mouth wide and pull the corners of your lips back: "cat" is not "cut".',
    zh: 'Open your jaw much more than for /e/ and keep your tongue low and forward: "bad" is not "bed".',
    words: ['c[a]t', 'b[a]g', 'h[a]nd', '[a]pple'],
  },
  {
    id: 'uh', sym: 'ʌ', kind: 'Short vowel',
    chips: ['Short', 'Lips relaxed', 'Jaw half open'],
    how: 'Relax your mouth and open it only a little. Make a short, quick sound from the middle of your mouth.',
    ja: 'A short, quick ア with the mouth only half open. "cup" and "cap" must sound different.',
    zh: 'Like a very short 啊 (a) with the jaw less open. Keep it short and relaxed: "cup", "bus".',
    words: ['c[u]p', 's[u]n', 'l[o]ve', 'b[u]s'],
  },
  {
    id: 'ah', sym: 'ɑː', kind: 'Long vowel',
    chips: ['Long', 'Lips open, not rounded', 'Tongue low, back'],
    how: 'Open your mouth wide, as if a doctor is looking at your throat, with your tongue low and back. Hold the sound.',
    ja: 'Like アー, but with the mouth opened wider and the sound made further back. In American English, "car" and "star" also end with /r/.',
    zh: 'Like 啊 (ā), long and made at the back of the mouth. In American English, "car" and "star" also end with /r/.',
    words: ['c[ar]', 'f[a]ther', 'h[ear]t', 'st[ar]'],
  },
  {
    id: 'o', sym: 'ɒ', kind: 'Short vowel',
    chips: ['Short', 'Lips slightly rounded', 'Jaw open'],
    usNote: 'American English does not use /ɒ/. These words are said with /ɑː/ instead, with the lips unrounded.',
    how: 'Open your jaw, round your lips just a little and make a short sound at the back of your mouth.',
    ja: 'More open than オ, and short. Do not turn it into オー or オウ: "hot", "stop".',
    zh: 'Short and open. Do not say "ao" or "ou" — keep your lips still: "hot", "box".',
    words: ['h[o]t', 'st[o]p', 'w[a]tch', 'b[o]x'],
  },
];

const DIPHTHONGS = [
  {
    id: 'ear', sym: 'ɪə', us: 'ɪr', kind: 'Diphthong',
    chips: ['Glide', 'Starts at /ɪ/', 'Ends at /ə/'],
    how: 'Start with /ɪ/ and slide to a relaxed /ə/. The first part is stronger. In American English the glide ends in /r/ instead.',
    ja: 'Slide smoothly from イ to a weak ア. It is one syllable, not two: "here", not "hi-a".',
    zh: 'Start with a short i and relax into the light e of 的 (de). Keep it as one smooth syllable.',
    words: ['[ear]', 'h[ere]', 'n[ear]', 'b[eer]'],
  },
  {
    id: 'ay', sym: 'eɪ', kind: 'Diphthong',
    chips: ['Glide', 'Starts at /e/', 'Ends at /ɪ/'],
    how: 'Start with /e/ and slide up towards /ɪ/. Your jaw closes a little as you say it.',
    ja: 'Not エー. Slide from エ to イ: "late" is "leit", not レート.',
    zh: 'Like pinyin ei in 给 (gěi). Finish the glide even before a consonant, so that "pain" does not become "pen".',
    words: ['d[ay]', 'n[a]me', 'r[ai]n', '[eigh]t'],
  },
  {
    id: 'ure', sym: 'ʊə', us: 'ʊr', kind: 'Diphthong',
    chips: ['Glide', 'Starts at /ʊ/', 'Ends at /ə/'],
    how: 'Start with /ʊ/ and slide to a relaxed /ə/. This is the rarest English vowel, and many British speakers now say /ɔː/ instead. In American English it ends in /r/.',
    ja: 'Slide from a rounded ウ to a weak ア in one syllable: "tour" is not ツアー.',
    zh: 'Start with a short u (乌) and relax into the light e of 的 (de), all in one syllable.',
    words: ['t[our]', 'p[ure]', 'c[ure]', 's[ure]'],
  },
  {
    id: 'oy', sym: 'ɔɪ', kind: 'Diphthong',
    chips: ['Glide', 'Starts at /ɔː/', 'Ends at /ɪ/'],
    how: 'Start with rounded lips for /ɔː/, then slide to /ɪ/ as your lips spread.',
    ja: 'Slide from オ to イ as one syllable, with the オ part stronger: "boy", "coin".',
    zh: 'Say "o" and "i" quickly as one syllable. Start with clearly rounded lips, then spread them.',
    words: ['b[oy]', 't[oy]', 'c[oi]n', 'v[oi]ce'],
  },
  {
    id: 'oh', sym: 'əʊ', us: 'oʊ', kind: 'Diphthong',
    chips: ['Glide', 'Starts relaxed', 'Ends with rounded lips'],
    how: 'Start with a relaxed vowel in the middle of your mouth and slide to /ʊ/ while your lips close into a circle.',
    ja: 'Not オー. Your lips must move and close at the end, like オウ: "coat" is not "caught", and "boat" is not ボート.',
    zh: 'Like pinyin ou in 走 (zǒu). Let your lips close at the end of the sound.',
    words: ['g[o]', 'h[o]me', 'b[oa]t', 'sn[ow]'],
  },
  {
    id: 'air', sym: 'eə', us: 'er', kind: 'Diphthong',
    chips: ['Glide', 'Starts at /e/', 'Ends at /ə/'],
    how: 'Start with /e/ and relax into /ə/. In American English it is /e/ followed by /r/.',
    ja: 'Slide from エ to a weak ア as one syllable: "hair" is not ヘアー with two beats.',
    zh: 'Start with the ê of 也 (yě) and relax into the light e of 的 (de), as one syllable.',
    words: ['h[air]', 'wh[ere]', 'c[are]', 'ch[air]'],
  },
  {
    id: 'eye', sym: 'aɪ', kind: 'Diphthong',
    chips: ['Glide', 'Starts wide open', 'Ends at /ɪ/'],
    how: 'Start with your mouth wide open, then slide up to /ɪ/ as your jaw closes.',
    ja: 'Slide from ア to イ as one syllable, with the ア part longer and stronger: "time", "light".',
    zh: 'Like pinyin ai in 爱 (ài). Before a final consonant keep both the glide and the consonant: "time" is not "tam".',
    words: ['m[y]', 't[i]me', 'l[igh]t', 'f[i]ve'],
  },
  {
    id: 'ow', sym: 'aʊ', kind: 'Diphthong',
    chips: ['Glide', 'Starts wide open', 'Ends with rounded lips'],
    how: 'Start with your mouth wide open, then slide to /ʊ/ as your lips close into a circle.',
    ja: 'Slide from ア to ウ as one syllable and round your lips at the end: "house", "down".',
    zh: 'Like pinyin ao in 好 (hǎo). Before n, keep the glide and touch the tongue tip for /n/: "down" is not "dang".',
    words: ['n[ow]', 'h[ou]se', 'd[ow]n', '[ou]t'],
  },
];

const CONSONANTS = [
  {
    id: 'p', sym: 'p', kind: 'Unvoiced consonant',
    chips: ['Voice off', 'Both lips', 'Stop'],
    how: 'Close your lips, build up air and release it with a small puff. Your voice is off.',
    ja: 'Use a stronger puff of air than for パ行. At the end of a word, do not add a vowel: "stop", not "stoppu".',
    zh: 'The same as pinyin p. At the end of a word, close your lips for it but do not add a vowel after it.',
    words: ['[p]en', '[p]a[p]er', 'ha[pp]y', 'sto[p]'],
  },
  {
    id: 'b', sym: 'b', kind: 'Voiced consonant',
    chips: ['Voice on', 'Both lips', 'Stop'],
    how: 'Close your lips and release them while your voice is on. There is no puff of air.',
    ja: 'The same as バ行. At the end of a word, do not add a vowel: "job", not "jobu".',
    zh: 'Pinyin b is really an unvoiced [p]. For English /b/ your throat must vibrate before your lips open — touch your throat to check.',
    words: ['[b]ack', '[b]a[b]y', 'jo[b]', '[b]ring'],
  },
  {
    id: 't', sym: 't', kind: 'Unvoiced consonant',
    chips: ['Voice off', 'Tongue tip on the gum ridge', 'Stop'],
    how: 'Press the tip of your tongue on the ridge just behind your top teeth, then release the air with a small puff.',
    ja: 'Touch the ridge behind your teeth, not the teeth. Keep /t/ clean before i and u: "tea" is not チー and "two" is not ツー. No extra vowel at the end: "hat", not "hatto".',
    zh: 'Like pinyin t. At the end of a word, still put your tongue up for /t/ — do not drop it and do not add a vowel.',
    words: ['[t]ea', '[t]ime', 'ha[t]', 'wai[t]'],
  },
  {
    id: 'd', sym: 'd', kind: 'Voiced consonant',
    chips: ['Voice on', 'Tongue tip on the gum ridge', 'Stop'],
    how: 'Put the tip of your tongue on the ridge behind your top teeth and release it with your voice on.',
    ja: 'Keep /d/ clean before i and u: the letter "D" is not ジー. At the end of a word, do not add オ: "red", not "reddo".',
    zh: 'Pinyin d is really an unvoiced [t]. For English /d/ your throat must vibrate. At the end of a word, make the vowel before it a little longer.',
    words: ['[d]og', '[d]ay', 're[d]', 'ol[d]'],
  },
  {
    id: 'ch', sym: 'tʃ', kind: 'Unvoiced consonant',
    chips: ['Voice off', 'Tongue behind the gum ridge', 'Stop, then hiss'],
    how: 'Start like /t/ and release into /ʃ/. Push your lips forward a little.',
    ja: 'Like チ, but with rounded lips. At the end of a word, do not add イ: "watch", not "wotchi".',
    zh: 'Between pinyin ch and q: do not curl your tongue back as for ch, and round your lips slightly.',
    words: ['[ch]air', '[ch]eese', 'wa[tch]', 'mu[ch]'],
  },
  {
    id: 'j', sym: 'dʒ', kind: 'Voiced consonant',
    chips: ['Voice on', 'Tongue behind the gum ridge', 'Stop, then buzz'],
    how: 'Start like /d/ and release into /ʒ/, with your voice on and your lips pushed forward.',
    ja: 'Like ジ said with a clear stop at the start. At the end of a word, do not add イ: "orange", not "orenji".',
    zh: 'Not pinyin j or zh — those have no voice. Your throat must vibrate, and your lips are slightly rounded.',
    words: ['[j]ob', '[j]uice', 'a[ge]', 'oran[ge]'],
  },
  {
    id: 'k', sym: 'k', kind: 'Unvoiced consonant',
    chips: ['Voice off', 'Back of the tongue', 'Stop'],
    how: 'Lift the back of your tongue to the soft part of the roof of your mouth, then release the air with a puff.',
    ja: 'Use more air than for カ行. At the end of a word, do not add ウ: "back", not "bakku".',
    zh: 'The same as pinyin k. At the end of a word, make the stop but do not add a vowel after it.',
    words: ['[k]ey', '[c]at', 'ba[ck]', 's[ch]ool'],
  },
  {
    id: 'g', sym: 'ɡ', kind: 'Voiced consonant',
    chips: ['Voice on', 'Back of the tongue', 'Stop'],
    how: 'Lift the back of your tongue to the soft part of the roof of your mouth and release it with your voice on.',
    ja: 'Always a hard stop, never the nasal が heard in the middle of some Japanese words. No ウ at the end: "bag", not "baggu".',
    zh: 'Pinyin g is really an unvoiced [k]. For English /ɡ/ your throat must vibrate: "bag" and "back" end differently.',
    words: ['[g]o', '[g]ood', 'ba[g]', 'bi[g]'],
  },
  {
    id: 'f', sym: 'f', kind: 'Unvoiced consonant',
    chips: ['Voice off', 'Top teeth on bottom lip', 'Friction'],
    how: 'Rest your top teeth lightly on your bottom lip and blow air through.',
    ja: 'Japanese フ is made with both lips. For /f/, your top teeth must touch your bottom lip: "food", "coffee".',
    zh: 'The same as pinyin f — an easy one. Keep it clear at the end of a word too: "laugh".',
    words: ['[f]ish', '[f]ood', 'co[ff]ee', 'lau[gh]'],
  },
  {
    id: 'v', sym: 'v', kind: 'Voiced consonant',
    chips: ['Voice on', 'Top teeth on bottom lip', 'Friction'],
    how: 'Rest your top teeth on your bottom lip, as for /f/, and switch your voice on. You should feel your lip buzz.',
    ja: 'Not バ行: your lips never close. Top teeth on the bottom lip, with a buzz: "very" is not "berry".',
    zh: 'Mandarin has no /v/, so it often becomes w. Your teeth must touch your lip and your lips must not be round: "vest" is not "west".',
    words: ['[v]ery', '[v]oice', 'fi[ve]', 'lo[ve]'],
  },
  {
    id: 'th', sym: 'θ', kind: 'Unvoiced consonant',
    chips: ['Voice off', 'Tongue tip at the top teeth', 'Friction'],
    how: 'Put the tip of your tongue lightly between your teeth, or against the back of your top teeth, and blow air over it.',
    ja: 'Not サ行. The tongue tip must touch the teeth: "think" is not "sink".',
    zh: 'Not s, f or t. The tongue tip must touch the teeth: "three" is not "sree", "free" or "tree".',
    words: ['[th]ink', '[th]ree', 'mou[th]', 'ba[th]'],
  },
  {
    id: 'dh', sym: 'ð', kind: 'Voiced consonant',
    chips: ['Voice on', 'Tongue tip at the top teeth', 'Friction'],
    how: 'Put your tongue in the same place as for /θ/ and switch your voice on. Your tongue should tingle.',
    ja: 'Not ザ行 or ダ行. Tongue tip on the teeth, with voice: "this" is not "zis" or "dis".',
    zh: 'Not d or z. Tongue tip on the teeth, with voice: "they" is not "day".',
    words: ['[th]is', '[th]ey', 'mo[th]er', 'brea[the]'],
  },
  {
    id: 's', sym: 's', kind: 'Unvoiced consonant',
    chips: ['Voice off', 'Tongue tip near the gum ridge', 'Hiss'],
    how: 'Bring the tip of your tongue close to the ridge behind your top teeth and let air hiss through. Keep your lips flat.',
    ja: 'Keep /s/ before i: "see" is not "she" (シー), and "sit" does not start with シ.',
    zh: 'The same as pinyin s. Do not drop it at the end of a word or in plurals: "bus", "cats".',
    words: ['[s]un', '[s]ee', 'bu[s]', 'ri[ce]'],
  },
  {
    id: 'z', sym: 'z', kind: 'Voiced consonant',
    chips: ['Voice on', 'Tongue tip near the gum ridge', 'Buzz'],
    how: 'Make /s/ and switch your voice on. It is one smooth buzzing sound.',
    ja: 'Japanese ザ行 often starts with a small [d]. Keep your tongue from touching, so the buzz is smooth: "zoo", not "dzoo".',
    zh: 'Pinyin z is [ts] — a different sound. Say a long "sss" and switch your voice on: "zzz".',
    words: ['[z]oo', 'ea[s]y', 'no[se]', 'plea[se]'],
  },
  {
    id: 'sh', sym: 'ʃ', kind: 'Unvoiced consonant',
    chips: ['Voice off', 'Tongue behind the gum ridge', 'Lips rounded'],
    how: 'Pull your tongue back a little from the /s/ position, round your lips and push them forward. Let the air hiss.',
    ja: 'Darker than シ. Round your lips and push them forward: "she", "shop".',
    zh: 'Between pinyin sh and x. Do not curl your tongue back, and round your lips.',
    words: ['[sh]e', '[sh]op', 'fi[sh]', 'wa[sh]'],
  },
  {
    id: 'zh', sym: 'ʒ', kind: 'Voiced consonant',
    chips: ['Voice on', 'Tongue behind the gum ridge', 'Lips rounded'],
    how: 'Make /ʃ/ and switch your voice on. It is a smooth sound — your tongue never touches the roof of your mouth.',
    ja: 'Not ジ, which starts with a stop. Keep the sound smooth and continuous: "vision", "usually".',
    zh: 'A little like pinyin r in 日 (rì), but without curling the tongue and with rounded lips.',
    words: ['vi[si]on', 'u[su]ally', 'plea[s]ure', 'mea[s]ure'],
  },
  {
    id: 'm', sym: 'm', kind: 'Voiced consonant',
    chips: ['Voice on', 'Both lips', 'Through the nose'],
    how: 'Close your lips and hum, letting the air out through your nose.',
    ja: 'At the end of a word, close your lips completely and do not add ウ: "time", not "taimu".',
    zh: 'Mandarin has no final m. Close your lips fully at the end of the word: "time" is not "tine".',
    words: ['[m]an', '[m]oon', 'ti[me]', 'ho[me]'],
  },
  {
    id: 'n', sym: 'n', kind: 'Voiced consonant',
    chips: ['Voice on', 'Tongue tip on the gum ridge', 'Through the nose'],
    how: 'Press the tip of your tongue on the ridge behind your top teeth and hum through your nose.',
    ja: 'Japanese ん does not use the tongue tip. For a final /n/, the tip must touch the ridge: "ten", "sun".',
    zh: 'Keep /n/ and /l/ apart: for /n/ the air goes through the nose, so "night" is not "light". For a final /n/ the tongue tip goes up: "thin" is not "thing".',
    words: ['[n]o', '[n]ame', 'te[n]', 'su[n]'],
  },
  {
    id: 'ng', sym: 'ŋ', kind: 'Voiced consonant',
    chips: ['Voice on', 'Back of the tongue', 'Through the nose'],
    how: 'Lift the back of your tongue to the soft part of the roof of your mouth, as for /k/, and hum through your nose.',
    ja: 'The tongue tip stays down. Do not add グ at the end: "sing", not "singu".',
    zh: 'The same as pinyin -ng. Do not add a /ɡ/ after it.',
    words: ['si[ng]', 'lo[ng]', 'thi[n]k', 'e[n]glish'],
  },
  {
    id: 'h', sym: 'h', kind: 'Unvoiced consonant',
    chips: ['Voice off', 'Open throat', 'Just breath'],
    how: 'Simply breathe out, with your mouth already shaped for the next vowel.',
    ja: 'Before /uː/, do not use your lips as for フ: "who" is not "foo". Before /iː/, keep it soft, without the hiss of ヒ.',
    zh: 'Softer than pinyin h in 喝 (hē). It is only breath — there is no scraping sound at the back of the mouth.',
    words: ['[h]at', '[h]ome', '[h]ouse', '[wh]o'],
  },
  {
    id: 'l', sym: 'l', kind: 'Voiced consonant',
    chips: ['Voice on', 'Tongue tip on the gum ridge', 'Air around the sides'],
    how: 'Press the tip of your tongue firmly on the ridge behind your top teeth and let your voice flow around the sides of your tongue. At the end of a word the tip still touches, and the back of the tongue rises (the "dark L").',
    ja: 'ラ行 is a quick tap. For /l/, press the tongue tip and hold it there. At the end of a word, do not say ル or オ: "school", not "sukūru".',
    zh: 'Start like pinyin l. At the end of a word the tongue tip must still go up — do not replace /l/ with "o" or drop it: "goal" is not "go".',
    words: ['[l]ight', '[l]ove', 'he[ll]o', 'schoo[l]'],
  },
  {
    id: 'r', sym: 'r', kind: 'Voiced consonant',
    chips: ['Voice on', 'Tongue curled, touching nothing', 'Lips rounded'],
    how: 'Curl the tip of your tongue up and back without touching anything, and round your lips a little.',
    ja: 'Your tongue must never touch the roof of your mouth (ラ行 taps it). Start with rounded lips, like a small ウ: "(u)right".',
    zh: 'Like pinyin r in 人 (rén) but smoother, with rounded lips. Keep it apart from /l/ and /w/.',
    words: ['[r]ed', '[r]ight', 've[r]y', 'g[r]een'],
  },
  {
    id: 'w', sym: 'w', kind: 'Voiced consonant',
    chips: ['Voice on', 'Lips tightly rounded', 'Glide'],
    how: 'Make a small, tight circle with your lips, then open them quickly into the next vowel.',
    ja: 'Rounder and stronger than ワ. Do not drop it before /ʊ/ and /uː/: "wood" is not ウッド.',
    zh: 'Like pinyin w. Your teeth must not touch your lip, or it becomes /v/.',
    words: ['[w]e', '[w]ater', '[w]ood', 'q[u]ick'],
  },
  {
    id: 'y', sym: 'j', kind: 'Voiced consonant',
    chips: ['Voice on', 'Tongue high, front', 'Glide'],
    how: 'Start with your tongue high, as for /iː/, then glide quickly into the next vowel.',
    ja: 'Do not drop it before /iː/ and /ɪ/: "year" is not "ear".',
    zh: 'Like pinyin y. Make it clearly before /ɪ/: "year" is not "ear".',
    words: ['[y]es', '[y]ou', '[y]ear', 'm[u]sic'],
  },
];

const tag = (list, group) => list.map((p) => ({ ...p, group }));

export const GROUPS = [
  { id: 'vowel', title: 'Vowels', hint: 'One steady mouth position' },
  { id: 'diphthong', title: 'Diphthongs', hint: 'Vowels that glide from one position to another' },
  { id: 'consonant', title: 'Consonants', hint: 'Sounds made by blocking or squeezing the air' },
];

export const PHONEMES = [
  ...tag(VOWELS, 'vowel'),
  ...tag(DIPHTHONGS, 'diphthong'),
  ...tag(CONSONANTS, 'consonant'),
];

export const phonemeById = (id) => PHONEMES.find((p) => p.id === id) ?? null;

/** The symbol to show for a phoneme in the chosen accent. */
export const symbolOf = (p, accent = 'uk') => (accent === 'us' && p.us ? p.us : p.sym);

const BY_SYMBOL = new Map();
for (const p of PHONEMES) {
  BY_SYMBOL.set(p.sym, p);
  if (p.us && !BY_SYMBOL.has(p.us)) BY_SYMBOL.set(p.us, p);
}
/** Find the lesson for an IPA symbol taken from a transcription. */
export const phonemeBySymbol = (sym) => BY_SYMBOL.get(sym) ?? null;

/** 's[ee]' -> { word: 'see', parts: [['s', false], ['ee', true]] } */
export function parseWord(marked) {
  const parts = [];
  for (const m of marked.matchAll(/\[([^\]]+)\]|([^[\]]+)/g)) {
    parts.push(m[1] ? [m[1], true] : [m[2], false]);
  }
  return { word: parts.map((p) => p[0]).join(''), parts };
}
