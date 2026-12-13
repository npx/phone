// Settings and progress, kept in localStorage.

const SETTINGS_KEY = 'phone.settings';
const PROGRESS_KEY = 'phone.progress';

function load(key, defaults) {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(key) || '{}') };
  } catch {
    return { ...defaults };
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or a full disk: the app still works, it just forgets.
  }
}

/**
 * accent: 'uk' | 'us'   l1: 'ja' | 'zh' | 'both'   voice: voiceURI or ''
 * engine: 'auto' | 'browser' | 'device' (who turns speech into text, see speech.js)
 * modelLoaded: the speech model has been downloaded to this device before
 */
export const settings = load(SETTINGS_KEY, { accent: 'uk', l1: 'both', voice: '', setupDone: false, engine: 'auto', modelLoaded: false });

export function saveSettings(patch) {
  Object.assign(settings, patch);
  save(SETTINGS_KEY, settings);
}

const emptyProgress = () => ({ words: {}, learned: {}, best: {} });
export const progress = load(PROGRESS_KEY, emptyProgress());
const persist = () => save(PROGRESS_KEY, progress);

const RANK = { good: 1, perfect: 2 };

/** Remember the best result for one practice word of a sound. */
export function markWord(phonemeId, word, verdict) {
  const key = `${phonemeId}:${word}`;
  if ((RANK[verdict] ?? 0) > (RANK[progress.words[key]] ?? 0)) {
    progress.words[key] = verdict;
    persist();
  }
}

export const wordStatus = (phonemeId, word) => progress.words[`${phonemeId}:${word}`] ?? null;

export const isLearned = (phonemeId) => !!progress.learned[phonemeId];

export const isStarted = (phonemeId) =>
  Object.keys(progress.words).some((key) => key.startsWith(`${phonemeId}:`));

export function setLearned(phonemeId, learned) {
  if (learned) progress.learned[phonemeId] = true;
  else delete progress.learned[phonemeId];
  persist();
}

/** Best score of a challenge; key is `${challengeId}:listen` or `:speak`. */
export const bestOf = (key) => progress.best[key] ?? null;

export function saveBest(key, score, total) {
  const old = progress.best[key];
  if (!old || score / total > old.score / old.total) {
    progress.best[key] = { score, total };
    persist();
  }
}

export function resetProgress() {
  Object.assign(progress, emptyProgress());
  persist();
}
