// Addresses of the screens. They are plain "#name" hashes (letters, digits and
// hyphens only) so that they also work when the app is embedded as a Claude artifact.

export const to = {
  home: '#sounds',
  sound: (id) => `#sound-${id}`,
  challenges: '#challenges',
  challenge: (id, mode = 'listen') => `#challenge-${id}${mode === 'speak' ? '-speak' : ''}`,
  settings: '#options',
};
