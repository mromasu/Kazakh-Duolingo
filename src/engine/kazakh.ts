/** Kazakh word building: vowel harmony, consonant assimilation, cases, possessives, tenses. */
export type Person = '1sg' | '2sg' | '2pol' | '3' | '1pl'
export type Case = 'nom' | 'gen' | 'dat' | 'acc' | 'loc' | 'abl' | 'ins'
export type Tense =
  | 'presfut' | 'now' | 'past' | 'perfect' | 'want' | 'need' | 'can' | 'cannot' | 'if'
  | 'lets' | 'usedto' | 'intend' | 'would' | 'hearsay' | 'imper'

const BACK = 'аоұыуюяё'
const FRONT = 'әөүіеэи'
const VOWELS = 'аәеэоөұүыіяюё'
/** Words whose endings do not follow their last vowel. Extend this list when a checker finds more. */
const FORCE_FRONT = new Set(['банк', 'спектакль', 'факультет', 'такси', 'кию', 'сүю'])
const FORCE_BACK = new Set(['тарих', 'қазір'])
const DROP: Record<string, string> = {
  халық: 'халқ', ауыз: 'ауз', мұрын: 'мұрн', мойын: 'мойн', қарын: 'қарн', әріп: 'әрп', орын: 'орн',
}
const NO_VOICE = new Set(['банк', 'парк', 'ескерткіш'])

const lastWord = (w: string) => w.split(/[\s-]/).pop()!
export const isVowel = (c: string) => VOWELS.includes(c)

/** true = back ("thick") word, false = front ("thin") word */
export function isBack(word: string): boolean {
  const w = lastWord(word.toLowerCase())
  if (FORCE_FRONT.has(w)) return false
  if (FORCE_BACK.has(w)) return true
  const cs = [...w]
  for (let i = cs.length - 1; i >= 0; i--) {
    // у and и are glides in Kazakh spelling: look past them if another vowel decides
    if ((cs[i] === 'у' || cs[i] === 'и') && cs.slice(0, i).some(c => (BACK + FRONT).includes(c) && c !== 'у' && c !== 'и')) {
      const nativeGlide = i === cs.length - 1 || cs[i] === 'у' && isVowel(cs[i - 1] ?? '')
      if (nativeGlide) continue
    }
    if (BACK.includes(cs[i])) return true
    if (FRONT.includes(cs[i])) return false
  }
  return true
}
type Cls = 'vowel' | 'glide' | 'l' | 'zh' | 'nasal' | 'voiceless'
export function endClass(word: string): Cls {
  const w = word.toLowerCase().replace(/ь$/, '')
  const c = w.slice(-1)
  if (isVowel(c)) return 'vowel'
  if ('рйуи'.includes(c)) return 'glide'
  if (c === 'л') return 'l'
  if ('зж'.includes(c)) return 'zh'
  if ('мнң'.includes(c)) return 'nasal'
  return 'voiceless'
}
const h = (back: boolean, b: string, f: string) => (back ? b : f)

export function plural(n: string) {
  const c = endClass(n)
  const on = c === 'vowel' || c === 'glide' ? 'л' : c === 'voiceless' ? 'т' : 'д'
  return n + on + h(isBack(n), 'ар', 'ер')
}

export function caseSuffix(n: string, k: Case, poss?: Person): string {
  const b = isBack(n), c = endClass(n)
  const i = h(b, 'ы', 'і'), a = h(b, 'а', 'е')
  if (poss === '3') {
    return { nom: '', gen: 'н' + i + 'ң', dat: 'н' + a, acc: 'н', loc: 'нд' + a, abl: 'н' + a + 'н', ins: 'мен' }[k]
  }
  if ((poss === '1sg' || poss === '2sg') && k === 'dat') return a
  switch (k) {
    case 'nom': return ''
    case 'gen': return (c === 'voiceless' ? 'т' : c === 'vowel' || c === 'nasal' ? 'н' : 'д') + i + 'ң'
    case 'dat': return c === 'voiceless' ? h(b, 'қа', 'ке') : h(b, 'ға', 'ге')
    case 'acc': return (c === 'voiceless' ? 'т' : c === 'vowel' ? 'н' : 'д') + i
    case 'loc': return (c === 'voiceless' ? 'т' : 'д') + a
    case 'abl': return (c === 'voiceless' ? 'т' : c === 'nasal' ? 'н' : 'д') + a + 'н'
    case 'ins': return c === 'voiceless' ? 'пен' : c === 'zh' ? 'бен' : 'мен'
  }
}
export const withCase = (n: string, k: Case, poss?: Person) => n + caseSuffix(n, k, poss)

/** Stem used before a possessive: кітап → кітаб-, халық → халқ- */
export function possStem(n: string) {
  const w = lastWord(n)
  if (DROP[w]) return n.slice(0, n.length - w.length) + DROP[w]
  if (NO_VOICE.has(w)) return n
  return n.replace(/п$/, 'б').replace(/қ$/, 'ғ').replace(/к$/, 'г')
}
export function possSuffix(n: string, p: Person): string {
  const i = h(isBack(n), 'ы', 'і')
  const v = endClass(n) === 'vowel'
  const z = v ? '' : i
  return { '1sg': z + 'м', '2sg': z + 'ң', '2pol': z + 'ң' + i + 'з', '3': v ? 'с' + i : i, '1pl': z + 'м' + i + 'з' }[p]
}
export const withPoss = (n: string, p: Person) =>
  (endClass(n) === 'vowel' ? n : possStem(n)) + possSuffix(n, p)

/** "I am …" endings */
export function copulaSuffix(w: string, p: Person): string {
  const b = isBack(w), c = endClass(w), i = h(b, 'ы', 'і')
  const m = c === 'voiceless' ? 'п' : c === 'zh' ? 'б' : 'м'
  return { '1sg': m + i + 'н', '2sg': 'с' + i + 'ң', '2pol': 'с' + i + 'з', '3': '', '1pl': m + i + 'з' }[p]
}
export const copula = (w: string, p: Person) => w + copulaSuffix(w, p)

export function questionParticle(w: string) {
  const c = endClass(w)
  const on = c === 'voiceless' ? 'п' : c === 'zh' || c === 'nasal' ? 'б' : 'м'
  return on + h(isBack(w), 'а', 'е')
}

// ---------- verbs ----------
const STEMS: Record<string, string> = {
  оқу: 'оқы', есту: 'есті', ренжу: 'ренжі', қорқу: 'қорық', кию: 'ки', еру: 'ері', тану: 'таны', жуу: 'жу',
}
/** Dictionary form in -у → stem */
export function stem(inf: string): string {
  const parts = inf.split(' ')
  const w = parts.pop()!
  let s = STEMS[w]
  if (!s) {
    s = w.endsWith('ю') ? w.slice(0, -1) + 'й' : w.replace(/у$/, '')
    s = s.replace(/г$/, 'к').replace(/ғ$/, 'қ').replace(/б$/, 'п')
  }
  return [...parts, s].join(' ')
}
const V = (s: string) => isVowel(s.slice(-1)) || s.slice(-2) === 'ки'
const VOICED: Record<string, string> = { п: 'б', к: 'г', қ: 'ғ' }
function voiced(s: string) {
  if (s.endsWith('қорық')) return s.slice(0, -5) + 'қорқ'
  return s.replace(/[пкқ]$/, c => VOICED[c])
}
/** stem + а/е/й: бар→бара, оқы→оқи, істе→істей, той→тоя */
export function converbA(s: string): string {
  const b = isBack(s)
  if (s.endsWith('ки')) return s + 'е'
  if (/[ыі]$/.test(s)) return s.slice(0, -1) + 'и'
  if (isVowel(s.slice(-1))) return s + 'й'
  if (s.endsWith('й')) return b ? s.slice(0, -1) + 'я' : s + 'е'
  return voiced(s) + h(b, 'а', 'е')
}
/** stem + -ып/-іп/-п */
export function converbP(s: string): string {
  if (s.endsWith('ки')) return s + 'іп'
  if (isVowel(s.slice(-1))) return s + 'п'
  const i = h(isBack(s), 'ы', 'і')
  if (s.endsWith('п')) return s.slice(0, -1) + 'у' + i + 'п'
  return voiced(s) + i + 'п'
}
export function negStem(s: string): string {
  const c = endClass(s), b = isBack(s)
  const on = V(s) ? 'м' : c === 'voiceless' ? 'п' : c === 'nasal' || c === 'zh' ? 'б' : 'м'
  return s + on + h(b, 'а', 'е')
}
/** Personal endings after -а/-й, -ған, -атын, -мақ, -ып */
function long(s: string, p: Person, third = ''): string {
  return p === '3' ? s + third : copula(s, p)
}
/** Personal endings after -ды and -са */
function short(s: string, p: Person): string {
  const b = isBack(s), i = h(b, 'ы', 'і')
  return s + { '1sg': 'м', '2sg': 'ң', '2pol': 'ң' + i + 'з', '3': '', '1pl': h(b, 'қ', 'к') }[p]
}
export function participle(s: string) {
  const vl = !V(s) && endClass(s) === 'voiceless'
  return s + (vl ? h(isBack(s), 'қан', 'кен') : h(isBack(s), 'ған', 'ген'))
}
export function habitual(s: string) {
  return converbA(s) + h(isBack(s), 'тын', 'тін')
}
export function aorist(s: string) {
  if (s.endsWith('ки')) return s + 'ер'
  if (isVowel(s.slice(-1))) return s + 'р'
  if (s.endsWith('й') && isBack(s)) return s.slice(0, -1) + 'яр'
  return voiced(s) + h(isBack(s), 'ар', 'ер')
}
export function infinitive(s: string) {
  if (s.endsWith('ки')) return s + 'ю'
  if (/[ыі]$/.test(s)) return s.slice(0, -1) + 'у'
  if (s.endsWith('й')) return s.slice(0, -1) + 'ю'
  return voiced(s) + 'у'
}

/** Conjugate from the dictionary form. */
export function conjugate(inf: string, t: Tense, p: Person, neg = false): string {
  const s = stem(inf), b = isBack(s), i = h(b, 'ы', 'і'), a = h(b, 'а', 'е')
  const n = negStem(s)
  switch (t) {
    case 'presfut': {
      const c = converbA(neg ? n : s)
      return p === '3' ? c + 'д' + i : c + personLong(c, b, p)
    }
    case 'now': {
      const aux = /(^| )(бар|кел|апар|әкел)$/.test(s) ? converbA(s) : converbP(s)
      if (/(^| )жат$/.test(s)) return copula(s + 'ыр', p)
      return aux + ' ' + copula(neg ? 'жатқан жоқ' : 'жатыр', p)
    }
    case 'past': {
      const x = neg ? n : s
      return short(x + (!V(x) && endClass(x) === 'voiceless' ? 'т' : 'д') + i, p)
    }
    case 'perfect': return long(participle(neg ? n : s), p)
    case 'want': return withPoss(desire(s), p) + (neg ? ' келмейді' : ' келеді')
    case 'need': return withPoss(infinitive(s), p) + (neg ? ' керек емес' : ' керек')
    case 'can': return converbA(s) + ' ' + conjugate('алу', 'presfut', p)
    case 'cannot': return converbA(s) + ' ' + conjugate('алу', 'presfut', p, true)
    case 'if': return short((neg ? n : s) + 'с' + a, p)
    case 'lets': {
      const x = neg ? n : s
      if (/[ыі]$/.test(x)) return x.slice(0, -1) + 'и' + h(b, 'ық', 'ік')
      if (V(x) && !x.endsWith('ки')) return x + h(b, 'йық', 'йік')
      if (x.endsWith('й') && b) return x.slice(0, -1) + 'яйық'
      return (x.endsWith('ки') ? x : voiced(x)) + h(b, 'айық', 'ейік')
    }
    case 'usedto': return long(habitual(neg ? n : s), p)
    case 'intend': {
      const c = endClass(s)
      const on = V(s) ? 'м' : c === 'voiceless' ? 'п' : c === 'nasal' || c === 'zh' ? 'б' : 'м'
      const x = s + on + h(b, 'ақ', 'ек')
      return neg ? x + ' ' + copula('емес', p) : copula(x, p)
    }
    case 'would': return (neg ? n + 'с' : aorist(s)) + ' ' + short('еді', p)
    case 'hearsay': {
      const x = converbP(neg ? n : s)
      return p === '3' ? x + 'т' + i : copula(x, p)
    }
    case 'imper': {
      const x = neg ? n : s
      if (/[ыі]$/.test(x) || (isVowel(x.slice(-1)))) return x + 'ң' + i + 'з'
      return (x.endsWith('ки') ? x : voiced(x)) + i + 'ң' + i + 'з'
    }
  }
}
function personLong(_c: string, b: boolean, p: Person) {
  const i = h(b, 'ы', 'і')
  return { '1sg': 'м' + i + 'н', '2sg': 'с' + i + 'ң', '2pol': 'с' + i + 'з', '3': '', '1pl': 'м' + i + 'з' }[p]
}
function desire(s: string) {
  const vl = !V(s) && endClass(s) === 'voiceless'
  return s + (vl ? h(isBack(s), 'қы', 'кі') : h(isBack(s), 'ғы', 'гі'))
}
export const gerund = (inf: string) => inf
/** Split a noun form into pieces for Word Forge */
export function forge(noun: string, o: { plural?: boolean; poss?: Person; kase?: Case }): string[] {
  const parts = [noun]
  let w = noun
  if (o.plural) { const p = plural(w); parts.push(p.slice(w.length)); w = p }
  if (o.poss) {
    const p = withPoss(w, o.poss), suf = possSuffix(w, o.poss)
    parts[parts.length - 1] = parts.length === 1 ? p.slice(0, p.length - suf.length) : parts[parts.length - 1]
    parts.push(suf); w = p
  }
  if (o.kase && o.kase !== 'nom') parts.push(caseSuffix(w, o.kase, o.poss))
  return parts
}
