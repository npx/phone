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

There is no build step: it is plain HTML, CSS and JavaScript modules.
`npm start` only runs a small static server (`tools/serve.mjs`). The one thing
loaded from outside is the on-device speech model, where it is used (see below).

**On a phone** the microphone needs HTTPS. Put the folder on any static host
(GitHub Pages, Netlify, Cloudflare Pages, …) and open that address.

## Install it, use it offline

The app is a progressive web app. On an iPhone or iPad: Share → *Add to Home
Screen*. In Chrome or Edge: *Install app* in the menu or the address bar.

A service worker (`sw.js`) keeps a copy on the device:

- **The app itself** is stored on the first visit, as one set of files per
  version. It then opens without a connection.
- **The recorded words** (3.7 MB) are fetched in the background a few seconds
  after the app has started, the chosen accent first.
- **The speech library** is stored the first time the on-device model is used;
  the model itself is kept by the library. On an iPhone the pronunciation check
  therefore works offline after it has been used once online. The browser's
  own recogniser (Chrome, Edge) needs a connection.

**On every deploy, change `VERSION` in `sw.js` and in `js/speech.js`**
(`npm test` compares them). Without that, phones keep showing the old files.
With it, the new version is stored in the background and shown the next time
the user opens a screen. A new file of the app also goes into `FILES` in
`sw.js`; `npm test` reports one that is missing.

Put `sw.js` on the server last, when the other files are already there: a
phone that sees the new `sw.js` fetches all files at once and keeps what it
got until the next version.

On `localhost` the service worker is off, so that an edited file shows up at
once. Open `http://localhost:5173/?offline` to try it there.

## What is in it

| Screen | What it does |
| --- | --- |
| **Sounds** | The chart of 44 phonemes with progress. |
| **Lesson** | One sound: how to make it, tips for Japanese / Chinese speakers, four practice words with listen, slow and microphone buttons. Three correct words mark the sound as learned. |
| **Challenges** | 26 sets of similar words. *Listen*: hear a word, choose which one it was. *Speak*: say the highlighted word and see which word the app heard. |
| **Settings** | British or American accent, first language, backup voice. |

## How the words are spoken

Every word has a short recording per accent in `audio/uk` and `audio/us`.
They are generated with [Kokoro](https://github.com/hexgrad/kokoro), an open
text-to-speech model (voices *George* and *Bella*), from the phonetic spelling
in the lexicon, by `tools/make-clips.mjs`. Kokoro garbles a word that it has to
say alone, so the script lets it say "The word is: tile." and cuts the word out
at the pause; a speech recogniser then listens to every clip. The *slow* button
plays the same clip at 65 % speed.

If a recording cannot be played, the browser's own voice reads the word. On a
phone that voice is poor at single words, which is why the recordings exist.

## How the pronunciation check works

The learner's speech is turned into text by one of two engines:

- **The browser** (`SpeechRecognition`): Chrome, Edge, and Safari on a Mac.
  Nothing to download; the browser sends the audio to its speech service.
- **This device**: the app records the word itself (`js/recorder.js`, which
  also finds where the word starts and ends and drives the level ring on the
  microphone button) and a small Whisper model in a web worker
  (`js/asr-worker.js`) turns it into ranked guesses. Used on iPhone and iPad,
  where `SpeechRecognition` goes deaf after the first word
  ([WebKit bug 321436](https://bugs.webkit.org/show_bug.cgi?id=321436)), and
  in browsers without it, such as Firefox. The first check downloads about
  50 MB ([transformers.js](https://github.com/huggingface/transformers.js) from
  jsDelivr, `whisper-tiny.en` from Hugging Face); the browser keeps it. The
  recording stays on the device. Where both engines exist, Settings offers
  the choice.

`js/score.js` then decides:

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
- With the browser's engine, Chrome sends the audio to Google and Safari sends
  it to Apple.
- The on-device model is small. On 43 recordings of single words by native
  speakers it accepted 40; expect it to mishear a clear word now and then
  (*goal* as *go*, *pool* as *cool*).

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
manifest.webmanifest    name, colours and icons for the installed app
sw.js                   service worker: the copy of the app kept on the device
icons/                  app icons, drawn by tools/make-icons.mjs
css/styles.css
js/app.js               router
js/offline.js           starts the service worker, stores the recorded words
js/speech.js            plays the recorded words, text to speech, and the choice of speech-to-text engine
js/recorder.js          records one word from the microphone
js/recorder-worklet.js  hands the microphone's samples to the page
js/audio.js             loudness, start and end of the word, resampling (pure, tested)
js/recognizer.js        talks to the worker below
js/asr-worker.js        the Whisper model, in a web worker
js/score.js             verdicts and sound-by-sound feedback (pure, tested)
js/practice.js          listen buttons, microphone button, feedback box
js/store.js             settings and progress (localStorage)
js/views/               chart, lesson, challenges, settings
js/data/phonemes.js     the 44 sounds, tips and practice words
js/data/contrasts.js    the challenges
js/data/lexicon.js      every word: British IPA, American IPA, homophones
audio/uk, audio/us      one recording per word and accent
tools/check-data.mjs    checks that the data is consistent
tools/make-clips.mjs    generates the recordings (needs extra libraries, see the file)
tools/make-icons.mjs    draws the app icons
```

## Adding content

1. Add the words to `js/data/lexicon.js` (British IPA, American IPA if it
   differs, and any homophones a recogniser might return).
2. Use them in a lesson (`phonemes.js`) or a challenge (`contrasts.js`).
3. Run `npm test`. It reports unknown words, unknown IPA symbols, lesson
   words that do not contain their sound, and words without a recording.
4. Make the recordings for the new words with `tools/make-clips.mjs`. Until
   then the browser's voice reads them.

Avoid words with two pronunciations (*read*, *live*, *lead*, *bow*): the
backup voice cannot know which one is meant.
