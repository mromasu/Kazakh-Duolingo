import raw from './words.json'
import sentencesTxt from './sentences.txt?raw'
import chatsTxt from './chats.txt?raw'
import storyTxt from './story.txt?raw'
import { STEPS } from './grammar'

export interface Word { id: string; step: string; topic: string; kk: string; en: string; short: string; pos: 'n' | 'v' | 'a' | 'o' | 'p'; e?: string; r?: 1 }
const LETTERS: [string, string][] = [
  ['ә', 'a as in cat'], ['ө', 'e as in her, lips round'], ['ү', 'u as in French tu'], ['ұ', 'short u as in put'], ['і', 'short i as in bit'],
  ['ы', 'short dull i, tongue back'], ['ғ', 'soft gargled g'], ['қ', 'k from deep in the throat'], ['ң', 'ng as in sing'], ['һ', 'h as in hat'],
]
const letters: Word[] = LETTERS.map(([kk, en]) => ({ id: 'w:A1.0:' + kk, step: 'A1.0', topic: 'Letters', kk, en, short: en, pos: 'o' }))
export const WORDS: Word[] = [...letters, ...(raw as Word[])]
export const WORD = new Map(WORDS.map(w => [w.id, w]))
export const byKk = new Map(WORDS.map(w => [w.kk, w]))
export const isLetter = (w: Word) => w.step === 'A1.0'

/** A sentence with one gap */
export interface Sentence { id: string; step: string; chunks: string[]; text: string; en: string; before: string; after: string; right: string; wrong: string[]; other: string[] }
const spaces = (s: string) => s.replace(/_/g, ' ')
export function parseGap(line: string) {
  const m = line.match(/^(.*?)\[(.+?)\](.*)$/s)
  if (!m) return { before: spaces(line), after: '', right: '', wrong: [] as string[], other: [] as string[], full: line }
  const opts = m[2].split('/')
  return {
    before: spaces(m[1]), after: spaces(m[3]), right: spaces(opts[0]),
    wrong: opts.slice(1).filter(o => !o.startsWith('~')).map(spaces),
    other: opts.slice(1).filter(o => o.startsWith('~')).map(o => spaces(o.slice(1))),
    full: m[1] + opts[0] + m[3],
  }
}
function parseSentences(): Sentence[] {
  const out: Sentence[] = []; let step = ''
  for (const l of sentencesTxt.split('\n')) {
    if (l.startsWith('## ')) { step = l.slice(3).trim(); continue }
    if (!l.trim() || l.startsWith('#')) continue
    const i = l.lastIndexOf(' = ')
    const g = parseGap(l.slice(0, i).trim())
    const chunks: string[] = []
    for (const c of g.full.split(' ')) c === '—' && chunks.length ? (chunks[chunks.length - 1] += ' —') : chunks.push(spaces(c))
    out.push({ id: `s:${step}:${out.filter(s => s.step === step).length}`, step, chunks, text: spaces(g.full), en: l.slice(i + 3).trim(), ...g })
  }
  return out
}
export const SENTENCES = parseSentences()
export const sentencesOf = (step: string) => SENTENCES.filter(s => s.step === step)

export interface Reply { kk: string; note: string }
export interface Turn { them: string; themEn: string; task: string; best: Reply; weak: Reply[] }
export interface Chat { id: string; step: string; who: string; role: string; turns: Turn[] }
const pair = (s: string): Reply => { const i = s.indexOf(' = '); return { kk: s.slice(0, i).trim(), note: s.slice(i + 3).trim() } }
export const CHATS: Chat[] = (() => {
  const out: Chat[] = []
  let them = { kk: '', note: '' }
  for (const l of chatsTxt.split('\n')) {
    if (l.startsWith('@')) {
      const [step, ...rest] = l.slice(1).split(' '); const [who, role] = rest.join(' ').split('|')
      out.push({ id: 'c:' + out.length, step, who, role, turns: [] })
    } else if (l.startsWith('< ')) them = pair(l.slice(2))
    else if (l.startsWith('> ')) {
      const [task, best, ...weak] = l.slice(2).split(' | ')
      out.at(-1)!.turns.push({ them: them.kk, themEn: them.note, task, best: pair(best), weak: weak.map(pair) })
    }
  }
  return out
})()

export interface SceneLine { before: string; after: string; right: string; wrong: string[]; text: string; en: string }
export interface Scene { n: number; step: string; title: string; titleEn: string; lines: SceneLine[]; choices: { kk: string; en: string; next: string; nextEn: string }[] }
export const STORY: Scene[] = (() => {
  const out: Scene[] = []
  for (const l of storyTxt.split('\n')) {
    if (!l.trim() || l.startsWith('#')) continue
    const m = l.match(/^(\d+) (\S+) (.+) · (.+)$/)
    if (m) { out.push({ n: +m[1], step: m[2], title: m[3], titleEn: m[4], lines: [], choices: [] }); continue }
    if (l.startsWith('? ')) {
      out.at(-1)!.choices = l.slice(2).split(' || ').map(c => {
        const [a, b] = c.split(' >> '); const x = pair(a), y = pair(b)
        return { kk: x.kk, en: x.note, next: y.kk, nextEn: y.note }
      })
      continue
    }
    const i = l.indexOf(' = '); const g = parseGap(l.slice(0, i))
    out.at(-1)!.lines.push({ ...g, text: g.full, en: l.slice(i + 3) })
  }
  return out
})()
export { STEPS }
