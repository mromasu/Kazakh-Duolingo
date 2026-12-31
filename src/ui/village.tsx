/** The aul: it starts with one yurt, one thing is added for every finished run and nothing is ever taken away */
const ITEMS: [string, number, number, number][] = [ // kind, x, y, size
  ['yurt', 300, 232, 1], ['fire', 226, 262, 1], ['🐑', 150, 262, 26], ['tree', 470, 214, 1], ['🐎', 410, 258, 34], ['yurt', 120, 222, 0.8], ['🐑', 185, 282, 26], ['flag', 352, 206, 1], ['🐕', 262, 284, 24],
  ['tree', 40, 226, 1.1], ['🐫', 500, 276, 38], ['yurt', 560, 232, 0.9], ['👵', 336, 278, 28], ['tree', 520, 208, 0.8], ['🐐', 90, 288, 26], ['🧒', 208, 296, 26], ['well', 440, 288, 1], ['🐎', 30, 292, 36], ['yurt', 210, 206, 0.6], ['🐄', 566, 296, 34],
  ['tree', 590, 214, 1.2], ['👴', 372, 288, 28], ['🐑', 120, 304, 26], ['yurt', 420, 208, 0.6], ['🪕', 300, 300, 24], ['🦅', 460, 60, 30], ['🐓', 246, 306, 22], ['🌷', 60, 312, 22], ['🌷', 400, 312, 22], ['🐈', 470, 308, 22],
]
export const VILLAGE_SIZE = ITEMS.length - 1
const NAMES: Record<string, string> = { yurt: 'a yurt', fire: 'a camp fire', tree: 'a tree', flag: 'a flag', well: 'a well', '🐑': 'a sheep', '🐎': 'a horse', '🐕': 'a dog', '🐫': 'a camel', '👵': 'a grandmother', '🐐': 'a goat', '🧒': 'a child', '🐄': 'a cow', '👴': 'a grandfather', '🪕': 'a dombra', '🦅': 'an eagle', '🐓': 'a rooster', '🌷': 'wild tulips', '🐈': 'a cat' }
export const itemName = (n: number) => (n >= 1 && n < ITEMS.length ? NAMES[ITEMS[n][0]] : null)

const Yurt = () => <g><path d="M-52 0V-34h104V0z" fill="var(--felt)" /><path d="M-52-34Q-40-66 0-76 40-66 52-34z" fill="var(--felt)" /><path d="M10-34V0h42v-34Q44-62 6-75z" fill="var(--felt-shade)" /><path d="M-52-38h104v9H-52z" fill="var(--berry)" /><path d="M-48-33l8-4 8 4 8-4 8 4 8-4 8 4 8-4 8 4 8-4 8 4 8-4 8 4" fill="none" stroke="var(--gold)" strokeWidth="2.4" /><path d="M-11 0v-27h22V0z" fill="#9a4a25" /><path d="M0 0v-27M-11-13h22" stroke="#6e3216" strokeWidth="1.6" /><path d="M-12-74q12-9 24 0l-3 5h-18z" fill="var(--berry)" /></g>
const Tree = () => <g><path d="M-3 0h6v-18h-6z" fill="#6e4a2b" /><path d="M0-70L20-14H-20z" fill="var(--pine)" /><path d="M0-70L20-14H2z" fill="var(--pine-shade)" /></g>
const Fire = () => <g><path d="M-14 0L14-6M-14-6L14 0" stroke="#6e4a2b" strokeWidth="5" strokeLinecap="round" /><path d="M0-34q14 14 9 24-3 6-9 6t-9-6q-3-8 4-12 5-4 5-12z" fill="#ff8a1f" /><path d="M0-20q6 7 4 12-4 4-8 0-1-6 4-12z" fill="var(--gold)" /></g>
const Flag = () => <g><path d="M0 0v-62" stroke="#7a6a5a" strokeWidth="3" /><path d="M1-61q12-6 22 0t20 0v24q-10 6-20 0t-22 0z" fill="#00a7c7" /><circle cx="21" cy="-49" r="5" fill="var(--gold)" /></g>
const Well = () => <g><path d="M-16 0v-16h32V0z" fill="#8c8f98" /><path d="M-16-16v-18M16-16v-18" stroke="#6e4a2b" strokeWidth="3" /><path d="M-22-32L0-46l22 14z" fill="#a8622c" /></g>
const DRAW: Record<string, () => React.JSX.Element> = { yurt: Yurt, tree: Tree, fire: Fire, flag: Flag, well: Well }

export function Village({ runs, night }: { runs: number; night?: boolean }) {
  const shown = ITEMS.slice(0, runs + 1).sort((a, b) => a[2] - b[2])
  return <svg className="village" viewBox="0 0 620 320" preserveAspectRatio="xMidYMax slice" role="img" aria-label={`Your aul, with ${shown.length} things in it`}>
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--sky-top)" /><stop offset="1" stopColor="var(--sky-low)" /></linearGradient></defs>
    <rect width="620" height="320" fill="url(#sky)" />
    {night ? <><circle cx="500" cy="62" r="24" fill="#f6ecd0" /><circle cx="510" cy="55" r="21" fill="var(--sky-top)" />{[[80, 40], [160, 70], [250, 30], [340, 58], [410, 26], [570, 110], [40, 100]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.8" fill="#fff" />)}</> : <><circle cx="500" cy="66" r="30" fill="var(--gold)" /><g stroke="var(--gold)" strokeWidth="4" strokeLinecap="round">{Array.from({ length: 12 }, (_, i) => <path key={i} d="M500 24v-10" transform={`rotate(${i * 30} 500 66)`} />)}</g></>}
    <path d="M0 190L70 116l44 40 76-86 70 78 54-48 80 78 60-60 66 62 50-44 50 54v60H0z" fill="var(--far)" /><path d="M190 70l24 27-14 4-10-8-13 10-9-6zM454 118l20 19-12 3-9-6-10 6zM70 116l18 16-10 4-9-5-10 4z" fill="#fff" opacity=".9" />
    <path d="M0 208q90-40 200-20t210-6 210 10v128H0z" fill="var(--mid)" /><path d="M0 236q140-34 320-10t300-10v104H0z" fill="var(--near)" />
    <path d="M340 320q-40-30-10-52t-20-40" fill="none" stroke="var(--path)" strokeWidth="13" strokeLinecap="round" />
    {shown.map(([k, x, y, z], i) => { const D = DRAW[k]; return D ? <g key={i} transform={`translate(${x} ${y}) scale(${z})`}><ellipse cx="6" cy="1" rx={k === 'yurt' ? 60 : 18} ry={k === 'yurt' ? 7 : 4} fill="#000" opacity=".12" /><D /></g> : <text key={i} x={x} y={y} fontSize={z} textAnchor="middle">{k}</text> })}
  </svg>
}
