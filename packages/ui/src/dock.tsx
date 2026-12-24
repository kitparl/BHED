import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { Action, Dock, Tile } from '@bhed/engine'
import { useT } from './context.tsx'
import { FaceView } from './face.tsx'
import { Glyph } from './glyphs.tsx'

export interface DockProps {
  readonly docks: readonly Dock[]
  readonly held: number | undefined
  readonly onHold: (h: number | undefined) => void
  readonly send: (a: Action) => void
}

/** Tap, drag and keyboard all end in the same legal action. */
export function DockView({ docks, held, onHold, send }: DockProps): ReactNode {
  const t = useT()
  return (
    <div className="dock">
      {docks.map((d, k) => {
        const turning = d.tiles.find((x) => x.hold !== undefined && x.hold === held && x.turn !== undefined)
        return (
          <section key={k} aria-label={t(d.label)}>
            <h3>{t(d.label)}</h3>
            <div className={`tiles ${d.tiles.length > 14 ? 'crowd' : d.tiles.length > 6 ? 'many' : ''}`} onKeyDown={rove}>
              {d.tiles.map((x, i) => (
                <TileView key={i} tile={x} on={x.hold !== undefined && x.hold === held} onHold={onHold} send={send} />
              ))}
              {d.tiles.some((x) => x.turn !== undefined) && (
                <button
                  type="button"
                  className="tile turn"
                  disabled={!turning}
                  aria-label={t('play.rotate')}
                  onClick={() => {
                    onHold(turning?.turn)
                  }}
                >
                  <Glyph name="cw" />
                </button>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
/** Arrow keys walk between controls in a group. Tab still reaches every one of them. */
export function rove(e: KeyboardEvent<HTMLElement>): void {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!step) return
  const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
  const i = all.indexOf(document.activeElement as HTMLButtonElement)
  if (i < 0) return
  e.preventDefault()
  all[(i + step + all.length) % all.length]?.focus()
}

const SLOP = 7
/** People who speak to their device say what they see, so the visible text is always part of the name. */
const named = (text: string | number | undefined, label: string): string =>
  text !== undefined && !label.includes(String(text)) ? `${text}, ${label}` : label
function TileView({
  tile,
  on,
  onHold,
  send,
}: {
  tile: Tile
  on: boolean
  onHold: (h: number | undefined) => void
  send: (a: Action) => void
}): ReactNode {
  const t = useT()
  const from = useRef<{ x: number; y: number; id: number } | null>(null)
  const dragged = useRef(false)
  const [by, setBy] = useState<{ x: number; y: number } | null>(null)
  const { act, hold } = tile
  const live = act !== undefined || hold !== undefined
  const press = (): void => {
    if (act) send(act)
    else if (hold !== undefined) onHold(on ? undefined : hold)
  }
  const reset = (): void => {
    from.current = null
    setBy(null)
  }
  const down = (e: PointerEvent<HTMLButtonElement>): void => {
    dragged.current = false
    if (e.button !== 0 || !e.isPrimary) return
    from.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent<HTMLButtonElement>): void => {
    const f = from.current
    if (!f || f.id !== e.pointerId) return
    const d = { x: e.clientX - f.x, y: e.clientY - f.y }
    if (!dragged.current && Math.hypot(d.x, d.y) < SLOP) return
    if (!dragged.current && hold !== undefined && !on) onHold(hold)
    dragged.current = true
    setBy(d)
  }
  const up = (e: PointerEvent<HTMLButtonElement>): void => {
    if (!from.current || !dragged.current) {
      from.current = null
      return
    }
    const el = e.currentTarget
    reset()
    el.style.pointerEvents = 'none'
    const under = document.elementFromPoint(e.clientX, e.clientY)
    el.style.pointerEvents = ''
    if (act) {
      if (under?.closest('[data-board]')) send(act)
    } else under?.closest<HTMLButtonElement>('button[data-drop]')?.click()
  }
  return (
    <button
      type="button"
      className={`tile ${on ? 'on' : ''} ${tile.used ? 'used' : ''} ${by ? 'dragging' : ''}`}
      disabled={!live}
      aria-label={named(tile.face.text, t(tile.face.label))}
      aria-pressed={hold === undefined ? undefined : on}
      data-text={tile.face.text}
      style={by ? { transform: `translate(${by.x}px, ${by.y}px) scale(1.08)` } : undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => {
        dragged.current = false
        reset()
      }}
      onClick={(e) => {
        if (dragged.current) {
          dragged.current = false
          e.preventDefault()
          return
        }
        press()
      }}
    >
      <FaceView face={tile.face} />
      {tile.face.glyph && !/^(who|bearing|thing|room|trait|evidence)/.test(tile.face.glyph) && tile.face.text === undefined && (
        <small aria-hidden="true">{t(tile.face.label)}</small>
      )}
    </button>
  )
}
