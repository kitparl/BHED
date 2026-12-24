import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Action, Puzzle } from '@bhed/engine'
import { API, type BlitzView, type DuelView, type Practice, type RoomTicket } from '@bhed/contracts'
import { Glyph, useT } from '@bhed/ui'
import { call, codeOf, uuid, type FailCode } from '../api.ts'
import { Controls, Mission, Rules, Stage } from '../game/board.tsx'
import { useKeys, useTable } from '../game/table.ts'
import { Link, go } from '../router.tsx'
import { failText, signedIn, useApp } from '../state.ts'
import { local } from '../storage.ts'
import { Failed, Page, Waiting } from './common.tsx'
import { useNow } from './modes.tsx'

/** A board without saves, hints or replay. The caller decides what an answer means. */
function QuickBoard({
  puzzle,
  onDone,
  busy,
  head,
  extra,
}: {
  puzzle: Puzzle
  onDone: (outcome: 'clear' | 'miss', actions: readonly Action[]) => boolean
  busy: boolean
  head: ReactNode
  extra?: ReactNode
}): ReactNode {
  const t = useT()
  const reset = useRef<() => void>(() => undefined)
  const changed = useCallback(
    (_: number, actions: readonly Action[], now: { outcome: string }) => {
      if (now.outcome === 'open') return
      // A short pause shows where the move ended before the board clears for another try.
      if (onDone(now.outcome === 'clear' ? 'clear' : 'miss', actions))
        setTimeout(() => {
          reset.current()
        }, 650)
    },
    [onDone],
  )
  const table = useTable(puzzle, { from: 0, actions: [] }, changed)
  useEffect(() => {
    reset.current = () => {
      table.reset(0)
    }
  })
  useKeys(table, !busy)
  const { now, view } = table
  return (
    <div className="play quick">
      <div className="theatre">
        <Stage
          view={view}
          send={(a) => {
            table.send(a)
          }}
          focus={table.focus}
          onFocus={(i) => {
            table.setFocus(i)
          }}
          outcome={now.outcome}
        />
        <p className="status" role="status">
          {t(view.status)}
        </p>
      </div>
      <aside className="side">
        {head}
        <Mission puzzle={puzzle} phase={0} />
        <Rules
          view={view}
          focus={table.focus}
          onFocus={(i) => {
            table.setFocus(i)
          }}
          glow={false}
        />
        <Controls table={table} limit={puzzle.phases[0]?.limit} par={undefined} busy={busy} />
        {extra}
      </aside>
    </div>
  )
}

// ---------------------------------------------------------------- blitz

export function Blitz({ part }: { part?: string }): ReactNode {
  const t = useT()
  const account = useApp(signedIn)
  if (part === 'practice') return <BlitzPractice />
  if (part === 'play' && account) return <BlitzRun />
  return (
    <Page title={t('mode.blitz')} back="/modes">
      <p>{t('blitz.intro')}</p>
      <div className="next">
        {account ? (
          <Link to="/blitz/play" className="go">
            {t('blitz.ranked')}
          </Link>
        ) : (
          <Link to="/profile" className="go">
            {t('auth.signin')}
          </Link>
        )}
        <Link to="/blitz/practice" className="quiet">
          {t('blitz.untimed')}
        </Link>
      </div>
    </Page>
  )
}
function BlitzPractice(): ReactNode {
  const t = useT()
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [score, setScore] = useState(0)
  const [busy, setBusy] = useState(false)
  const more = useCallback(() => {
    setBusy(true)
    call<Practice>('GET', `/practice?mode=blitz&seed=${uuid()}`)
      .then((r) => {
        setPuzzle(r.puzzle as Puzzle)
        setError(null)
      }, setError)
      .finally(() => {
        setBusy(false)
      })
  }, [])
  useEffect(() => {
    queueMicrotask(more)
  }, [more])
  const done = useCallback(
    (o: 'clear' | 'miss') => {
      if (o === 'miss') return true
      setScore((x) => x + 1)
      setTimeout(more, 500)
      return false
    },
    [more],
  )
  if (error)
    return (
      <main id="main">
        <Failed
          error={error}
          retry={() => {
            setError(null)
            more()
          }}
        />
      </main>
    )
  if (!puzzle)
    return (
      <main id="main">
        <Waiting />
      </main>
    )
  return (
    <main id="main">
      <QuickBoard
        key={puzzle.id}
        puzzle={puzzle}
        onDone={done}
        busy={busy}
        head={
          <header className="mission">
            <div>
              <h1>{t('blitz.practice')}</h1>
              <p>{t('blitz.score', { n: score })}</p>
            </div>
          </header>
        }
        extra={
          <div className="next">
            <button type="button" className="quiet" disabled={busy} onClick={more}>
              {t('blitz.skip')}
            </button>
            <Link to="/blitz" className="quiet">
              {t('blitz.done')}
            </Link>
          </div>
        }
      />
    </main>
  )
}
function BlitzRun(): ReactNode {
  const t = useT()
  const now = useNow(100)
  const [view, setView] = useState<BlitzView | null>(null)
  const [skew, setSkew] = useState(0)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [turn, setTurn] = useState(0)
  const [before, setBefore] = useState(0)
  const take = useCallback((v: BlitzView) => {
    setSkew(v.serverTime - Date.now())
    setView(v)
  }, [])
  useEffect(() => {
    let live = true
    // Each request ends the previous game, so a start that is cancelled at once must never be sent.
    const begin = setTimeout(() => {
      call<BlitzView>('POST', '/blitz').then(
        (v) => {
          if (live) {
            setBefore(v.best)
            take(v)
          }
        },
        (e: unknown) => {
          if (live) setError(e)
        },
      )
    }, 0)
    return () => {
      live = false
      clearTimeout(begin)
    }
  }, [turn, take])
  const id = view?.id
  const index = view?.index ?? 0
  const at = now + skew
  const started = !!view && at >= view.startsAt
  const over = !!view && (view.over || at >= view.endsAt)
  const missing = started && !over && !view.puzzle
  // The board is only released when the server clock starts.
  useEffect(() => {
    if (missing && id) call<BlitzView>('GET', `/blitz/${id}`).then(take, setError)
  }, [missing, id, take])
  const answer = useCallback(
    (actions: readonly Action[] | null) => {
      if (!id) return
      setBusy(true)
      call<BlitzView>('POST', `/blitz/${id}/answers`, { body: { index, actions } })
        .then(take, setError)
        .finally(() => {
          setBusy(false)
        })
    },
    [id, index, take],
  )
  const done = useCallback(
    (_: string, actions: readonly Action[]) => {
      answer(actions)
      return false
    },
    [answer],
  )
  if (error)
    return (
      <main id="main">
        <Failed
          error={error}
          retry={() => {
            setError(null)
            setView(null)
            setTurn((x) => x + 1)
          }}
        />
      </main>
    )
  if (!view)
    return (
      <main id="main">
        <Waiting />
      </main>
    )
  if (!started)
    return (
      <main id="main" className="count">
        <p role="status">
          <b>{Math.max(1, Math.ceil((view.startsAt - at) / 1000))}</b>
          <span>{t('blitz.ready')}</span>
        </p>
      </main>
    )
  if (over)
    return (
      <Page title={t('mode.blitz')}>
        <section className="panel">
          <p className="big-line" role="status">
            {t('blitz.over', { n: view.score })}
          </p>
          <p>{view.score > before ? t('blitz.newbest') : t('blitz.best', { n: view.best })}</p>
          <div className="next">
            <button
              type="button"
              className="go"
              onClick={() => {
                setView(null)
                setTurn((x) => x + 1)
              }}
            >
              {t('play.retry')}
            </button>
            <Link to="/modes" className="quiet">
              {t('mode.back')}
            </Link>
          </div>
        </section>
      </Page>
    )
  if (!view.puzzle)
    return (
      <main id="main">
        <Waiting />
      </main>
    )
  const left = Math.max(0, Math.ceil((view.endsAt - at) / 1000))
  return (
    <main id="main">
      <QuickBoard
        key={index}
        puzzle={view.puzzle as Puzzle}
        onDone={done}
        busy={busy}
        head={
          <header className="mission clock">
            <div>
              <h1>{t('blitz.left', { n: left })}</h1>
              <p role="status">
                {view.correct === null ? '' : `${t(view.correct ? 'blitz.right' : 'blitz.wrong')}. `}
                {t('blitz.score', { n: view.score })}
              </p>
            </div>
            <progress max={60} value={left} aria-hidden="true" />
          </header>
        }
        extra={
          <button
            type="button"
            className="quiet"
            disabled={busy}
            onClick={() => {
              answer(null)
            }}
          >
            {t('blitz.skip')}
          </button>
        }
      />
    </main>
  )
}

// ---------------------------------------------------------------- duel

export function Duel({ room }: { room?: string }): ReactNode {
  const t = useT()
  const account = useApp(signedIn)
  const [code, setCode] = useState('')
  const [error, setError] = useState<FailCode | null>(null)
  const [busy, setBusy] = useState(false)
  if (!account)
    return (
      <Page title={t('mode.duel')} back="/modes">
        <p>{t('duel.intro')}</p>
        <div className="next">
          <Link to="/profile" className="go">
            {t('auth.signin')}
          </Link>
        </div>
      </Page>
    )
  if (room) return <Room key={room} id={room} />
  const enter = (work: Promise<RoomTicket>): void => {
    setBusy(true)
    setError(null)
    work
      .then(
        (r) => {
          if (r.code) local.set('room', `${r.room}:${r.code}`)
          go(`/duel/${r.room}`)
        },
        (e: unknown) => {
          setError(codeOf(e))
        },
      )
      .finally(() => {
        setBusy(false)
      })
  }
  return (
    <Page title={t('mode.duel')} back="/modes">
      <p>{t('duel.intro')}</p>
      <div className="split">
        <section className="panel">
          <button
            type="button"
            className="go"
            disabled={busy}
            onClick={() => {
              enter(call('POST', '/rooms', { body: {} }))
            }}
          >
            {t('duel.create')}
          </button>
        </section>
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault()
            enter(call('POST', '/rooms/join', { body: { code } }))
          }}
        >
          <label>
            {t('duel.code.label')}
            <input
              value={code}
              onChange={(e) => {
                setCode(
                  e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z2-9]/g, '')
                    .slice(0, 6),
                )
              }}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
          </label>
          <button type="submit" className="go" disabled={busy || code.length !== 6}>
            {t('duel.join')}
          </button>
        </form>
      </div>
      {error && (
        <p role="alert" className="error">
          {t(failText(error))}
        </p>
      )}
    </Page>
  )
}
interface Wire {
  readonly view: DuelView | null
  readonly up: boolean
  readonly gone: boolean
  readonly skew: number
  readonly send: (m: object) => void
}
/** Keeps one socket open, asks for a fresh snapshot after a gap, and reconnects on its own. */
function useWire(room: string): Wire {
  const [s, setS] = useState<{ view: DuelView | null; up: boolean; gone: boolean; skew: number }>({
    view: null,
    up: false,
    gone: false,
    skew: 0,
  })
  const ws = useRef<WebSocket | null>(null)
  useEffect(() => {
    let live = true
    let tries = 0
    let seq = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const open = (): void => {
      const w = new WebSocket(`${location.origin.replace(/^http/, 'ws')}${API}/live`)
      ws.current = w
      w.onopen = () => {
        tries = 0
        seq = 0
        w.send(JSON.stringify({ t: 'room', room }))
      }
      w.onmessage = (e: MessageEvent<string>) => {
        const m = JSON.parse(e.data) as DuelView | { t: 'error'; code: string }
        if (m.t === 'error') {
          if (m.code === 'missing') {
            live = false
            setS((x) => ({ ...x, gone: true }))
            w.close()
          }
          return
        }
        if (m.seq < seq) return
        if (seq && m.seq > seq + 1) w.send('{"t":"sync"}')
        seq = m.seq
        setS({ view: m, up: true, gone: false, skew: m.serverTime - Date.now() })
      }
      w.onclose = () => {
        if (!live) return
        setS((x) => ({ ...x, up: false }))
        timer = setTimeout(open, Math.min(8000, 500 * 2 ** tries++) * (0.8 + Math.random() * 0.4))
      }
    }
    open()
    const beat = setInterval(() => {
      if (ws.current?.readyState === 1) ws.current.send('{"t":"sync"}')
    }, 15_000)
    return () => {
      live = false
      clearTimeout(timer)
      clearInterval(beat)
      ws.current?.close()
    }
  }, [room])
  return {
    ...s,
    send: (m) => {
      if (ws.current?.readyState === 1) ws.current.send(JSON.stringify(m))
    },
  }
}
function Room({ id }: { id: string }): ReactNode {
  const t = useT()
  const wire = useWire(id)
  const now = useNow(250) + wire.skew
  const { view: v, send } = wire
  const sending = useRef(send)
  useEffect(() => {
    sending.current = send
  })
  const round = v?.round ?? 0
  const done = useCallback(
    (o: 'clear' | 'miss', actions: readonly Action[]) => {
      sending.current({ t: 'submit', round, op: uuid(), actions })
      return o === 'miss'
    },
    [round],
  )
  if (wire.gone || v?.phase === 'closed')
    return (
      <Page title={t('mode.duel')} back="/modes">
        <p role="status">{t('duel.gone')}</p>
        <div className="next">
          <Link to="/duel" className="go">
            {t('mode.duel')}
          </Link>
        </div>
      </Page>
    )
  if (!v)
    return (
      <main id="main">
        <Waiting />
      </main>
    )
  const who = v.rival?.name ?? ''
  const [kept, code] = (local.get('room') ?? '').split(':')
  const left = v.until === null ? 0 : Math.max(0, Math.ceil((v.until - now) / 1000))
  const board = (
    <>
      {!wire.up && (
        <p className="banner" role="alert">
          {t('duel.offline')}
        </p>
      )}
      <table className="score">
        <tbody>
          {[{ p: v.me, name: t('duel.you') }, ...(v.rival ? [{ p: v.rival, name: who }] : [])].map(({ p, name }, i) => (
            <tr key={i} className={p.online ? '' : 'away'}>
              <th scope="row">{name}</th>
              {v.results.map((r, k) => (
                <td key={k}>
                  <span className="sr">{t((i ? r.rival : r.me) ? 'duel.didsolve' : 'duel.didnot')}</span>
                  <Glyph name={(i ? r.rival : r.me) ? 'yes' : 'no'} />
                </td>
              ))}
              <td>
                {v.phase === 'lobby' || v.phase === 'complete'
                  ? t(p.ready ? 'duel.you.ready' : 'duel.notready')
                  : t('duel.points', { n: p.solved, m: p.misses })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {v.rival && !v.rival.online && <p role="status">{t('duel.rival.away', { who })}</p>}
    </>
  )
  if (v.phase === 'round' && v.puzzle)
    return (
      <main id="main">
        <QuickBoard
          key={`${v.round}-${v.results.length}-${(v.puzzle as Puzzle).id}`}
          puzzle={v.puzzle as Puzzle}
          busy={v.me.finished}
          onDone={done}
          head={
            <header className="mission clock">
              <div>
                <h1>{t('duel.round', { n: v.round + 1 })}</h1>
                <p>{t('blitz.left', { n: left })}</p>
              </div>
              <progress max={90} value={left} aria-hidden="true" />
            </header>
          }
          extra={
            <div className="duel-side">
              {v.me.finished && <p role="status">{t('duel.solved', { who })}</p>}
              {!v.me.finished && v.rival?.finished && <p role="status">{t('duel.rival.solved', { who })}</p>}
              {board}
            </div>
          }
        />
      </main>
    )
  return (
    <Page
      title={t(
        v.phase === 'complete'
          ? v.outcome === 'win'
            ? 'duel.result.win'
            : v.outcome === 'lose'
              ? 'duel.result.lose'
              : 'duel.result.draw'
          : v.phase === 'result'
            ? 'duel.roundresult'
            : 'mode.duel',
        { who, n: v.round + 1 },
      )}
    >
      <section className="panel duel-panel">
        {v.phase === 'countdown' && (
          <p className="countdown" role="status">
            <b>{Math.max(1, left)}</b>
            <span>{t('duel.round', { n: v.round + 1 })}</span>
          </p>
        )}
        {v.phase === 'lobby' && !v.rival && (
          <>
            {kept === id && code && (
              <>
                <p>{t('duel.share')}</p>
                <p className="code" aria-label={t('duel.code')}>
                  {code}
                </p>
              </>
            )}
            <p role="status">{t('duel.waiting')}</p>
          </>
        )}
        {board}
        {(v.phase === 'lobby' || v.phase === 'complete') && v.rival && (
          <button
            type="button"
            className="go"
            disabled={v.me.ready}
            onClick={() => {
              send({ t: 'ready' })
            }}
          >
            {v.me.ready ? t('duel.readied', { who }) : t(v.phase === 'complete' ? 'duel.rematch' : 'duel.ready')}
          </button>
        )}
        <button
          type="button"
          className="quiet"
          onClick={() => {
            send({ t: 'leave' })
            go('/modes')
          }}
        >
          {t('duel.leave')}
        </button>
      </section>
    </Page>
  )
}
