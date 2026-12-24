import type { ReactNode } from 'react'
import { goalOf, type Action, type Play, type Puzzle, type View } from '@bhed/engine'
import { DockView, FaceView, Glyph, SceneView, useT } from '@bhed/ui'
import type { Table } from './table.ts'

const nothing = (): void => undefined
export interface SceneProps {
  readonly view: View
  readonly send: (a: Action) => void
  readonly focus: number | null
  readonly onFocus: (i: number | null) => void
  readonly outcome: Play['outcome']
}
export function Stage({ view, send, focus, onFocus, outcome }: SceneProps): ReactNode {
  const t = useT()
  // A board with nothing to press can still be taller than the window, so the keyboard must be able to reach and scroll it.
  const still = !JSON.stringify(view.scenes).includes('"act"') && !view.scenes.some((s) => s.kind === 'gates')
  return (
    <div
      tabIndex={still ? 0 : undefined}
      className={`stage kinds-${view.scenes.map((s) => s.kind).join('-')} is-${outcome}`}
      data-board=""
      role="group"
      aria-label={t('play.board')}
    >
      {view.scenes.map((s, i) => (
        <SceneView
          key={`${s.kind}${i}`}
          scene={s}
          send={send}
          focus={focus}
          onFocus={(k) => {
            onFocus(focus === k ? null : k)
          }}
          bad={outcome === 'miss'}
        />
      ))}
    </div>
  )
}
/** Rules are always readable. For spirits a row also points at the numbers it uses. */
export function Rules({
  view,
  focus,
  onFocus,
  glow,
}: {
  view: View
  focus: number | null
  onFocus: (i: number | null) => void
  glow: boolean
}): ReactNode {
  const t = useT()
  const spirits = view.scenes.some((s) => s.kind === 'gates')
  if (!view.facts.length) return null
  return (
    <details className={`rules ${glow ? 'glow' : ''}`} open>
      <summary>
        <h2>{t('play.rules')}</h2>
      </summary>
      <ul>
        {view.facts.map((f, i) => {
          const state = view.factState?.[i]
          const look = state === true ? 'ok' : state === false ? 'bad' : ''
          const mark = state === true || state === false ? <Glyph name={state ? 'yes' : 'no'} /> : null
          return (
            <li key={i} className={look}>
              {spirits ? (
                <button
                  type="button"
                  aria-pressed={focus === i}
                  onClick={() => {
                    onFocus(focus === i ? null : i)
                  }}
                >
                  <i className={`dot dot-${i}`} />
                  {mark}
                  <span>
                    <b>{t(`spirit.${i as 0 | 1 | 2}`)}</b> {t(f)}
                  </span>
                </button>
              ) : (
                <span>
                  {mark}
                  {t(f)}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </details>
  )
}
export function Trail({ view, focus }: { view: View; focus: number | null }): ReactNode {
  const t = useT()
  const { trail } = view
  if (!trail) return null
  const gates = view.scenes.find((s) => s.kind === 'gates')
  const seen = gates && focus !== null ? gates.spirits[focus]?.window : undefined
  const blanks = Math.max(0, trail.slots - trail.cells.length)
  return (
    <div className="trail" data-board="">
      <h2>{t('play.trail')}</h2>
      <ol className={trail.slots > 7 ? 'long' : ''}>
        {trail.cells.map((c, i) => (
          <li
            key={i}
            className={`${c.mark ? `mark-${c.mark}` : ''} ${seen ? (seen.includes(i) ? `in in-${focus ?? 0}` : 'out') : ''}`}
            aria-label={c.face ? t(c.face.label) : t('ui.blank')}
          >
            {c.face && <FaceView face={c.face} />}
          </li>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <li key={`b${i}`} className={`blank ${i === 0 ? 'next' : ''}`} aria-label={t('ui.blank')} />
        ))}
      </ol>
    </div>
  )
}
export function Mission({ puzzle, phase }: { puzzle: Puzzle; phase: number }): ReactNode {
  const t = useT()
  const p = puzzle.phases[phase]
  return p ? <p className="goal">{t(goalOf(p.m, p.c))}</p> : null
}
/** Dock, confirm and undo. Shared by the campaign, the clock and duels. */
export function Controls({
  table,
  onHint,
  limit,
  par,
  busy = false,
}: {
  table: Table
  onHint?: (() => void) | undefined
  limit: number | undefined
  par: number | undefined
  busy?: boolean
}): ReactNode {
  const t = useT()
  const { view, now } = table
  const over = busy || now.outcome !== 'open'
  return (
    <div className="controls">
      <div className="gauge-line" aria-live="off">
        {limit !== undefined ? (
          <span className={limit - now.moves <= 1 ? 'tight' : ''}>{t('play.limit', { n: Math.max(0, limit - now.moves) })}</span>
        ) : par !== undefined ? (
          <span>{t('play.moves', { n: now.total, m: par })}</span>
        ) : (
          <span />
        )}
        {view.go && now.moves > 0 && !over && <span>{t('play.draft')}</span>}
      </div>
      <Trail view={view} focus={table.focus} />
      <DockView
        docks={over ? [] : view.docks}
        held={table.held}
        onHold={(h) => {
          table.hold(h)
        }}
        send={
          over
            ? nothing
            : (a) => {
                table.send(a)
              }
        }
      />
      <div className="buttons">
        <button
          type="button"
          className="quiet"
          disabled={over || !table.canUndo}
          onClick={() => {
            table.undo()
          }}
        >
          <Glyph name="undo" />
          <span>{t('play.undo')}</span>
        </button>
        <button
          type="button"
          className="quiet"
          disabled={over || !table.canUndo}
          onClick={() => {
            table.clear()
          }}
        >
          <Glyph name="clear" />
          <span>{t('play.clear')}</span>
        </button>
        {onHint && (
          <button type="button" className="quiet" disabled={over} onClick={onHint}>
            <Glyph name="hint" />
            <span>{t('play.hint')}</span>
          </button>
        )}
        {view.go && (
          <button
            type="button"
            className="go"
            disabled={over || !view.go.ready}
            onClick={() => {
              if (view.go) table.send(view.go.act)
            }}
          >
            {t(view.go.label)}
          </button>
        )}
      </div>
    </div>
  )
}
