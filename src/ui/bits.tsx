import { useEffect, useRef, useState, type ReactNode } from 'react'
import { chime, hasVoice, speak, useApp } from '../app'
import { judge, type ChoiceQ, type Ctx, type Q, type SpellQ } from '../games/gen'

export interface Tally { right: number; total: number; score?: number }
export interface GameProps { ctx: Ctx; done: (t: Tally) => void }
export interface Extra { hint?: boolean; slow?: boolean; built?: boolean; slip?: string }

/** Counts answers for the round and feeds the memory */
export function useTally(ctx: Ctx, done: GameProps['done']) {
  const app = useApp(), t = useRef({ right: 0, total: 0 }), over = useRef(false)
  return {
    answer(ids: string[], ok: boolean, x: Extra = {}) {
      t.current.total++; if (ok) t.current.right++
      app.record(ids, { ok, hint: x.hint, slow: x.slow, built: x.built, game: ctx.round.game }, ok ? undefined : x.slip)
      chime(ok ? 'ok' : 'no', app.prefs.sound)
    },
    finish(score?: number) { if (!over.current) { over.current = true; done({ ...t.current, score }) } },
    tally: t,
  }
}

const KK: Record<string, string> = {
  'What does it mean?': 'Бұл не?', 'Which word is it?': 'Қай сөз?', 'Which letter sounds like this?': 'Қай әріп?', 'How does this letter sound?': 'Бұл әріп қалай айтылады?', 'Complete the sentence': 'Сөйлемді толықтырыңыз', 'Build the word': 'Сөзді құраңыз', 'Type it in Kazakh': 'Қазақша жазыңыз',
  'Serve your customer': 'Сатып алушыға беріңіз', 'Put it in its place': 'Орнына қойыңыз', 'Drive the passenger': 'Жолаушыны апарыңыз', 'Follow the directions': 'Жолды тыңдаңыз', 'Cross out everyone who does not fit': 'Сәйкес емес адамдарды сызыңыз', 'Load the camels in order': 'Сөздерді ретімен қойыңыз', 'Which sentence is wrong?': 'Қай сөйлем қате?', 'Now fix it': 'Енді түзетіңіз', 'Forge this word': 'Сөзді құраңыз', 'Pull the lever, change the verb': 'Етістікті өзгертіңіз',
}
export function Label({ children }: { children: string }) {
  const { twist } = useApp()
  return <p className="label">{twist === 'kazakh' ? KK[children] ?? children : children}</p>
}
export function Say({ text }: { text?: string }) {
  if (!text || !hasVoice()) return null
  return <button type="button" className="say" aria-label="Listen" onClick={e => { e.stopPropagation(); speak(text) }}><svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>
}
/** A Kazakh instruction with its English one tap away. Sound rounds hide the text first. */
export function Ask({ kk, en, onHint, big }: { kk: string; en?: string; onHint: () => void; big?: boolean }) {
  const { twist } = useApp()
  const deaf = twist === 'sound' && hasVoice()
  const [seen, setSeen] = useState(!deaf), [help, setHelp] = useState(false)
  useEffect(() => { setSeen(!deaf); setHelp(false); if (deaf) speak(kk) }, [kk, deaf])
  return <div className={'ask' + (big ? ' big' : '')}>
    <div className="ask-row"><Say text={kk} />{seen ? <p lang="kk">{kk}</p> : <button type="button" className="quiet" onClick={() => { setSeen(true); onHint() }}>Show the words</button>}</div>
    {help ? <p className="en">{en}</p> : en && twist !== 'nohints' && <button type="button" className="quiet" onClick={() => { setHelp(true); onHint() }}>Hint</button>}
  </div>
}
export function Verdict({ ok, right, note, next, close }: { ok: boolean; right?: string; note?: string; next: () => void; close?: boolean }) {
  const go = useRef(next); go.current = next
  const auto = ok && !close && !note
  useEffect(() => { if (!auto) return; const t = setTimeout(() => go.current(), 750); return () => clearTimeout(t) }, [auto])
  return <div className={'verdict ' + (ok ? 'ok' : 'no')} role="status">
    <div><b>{ok ? (close ? 'Almost exactly right' : 'Дұрыс!') : 'Not quite'}</b>{right && (!ok || close) && <p lang="kk">{right}</p>}{note && <p className="note">{note}</p>}</div>
    <button type="button" className="btn small" autoFocus={!ok} onClick={next}>Next</button>
  </div>
}
export const Bar = ({ at, of }: { at: number; of: number }) => <div className="bar" role="progressbar" aria-valuenow={at} aria-valuemax={of}><i style={{ width: `${(at / of) * 100}%` }} /></div>

export function ChoiceView({ q, onDone }: { q: ChoiceQ; onDone: (ok: boolean, x: Extra) => void }) {
  const { twist } = useApp()
  const [got, setGot] = useState<number | null>(null), [help, setHelp] = useState(false)
  const reported = useRef(false)
  const ok = got === q.answer
  const choose = (i: number) => { if (got !== null) return; setGot(i); if (q.say) speak(q.say) }
  const next = () => { if (!reported.current) { reported.current = true; onDone(ok, { hint: help, slip: q.slip }) } }
  return <div className="q">
    <Label>{q.label}</Label>
    <div className="prompt">{q.emoji && <span className="emoji">{q.emoji}</span>}<h2 lang={q.promptKk ? 'kk' : 'en'}>{q.prompt.split('___').map((p, i) => i ? <span key={i}><span className="gap">{got !== null ? q.options[q.answer] : ' '}</span>{p}</span> : p)}</h2>{q.promptKk && <Say text={q.say} />}</div>
    {q.en && (q.slip ? twist !== 'nohints' || got !== null ? <p className="en">{q.en}</p> : <button type="button" className="quiet" onClick={() => setHelp(true)} hidden={help}>Hint</button> : null)}
    {help && got === null && <p className="en">{q.en}</p>}
    <div className="opts">{q.options.map((o, i) => <button type="button" key={o} lang={q.optionsKk ? 'kk' : 'en'} disabled={got !== null} className={'opt' + (got !== null && i === q.answer ? ' good' : got === i ? ' bad' : '')} onClick={() => choose(i)}>{o}</button>)}</div>
    {got !== null && <Verdict ok={ok} right={q.promptKk && q.slip ? q.say : q.options[q.answer]} note={ok ? undefined : q.note} next={next} />}
  </div>
}
export function KzKeys({ add, back }: { add: (c: string) => void; back?: () => void }) {
  return <div className="keys">{[...'әөүұіғқңһ'].map(k => <button type="button" key={k} onPointerDown={e => e.preventDefault()} onClick={() => add(k)}>{k}</button>)}{back && <button type="button" onClick={back} aria-label="Delete">⌫</button>}</div>
}
export function SpellView({ q, onDone }: { q: SpellQ; onDone: (ok: boolean, x: Extra) => void }) {
  const { twist } = useApp()
  const [picked, setPicked] = useState<number[]>([]), [text, setText] = useState(''), [res, setRes] = useState<'right' | 'close' | 'wrong' | null>(null), [help, setHelp] = useState(false)
  const input = useRef<HTMLInputElement>(null), reported = useRef(false)
  const word = q.tiles ? picked.map(i => q.tiles![i]).join('') : text
  const check = () => { if (!res && word) { setRes(judge(word, q.answer, !q.tiles)); speak(q.answer) } }
  return <form className="q" onSubmit={e => { e.preventDefault(); check() }}>
    <Label>{q.label}</Label>
    <div className="prompt">{q.emoji && <span className="emoji">{q.emoji}</span>}<h2>{q.prompt}</h2></div>
    {q.tiles ? <>
      <div className="slot" lang="kk" aria-live="polite">{word || <span> </span>}</div>
      <div className="tiles">{q.tiles.map((c, i) => <button type="button" lang="kk" key={i} className="tile" disabled={!!res || picked.includes(i)} onClick={() => setPicked(p => [...p, i])}>{c}</button>)}<button type="button" className="tile" aria-label="Delete" disabled={!!res} onClick={() => setPicked(p => p.slice(0, -1))}>⌫</button></div>
    </> : <>
      <input ref={input} id="typed" lang="kk" className="field" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} aria-label="Your answer in Kazakh" value={text} disabled={!!res} onChange={e => setText(e.target.value)} />
      <KzKeys add={c => { const el = input.current!, a = el.selectionStart ?? text.length, b = el.selectionEnd ?? a; setText(text.slice(0, a) + c + text.slice(b)); requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + 1, a + 1) }) }} />
    </>}
    {help ? <p className="en" lang="kk">{q.answer.slice(0, 2)}…</p> : twist !== 'nohints' && !res && <button type="button" className="quiet" onClick={() => setHelp(true)}>Hint</button>}
    {res ? <Verdict ok={res !== 'wrong'} close={res === 'close'} right={q.answer} next={() => { if (!reported.current) { reported.current = true; onDone(res !== 'wrong', { hint: help || res === 'close', built: true }) } }} />
      : <button type="submit" className="btn" disabled={!word}>Check</button>}
  </form>
}
export const QView = ({ q, onDone }: { q: Q; onDone: (ok: boolean, x: Extra) => void }) => q.kind === 'choice' ? <ChoiceView q={q} onDone={onDone} /> : <SpellView q={q} onDone={onDone} />

/** Runs a list of tasks one after another */
export function Steps<X>({ items, render, done }: { items: X[]; render: (x: X, next: () => void) => ReactNode; done: () => void }) {
  const [i, setI] = useState(0), end = useRef(false)
  useEffect(() => { if (i >= items.length && !end.current) { end.current = true; done() } })
  if (i >= items.length) return null
  return <><Bar at={i} of={items.length} /><div className="step" key={i}>{render(items[i], () => setI(n => (n === i ? n + 1 : n)))}</div></>
}
