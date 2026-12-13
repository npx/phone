# phone

Learn the 44 sounds of English one by one — with the phonetic alphabet, example
words, and a microphone check — then train on words that are easy to confuse
(*pull / pool / poor*, *goal / goals*, *ghost / ghosts*).

Written for Japanese and Chinese speakers: every sound has advice for both
languages, and the challenges target their typical mix-ups.

## Run it

```sh
npm start          # http://localhost:5173
npm test           # data check + unit tests
```

There is no build step and no dependency: it is plain HTML, CSS and JavaScript
modules. `npm start` only runs a small static server (`tools/serve.mjs`).

**On a phone** the microphone needs HTTPS. Put the folder on any static host
(GitHub Pages, Netlify, Cloudflare Pages, …) and open that address.

## What is in it

| Screen | What it does |
| --- | --- |
| **Sounds** | The chart of 44 phonemes with progress. |
| **Lesson** | One sound: how to make it, tips for Japanese / Chinese speakers, four practice words with listen, slow and microphone buttons. Three correct words mark the sound as learned. |
| **Challenges** | 25 sets of similar words. *Listen*: hear a word, choose which one it was. *Speak*: say the highlighted word and see which word the app heard. |
| **Settings** | British or American accent, first language, voice. |

## How the pronunciation check works

The browser's speech recognition (`SpeechRecognition`, in Chrome, Edge and
Safari) turns the learner's speech into text. `js/score.js` then decides:

- the first guess is the target word → **perfect**
- the target is among the guesses → **good**
- the first guess is a known rival (*pull* for *pool*) → **not yet**, and the two
  transcriptions are compared sound by sound: "You said /ʊ/ where the word
  needs /uː/", "The final /z/ is missing", "You added an extra vowel, /ə/".

Homophones count as correct (*see* = *sea*, *poor* = *pour*).

Limits worth knowing:

- It recognises **words**, not sounds. A wrong sound is only caught when it
  produces a different word, which is why the challenges use minimal pairs.
- Recognisers are trained to guess the likely word, so they forgive some
  accent. A learner can pass with an imperfect sound.
- Firefox has no speech recognition; there the app still teaches and plays the
  words, and sounds are marked as learned by hand.
- Chrome sends the audio to Google to recognise it; Safari sends it to Apple.

### As a Claude artifact

The app can also be published as a Claude artifact. There the page runs in a
sandboxed frame where the browser's microphone API is blocked, so
`js/speech.js` switches to the platform's `dictation` capability (and to its
`tts` voice when the browser has no English voice). Dictation returns one
transcript instead of several guesses, works only in Chromium browsers and the
Claude desktop app, and is not offered to viewers outside the owner's
organisation. For students, host the folder on an HTTPS static host instead.

To republish, send `index.html`, `css/` and `js/` — not `tools/` or `tests/`.

`js/speech.js` is the only file that touches the speech APIs, so a
phoneme-level scorer (for example a cloud pronunciation-assessment service)
can replace `listen()` later without changing the screens.

## Where things are

```
index.html
css/styles.css
js/app.js               router
js/speech.js            text to speech + speech recognition
js/score.js             verdicts and sound-by-sound feedback (pure, tested)
js/practice.js          listen buttons, microphone button, feedback box
js/store.js             settings and progress (localStorage)
js/views/               chart, lesson, challenges, settings
js/data/phonemes.js     the 44 sounds, tips and practice words
js/data/contrasts.js    the challenges
js/data/lexicon.js      every word: British IPA, American IPA, homophones
tools/check-data.mjs    checks that the data is consistent
```

## Adding content

1. Add the words to `js/data/lexicon.js` (British IPA, American IPA if it
   differs, and any homophones a recogniser might return).
2. Use them in a lesson (`phonemes.js`) or a challenge (`contrasts.js`).
3. Run `npm test`. It reports unknown words, unknown IPA symbols and lesson
   words that do not contain their sound.

Avoid words with two pronunciations (*read*, *live*, *lead*, *bow*): the
computer voice cannot know which one is meant.
