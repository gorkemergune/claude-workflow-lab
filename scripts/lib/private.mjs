// Things that must not be published by accident. The list can't recognise everything.

export const PRIVATE = [
  [/\/(?:Users|home)\/[A-Za-z0-9._-]+/, 'a personal folder path'],
  [/[A-Za-z]:\\+Users\\+[A-Za-z0-9._-]+/, 'a personal folder path'],
  [/sk-ant-[A-Za-z0-9_-]{8,}/, 'an API key or token'],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}/, 'an email address'],
]

// Results from contributors describe private projects, so they are checked more strictly.
export const PRIVATE_IN_RESULTS = [
  ...PRIVATE,
  [/\b(?:sk|pk|rk)[-_](?!ant-)[\w-]{16,}|\bgh[a-z]_\w{16,}|\bgithub_pat_\w+|\bglpat-[\w-]+|\bAKIA[A-Z0-9]{12,}|\bxox[a-z]-[\w-]+|\beyJ[\w-]{10,}\.|-----BEGIN/, 'a key or token'],
  [/\b[a-z][a-z0-9+.-]*:\/\/|\bwww\./i, 'a link'],
]
