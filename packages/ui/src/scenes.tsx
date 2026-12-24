import { useState, type CSSProperties, type ReactNode } from 'react'
import { eq, msg, type Action, type Cell, type Face, type Gauge, type Scene } from '@bhed/engine'
import { Spirit } from './characters.tsx'
import { useT } from './context.tsx'
import { FaceView } from './face.tsx'

type Vars = CSSProperties & Record<`--${string}`, string | number>
const vars = (v: Vars): CSSProperties => v
export type Send = (a: Action) => void
interface Common {
  readonly send: Send
  readonly focus: number | null
  readonly onFocus: (i: number) => void
  readonly bad: boolean
}
type Of<K extends Scene['kind']> = Common & { readonly scene: Extract<Scene, { kind: K }> }

/** One board region. The union is exhaustive, so a new scene kind cannot be forgotten. */
export function SceneView({ scene, ...rest }: Common & { readonly scene: Scene }): ReactNode {
  switch (scene.kind) {
    case 'gates':
      return <Gates scene={scene} {...rest} />
    case 'lane':
      return <Lane scene={scene} {...rest} />
    case 'row':
      return <Row scene={scene} {...rest} />
    case 'balance':
      return <Balance scene={scene} {...rest} />
    case 'graph':
      return <Graph scene={scene} {...rest} />
    case 'dials':
      return <Dials scene={scene} {...rest} />
    case 'grids':
      return <Grids scene={scene} {...rest} />
    case 'towers':
      return <Towers scene={scene} {...rest} />
    case 'gauges':
      return <Gauges scene={scene} {...rest} />
    case 'cards':
      return <Cards scene={scene} {...rest} />
    case 'seats':
      return <Seats scene={scene} {...rest} />
    case 'study':
      return <Study scene={scene} {...rest} />
  }
}

function Gates({ scene, focus, onFocus, bad }: Of<'gates'>): ReactNode {
  const t = useT()
  const now = scene.spirits.map((s) => s.gate)
  const [path, setPath] = useState({ now, was: now })
  if (!eq(path.now, now)) setPath({ now, was: path.now })
  const goals = (g: number): number[] => scene.spirits.flatMap((s, i) => (s.goal === g ? [i] : []))
  const crowd = (g: number): boolean => now.filter((x) => x === g).length > 1
  return (
    <div className={`scene gates ${scene.draft ? 'is-draft' : ''}`} style={vars({ '--n': scene.gates })}>
      <div className="gate-row">
        {Array.from({ length: scene.gates }, (_, g) => (
          <div
            key={g}
            className={`gate ${now.includes(g) ? 'lit' : ''} ${bad && crowd(g) ? 'bad' : ''} ${goals(g).length ? 'goal' : ''}`}
            style={vars({ '--lift': Math.round(Math.sin(((g + 0.5) / scene.gates) * Math.PI) * 100) / 100 })}
          >
            <svg viewBox="0 0 60 84" aria-hidden="true">
              <path className="glow" d="M10 84V34a20 20 0 0140 0v50z" />
              <path className="post" d="M4 84V34C4 12 56 12 56 34v50H47V36c0-13-34-13-34 0v48z" />
              <path className="beam" d="M0 24c18-9 42-9 60 0l-2-8C42 7 18 7 2 16z" />
              <path className="wick" d="M30 20v5" />
              <path className="lamp" d="M24 25h12l3 11H21z" />
            </svg>
            {goals(g).length > 0 && (
              <span className="gate-goals" aria-hidden="true">
                {goals(g).map((i) => (
                  <span key={i} className={`flag flag-${i}`}>
                    <Spirit i={i} />
                  </span>
                ))}
              </span>
            )}
            <b aria-hidden="true">{g}</b>
          </div>
        ))}
      </div>
      <svg className="hops" viewBox={`0 0 ${scene.gates} 10`} preserveAspectRatio="none" aria-hidden="true">
        {path.now.map((b, i) => {
          const a = path.was[i] ?? b
          return a === b ? null : (
            <path
              key={`${i}-${a}-${b}`}
              className={`hop hop-${i}`}
              d={`M${a + 0.5} 9Q${(a + b) / 2 + 0.5} ${-1 - i * 2} ${b + 0.5} 9`}
              vectorEffect="non-scaling-stroke"
            />
          )
        })}
      </svg>
      {scene.spirits.map((s, i) => {
        const stack = now.slice(0, i).filter((g) => g === s.gate).length
        const goal = s.goal === undefined ? null : t('play.gate.goal', { g: s.goal, xs: [msg(`spirit.${i}`)] })
        return (
          <button
            key={i}
            type="button"
            className={`spirit spirit-${i} ${focus === i ? 'on' : ''}`}
            aria-pressed={focus === i}
            style={vars({ '--g': s.gate, '--k': stack })}
            onClick={() => {
              onFocus(i)
            }}
            aria-label={`${t('play.spirit', { who: msg(`spirit.${i}`), rule: s.rule, g: s.gate })}${goal ? ` ${goal}` : ''}`}
          >
            <Spirit i={i} />
          </button>
        )
      })}
    </div>
  )
}

const Token = ({ face }: { face: Face }): ReactNode => {
  const t = useT()
  return (
    <li className="token" aria-label={t(face.label)}>
      <FaceView face={face} />
    </li>
  )
}
function Lane({ scene }: Of<'lane'>): ReactNode {
  const t = useT()
  const held = scene.shape === 'lifo' ? [...scene.held].reverse() : scene.held
  return (
    <div className={`scene lane ${scene.shape}`}>
      <section>
        <h3>{t('scene.arrivals')}</h3>
        <ul>
          {scene.arrivals.map((f, i) => (
            <Token key={`${t(f.label)}${i}`} face={f} />
          ))}
        </ul>
      </section>
      <section className="hold">
        <h3>{t(scene.shape === 'fifo' ? 'scene.ferry' : 'scene.pile')}</h3>
        <ul>
          {held.map((f) => (
            <Token key={t(f.label)} face={f} />
          ))}
          {Array.from({ length: Math.max(0, Math.min(scene.capacity, 6) - held.length) }, (_, i) => (
            <li key={i} className="token empty" aria-hidden="true" />
          ))}
        </ul>
      </section>
      <section>
        <h3>{t('scene.shore')}</h3>
        <ul>
          {scene.shore.map((f) => (
            <Token key={t(f.label)} face={f} />
          ))}
          {!scene.shore.length && <li className="token empty" aria-hidden="true" />}
        </ul>
      </section>
      {scene.goal.length > 0 && (
        <section className="want">
          <h3>{t('scene.wanted')}</h3>
          <ul>
            {scene.goal.map((f) => (
              <Token key={t(f.label)} face={f} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

const MARK: Readonly<Record<NonNullable<Cell['mark']>, string>> = {
  goal: 'mark.goal',
  ok: 'mark.ok',
  bad: 'mark.bad',
  focus: 'mark.focus',
  ghost: 'mark.ghost',
  wall: 'mark.wall',
  fire: 'mark.fire',
  home: 'mark.home',
}
/** A cell is a button only while the engine offers an action for it. */
export function CellView({ cell, send, name, className = '' }: { cell: Cell; send: Send; name?: string; className?: string }): ReactNode {
  const t = useT()
  const own = cell.label ? t(cell.label) : ''
  const label = [
    `${own},`.startsWith(`${name ?? '-'},`) ? '' : name,
    own ? own : cell.face ? t(cell.face.label) : '',
    cell.on ? t('mark.on') : '',
    cell.mark ? t(msg(MARK[cell.mark])) : '',
  ]
    .filter(Boolean)
    .join(', ')
  const look = `cell ${cell.on ? 'on' : ''} ${cell.mark ? `mark-${cell.mark}` : ''} ${cell.face || cell.on ? '' : 'vacant'} ${className}`
  const { act } = cell
  const inner = <>{cell.face && <FaceView face={cell.face} />}</>
  return act ? (
    <button
      type="button"
      className={look}
      aria-label={label}
      data-drop=""
      onClick={() => {
        send(act)
      }}
    >
      {inner}
    </button>
  ) : (
    <span className={look} role="img" aria-label={label || t('ui.blank')}>
      {inner}
    </span>
  )
}
function Row({ scene, send }: Of<'row'>): ReactNode {
  const t = useT()
  return (
    <div className="scene row-scene" style={vars({ '--n': scene.cells.length })}>
      {scene.cells.map((c, i) => (
        <div key={i} className="stone">
          <CellView cell={c} send={send} name={String(i + 1)} />
          {scene.pointers
            ?.filter((p) => p.at === i)
            .map((p) => (
              <span key={t(p.label)} className={`pointer tone-${p.tone}`}>
                {t(p.label)}
              </span>
            ))}
        </div>
      ))}
    </div>
  )
}
function Balance({ scene }: Of<'balance'>): ReactNode {
  const t = useT()
  const tilt = Math.max(-9, Math.min(9, (scene.r - scene.l) * 1.6))
  const pan = (faces: readonly Face[], total: number, side: string): ReactNode => (
    <div className={`pan ${side}`} role="img" aria-label={faces.map((f) => t(f.label)).join(', ')}>
      <div className="load">
        {faces.map((f, i) => (
          <span key={i} className="weight">
            <FaceView face={f} />
          </span>
        ))}
      </div>
      {!scene.secret && <b>{total}</b>}
    </div>
  )
  return (
    <div className={`scene balance ${tilt === 0 ? 'level' : ''}`} style={vars({ '--tilt': `${tilt}deg`, '--untilt': `${-tilt}deg` })}>
      <div className="beam-arm">
        {pan(scene.left, scene.l, 'left')}
        {pan(scene.right, scene.r, 'right')}
      </div>
      <div className="pillar" aria-hidden="true" />
    </div>
  )
}
function Graph({ scene, send }: Of<'graph'>): ReactNode {
  const t = useT()
  return (
    <div className="scene graph">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {scene.edges.map((e, i) => {
          const a = scene.nodes[e.a]
          const b = scene.nodes[e.b]
          if (!a || !b) return null
          const [dx, dy] = [b.x - a.x, b.y - a.y]
          const len = Math.hypot(dx, dy) || 1
          // Curved a little, so opposite directions do not overlap.
          const bend = e.directed ? 6 : 0
          const [mx, my] = [(a.x + b.x) / 2 - (dy / len) * bend, (a.y + b.y) / 2 + (dx / len) * bend]
          const [ex, ey] = [b.x - (dx / len) * 10.5, b.y - (dy / len) * 10.5]
          const angle = (Math.atan2(ey - my, ex - mx) * 180) / Math.PI
          return (
            <g key={i} className={`edge ${e.on ? 'on' : ''}`}>
              {e.a === e.b ? <circle cx={a.x} cy={a.y - 10} r="6" /> : <path d={`M${a.x} ${a.y}Q${mx} ${my} ${ex} ${ey}`} />}
              {e.directed && e.a !== e.b && (
                <path className="tip" d="M0 0l-5-2.800v5.600z" transform={`translate(${ex} ${ey}) rotate(${angle})`} />
              )}
              {e.text && (
                <g transform={`translate(${mx} ${my})`}>
                  <circle className="edge-bg" r="5" />
                  <text textAnchor="middle" dominantBaseline="central">
                    {e.text}
                  </text>
                </g>
              )}
            </g>
          )
        })}
      </svg>
      {scene.edges.map((e, i) => {
        const a = scene.nodes[e.a]
        const b = scene.nodes[e.b]
        const { act } = e
        return act && a && b ? (
          <button
            key={i}
            type="button"
            className={`edge-hit ${e.on ? 'on' : ''}`}
            style={{ left: `${(a.x + b.x) / 2}%`, top: `${(a.y + b.y) / 2}%` }}
            aria-pressed={!!e.on}
            aria-label={`${t(a.face.label)} – ${t(b.face.label)}${e.text ? `, ${e.text}` : ''}`}
            onClick={() => {
              send(act)
            }}
          >
            {e.text}
          </button>
        ) : null
      })}
      {scene.nodes.map((n, i) => {
        const look = `node ${n.on ? 'on' : ''} ${n.goal === undefined ? '' : n.goal === n.on ? 'met' : 'unmet'} ${n.goal ? 'want' : ''}`
        const label = [t(n.face.label), n.goal === undefined ? '' : t(n.goal ? 'mark.wanton' : 'mark.wantoff')].filter(Boolean).join(', ')
        const { act } = n
        const pos = { left: `${n.x}%`, top: `${n.y}%` }
        return act ? (
          <button
            key={i}
            type="button"
            className={look}
            style={pos}
            aria-label={label}
            onClick={() => {
              send(act)
            }}
          >
            <FaceView face={n.face} />
          </button>
        ) : (
          <span key={i} role="img" className={look} style={pos} aria-label={label}>
            <FaceView face={n.face} />
          </span>
        )
      })}
    </div>
  )
}
function Dials({ scene }: Of<'dials'>): ReactNode {
  const t = useT()
  const point = (i: number, n: number, r: number): [number, number] => [
    50 + r * Math.sin((i / n) * 2 * Math.PI),
    50 - r * Math.cos((i / n) * 2 * Math.PI),
  ]
  return (
    <div className="scene dials">
      {scene.dials.map((d, k) => {
        const name = t(d.name)
        const [gx, gy] = point(d.goal ?? 0, d.marks, 40)
        return (
          <div
            key={k}
            className="dial"
            role="img"
            aria-label={`${name}: ${d.text ?? d.at}${d.goal !== undefined ? `, ${t('ui.target')} ${d.goal}` : ''}`}
          >
            <svg viewBox="0 0 100 100" className={d.goal === d.at ? 'met' : ''} aria-hidden="true">
              <circle className="plate" cx="50" cy="50" r="47" />
              {d.goal !== undefined && <circle className="aim" cx={gx} cy={gy} r="8.500" />}
              {Array.from({ length: d.marks }, (_, i) => {
                const [x, y] = point(i, d.marks, 40)
                return d.marks <= 14 ? (
                  <text key={i} x={x} y={y} textAnchor="middle" dominantBaseline="central">
                    {d.text && i === 0 ? d.marks : i}
                  </text>
                ) : (
                  <circle key={i} cx={x} cy={y} r="1.300" />
                )
              })}
              <g className="hand" style={{ transform: `rotate(${(d.at / d.marks) * 360}deg)` }}>
                <path d="M50 55V22" />
                <path className="hand-tip" d="M50 15l4.500 9h-9z" />
              </g>
              <circle className="pin" cx="50" cy="50" r="4" />
            </svg>
            <span className="dial-name">
              {name}
              {d.text && <b>{d.text}</b>}
            </span>
          </div>
        )
      })}
    </div>
  )
}
function Grids({ scene, send }: Of<'grids'>): ReactNode {
  const t = useT()
  return (
    <div className={`scene grids panes-${scene.panes.length} ${scene.panes.every((p) => p.cells.length <= 6) ? 'small' : ''}`}>
      {scene.panes.map((p, k) => {
        const title = t(p.title)
        return (
          <figure
            key={k}
            className={p.cells.some((c) => c.act) ? 'live' : ''}
            style={vars({ '--w': p.w, '--h': Math.ceil(p.cells.length / p.w) })}
          >
            <figcaption>{title}</figcaption>
            <div className={`grid ${p.axis ? `axis-${p.axis}` : ''}`} role="group" aria-label={title} data-grid={p.w}>
              {p.cells.map((c, i) => (
                <CellView key={i} cell={c} send={send} name={t('grid.at', { r: Math.floor(i / p.w) + 1, c: (i % p.w) + 1 })} />
              ))}
            </div>
          </figure>
        )
      })}
    </div>
  )
}
function Towers({ scene, send }: Of<'towers'>): ReactNode {
  const t = useT()
  const view = (title: string, now: readonly number[]): ReactNode => (
    <figure className="skyline">
      <figcaption>{title}</figcaption>
      <div role="img" aria-label={`${title}: ${now.join(' ')}`}>
        {now.map((h, i) => (
          <span key={i}>
            {Array.from({ length: scene.max }, (_, j) => (
              <i key={j} className={scene.max - j <= h ? 'on' : ''} />
            ))}
            <b>{h}</b>
          </span>
        ))}
      </div>
    </figure>
  )
  return (
    <div className="scene towers">
      <figure className="live" style={vars({ '--w': scene.w, '--h': scene.w })}>
        <figcaption>{t('tower.plan')}</figcaption>
        <div className="grid" data-grid={scene.w} role="group" aria-label={t('tower.plan')}>
          {scene.heights.map((h, i) => {
            const act = scene.acts[i]
            const label = `${t('grid.at', { r: Math.floor(i / scene.w) + 1, c: (i % scene.w) + 1 })}, ${t('tower.height', { n: h })}`
            const body = (
              <>
                {Array.from({ length: h }, (_, j) => (
                  <i key={j} className="cube" style={vars({ '--j': j })} />
                ))}
                <b>{h}</b>
              </>
            )
            return act ? (
              <button
                key={i}
                type="button"
                className="cell lot"
                aria-label={label}
                onClick={() => {
                  send(act)
                }}
              >
                {body}
              </button>
            ) : (
              <span key={i} role="img" className="cell lot" aria-label={label}>
                {body}
              </span>
            )
          })}
        </div>
      </figure>
      {view(t('tower.frontname'), scene.front)}
      {view(t('tower.sidename'), scene.side)}
    </div>
  )
}
function GaugeView({ g, style, send }: { g: Gauge; style: 'pond' | 'bar' | 'share'; send: Send }): ReactNode {
  const t = useT()
  const name = t(g.name)
  const pct = (v: number): string => `${Math.max(0, Math.min(1, v / Math.max(1, g.max))) * 100}%`
  const label = `${name}: ${g.value}${g.goal !== undefined ? `, ${t('ui.target')} ${g.goal}` : ''}${g.note ? `, ${t(g.note)}` : ''}`
  const { act } = g
  const small = style === 'pond' && g.max <= 14
  const body = (
    <>
      <span className="gauge-name">{name}</span>
      <span className="tube" style={vars({ '--v': pct(g.value), '--goal': g.goal === undefined ? '0%' : pct(g.goal), '--max': g.max })}>
        <i className="fill" />
        {small && <i className="ticks" />}
        {g.goal !== undefined && <i className="goal-line" />}
      </span>
      <b>{style === 'share' && g.note ? t(g.note) : g.goal !== undefined ? `${g.value} / ${g.goal}` : g.value}</b>
      {g.note && style !== 'share' && <small>{t(g.note)}</small>}
    </>
  )
  const look = `gauge tone-${g.tone ?? 'mint'} ${g.value === g.goal ? 'met' : ''}`
  return act ? (
    <button
      type="button"
      className={look}
      aria-label={label}
      data-drop=""
      onClick={() => {
        send(act)
      }}
    >
      {body}
    </button>
  ) : (
    <div className={look} role="img" aria-label={label}>
      {body}
    </div>
  )
}
const Gauges = ({ scene, send }: Of<'gauges'>): ReactNode => (
  <div className={`scene gauges ${scene.style}`}>
    {scene.gauges.map((g, i) => (
      <GaugeView key={i} g={g} style={scene.style} send={send} />
    ))}
  </div>
)

const STATE = { on: 'state.on', off: 'state.off', ok: 'state.ok', bad: 'state.bad' } as const
function Cards({ scene, send }: Of<'cards'>): ReactNode {
  const t = useT()
  return (
    <div className="scene cards">
      {scene.cards.map((c, i) => {
        const { act } = c
        const body = (
          <>
            {c.face && <FaceView face={c.face} />}
            <span className="note">
              <strong>{t(c.title)}</strong>
              {c.body && <span>{t(c.body)}</span>}
              {c.state && <span className="sr">{t(STATE[c.state])}</span>}
            </span>
          </>
        )
        const look = `card ${c.state ? `is-${c.state}` : ''}`
        return act ? (
          <button
            key={i}
            type="button"
            className={look}
            onClick={() => {
              send(act)
            }}
          >
            {body}
          </button>
        ) : (
          <div key={i} className={look}>
            {body}
          </div>
        )
      })}
    </div>
  )
}
function Seats({ scene, send }: Of<'seats'>): ReactNode {
  const n = scene.seats.length
  return (
    <div className={`scene seats ${scene.circle ? 'circle' : 'line'}`} style={vars({ '--n': n })}>
      {scene.circle && <span className="table" aria-hidden="true" />}
      {scene.seats.map((c, i) => (
        <div
          key={i}
          className="seat"
          style={
            scene.circle
              ? { left: `${50 + 38 * Math.sin((i / n) * 2 * Math.PI)}%`, top: `${50 - 38 * Math.cos((i / n) * 2 * Math.PI)}%` }
              : {}
          }
        >
          <CellView cell={c} send={send} />
          <small aria-hidden="true">{i + 1}</small>
        </div>
      ))}
    </div>
  )
}
function Study({ scene }: Of<'study'>): ReactNode {
  const t = useT()
  return (
    <ol className={`scene study ${scene.hidden ? 'hidden-now' : ''}`}>
      {scene.items.map((f, i) => (
        <li key={i} aria-label={`${i + 1}, ${t(f.label)}`}>
          {scene.hidden ? <span className="veil" aria-hidden="true" /> : <FaceView face={f} />}
        </li>
      ))}
    </ol>
  )
}
