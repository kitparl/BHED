import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { reveals, same, trace, type Action, type Play, type Puzzle, type View } from '@bhed/engine'

export interface Table {
  readonly from: number
  readonly actions: readonly Action[]
  readonly frames: readonly Play[]
  readonly now: Play
  readonly view: View
  readonly held: number | undefined
  readonly focus: number | null
  readonly canUndo: boolean
  readonly stageStart: number
  readonly hold: (h: number | undefined) => void
  readonly setFocus: (i: number | null) => void
  readonly send: (a: Action) => void
  readonly undo: () => void
  readonly clear: () => void
  readonly reset: (from: number, actions?: readonly Action[]) => void
}
const last = (t: readonly Play[]): Play => t[t.length - 1] as Play
/** Current position, derived from the list of moves. Undo simply shortens the list. */
export function useTable(
  puzzle: Puzzle,
  start: { from: number; actions: readonly Action[] },
  onChange: (from: number, actions: readonly Action[], now: Play) => void,
): Table {
  const [s, setS] = useState({
    from: start.from,
    actions: start.actions,
    held: undefined as number | undefined,
    focus: null as number | null,
  })
  const frames = useMemo(() => trace(puzzle, s.actions, s.from), [puzzle, s.actions, s.from])
  const now = last(frames)
  const view = useMemo(() => now.board.view(s.held), [now, s.held])
  const stageStart = frames.findIndex((f) => f.phase === now.phase)
  const tail = s.actions[s.actions.length - 1]
  const canUndo = now.outcome === 'open' && s.actions.length > stageStart && !!tail && !reveals(tail)
  // Two taps can arrive before the next render. The latest list always wins.
  const live = useRef(s)
  const put = useCallback(
    (from: number, actions: readonly Action[]) => {
      live.current = { from, actions, held: undefined, focus: live.current.focus }
      setS(live.current)
      onChange(from, actions, last(trace(puzzle, actions, from)))
    },
    [puzzle, onChange],
  )
  const patch = useCallback((p: Partial<typeof s>) => {
    live.current = { ...live.current, ...p }
    setS(live.current)
  }, [])
  return {
    from: s.from,
    actions: s.actions,
    frames,
    now,
    view,
    held: s.held,
    focus: s.focus,
    canUndo,
    stageStart,
    hold: (held) => {
      patch({ held })
    },
    setFocus: (focus) => {
      patch({ focus })
    },
    send: (a) => {
      const cur = last(trace(puzzle, live.current.actions, live.current.from))
      if (cur.outcome !== 'open' || !cur.board.legal.some((x) => same(x, a))) return
      put(live.current.from, [...live.current.actions, a])
    },
    undo: () => {
      if (canUndo) put(s.from, s.actions.slice(0, -1))
    },
    clear: () => {
      let n = s.actions.length
      while (n > stageStart && !reveals(s.actions[n - 1] as Action)) n--
      if (n < s.actions.length) put(s.from, s.actions.slice(0, n))
    },
    reset: (from, actions = []) => {
      put(from, actions)
    },
  }
}

/** Digits, Enter, Backspace and Escape, except while typing or when a dialog owns the keys. */
export function useKeys(t: Table, on: boolean): void {
  const ref = useRef(t)
  useEffect(() => {
    ref.current = t
  })
  useEffect(() => {
    if (!on) return
    const key = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement
      if (e.ctrlKey || e.metaKey || e.altKey || el.closest('input, textarea, select, dialog')) return
      const { view, held, undo, hold, send } = ref.current
      if (/^\d$/.test(e.key)) {
        const tiles = [...document.querySelectorAll<HTMLButtonElement>('.dock .tile:not(:disabled)')]
        const named = tiles.find((b) => b.dataset['text'] === e.key)
        const target = named ?? (tiles.some((b) => /^\d$/.test(b.dataset['text'] ?? '')) ? undefined : tiles[Number(e.key) - 1])
        if (target) {
          e.preventDefault()
          target.click()
        }
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        undo()
      } else if (e.key === 'Escape' && held !== undefined) hold(undefined)
      else if (e.key === 'Enter' && view.go?.ready && !el.closest('button, a, summary')) {
        e.preventDefault()
        send(view.go.act)
      }
    }
    addEventListener('keydown', key)
    return () => {
      removeEventListener('keydown', key)
    }
  }, [on])
}
