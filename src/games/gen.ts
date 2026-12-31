import { CHATS, SENTENCES, SENTENCES as ALL, WORDS, byKk, isLetter, sentencesOf, type Sentence, type Word } from '../data'
import { STEPS, stepIndex } from '../data/grammar'
import * as K from '../engine/kazakh'
import type { Person, Tense } from '../engine/kazakh'
import { knownWords, pick, shuffle, type Rng, type Round } from '../core/planner'
import { strength, type Save } from '../core/store'

export interface Ctx { save: Save; round: Round; r: Rng }
export const gid = (step: string) => 'g:' + step

// ---------- shared questions ----------
export interface ChoiceQ { kind: 'choice'; label: string; prompt: string; promptKk: boolean; en?: string; emoji?: string; options: string[]; optionsKk: boolean; answer: number; ids: string[]; say?: string; note?: string; slip?: string }
export interface SpellQ { kind: 'spell'; label: string; prompt: string; emoji?: string; answer: string; tiles: string[] | null; ids: string[] }
export type Q = ChoiceQ | SpellQ

const uniq = <X,>(a: X[]) => [...new Set(a)]
const senses = (w: Word) => w.en.toLowerCase().replace(/\([^)]*\)/g, '').split(/[;,]/).map(x => x.trim()).filter(Boolean)
const clash = (a: Word, b: Word) => a.kk === b.kk || senses(a).some(x => senses(b).includes(x))

export function distractors(w: Word, n: number, r: Rng, pool: Word[] = WORDS): Word[] {
  const at = stepIndex(w.step)
  const same = pool.filter(x => x.id !== w.id && isLetter(x) === isLetter(w) && x.pos === w.pos && !clash(x, w))
  const near = same.filter(x => Math.abs(stepIndex(x.step) - at) <= 5)
  const out: Word[] = []
  for (const x of [...shuffle(near, r), ...shuffle(same, r), ...shuffle(WORDS.filter(x => isLetter(x) === isLetter(w) && x.id !== w.id && !clash(x, w)), r)]) {
    if (out.length === n) break
    if (!out.some(y => clash(x, y) || x.short === y.short)) out.push(x)
  }
  return out
}
export function wordChoice(w: Word, r: Rng, toKk = r() < 0.5): ChoiceQ {
  const opts = shuffle([w, ...distractors(w, 3, r)], r)
  const letter = isLetter(w)
  return {
    kind: 'choice', label: letter ? (toKk ? 'Which letter sounds like this?' : 'How does this letter sound?') : toKk ? 'Which word is it?' : 'What does it mean?', prompt: toKk ? w.short : w.kk, promptKk: !toKk,
    emoji: toKk ? w.e : undefined, options: opts.map(x => (toKk ? x.kk : x.short)), optionsKk: toKk, answer: opts.indexOf(w), ids: [w.id], say: w.kk,
  }
}
export const typeable = (w: Word) => !isLetter(w) && !/[?!.\s]/.test(w.kk) && w.kk.length > 1
export function spell(w: Word, r: Rng, type: boolean): SpellQ {
  const extra = shuffle([...'аәеоөұүыіқкғгңнлрст'].filter(c => !w.kk.includes(c)), r).slice(0, w.kk.length > 7 ? 2 : 3)
  return { kind: 'spell', label: type ? 'Type it in Kazakh' : 'Build the word', prompt: w.short, emoji: w.e, answer: w.kk, tiles: type ? null : shuffle([...w.kk, ...extra], r), ids: [w.id] }
}
/** Recognise first, then build, then type */
export function wordQ(c: Ctx, w: Word): Q {
  const lvl = strength(c.save, w.id)
  if (lvl === 0 || !typeable(w)) return wordChoice(w, c.r)
  return spell(w, c.r, lvl === 2)
}
export function gapQ(s: Sentence, r: Rng, all = false): ChoiceQ {
  const opts = shuffle(uniq([s.right, ...(all ? s.wrong : s.wrong.slice(0, 2)), ...s.other]), r)
  return { kind: 'choice', label: 'Complete the sentence', prompt: s.before + '___' + s.after, promptKk: true, en: s.en, options: opts, optionsKk: true, answer: opts.indexOf(s.right), ids: [gid(s.step)], say: s.text, slip: s.id }
}
export function sentencesFor(c: Ctx, n: number, ok: (s: Sentence) => boolean = () => true): Sentence[] {
  const steps = c.round.steps.length ? c.round.steps : STEPS.slice(Math.max(c.save.start, c.round.top - 3), c.round.top + 1)
  const piles = steps.map(s => shuffle(sentencesOf(s).filter(ok), c.r)).filter(p => p.length)
  const out: Sentence[] = []
  for (let i = 0; out.length < n && piles.some(p => p.length > i); i++) for (const p of piles) if (p[i] && out.length < n) out.push(p[i])
  if (out.length < n) out.push(...shuffle(ALL.filter(s => stepIndex(s.step) <= c.round.top && ok(s) && !out.includes(s)), c.r).slice(0, n - out.length))
  return shuffle(out, c.r)
}
const gaps = (c: Ctx, n: number) => sentencesFor(c, n).map(s => gapQ(s, c.r))
/** Words this round must practise: new ones first, then due ones, topped up from words already met */
export function roundWords(c: Ctx, n: number, ok: (w: Word) => boolean = () => true): Word[] {
  const must = uniq([...c.round.fresh, ...c.round.words]).filter(ok)
  const fill = shuffle(knownWords(c.save, c.round.top).filter(w => ok(w) && !must.includes(w)), c.r)
  const more = shuffle(WORDS.filter(w => !isLetter(w) && ok(w) && !must.includes(w) && !fill.includes(w) && stepIndex(w.step) <= c.round.top + 6), c.r)
  return [...must, ...fill, ...more].slice(0, n)
}
/** Words a scene game cannot stage itself still get asked */
export function leftovers(c: Ctx, done: Word[], max: number): Q[] {
  return uniq([...c.round.fresh, ...c.round.words]).filter(w => !done.includes(w)).slice(0, max).map(w => wordQ(c, w))
}

// ---------- nouns with safe English plurals ----------
const THINGS: Record<string, [string, string]> = Object.fromEntries(`кітап book|дәптер notebook|қалам pen|үй house|бөлме room|есік door|терезе window|үстел table|орындық chair|кілт key|шам lamp|сурет picture|телефон telephone|дос friend|көрші neighbour|бала child children|қала city cities|ауыл village|дүкен shop|мектеп school|машина car|билет ticket|көйлек shirt|сөмке bag|ит dog|мысық cat|жылқы horse|гүл flower|ағаш tree|сөз word|сұрақ question|жауап answer|сабақ lesson|кесе cup|қасық spoon|пышақ knife knives|хат letter|мұғалім teacher|дәрігер doctor|қонақ guest|ән song|сыйлық gift|туыс relative|әріптес colleague|аға elder_brother|әпке elder_sister`.split('|').map(x => { const [k, a, b] = x.split(' '); return [k, [a.replace('_', ' '), (b ?? a + 's').replace('_', ' ')]] }))
export const thingWord = (w: Word) => !!THINGS[w.kk]
const LIVING = new Set('дос көрші бала ит мысық жылқы мұғалім дәрігер қонақ туыс әріптес аға әпке'.split(' '))
const MY: Record<Person, string> = { '1sg': 'my', '2sg': 'your', '2pol': 'your (polite)', '3': 'his', '1pl': 'our' }

// ---------- Ending Storm ----------
export interface Drop { show: string; en: string; options: string[]; answer: number; full: string; ids: string[]; steps: string }
interface Rule { ask: string; set: string[]; words: (r: Rng) => string; form: (w: string) => string; q?: boolean }
const PEOPLE = 'мұғалім дәрігер студент оқушы инженер қазақ дос көрші сатушы жүргізуші қонақ'.split(' ')
const PLACES = 'мектеп қала дүкен базар ауыл үй банк саябақ аурухана кітапхана көше вокзал әуежай университет тау өзен көл'.split(' ')
const OBJ = 'кітап нан су шай алма хат есік сөз билет ет сүт көйлек сурет кілт терезе тұз'.split(' ')
const RIDES = 'автобус машина пойыз ұшақ такси велосипед метро дос бала қыз әке'.split(' ')
const ANY = [...PEOPLE, ...PLACES, ...OBJ].filter(w => !['су', 'шай', 'тұз', 'ет', 'сүт'].includes(w))
const caseRule = (ask: string, k: K.Case, set: string, pool: string[]): Rule => ({ ask, set: set.split(' '), words: r => pick(pool, r), form: w => K.withCase(w, k) })
const RULES: Record<string, Rule> = {
  'A1.0': { ask: 'Thick or thin?', set: ['thick · а о ұ ы', 'thin · ә ө ү і е'], words: r => pick([...PLACES, ...OBJ, ...PEOPLE].filter(w => !['банк', 'студент', 'су', 'такси'].includes(w)), r), form: w => (K.isBack(w) ? 'thick · а о ұ ы' : 'thin · ә ө ү і е') },
  'A1.2': { ask: '"I am a ..."', set: 'мын мін пын пін бын бін'.split(' '), words: r => pick(PEOPLE, r), form: w => K.copula(w, '1sg') },
  'A1.3': { ask: 'Make it a question', set: 'ма ме ба бе па пе'.split(' '), words: r => pick([...PEOPLE, 'жақсы', 'үлкен', 'қымбат', 'арзан', 'қиын', 'оңай', 'жаңа', 'ескі', 'алыс'], r), form: w => w + ' ' + K.questionParticle(w), q: true },
  'A1.5': { ask: 'More than one', set: 'лар лер дар дер тар тер'.split(' '), words: r => pick(ANY, r), form: K.plural },
  'A1.6': caseRule('"in" or "at"', 'loc', 'да де та те', PLACES),
  'A1.8': caseRule('going to ...', 'dat', 'ға ге қа ке', PLACES),
  'A1.11': caseRule('coming from ...', 'abl', 'дан ден тан тен нан нен', PLACES),
  'A1.11b': caseRule('by or with ...', 'ins', 'мен бен пен', RIDES),
  'A1.12': caseRule('the thing you act on', 'acc', 'ды ді ты ті ны ні', OBJ),
  'A1.13': caseRule('of the ...', 'gen', 'ның нің дың дің тың тің', [...PEOPLE, ...PLACES]),
  'B1.10': { ask: 'when ... (did it)', set: 'ғанда генде қанда кенде'.split(' '), words: r => pick('бару келу айту кету көру алу беру жазу ішу қайту ашу отыру'.split(' '), r), form: w => K.withCase(K.participle(K.stem(w)), 'loc') },
}
export function storm(c: Ctx, n = 12): Drop[] {
  const steps = c.round.steps.filter(s => RULES[s])
  const keys = steps.length ? steps : ['A1.0']
  const out: Drop[] = []
  for (let i = 0; i < n * 4 && out.length < n; i++) {
    const step = keys[Math.floor((out.length / n) * keys.length)]
    const rule = step === 'A1.11' && c.r() < 0.4 ? RULES['A1.11b'] : RULES[step]
    const w = rule.words(c.r)
    if (out.slice(-5).some(d => d.show === w || d.full.startsWith(w))) continue
    const verb = step === 'B1.10', base = verb ? K.stem(w) : w
    const full = rule.form(w)
    const right = step === 'A1.0' ? full : full.slice(base.length).trim()
    const rest = shuffle(rule.set.filter(x => x !== right), c.r)
    // keep the closest rival: same consonant, other vowel
    const rival = rest.find(x => x[0] === right[0]) ?? rest[0]
    const options = step === 'A1.0' ? rule.set : rule.set.filter(x => [right, ...uniq([rival, ...rest]).filter(Boolean).slice(0, 3)].includes(x))
    out.push({ show: base, en: rule.ask, options, answer: options.indexOf(right), full: step === 'A1.0' ? w : full, ids: [gid(step)], steps: step })
  }
  return out
}

// ---------- Word Forge ----------
export interface Forge { en: string; pieces: string[]; tray: string[]; full: string; ids: string[] }
const HAND: Record<string, [string, string][]> = {
  'B1.7': [['өз|ім', 'myself'], ['өз|ің', 'yourself'], ['өз|ім|е', 'to myself'], ['өз|і|не', 'to himself'], ['өз|іміз', 'ourselves'], ['жу|ын|ды|м', 'I washed (myself)'], ['ки|ін|ді', 'got dressed'], ['тара|н|ды', 'combed their own hair']],
  'B1.8': [['күл|дір|ді', 'made someone laugh'], ['оқы|т|ты', 'taught (made read)'], ['ұйықта|т|ты', 'put someone to sleep'], ['жаз|ыл|ды', 'was written'], ['аш|ыл|ды', 'was opened'], ['шеш|іл|ді', 'was solved'], ['сат|ыл|ды', 'was sold'], ['іш|кіз|ді', 'gave someone a drink'], ['отыр|ғыз|ды', 'seated someone'], ['тоқта|т|ты', 'stopped something']],
}
const flip = (p: string) => [...p].map(ch => ({ а: 'е', е: 'а', ы: 'і', і: 'ы', қ: 'к', к: 'қ', ғ: 'г', г: 'ғ' } as Record<string, string>)[ch] ?? ch).join('')
const VERB_EN: [string, string, string][] = [['келу', 'came', 'come'], ['бару', 'went', 'go'], ['жазу', 'wrote', 'write'], ['айту', 'said', 'say'], ['көру', 'saw', 'see'], ['алу', 'took', 'take'], ['кету', 'left', 'leave']]
export function forge(c: Ctx, n = 7): Forge[] {
  const steps = c.round.steps.filter(s => ['A1.7', 'A1.13', 'A1.16', 'B1.3', 'B1.7', 'B1.8'].includes(s))
  if (!steps.length) steps.push('A1.7')
  const advanced = c.round.top >= stepIndex('A2.1')
  const nouns = roundWords(c, 40, thingWord)
  const out: Forge[] = []
  const add = (en: string, pieces: string[], ids: string[]) => {
    if (out.some(o => o.en === en)) return
    const wrong = uniq(pieces.slice(1).map(flip).filter(p => !pieces.includes(p)))
    out.push({ en, pieces, tray: shuffle([...pieces, ...wrong.slice(0, 3)], c.r), full: pieces.join(''), ids })
  }
  for (let i = 0; out.length < n && i < 60; i++) {
    const step = steps[i % steps.length]
    if (HAND[step]) { const [p, en] = pick(HAND[step], c.r); add(en, p.split('|'), [gid(step)]); continue }
    if (step === 'B1.3') {
      const [v, past] = pick(VERB_EN, c.r), p = pick(['1sg', '3', '1pl'] as Person[], c.r), st = K.stem(v)
      const part = K.participle(st), pos = K.withPoss(part, p)
      add(`that ${{ '1sg': 'I', '3': 'he', '1pl': 'we' }[p as '1sg']} ${past} (I know ...)`, [st, part.slice(st.length), K.possSuffix(part, p), K.caseSuffix(pos, 'acc', p)], [gid(step)])
      continue
    }
    const w = nouns[i % nouns.length]
    const [one, many] = THINGS[w.kk]
    const p = pick(['1sg', '2sg', '3', '1pl'] as Person[], c.r)
    const plural = (step !== 'A1.13' || advanced) && c.r() < (advanced ? 0.6 : 0.35)
    const noun = plural ? many : one
    if (step === 'A1.13') add(`of the ${noun}`, K.forge(w.kk, { plural, kase: 'gen' }), [gid(step), w.id])
    else if (step === 'A1.7') add(`${MY[p]} ${noun}`, K.forge(w.kk, { plural, poss: p }), [gid(step), w.id])
    else {
      const k = pick(LIVING.has(w.kk) ? ['dat', 'abl'] as const : ['dat', 'loc', 'abl'] as const, c.r)
      add(`${{ dat: 'to', loc: 'in / at', abl: 'from' }[k]} ${MY[p]} ${noun}`, K.forge(w.kk, { plural, poss: p, kase: k }), [gid(step), w.id])
    }
  }
  return out
}

// ---------- numbers ----------
const ONES = ['', 'бір', 'екі', 'үш', 'төрт', 'бес', 'алты', 'жеті', 'сегіз', 'тоғыз']
const TENS = ['', 'он', 'жиырма', 'отыз', 'қырық', 'елу', 'алпыс', 'жетпіс', 'сексен', 'тоқсан']
export function numberKk(n: number): string {
  if (n === 0) return 'нөл'
  const out: string[] = []
  const th = Math.floor(n / 1000), hu = Math.floor(n / 100) % 10
  if (th) out.push(th === 1 ? 'мың' : numberKk(th) + ' мың')
  if (hu) out.push(hu === 1 ? 'жүз' : ONES[hu] + ' жүз')
  out.push(TENS[Math.floor(n / 10) % 10], ONES[n % 10])
  return out.filter(Boolean).join(' ')
}
const numIds = (n: number) => { const w = byKk.get(numberKk(n)); return w ? [w.id] : [] }

// ---------- Bazaar ----------
export interface Good { key: string; label: string; emoji?: string; price?: number; tint?: string; kk?: string }
export interface Order { kind: 'order'; ask: string; en: string; shelf: Good[]; want: Record<string, number>; ids: string[]; }
export type Task = Q | Order | Place | Trip | Drive
const COLORS: [string, string, string][] = [['қызыл', 'red', '#d6264f'], ['көк', 'blue', '#2266cc'], ['жасыл', 'green', '#2c9a4b'], ['сары', 'yellow', '#f2c21a'], ['қара', 'black', '#23262b'], ['ақ', 'white', '#ffffff']]
const good = (w: Word): Good => ({ key: w.id, label: w.short, emoji: w.e, kk: w.kk })
const goodsWord = (w: Word) => !!w.e && ['A1.12', 'A1.13', 'A1.3', 'A1.6', 'A2.2', 'A2.6', 'A2.7'].includes(w.step) && !['дәрігер', 'мұғалім', 'үй', 'есік', 'терезе', 'төсек', 'ақша'].includes(w.kk)
export function bazaar(c: Ctx, n = 9): Task[] {
  const { r } = c, out: Task[] = []
  const goods = roundWords(c, 14, goodsWord)
  const done: Word[] = []
  const at = c.round.top
  const orderOf = (i: number): Order => {
    const w = goods[i % goods.length]; done.push(w)
    const others = shuffle(goods.filter(x => x !== w && !clash(x, w)), r)
    const shelf = shuffle([w, ...others.slice(0, 5)], r).map(good)
    const kind = i % 4
    if (kind === 3 && at >= stepIndex('A2.9')) {
      const gone = others[5] ?? others[0], price = pick([1, 2, 3], r)
      const sh = shelf.filter(g => g.key !== gone.id)
      return { kind: 'order', ask: `${cap(gone.kk)} болса, екеуін аламын. Болмаса, ${numberKk(price)} ${w.kk} беріңіз.`, en: `If you have ${gone.short}, I'll take two. If not, give me ${price} × ${w.short}.`, shelf: sh, want: { [w.id]: price }, ids: [w.id, gone.id, gid('A2.9')] }
    }
    if (kind === 2 && at >= stepIndex('A1.13')) {
      const [kk, en, tint] = pick(COLORS, r), item = byKk.get(pick(['көйлек', 'сөмке'], r))!
      const cs = shuffle([[kk, en, tint], ...shuffle(COLORS.filter(x => x[0] !== kk), r).slice(0, 3)], r)
      const cheap = at >= stepIndex('A2.4') && r() < 0.6
      if (cheap) {
        const prices = shuffle([2000, 4000, 7000], r)
        const best = Math.min(...prices)
        return { kind: 'order', ask: `Маған ең арзан ${item.kk} керек.`, en: `I need the cheapest ${item.short}.`, shelf: prices.map(p => ({ key: 'p' + p, label: `${p} ₸`, emoji: item.e })), want: { ['p' + best]: 1 }, ids: [gid('A2.4'), item.id, byKk.get('арзан')!.id] }
      }
      return { kind: 'order', ask: `Маған ${kk} ${item.kk} керек.`, en: `I need a ${en} ${item.short}.`, shelf: cs.map(x => ({ key: x[0], label: '', emoji: item.e, tint: x[2] })), want: { [kk]: 1 }, ids: [byKk.get(kk)!.id, item.id, gid('A1.13')] }
    }
    if (kind === 1 && others.length > 1) {
      const o = others[0]; done.push(o)
      return { kind: 'order', ask: `Маған ${w.kk} мен ${o.kk} керек.`.replace(/(\S+) мен/, (_, a: string) => K.withCase(a, 'ins').replace(/(мен|бен|пен)$/, ' $1')), en: `I need ${w.short} and ${o.short}.`, shelf, want: { [w.id]: 1, [o.id]: 1 }, ids: [w.id, o.id] }
    }
    const q = pick([2, 3, 4, 5], r)
    return { kind: 'order', ask: `${cap(numberKk(q))} ${w.kk} беріңізші.`, en: `${q} × ${w.short}, please.`, shelf, want: { [w.id]: q }, ids: [w.id, ...numIds(q), gid('A1.5')] }
  }
  const orders = Math.max(4, Math.min(6, c.round.fresh.filter(goodsWord).length + 2))
  for (let i = 0; i < orders; i++) out.push(orderOf(i))
  if (at >= stepIndex('A1.5') ) {
    const p = pick([150, 250, 300, 450, 600, 800, 1200, 2500], r)
    const opts = shuffle([p, ...shuffle([p + 100, p + 50, p * 2, p + 1000], r).slice(0, 2)], r)
    out.push({ kind: 'choice', label: 'A customer asks the price. The tag says:', prompt: `${p} ₸`, promptKk: false, options: opts.map(numberKk), optionsKk: true, answer: opts.indexOf(p), ids: [gid('A1.5')], say: numberKk(p) + ' теңге' })
  }
  if (c.round.steps.length) out.push(...gaps(c, 2))
  out.push(...leftovers(c, done, 6))
  return out.slice(0, Math.max(n, orders + 6))
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

// ---------- Yurt ----------
export type Spot = 'on' | 'under' | 'beside' | 'front' | 'inside'
export interface Place { kind: 'place'; ask: string; en: string; thing: Good; tray: Good[]; furniture: string; spot: Spot; ids: string[] }
export const SPOTS: Record<Spot, [string, string]> = { on: ['үст', 'on top of'], under: ['аст', 'under'], beside: ['жан', 'next to'], front: ['алд', 'in front of'], inside: ['іш', 'inside'] }
export const FURNITURE = ['үстел', 'төсек', 'сандық'] as const
const FURN_EN: Record<string, string> = { үстел: 'the table', төсек: 'the bed', сандық: 'the chest' }
const SPOTS_AT: Record<string, Spot[]> = { үстел: ['on', 'under', 'beside'], төсек: ['on', 'under', 'beside'], сандық: ['on', 'inside', 'front'] }
/** алд → алдында / алдына, үст → үстінде / үстіне */
export const spotForm = (stem: string, to: boolean) => { const b = K.isBack(stem); return stem + (b ? 'ы' : 'і') + (to ? (b ? 'на' : 'не') : b ? 'нда' : 'нде') }
const homeWord = (w: Word) => !!w.e && w.pos === 'n' && ['A1.3', 'A1.6', 'A1.12', 'A1.13', 'A1.14', 'A2.2', 'A2.7', 'A2.14'].includes(w.step) && !'дәрігер мұғалім үй есік терезе төсек орындық тау жаңбыр қар жел бұлт ағаш жылқы ақша теледидар'.split(' ').includes(w.kk)
export function yurt(c: Ctx): Task[] {
  const { r } = c, things = roundWords(c, 12, homeWord), out: Task[] = [], done: Word[] = []
  const deep = c.round.top >= stepIndex('A2.2')
  const orders = Math.max(5, Math.min(7, c.round.fresh.filter(homeWord).length + 2))
  for (let i = 0; i < orders; i++) {
    const w = things[i % things.length]; done.push(w)
    const f = pick(FURNITURE, r)
    const spot = deep ? pick(SPOTS_AT[f], r) : 'on'
    const tray = shuffle([w, ...shuffle(things.filter(x => x !== w && !clash(x, w)), r).slice(0, 2)], r).map(good)
    const furn = deep ? f : i % 3 === 2 ? 'төсек' : 'үстел'
    if (deep) {
      const [st, en] = SPOTS[spot], order = i % 2 === 0
      out.push({ kind: 'place', ask: order ? `${cap(K.withCase(w.kk, 'acc'))} ${K.withCase(f, 'gen')} ${spotForm(st, true)} қойыңыз.` : `${cap(w.kk)} ${K.withCase(f, 'gen')} ${spotForm(st, false)} болсын.`, en: `${order ? 'Put' : 'Let'} the ${w.short} ${order ? '' : 'be '}${en} ${FURN_EN[f]}.`, thing: good(w), tray, furniture: f, spot, ids: [w.id, gid('A2.2')] })
    } else out.push({ kind: 'place', ask: `${cap(w.kk)} ${K.withCase(furn, 'loc')}.`, en: `The ${w.short} is on ${FURN_EN[furn]}.`, thing: good(w), tray, furniture: furn, spot: 'on', ids: [w.id, gid('A1.6')] })
  }
  out.push(...gaps(c, 3), ...leftovers(c, done, 6))
  return out
}

// ---------- Taxi ----------
export interface Trip { kind: 'trip'; ask: string; en: string; places: { w: string; label: string; emoji: string; x: number; y: number }[]; path: number[]; ids: string[] }
export type Move = 'S' | 'L' | 'R'
export interface Drive { kind: 'drive'; ask: string; en: string; steps: { kk: string; en: string; m: Move }[]; ids: string[] }
const TOWN: [string, string][] = [['мектеп', '🏫'], ['дәріхана', '💊'], ['базар', '🧺'], ['банк', '🏦'], ['аурухана', '🏥'], ['саябақ', '🌳'], ['қонақүй', '🏨'], ['кітапхана', '📚'], ['вокзал', '🚉'], ['дүкен', '🏪'], ['мешіт', '🕌'], ['пошта', '📮'], ['мұражай', '🏛️'], ['театр', '🎭'], ['әуежай', '🛫'], ['мейрамхана', '🍽️']]
export function taxi(c: Ctx): Task[] {
  const { r } = c, out: Task[] = []
  const want = new Set([...c.round.fresh, ...c.round.words].map(w => w.kk))
  const town = shuffle(TOWN.filter(([k]) => byKk.has(k)), r).sort((a, b) => +want.has(b[0]) - +want.has(a[0]))
  const cells = [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]]
  const map = () => shuffle(town.slice(0, 8), r).map(([w, emoji], i) => ({ w, emoji, label: byKk.get(w)!.short, x: cells[i][0], y: cells[i][1] }))
  const done: Word[] = []
  const later = c.round.top >= stepIndex('A2.1'), until = c.round.top >= stepIndex('B1.11')
  for (let i = 0; i < 4; i++) {
    const places = map(); const a = places.findIndex(p => p.w === town[(i * 2) % 8][0]), b = places.findIndex(p => p.w === town[(i * 2 + 1) % 8][0])
    const A = byKk.get(places[a].w)!, B = byKk.get(places[b].w)!
    done.push(A, B)
    if (i === 1 && later) {
      const d = places.findIndex((_, k) => k !== a && k !== b), D = byKk.get(places[d].w)!
      out.push({ kind: 'trip', ask: `Алдымен ${K.withCase(A.kk, 'dat')} барып, содан кейін ${K.withCase(B.kk, 'dat')} барыңыз, сосын ${K.withCase(D.kk, 'dat')}.`, en: `First go to the ${A.short}, then to the ${B.short}, and after that to the ${D.short}.`, places, path: [a, b, d], ids: [A.id, B.id, D.id, gid('A2.1')] })
    } else out.push({ kind: 'trip', ask: `${cap(K.withCase(A.kk, 'abl'))} ${K.withCase(B.kk, 'dat')} барыңыз.`, en: `Go from the ${A.short} to the ${B.short}.`, places, path: [a, b], ids: [A.id, B.id, gid('A1.8'), gid('A1.11')] })
  }
  const M: Record<Move, [string, string]> = { S: ['Тура жүріңіз', 'Go straight'], L: ['Солға бұрылыңыз', 'Turn left'], R: ['Оңға бұрылыңыз', 'Turn right'] }
  for (let i = 0; i < 2; i++) {
    const seq: Move[] = []
    for (let k = 0; k < 3 + i; k++) { const m = pick(['S', 'L', 'R'] as Move[], r); seq.push(k > 0 && m !== 'S' && seq[k - 1] === m ? 'S' : m) }
    out.splice(1 + i * 2, 0, { kind: 'drive', ask: seq.map(m => M[m][0]).join('. ') + '.', en: seq.map(m => M[m][1]).join('. ') + '.', steps: seq.map(m => ({ kk: M[m][0], en: M[m][1], m })), ids: [gid('A1.8')] })
  }
  if (until) out.push(...sentencesOf('B1.11').slice(0, 1).map(s => gapQ(s, r)))
  out.push(...gaps(c, 2), ...leftovers(c, done, 6))
  return out
}

// ---------- Detective ----------
export interface Suspect { name: string; job: string; hair: 'қара' | 'сары'; long: boolean; hat: boolean; coat: string; place: string; height: number }
export interface Clue { kk: string; en: string; out: boolean[]; ids: string[]; rumour?: boolean }
export interface Case { suspects: Suspect[]; culprit: number; clues: Clue[]; stolen: Word }
const NAMES = ['Серік', 'Айгүл', 'Ерлан', 'Сәуле', 'Дина', 'Болат', 'Асель', 'Марат', 'Жанар', 'Тимур']
export const FEMALE = new Set(['Айгүл', 'Сәуле', 'Дина', 'Асель', 'Жанар'])
export const PLACE_EN: Record<string, string> = { базар: 'market', мектеп: 'school', саябақ: 'park', банк: 'bank' }
export const NAME_EN: Record<string, string> = { Серік: 'Serik', Айгүл: 'Aigul', Ерлан: 'Yerlan', Сәуле: 'Saule', Дина: 'Dina', Болат: 'Bolat', Асель: 'Asel', Марат: 'Marat', Жанар: 'Zhanar', Тимур: 'Timur' }
const HAIR_EN = { қара: 'dark', сары: 'fair' }
export function detective(c: Ctx): Case {
  const { r } = c
  const jobs = uniq([...roundWords(c, 60, w => 'мұғалім дәрігер студент инженер сатушы жүргізуші аспаз заңгер есепші фермер аудармашы'.split(' ').includes(w.kk)).map(w => w.kk), 'мұғалім', 'дәрігер', 'студент', 'инженер', 'сатушы']).slice(0, 5)
  const names = shuffle(NAMES, r).slice(0, 6)
  const heights = shuffle([0, 1, 2, 3, 4, 5], r)
  const suspects: Suspect[] = names.map((name, i) => ({
    name, job: jobs[i % 4], hair: r() < 0.5 ? 'қара' : 'сары', long: FEMALE.has(name) ? r() < 0.65 : r() < 0.2, hat: r() < 0.4,
    coat: pick(['қызыл', 'көк', 'жасыл'], r), place: pick(Object.keys(PLACE_EN), r), height: heights[i],
  }))
  const culprit = Math.floor(r() * 6), x = suspects[culprit]
  const at = (s: string) => c.round.top >= stepIndex(s)
  const word = (k: string) => byKk.get(k)!.id
  type Mk = { kk: string; en: string; keep: (s: Suspect) => boolean; ids: string[] }
  const pool: Mk[] = []
  const add = (kk: string, en: string, keep: (s: Suspect) => boolean, ids: string[]) => pool.push({ kk, en, keep, ids })
  for (const j of uniq(suspects.map(s => s.job))) if (j !== x.job) add(`Ол ${j} емес.`, `It is not the ${byKk.get(j)!.short}.`, s => s.job !== j, [gid('A1.3'), word(j)])
  add(`Оның шашы ${x.long ? 'ұзын' : 'қысқа'}.`, `The hair is ${x.long ? 'long' : 'short'}.`, s => s.long === x.long, [word(x.long ? 'ұзын' : 'қысқа')])
  add(`Оның шашы ${x.hair}.`, `The hair is ${HAIR_EN[x.hair]}.`, s => s.hair === x.hair, [word(x.hair)])
  add(x.hat ? 'Оның бас киімі бар.' : 'Оның бас киімі жоқ.', x.hat ? 'They have a hat.' : 'They have no hat.', s => s.hat === x.hat, [gid('A1.6'), word('бас киім')])
  add(`Оның киімі ${x.coat}.`, `The clothes are ${COLORS.find(k => k[0] === x.coat)![1]}.`, s => s.coat === x.coat, [word(x.coat), word('киім')])
  if (at('A1.15')) add(`Ол кеше ${K.withCase(x.place, 'dat')} барды.`, `They went to the ${PLACE_EN[x.place]} yesterday.`, s => s.place === x.place, [gid('A1.15'), word(x.place)])
  if (at('A2.4')) {
    const o = shuffle(suspects.filter(s => s !== x), r)[0], tall = x.height > o.height
    add(`Ол ${K.withCase(o.name, 'abl')} ${tall ? 'биігірек' : 'аласарақ'}.`, `They are ${tall ? 'taller' : 'shorter'} than ${NAME_EN[o.name]}.`, s => (tall ? s.height > o.height : s.height < o.height), [gid('A2.4')])
  }
  if (at('B1.2')) add(`Кілтті алған адам ${x.coat} киім киген.`, `The person who took the key wore ${COLORS.find(k => k[0] === x.coat)![1]} clothes.`, s => s.coat === x.coat, [gid('B1.2'), word(x.coat)])
  let alive = suspects.map(() => true)
  const clues: Clue[] = []
  const rest = shuffle(pool, r)
  while (alive.filter(Boolean).length > 1) {
    // take clues that remove somebody, but not everybody at once while others are left
    const useful = rest.map(m => ({ m, cut: suspects.filter((s, i) => alive[i] && !m.keep(s)).length })).filter(y => y.cut > 0).sort((a, b) => a.cut - b.cut)
    if (!useful.length) return detective(c)
    const { m } = useful[clues.length < 3 ? 0 : useful.length - 1]
    rest.splice(rest.indexOf(m), 1)
    const out = suspects.map((s, i) => alive[i] && !m.keep(s))
    alive = alive.map((a, i) => a && !out[i])
    clues.push({ kk: m.kk, en: m.en, out, ids: m.ids })
  }
  if (at('B1.9')) {
    const liar = pick(suspects.filter(s => s !== x), r)
    clues.splice(1, 0, { kk: `${liar.name} кілтті алыпты.`, en: `They say ${NAME_EN[liar.name]} took the key.`, out: suspects.map(() => false), ids: [gid('B1.9')], rumour: true })
  }
  return { suspects, culprit, clues, stolen: byKk.get('кілт')! }
}
export const detectiveExtras = (c: Ctx): Q[] => [...gaps(c, 2), ...leftovers(c, [], 6)]

// ---------- Messages ----------
export function chatsFor(c: Ctx) {
  const open = CHATS.filter(x => stepIndex(x.step) <= c.round.top)
  const mine = shuffle(open.filter(x => c.round.steps.includes(x.step)), c.r)
  return uniq([...mine, ...shuffle(open.slice(-6), c.r), ...open]).slice(0, 2)
}

// ---------- Caravan ----------
export interface Line { s: Sentence; chunks: string[]; tray: string[] }
const FREE = new Set('бүгін ертең кеше қазір кешке'.split(' '))
const clean = (s: string) => s.toLowerCase().replace(/[.,!?«»—:]/g, '').trim()
export function caravan(c: Ctx, n = 6): Line[] {
  const fits = (s: Sentence) => s.chunks.length >= 3 && s.chunks.length <= 8 && !/—/.test(s.text)
  const lines = sentencesFor(c, n, fits)
  // the first days have few long sentences: borrow from the next steps
  if (lines.length < n) lines.push(...shuffle(ALL.filter(s => fits(s) && !lines.includes(s) && stepIndex(s.step) <= c.round.top + 4), c.r).slice(0, n - lines.length))
  return lines.map(s => {
    const chunks = s.chunks.map(x => x.replace(/[.!?]$/, ''))
    const extra = strength(c.save, gid(s.step)) > 0 ? s.wrong.slice(0, 1).map(w => {
      const i = s.chunks.findIndex(x => x.includes(s.right)); return i < 0 ? w : chunks[i].replace(s.right, w)
    }) : []
    return { s, chunks, tray: shuffle([...chunks, ...extra], c.r) }
  })
}
/** Time words may stand anywhere before the verb */
export function sameOrder(got: string[], want: string[]): boolean {
  if (got.length !== want.length) return false
  const a = got.map(clean), b = want.map(clean)
  if (a.join('|') === b.join('|')) return true
  if (a.at(-1) !== b.at(-1)) return false
  const strip = (x: string[]) => x.filter(w => !FREE.has(w)).join('|')
  return [...a].sort().join('|') === [...b].sort().join('|') && strip(a) === strip(b) && !want.some(w => /,$/.test(w))
}

// ---------- Time Machine ----------
export interface Jump { verb: Word; from: string; lever: string; leverKk: string; answer: string; options: string[]; stem: string; level: 0 | 1 | 2; ids: string[]; who: string }
export interface Chain { verb: Word; pickVerb: ChoiceQ; jumps: Jump[] }
const PRON: Record<Person, [string, string]> = { '1sg': ['Мен', 'I'], '2sg': ['Сен', 'you'], '2pol': ['Сіз', 'you (polite)'], '3': ['Ол', 'he / she'], '1pl': ['Біз', 'we'] }
const POSS_PRON: Record<Person, string> = { '1sg': 'Менің', '2sg': 'Сенің', '2pol': 'Сіздің', '3': 'Оның', '1pl': 'Біздің' }
interface Lever { t: Tense; neg?: boolean; en: string; kk: string; step: string }
const LEVERS: Lever[] = [
  { t: 'presfut', en: 'usually, or tomorrow', kk: 'әдетте, ертең', step: 'A1.9' }, { t: 'presfut', neg: true, en: 'make it negative', kk: 'болымсыз', step: 'A1.9' },
  { t: 'now', en: 'right now', kk: 'дәл қазір', step: 'A1.14' }, { t: 'past', en: 'yesterday', kk: 'кеше', step: 'A1.15' }, { t: 'past', neg: true, en: 'yesterday, but not', kk: 'кеше, жоқ', step: 'A1.15' },
  { t: 'want', en: 'want to', kk: 'қалау', step: 'A2.6' }, { t: 'can', en: 'can', kk: 'мүмкін', step: 'A2.8' }, { t: 'cannot', en: "can't", kk: 'мүмкін емес', step: 'A2.8' }, { t: 'if', en: 'if', kk: 'егер', step: 'A2.9' }, { t: 'lets', en: "let's", kk: 'бірге', step: 'A2.10' },
  { t: 'perfect', en: 'have done it before', kk: 'бұрын болған', step: 'A2.13' }, { t: 'usedto', en: 'used to', kk: 'бұрын үнемі', step: 'A2.14' }, { t: 'intend', en: 'intend to', kk: 'жоспар', step: 'B1.5' }, { t: 'would', en: 'would (if ...)', kk: 'егер ..., онда', step: 'B1.12' },
]
const EASY_VERBS = 'келу бару кету тұру отыру ішу жеу көру қарау тыңдау сөйлеу айту сұрау оқу жазу білу істеу алу беру ашу жабу күту бастау ойнау жүзу жүгіру билеу күлу ұйықтау демалу қайту'.split(' ')
export function timeMachine(c: Ctx, chains = 3): Chain[] {
  const { r } = c
  const open = LEVERS.filter(l => stepIndex(l.step) <= c.round.top)
  const focus = open.filter(l => c.round.steps.includes(l.step))
  const verbs = roundWords(c, 30, w => EASY_VERBS.includes(w.kk))
  return Array.from({ length: chains }, (_, i) => {
    const verb = verbs[i % verbs.length]
    let last = { t: 'presfut' as Tense, p: pick(['1sg', '3', '1pl'] as Person[], r), neg: false }
    const usable = (l: Lever) => !(l.t === 'now' && ['білу', 'отыру', 'тұру'].includes(verb.kk))
    const seq = uniq([...shuffle(focus.filter(usable), r).slice(0, 2), ...shuffle(open.filter(usable), r)]).filter(l => !(l === open[0])).slice(0, 3)
    if (!seq.length) seq.push(open[0])
    const jumps = seq.map((l, k): Jump => {
      const p: Person = l.t === 'lets' ? '1pl' : k === 0 || last.t === 'lets' ? pick(['1sg', '2pol', '3', '1pl'] as Person[], r) : pick(['1sg', '2sg', '3', '1pl'] as Person[], r)
      const make = (t: Tense, who: Person, neg = false) => K.conjugate(verb.kk, t, who, neg)
      const answer = make(l.t, p, l.neg)
      const from = `${last.t === 'want' ? POSS_PRON[last.p] : last.t === 'lets' ? '' : PRON[last.p][0]} ${make(last.t, last.p, last.neg)}`.trim()
      const near = uniq([
        ...(['1sg', '2sg', '3', '1pl'] as Person[]).filter(q => q !== p && l.t !== 'lets').map(q => make(l.t, q, l.neg)),
        ...open.filter(o => o.t !== l.t || !!o.neg !== !!l.neg).map(o => make(o.t, p, o.neg)),
      ]).filter(x => x !== answer)
      const options = shuffle([answer, ...shuffle(near.slice(0, 3), r).slice(0, 2), ...shuffle(near.slice(3), r).slice(0, 1)], r)
      const who = l.t === 'want' ? POSS_PRON[p] : l.t === 'lets' ? '' : PRON[p][0]
      last = { t: l.t, p, neg: !!l.neg }
      return { verb, from, lever: l.en, leverKk: l.kk, answer, options, stem: K.stem(verb.kk), level: strength(c.save, gid(l.step)), ids: [gid(l.step)], who }
    })
    return { verb, pickVerb: wordChoice(verb, r, true), jumps }
  })
}
export const timeExtras = (c: Ctx, chains: Chain[]): Q[] => {
  const only = c.round.steps.filter(s => !LEVERS.some(l => l.step === s))
  return [...only.flatMap(s => shuffle(sentencesOf(s), c.r).slice(0, 2).map(x => gapQ(x, c.r))), ...leftovers(c, chains.map(x => x.verb), 6)]
}

// ---------- Impostor ----------
export interface Lineup { rows: { text: string; s: Sentence }[]; bad: number; fix: string[]; answer: number }
export function impostor(c: Ctx, n = 5): Lineup[] {
  const usable = (s: Sentence) => s.wrong.length > 0
  const slips = c.save.slips.map(id => SENTENCES.find(s => s.id === id)).filter((s): s is Sentence => !!s && usable(s) && stepIndex(s.step) <= c.round.top).slice(0, 2)
  const bads = uniq([...slips, ...sentencesFor(c, n + 2, usable)]).slice(0, n)
  const good = shuffle(SENTENCES.filter(s => stepIndex(s.step) <= c.round.top && !bads.includes(s)), c.r)
  return bads.map((s, i) => {
    const wrong = pick(s.wrong, c.r)
    const rows = shuffle([{ s, text: s.before + wrong + s.after, bad: true }, ...good.slice(i * 3, i * 3 + 3).map(g => ({ s: g, text: g.text, bad: false }))], c.r)
    const fix = shuffle(uniq([s.right, ...s.wrong]), c.r)
    return { rows, bad: rows.findIndex(x => x.bad), fix, answer: fix.indexOf(s.right) }
  })
}

// ---------- Pair Race, Aitys ----------
export function pairs(c: Ctx, n = 40): Word[] {
  const ws = roundWords(c, 60, w => w.kk.length <= 18 && w.short.length <= 26)
  const out: Word[] = []
  for (const w of ws) if (out.length < n && !out.slice(-9).some(x => clash(x, w) || x.short === w.short)) out.push(w)
  return out
}
export function quickfire(c: Ctx, n = 12): ChoiceQ[] {
  const w = roundWords(c, n), s = sentencesFor(c, n)
  const hard = Object.entries(c.save.mem).filter(([id]) => id.startsWith('w:')).sort((a, b) => b[1].card.difficulty - a[1].card.difficulty).map(([id]) => WORDS.find(x => x.id === id)!).filter(Boolean).slice(0, n)
  const ws = uniq([...hard, ...w])
  return Array.from({ length: n }, (_, i) => (i % 3 === 2 && s.length ? gapQ(s[i % s.length], c.r) : wordChoice(ws[i % ws.length], c.r)))
}

// ---------- typed answers ----------
const LOOSE: Record<string, string> = { ә: 'а', ө: 'о', ұ: 'у', ү: 'у', і: 'и', ы: 'и', қ: 'к', ғ: 'г', ң: 'н', һ: 'х', ё: 'е' }
const loose = (s: string) => [...s.toLowerCase().trim().replace(/\s+/g, ' ')].map(c => LOOSE[c] ?? c).join('')
/** 'right', 'close' (only special letters or one slip) or 'wrong' */
export function judge(typed: string, answer: string, slip = true): 'right' | 'close' | 'wrong' {
  const a = typed.toLowerCase().trim().replace(/\s+/g, ' '), b = answer.toLowerCase()
  if (a === b) return 'right'
  if (!a) return 'wrong'
  if (slip && loose(a) === loose(b)) return 'close'
  return slip && b.length >= 5 && distance(a, b) === 1 ? 'close' : 'wrong'
}
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}
