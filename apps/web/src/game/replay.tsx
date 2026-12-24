import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { trace, type Action, type Puzzle } from '@bhed/engine'
import { Glyph, useT } from '@bhed/ui'
import { describe } from './describe.ts'
import { Rules, Stage, Trail } from './board.tsx'

const SPEEDS = [0.5, 1, 2] as const
const nothing = (): void => undefined
/** Walks through stored moves. It reads the engine again and never touches the attempt. */
export function Replay({
  puzzle,
  from,
  actions,
  title,
  onClose,
}: {
  puzzle: Puzzle
  from: number
  actions: readonly Action[]
  title: string
  onClose: () => void
}): ReactNode {
  const t = useT()
  const frames = useMemo(() => trace(puzzle, actions, from), [puzzle, actions, from])
  const end = frames.length - 1
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState<number>(1)
  const [focus, setFocus] = useState<number | null>(null)
  const run = playing && at < end
  useEffect(() => {
    if (!run) return
    const id = setTimeout(() => {
      setAt((x) => Math.min(end, x + 1))
    }, 1000 / speed)
    return () => {
      clearTimeout(id)
    }
  }, [run, at, end, speed])
  const f = frames[at]
  if (!f) return null
  const view = f.board.view()
  const did = at > 0 ? frames[at - 1] : undefined
  const a = actions[at - 1]
  const move = (n: number): void => {
    setPlaying(false)
    setAt(Math.max(0, Math.min(end, n)))
  }
  return (
    <>
      <div className="theatre">
        <Stage view={view} send={nothing} focus={focus} onFocus={setFocus} outcome={f.outcome} />
      </div>
      <aside className="side" aria-label={title}>
        <header className="side-head">
          <h1>{title}</h1>
          <button type="button" className="icon" aria-label={t('replay.close')} onClick={onClose}>
            <Glyph name="close" />
          </button>
        </header>
        <p className="step" aria-live="polite">
          {did && a ? t(describe(did.board, a)) : t('replay.start')}
        </p>
        <p className="status">{t(view.status)}</p>
        <Rules view={view} focus={focus} onFocus={setFocus} glow={false} />
        <Trail view={view} focus={focus} />
        <div className="scrub">
          <label>
            <span className="sr">{t('replay.step', { n: at, m: end })}</span>
            <input
              type="range"
              min={0}
              max={end}
              value={at}
              onChange={(e) => {
                move(Number(e.target.value))
              }}
              aria-valuetext={t('replay.step', { n: at, m: end })}
            />
          </label>
          <div>
            <button
              type="button"
              className="icon"
              aria-label={t('replay.back')}
              disabled={at === 0}
              onClick={() => {
                move(at - 1)
              }}
            >
              <Glyph name="back" />
            </button>
            <button
              type="button"
              className="icon big"
              aria-label={t(run ? 'replay.pause' : 'replay.play')}
              onClick={() => {
                if (run) setPlaying(false)
                else {
                  if (at === end) setAt(0)
                  setPlaying(true)
                }
              }}
            >
              <Glyph name={run ? 'stop' : 'play'} />
            </button>
            <button
              type="button"
              className="icon"
              aria-label={t('replay.forward')}
              disabled={at === end}
              onClick={() => {
                move(at + 1)
              }}
            >
              <Glyph name="next" />
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => {
                setSpeed(SPEEDS[(SPEEDS.findIndex((x) => x === speed) + 1) % SPEEDS.length] ?? 1)
              }}
            >
              {t('replay.speed', { n: speed })}
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
