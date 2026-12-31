import '@fontsource-variable/nunito'
import './style.css'
import { createRoot } from 'react-dom/client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppCtx, chime, hasVoice, speak, useApp, type App } from './app'
import { STEPS, WORDS, type Word } from './data'
import { PATTERNS, stepIndex } from './data/grammar'
import { sentencesOf } from './data'
import { PROVERBS } from './data/proverbs'
import { GAME, GAMES, advance, dueWords, gameOpen, planOne, planRun, rngFrom, weakSteps, wordsMet, type GameId, type Round, type Twist } from './core/planner'
import { assume, dayKey, fresh, isKnown, load, loadPrefs, nowOf, parseSave, record, savePrefs, store, streak, weekKey, type Mode, type Prefs, type Save } from './core/store'
import { Aitys, Caravan, ForgeGame, Impostor, PairRace, Storm, TimeMachine } from './games/action'
import { Detective, Episode, Messages, SceneGame } from './games/scenes'
import type { Ctx } from './games/gen'
import { Say, type GameProps, type Tally } from './ui/bits'
import { VILLAGE_SIZE, Village, itemName } from './ui/village'

const VIEW: Record<GameId, (p: GameProps) => React.ReactNode> = {
  pair: PairRace, storm: Storm, forge: ForgeGame, bazaar: SceneGame, yurt: SceneGame, taxi: SceneGame, detective: Detective, messages: Messages, caravan: Caravan, time: TimeMachine, impostor: Impostor, episode: Episode, aitys: Aitys,
}
const NAME: Record<GameId, { name: string; kk: string; line: string }> = { ...GAME, aitys: { name: 'Aitys', kk: 'Айтыс', line: 'Quick replies against a rival. The hardest things of the week.' } } as never
const TWIST: Record<Twist, string> = { nohints: 'Surprise: no hints this time', fast: 'Surprise: the clock runs faster', kazakh: 'Surprise: the game speaks only Kazakh', sound: 'Surprise: listen first, read later' }

type Screen = { at: 'home' } | { at: 'run' } | { at: 'one'; round: Round; key: number } | { at: 'games' } | { at: 'aul' } | { at: 'settings' }

function Root() {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs)
  const [save, setSave] = useState<Save>(() => load(prefs.mode))
  const ref = useRef(save)
  const [screen, setScreen] = useState<Screen>({ at: 'home' })
  const [twist, setTwist] = useState<Twist | undefined>()
  const put = useCallback((s: Save, mode: Mode) => { ref.current = s; store(mode, s); setSave(s) }, [])
  const change = useCallback((f: (s: Save) => void) => { const s = { ...ref.current, mem: { ...ref.current.mem } }; f(s); put(s, prefs.mode) }, [prefs.mode, put])
  const now = useCallback(() => nowOf(ref.current), [])
  const app: App = useMemo(() => ({
    save, prefs, now, twist, change,
    record: (ids, r, slip) => change(s => {
      for (const id of new Set(ids)) {
        // later grammar may show up in a story or a filler sentence, but it is not scored before its time
        if (id.startsWith('g:') && stepIndex(id.slice(2)) > s.step) continue
        if (s.mem[id]) s.mem[id] = { ...s.mem[id] }
        record(s, id, r, now())
        if (!r.ok && s.pending && !s.pending.missed.includes(id)) s.pending = { ...s.pending, missed: [...s.pending.missed, id] }
      }
      if (slip) s.slips = [slip, ...s.slips.filter(x => x !== slip)].slice(0, 20)
    }),
  }), [save, prefs, now, twist, change])
  const prefer = (p: Prefs) => { savePrefs(p); if (p.mode !== prefs.mode) { const s = load(p.mode); ref.current = s; setSave(s); setScreen({ at: 'home' }) } setPrefs(p) }
  const home = () => { setTwist(undefined); setScreen({ at: 'home' }) }
  useEffect(() => { window.scrollTo(0, 0) }, [screen])

  const start = () => {
    const today = dayKey(now())
    if (ref.current.pending?.day !== today) change(s => { s.pending = { day: today, rounds: planRun(s, now(), Math.random, { voice: hasVoice() }), at: 0, right: 0, total: 0, missed: [] } })
    setScreen({ at: 'run' })
  }
  const play = (g?: GameId) => {
    const s = ref.current, open = GAMES.filter(x => gameOpen(s, x.id) && x.id !== 'episode').sort((a, b) => (s.lastPlayed[a.id] ?? '').localeCompare(s.lastPlayed[b.id] ?? ''))
    setScreen({ at: 'one', round: planOne(s, now(), Math.random, g ?? open[Math.floor(Math.random() * Math.min(4, open.length))].id), key: Date.now() })
  }
  return <AppCtx.Provider value={app}>
    {prefs.mode === 'test' && screen.at !== 'run' && screen.at !== 'one' && <button className="testing" onClick={() => setScreen({ at: 'settings' })}>Testing mode{save.dayOffset ? `, day +${save.dayOffset}` : ''}. Tap for tools</button>}
    {!save.onboarded ? <Welcome done={lvl => change(s => {
      s.onboarded = true
      if (lvl) { s.start = lvl; s.step = Math.min(lvl + 1, STEPS.length - 1); assume(s, WORDS.filter(w => stepIndex(w.step) < lvl && stepIndex(w.step) > 0).map(w => w.id), now()); for (const w of WORDS.filter(w => w.step === 'A1.0')) assume(s, [w.id], now()) }
    })} /> : screen.at === 'home' ? <Home start={start} play={() => play()} go={at => setScreen({ at } as Screen)} />
      : screen.at === 'run' ? <Run quit={home} setTwist={setTwist} again={() => play()} />
        : screen.at === 'one' ? <One key={screen.key} round={screen.round} quit={home} setTwist={setTwist} again={() => play()} same={() => play(screen.round.game)} />
          : screen.at === 'games' ? <Games back={home} play={play} />
            : screen.at === 'aul' ? <Aul back={home} />
              : screen.at === 'settings' ? <Settings back={home} prefs={prefs} prefer={prefer} put={s => put(s, prefs.mode)} /> : <Home start={start} play={() => play()} go={at => setScreen({ at } as Screen)} />}
  </AppCtx.Provider>
}

function Welcome({ done }: { done: (step: number) => void }) {
  return <main className="page welcome"><Village runs={8} /><section className="sheet"><h1>How much Kazakh do you know?</h1><p>You can change this later by starting over. The games adjust to you either way.</p>
    <div className="opts one"><button className="opt" onClick={() => done(0)}>None, or just a few words</button><button className="opt" onClick={() => done(stepIndex('A1.9'))}>I read the letters and know simple phrases</button><button className="opt" onClick={() => done(stepIndex('A2.1'))}>I can talk about my day</button><button className="opt" onClick={() => done(stepIndex('B1.1'))}>I get by in most conversations</button></div></section></main>
}

function Home({ start, play, go }: { start: () => void; play: () => void; go: (s: 'games' | 'aul' | 'settings') => void }) {
  const { save, now } = useApp(), d = now(), today = dayKey(d)
  const finished = save.runs.some(r => r.day === today), half = save.pending?.day === today && save.pending.at > 0
  const n = streak(save, today), hour = d.getHours(), night = hour < 6 || hour >= 20
  return <main className="page home"><Village runs={save.runs.length} night={night} />
    <section className="sheet"><h1 lang="kk">{hour < 12 && hour >= 5 ? 'Қайырлы таң!' : hour < 18 && hour >= 5 ? 'Қайырлы күн!' : 'Қайырлы кеш!'}</h1>
      <p>{finished ? 'Done for today. The story goes on tomorrow.' : half ? 'Your run is waiting where you left it.' : save.runs.length ? 'Five short games, about ten minutes.' : 'Your first five games are ready.'}</p>
      {finished ? <button className="btn huge" onClick={play}>One more game</button> : <button className="btn huge" onClick={start}>{half ? 'Continue' : 'Start'}</button>}
      <p className="facts">{n > 0 && <span><b>{n}</b> {n === 1 ? 'day' : 'days'} in a row</span>}{save.runs.length > 0 && <span><b>{Object.entries(save.mem).filter(([k, m]) => k.startsWith('w:') && isKnown(m)).length}</b> words that stuck</span>}</p>
      <nav><button onClick={() => go('games')}>Games</button><button onClick={() => go('aul')}>My aul</button><button onClick={() => go('settings')}>Settings</button></nav></section></main>
}

/** Before a game: its name, a surprise, a new pattern and new words */
function Intro({ round, go }: { round: Round; go: () => void }) {
  const app = useApp(), g = NAME[round.game]
  const p = PATTERNS.find(x => x.step === round.newPattern)
  const pages: ('title' | 'pattern' | number)[] = ['title', ...(p ? ['pattern' as const] : []), ...Array.from({ length: Math.ceil(round.fresh.length / 3) }, (_, i) => i)]
  const [i, setI] = useState(0), page = pages[i], next = () => (i + 1 < pages.length ? setI(i + 1) : go())
  if (page === 'title') return <div className="q center intro"><p className="kk-name" lang="kk">{g.kk}</p><h1>{g.name}</h1><p>{g.line}</p>{round.twist && <p className="twist">{TWIST[round.twist]}</p>}<button className="btn" autoFocus onClick={next}>Play</button></div>
  if (page === 'pattern') return <div className="q"><p className="label">Something new</p><h2>{p!.name}</h2><p className="tip">{p!.tip}</p><ul className="examples">{sentencesOf(p!.step).slice(0, 3).map(s => <li key={s.id}><Say text={s.text} /><div><b lang="kk">{s.before}<mark>{s.right}</mark>{s.after}</b><span>{s.en}</span></div></li>)}</ul><button className="btn" autoFocus onClick={next}>Got it</button></div>
  const words = round.fresh.slice((page as number) * 3, (page as number) * 3 + 3)
  return <div className="q"><p className="label">New words for this game</p><ul className="new-words">{words.map(w => <NewWord key={w.id} w={w} />)}</ul><button className="btn" autoFocus onClick={() => { chime('tap', app.prefs.sound); next() }}>Next</button></div>
}
function NewWord({ w }: { w: Word }) {
  const app = useApp(), [known, setKnown] = useState(false)
  return <li><span className="emoji">{w.e ?? ''}</span><div><b lang="kk">{w.kk}</b><span>{w.en}</span></div><Say text={w.kk} /><button type="button" className="quiet" disabled={known} onClick={() => { setKnown(true); speak(w.kk); app.record([w.id], { ok: true, easy: true, game: 'intro' }) }}>{known ? 'Noted' : 'I know it'}</button></li>
}

function Play({ round, done, setTwist }: { round: Round; done: (t: Tally) => void; setTwist: (t?: Twist) => void }) {
  const app = useApp(), [on, setOn] = useState(false)
  const ctx = useMemo<Ctx>(() => ({ save: app.save, round, r: rngFrom(Math.floor(Math.random() * 1e9)) }), [round, on]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setTwist(round.twist); return () => setTwist(undefined) }, [round, setTwist])
  const V = VIEW[round.game]
  return on ? <V ctx={ctx} done={t => {
    app.change(s => {
      const g = round.game, today = dayKey(app.now()); s.lastPlayed = { ...s.lastPlayed, [g]: today }
      if (t.score !== undefined) { const wk = weekKey(app.now()); s.best = { ...s.best, [g]: Math.max(s.best[g] ?? 0, t.score) }; s.weeks = Object.fromEntries(Object.entries({ ...s.weeks, [wk]: { ...s.weeks[wk], [g]: Math.max(s.weeks[wk]?.[g] ?? 0, t.score) } }).sort().slice(-4)) }
    })
    done(t)
  }} /> : <Intro round={round} go={() => setOn(true)} />
}
const Top = ({ quit, at, of }: { quit: () => void; at?: number; of?: number }) => <div className="top"><button className="x" aria-label="Leave the game" onClick={quit}>✕</button>{of && <div className="dots" aria-label={`Game ${at! + 1} of ${of}`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < at! ? 'done' : i === at ? 'now' : ''} />)}</div>}</div>

interface Finished { right: number; total: number; item: string | null; proverb: number | null; opened: GameId[] }
function Run({ quit, setTwist, again }: { quit: () => void; setTwist: (t?: Twist) => void; again: () => void }) {
  const app = useApp(), p = app.save.pending
  const [end, setEnd] = useState<Finished | null>(null)
  if (end) return <main className="page finish"><Village runs={app.save.runs.length} /><section className="sheet"><h1 lang="kk">Жарайсың!</h1><p>Done for today. You got {end.right} of {end.total} right{end.right < end.total ? ', and the rest will come back soon.' : '.'}</p>
    {end.item && <p className="gift">Your aul now has {end.item}.</p>}
    {end.opened.map(g => <p className="gift" key={g}>A new game has appeared: <b>{NAME[g].name}</b>.</p>)}
    {end.proverb !== null && <Proverb i={end.proverb} />}
    <button className="btn huge" autoFocus onClick={quit}>See you tomorrow</button><button className="btn ghosty" onClick={again}>One more game</button></section></main>
  const round = p?.rounds[p.at]
  if (!p || !round) return <main className="page finish"><section className="sheet"><button className="btn" onClick={quit}>Home</button></section></main>
  const done = (t: Tally) => {
    const right = p.right + t.right, total = p.total + t.total
    if (p.at + 1 < p.rounds.length) { app.change(s => { s.pending = { ...s.pending!, at: p.at + 1, right, total } }); return }
    const box: { out: Finished | null } = { out: null }
    app.change(s => {
      const d = app.now(), today = dayKey(d), before = GAMES.filter(g => gameOpen(s, g.id)).map(g => g.id)
      s.runs = [...s.runs, { day: today, right, total }]; s.pending = null
      advance(s, d)
      // a proverb for every third run
      const proverb = s.runs.length % 3 === 0 && s.proverbs.length < PROVERBS.length ? s.proverbs.length : null
      if (proverb !== null) s.proverbs = [...s.proverbs, proverb]
      box.out = { right, total, item: itemName(s.runs.length), proverb, opened: GAMES.filter(g => gameOpen(s, g.id) && !before.includes(g.id)).map(g => g.id) }
    })
    chime('win', app.prefs.sound); setEnd(box.out)
  }
  return <main className="play"><Top quit={quit} at={p.at} of={p.rounds.length} /><Play key={p.at} round={round} done={done} setTwist={setTwist} /></main>
}
function One({ round, quit, setTwist, again, same }: { round: Round; quit: () => void; setTwist: (t?: Twist) => void; again: () => void; same: () => void }) {
  const [t, setT] = useState<Tally | null>(null)
  return <main className="play"><Top quit={quit} />{t ? <div className="q center"><h1>{t.right} of {t.total}</h1><p>{t.right === t.total ? 'Not a single mistake.' : 'What you missed will come back.'}</p><button className="btn" autoFocus onClick={same}>Play it again</button><button className="btn ghosty" onClick={again}>A different game</button><button className="quiet" onClick={quit}>Home</button></div> : <Play round={round} done={setT} setTwist={setTwist} />}</main>
}
const Proverb = ({ i }: { i: number }) => <blockquote className="proverb"><b lang="kk">{PROVERBS[i].kk}</b><span>{PROVERBS[i].en}</span><small>{PROVERBS[i].note}</small></blockquote>

function Games({ back, play }: { back: () => void; play: (g: GameId) => void }) {
  const { save, prefs } = useApp(), all = prefs.mode === 'test'
  const list: GameId[] = [...GAMES.map(g => g.id), 'aitys']
  return <main className="page plain"><header className="head"><button className="x" aria-label="Back" onClick={back}>✕</button><h1>Games</h1></header>{all && <p className="en">Testing mode opens every game.</p>}
    <div className="games">{list.map(id => { const open = all || (id === 'aitys' ? save.runs.length >= 3 : gameOpen(save, id)); return <button key={id} disabled={!open} className={open ? 'g-' + id : 'shadow'} onClick={() => play(id)}><b>{open ? NAME[id].name : '? ? ?'}</b><span lang="kk">{open ? NAME[id].kk : ''}</span><small>{open ? NAME[id].line : 'Keep playing and it will appear'}</small>{open && save.best[id] ? <i>Best {save.best[id]}</i> : null}</button> })}</div></main>
}
function Aul({ back }: { back: () => void }) {
  const { save } = useApp(), n = save.runs.length
  return <main className="page plain"><header className="head"><button className="x" aria-label="Back" onClick={back}>✕</button><h1>My aul</h1></header><Village runs={n} />
    <p>{n < VILLAGE_SIZE ? `Every finished run adds something. ${VILLAGE_SIZE - n} surprises are still on the way.` : 'Your aul is complete.'}</p>
    <h2>Proverbs</h2>{save.proverbs.length ? save.proverbs.map(i => <Proverb key={i} i={i} />) : <p className="en">You collect one with every third run.</p>}
    {save.aitys.length > 0 && <p>Aitys: {save.aitys.filter(a => a.won).length} won of {save.aitys.length}.</p>}</main>
}

function Settings({ back, prefs, prefer, put }: { back: () => void; prefs: Prefs; prefer: (p: Prefs) => void; put: (s: Save) => void }) {
  const { save, now, change } = useApp(), test = prefs.mode === 'test'
  const [text, setText] = useState(''), [msg, setMsg] = useState(''), [sure, setSure] = useState(false)
  const jump = (n: number) => change(s => { s.dayOffset += n; s.pending = null })
  return <main className="page plain settings"><header className="head"><button className="x" aria-label="Back" onClick={back}>✕</button><h1>Settings</h1></header>
    <section><h2>{test ? 'You are testing' : 'You are learning for real'}</h2><p>{test ? 'Test progress is kept apart. Your real learning path stays empty until you switch.' : 'Your progress is saved in this browser. Testing has its own separate progress.'}</p>
      <button className="btn" onClick={() => prefer({ ...prefs, mode: test ? 'real' : 'test' })}>{test ? 'Start learning for real' : 'Go to testing mode'}</button></section>
    <section><label className="switch"><input id="sound" type="checkbox" checked={prefs.sound} onChange={e => prefer({ ...prefs, sound: e.target.checked })} /> Sound effects</label><p className="en">{hasVoice() ? 'This device has a Kazakh voice, so words are read aloud.' : 'This device has no Kazakh voice, so words are not read aloud.'}</p></section>
    {test && <section><h2>Testing tools</h2><div className="row wrap"><button className="btn ghosty" onClick={() => jump(1)}>Jump one day</button><button className="btn ghosty" onClick={() => jump(7)}>Jump one week</button><button className="btn ghosty" onClick={() => change(s => { s.step = Math.min(STEPS.length - 1, s.step + 5); s.pending = null })}>Open 5 more topics</button></div>
      <details><summary>What the app is tracking</summary><p>Today is {dayKey(now())}. Newest topic: {STEPS[save.step]} {PATTERNS[save.step].name}. Words met: {wordsMet(save)} of {WORDS.length}. Due today: {dueWords(save, now()).length}. Runs: {save.runs.length}.</p>
        <ol className="track">{weakSteps(save, now()).slice(0, 12).map(s => { const m = save.mem['g:' + s]; return <li key={s}>{s} {PATTERNS[stepIndex(s)].name}: {m ? `${m.hist.filter(Boolean).length} of last ${m.hist.length} right, ${m.games.length} games, next ${dayKey(new Date(m.card.due))}` : 'not seen yet'}</li> })}</ol></details></section>}
    <section><h2>Backup</h2><p>Progress lives in this browser only. Copy it to move to another device or to keep it safe.</p><button className="btn ghosty" onClick={async () => { const t = JSON.stringify(save); setText(t); try { await navigator.clipboard.writeText(t); setMsg('Copied. Paste it into a note.') } catch { setMsg('Select the text below and copy it.') } }}>Copy my progress</button>
      <textarea id="backup" aria-label="Backup text" rows={3} value={text} placeholder="Paste a backup here to restore it" onChange={e => setText(e.target.value)} /><button className="btn ghosty" disabled={!text.trim()} onClick={() => { const s = parseSave(text); if (s) { put(s); setMsg('Restored.') } else setMsg('That text is not a backup from this app. Nothing changed.') }}>Restore from this text</button>{msg && <p role="status">{msg}</p>}</section>
    <section><h2>Start over</h2><p>{test ? 'Clears test progress only.' : 'Clears your real progress. Copy a backup first if you might want it.'}</p>{sure ? <div className="row"><button className="btn danger" onClick={() => { put(fresh()); setSure(false); back() }}>Yes, clear it</button><button className="btn ghosty" onClick={() => setSure(false)}>Keep it</button></div> : <button className="btn ghosty" onClick={() => setSure(true)}>{test ? 'Clear test progress' : 'Clear my progress'}</button>}</section></main>
}
createRoot(document.getElementById('root')!).render(<Root />)
