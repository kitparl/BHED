import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { stars as starsOf, type Action, type Checkpoint, type MissTag, type Play, type Settled } from '@bhed/engine'
import { metaOf, rankOf, WORLDS } from '@bhed/content'
import { Glyph, Keeper, useLook, useT } from '@bhed/ui'
import {
  finish,
  getState,
  pushDraft,
  pushHint,
  saveDraft,
  setPrefs,
  signedIn,
  takeTheirs,
  useApp,
  type Finished,
  type Round,
} from '../state.ts'
import { codeOf } from '../api.ts'
import { Controls, Mission, Rules, Stage } from './board.tsx'
import { describe } from './describe.ts'
import { Replay } from './replay.tsx'
import { useKeys, useTable } from './table.ts'

interface Result {
  readonly settled: Settled
  readonly from: number
  readonly actions: readonly Action[]
  readonly stageMoves: readonly Action[]
  readonly done: Finished | null
}
export interface PlayProps {
  readonly round: Round
  readonly heading: string
  readonly note?: ReactNode
  readonly nextLabel?: string | undefined
  readonly onNext?: (() => void) | undefined
  readonly onReplace: (r: Round) => void
  readonly footer?: (d: Finished, clear: boolean) => ReactNode
}
const clue = (k: 'title' | 'ask' | 'clue' | 'why', m: string): { k: string } => ({ k: `${k}.${m}` })

/** The run still exists, but another device or an unsent attempt moved it on. Drafts stay local until the next answer. */
const UNKNOWN = -1
/** One persistent round: board, hints, checkpoints, result and replay. */
export function PlayRound({ round, heading, note, nextLabel, onNext, onReplace, footer }: PlayProps): ReactNode {
  const { t, calm } = useLook()
  const { puzzle } = round
  const [at, setAt] = useState<Checkpoint>(round.draft.at)
  const [asked, setAsked] = useState(round.draft.asked)
  const [hint, setHint] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const [replay, setReplay] = useState<{ puzzle: Round['puzzle']; from: number; actions: readonly Action[]; title: string } | null>(null)
  const [stagePassed, setStagePassed] = useState<number | null>(null)
  const [clash, setClash] = useState(round.theirs !== null)
  const [prev, setPrev] = useState({ phase: round.draft.at.phase, len: round.draft.actions.length })
  const remote = useRef(round.remote)
  const push = useRef<ReturnType<typeof setTimeout>>(undefined)
  const settle = useRef<(from: number, actions: readonly Action[], now: Play) => void>(() => undefined)
  const askedRef = useRef(round.draft.asked)
  const atRef = useRef(round.draft.at)
  useEffect(
    () => () => {
      clearTimeout(push.current)
    },
    [],
  )

  const changed = useCallback(
    (from: number, actions: readonly Action[], now: Play) => {
      clearTimeout(push.current)
      if (now.outcome !== 'open') {
        settle.current(from, actions, now)
        return
      }
      saveDraft(round, atRef.current, actions, askedRef.current, remote.current?.revision ?? -1)
      const r = remote.current
      // Only the current checkpoint can be saved to the account. A restart from stage one is local until it finishes.
      if (r && r.revision >= 0 && from === atRef.current.phase && getState().net === 'ok')
        push.current = setTimeout(() => {
          pushDraft(r.id, r.revision, from, actions).then(
            (x) => {
              if (remote.current?.id === r.id) {
                remote.current = { id: r.id, revision: x.revision }
                saveDraft(round, atRef.current, actions, askedRef.current, x.revision)
              }
            },
            (e: unknown) => {
              if (codeOf(e) === 'stale' && remote.current) remote.current = { ...remote.current, revision: UNKNOWN }
            },
          )
        }, 1200)
    },
    [round],
  )
  const table = useTable(puzzle, { from: round.draft.at.phase, actions: round.draft.actions }, changed)
  const { now, view } = table
  if (prev.phase !== now.phase || prev.len !== table.actions.length) {
    if (now.phase > prev.phase && now.outcome === 'open' && table.actions.length > prev.len) {
      setStagePassed(prev.phase)
      setHint(0)
    } else if (stagePassed !== null) setStagePassed(null)
    setPrev({ phase: now.phase, len: table.actions.length })
  }
  useEffect(() => {
    settle.current = (from, actions, end) => {
      const held = askedRef.current
      const stageAt = table.frames.findIndex((f) => f.phase === end.phase)
      const r = remote.current
      void finish({ ...round, remote: r }, from, atRef.current, actions, held).then(({ settled, done }) => {
        remote.current = settled.verdict.outcome === 'miss' && r ? { id: r.id, revision: done.revision ?? UNKNOWN } : null
        atRef.current = settled.next
        askedRef.current = 0
        setAt(settled.next)
        setAsked(0)
        setHint(0)
        setResult({ settled, from, actions, stageMoves: actions.slice(Math.max(0, stageAt)), done })
        if (settled.verdict.outcome === 'clear' && puzzle.id === 'G01' && !getState().prefs.tutorialDone) setPrefs({ tutorialDone: true })
        if (getState().prefs.haptics && 'vibrate' in navigator) navigator.vibrate(settled.verdict.outcome === 'clear' ? [20, 40, 30] : 40)
      })
    }
  })
  useKeys(table, !result && !replay)

  const phase = puzzle.phases[now.phase]
  const m = phase?.m ?? 'G01'
  const meta = round.mode === 'campaign' ? metaOf(puzzle.id) : null
  const boss = meta?.encounter === 'boss' || meta?.encounter === 'final' ? puzzle.id : null
  const openHint = (): void => {
    const depth = Math.min(3, Math.max(1, hint + (hint < asked ? 0 : 1)))
    show(depth)
  }
  const show = (depth: number): void => {
    setHint(depth)
    const deepest = Math.max(askedRef.current, depth)
    askedRef.current = deepest
    setAsked(deepest)
    saveDraft(round, atRef.current, table.actions, deepest, remote.current?.revision ?? -1)
    if (remote.current) pushHint(remote.current.id, now.phase, depth)
  }
  const again = (actions: readonly Action[] = []): void => {
    setResult(null)
    table.reset(atRef.current.phase, actions)
  }
  const restart = (): void => {
    atRef.current = { phase: 0, spent: [], hints: 0 }
    setAt(atRef.current)
    setResult(null)
    table.reset(0)
  }
  const guide =
    round.mode === 'campaign' && puzzle.id === 'G01' && !getState().prefs.tutorialDone && !result
      ? (['tut.first', 'tut.second', 'tut.go'] as const)[Math.min(2, table.actions.length)]
      : undefined

  if (replay)
    return (
      <div className="play">
        {
          <Replay
            key={replay.title}
            {...replay}
            onClose={() => {
              setReplay(null)
            }}
          />
        }
      </div>
    )
  return (
    <div className="play" data-calm={calm}>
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
          {stagePassed !== null ? `${t('play.stage.clear', { n: stagePassed + 1 })}. ` : ''}
          {t(view.status)}
        </p>
      </div>
      <aside className="side">
        <header className="mission">
          <Keeper world={meta?.world ?? m.slice(0, 1)} />
          <div>
            <h1>{heading}</h1>
            {puzzle.phases.length > 1 && (
              <p className="stages" aria-label={t('play.stage', { n: now.phase + 1, m: puzzle.phases.length })}>
                {puzzle.phases.map((_, i) => (
                  <i key={i} className={i < now.phase ? 'past' : i === now.phase ? 'now' : ''} />
                ))}
                <span>{t('play.stage', { n: now.phase + 1, m: puzzle.phases.length })}</span>
              </p>
            )}
          </div>
        </header>
        {clash && round.theirs && !result && (
          <div className="banner" role="alert">
            <p>{t('sync.conflict')}</p>
            <button
              type="button"
              className="quiet"
              onClick={() => {
                setClash(false)
                if (remote.current)
                  void pushDraft(remote.current.id, remote.current.revision, table.from, table.actions).then(
                    (x) => {
                      if (remote.current) remote.current = { ...remote.current, revision: x.revision }
                    },
                    () => {
                      if (remote.current) remote.current = { ...remote.current, revision: UNKNOWN }
                    },
                  )
              }}
            >
              {t('sync.conflict.mine')}
            </button>
            <button
              type="button"
              className="go"
              onClick={() => {
                onReplace(takeTheirs(round))
              }}
            >
              {t('sync.conflict.theirs')}
            </button>
          </div>
        )}
        {result ? (
          <Outcome
            result={result}
            round={round}
            boss={boss}
            at={at}
            onAgain={() => {
              again()
            }}
            onRestart={restart}
            onFix={() => {
              again(result.stageMoves.slice(0, -1))
            }}
            onReplay={() => {
              setReplay({ puzzle, from: result.from, actions: result.actions, title: t('replay.title') })
            }}
            onPast={(p) => {
              setReplay({ puzzle: p.puzzle as Round['puzzle'], from: p.phase, actions: p.actions as Action[], title: t('replay.rival') })
            }}
            nextLabel={nextLabel}
            onNext={onNext}
            footer={footer}
          />
        ) : (
          <>
            {boss && now.phase === 0 && now.total === 0 && (
              <p className="speech">{t('play.boss.says', { name: { k: `boss.${boss}` }, x: { k: `boss.${boss}.intro` } })}</p>
            )}
            {note}
            <Mission puzzle={puzzle} phase={now.phase} />
            {guide && <p className="guide">{t(guide)}</p>}
            {hint > 0 && (
              <section className="hint" aria-live="polite">
                <header>
                  <h2>{t('hint.title', { n: hint })}</h2>
                  <button
                    type="button"
                    className="icon"
                    aria-label={t('hint.close')}
                    onClick={() => {
                      setHint(0)
                    }}
                  >
                    <Glyph name="close" />
                  </button>
                </header>
                <p>{hint === 1 ? t(clue('ask', m)) : hint === 2 ? t(clue('clue', m)) : <Step round={round} phase={now.phase} m={m} />}</p>
                {hint < 3 ? (
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => {
                      show(hint + 1)
                    }}
                  >
                    {t('hint.next')}
                  </button>
                ) : null}
                <small>{t('hint.cost')}</small>
              </section>
            )}
            <Rules
              key={now.phase}
              view={view}
              focus={table.focus}
              onFocus={(i) => {
                table.setFocus(i)
              }}
              glow={hint === 2}
            />
            <Controls table={table} onHint={openHint} limit={phase?.limit} par={phase?.limit === undefined ? puzzle.par : undefined} />
          </>
        )}
      </aside>
    </div>
  )
}
function Step({ round, phase, m }: { round: Round; phase: number; m: string }): ReactNode {
  const t = useT()
  const p = round.puzzle.phases[phase]
  const act = p?.hint?.do ?? p?.hint?.not
  // Always described from the opening position, where the step belongs.
  const table = useTable(round.puzzle, { from: phase, actions: [] }, () => undefined)
  if (!act) return t(clue('clue', m))
  return t(p?.hint?.do ? 'hint.do' : 'hint.not', { x: describe(table.now.board, act) })
}

function Outcome({
  result,
  round,
  boss,
  at,
  onAgain,
  onRestart,
  onFix,
  onReplay,
  onPast,
  nextLabel,
  onNext,
  footer,
}: {
  result: Result
  round: Round
  boss: string | null
  at: Checkpoint
  onAgain: () => void
  onRestart: () => void
  onFix: () => void
  onReplay: () => void
  onPast: (p: NonNullable<NonNullable<Round['reason']>['past']>) => void
  nextLabel: string | undefined
  onNext: (() => void) | undefined
  footer: PlayProps['footer']
}): ReactNode {
  const t = useT()
  const head = useRef<HTMLHeadingElement>(null)
  const { settled: s, done } = result
  const clear = s.verdict.outcome === 'clear'
  const m = round.puzzle.phases[s.verdict.phase]?.m ?? 'G01'
  const tag: MissTag | undefined = s.verdict.tag
  const shown = useApp((x) => signedIn(x))
  const past = round.reason?.past ?? null
  useEffect(() => {
    head.current?.focus({ preventScroll: true })
  }, [])
  const gained = done?.grants.reduce((a, g) => a + g.amount, 0) ?? 0
  const rank = done && rankOf(done.xpAfter) > rankOf(done.xpBefore) ? rankOf(done.xpAfter) : null
  const world = clear && round.puzzle.id.endsWith('50') ? WORLDS[WORLDS.findIndex((w) => w === round.puzzle.id[0]) + 1] : undefined
  const within = clear && starsOf(round.puzzle, { ...s.verdict, moves: s.moves }, 0) === 3
  const checks = [
    [true, 'win.star.clear'],
    [s.hints === 0, 'win.star.hint'],
    [within, 'win.star.budget'],
  ] as const
  return (
    <section className={`outcome ${clear ? 'won' : 'missed'}`}>
      <h2 ref={head} tabIndex={-1}>
        {clear
          ? boss
            ? t('win.boss', { name: { k: `boss.${boss}` } })
            : t(s.stars === 3 ? 'win.title.perfect' : 'win.title')
          : t('miss.title')}
      </h2>
      {clear ? (
        <>
          <ul className="stars" aria-label={t('win.stars', { n: s.stars })}>
            {checks.map(([ok, k], i) => (
              <li key={k} className={ok ? 'got' : ''} style={{ animationDelay: `${i * 90}ms` }}>
                <Glyph name="star" />
                <span>{t(k)}</span>
              </li>
            ))}
          </ul>
          {gained > 0 && done && <p className="xp">{t(done.pending ? 'win.xp.pending' : 'win.xp', { n: gained })}</p>}
          {rank !== null && <p className="rank">{t('win.rank', { r: { k: `rank.${rank}` } })}</p>}
          {world && <p className="rank">{t('win.world', { w: { k: `world.${world}` } })}</p>}
          {boss && <p className="speech">{t('play.boss.says', { name: { k: `boss.${boss}` }, x: { k: `boss.${boss}.outro` } })}</p>}
          {past && round.reason?.reason === 'miss' && <p>{t('shadow.improved')}</p>}
        </>
      ) : (
        <>
          <p className="reason">{t(tag ? `miss.${tag}` : 'miss.none')}</p>
          {at.phase > 0 && <p>{t('play.checkpoint')}</p>}
        </>
      )}
      {done?.rejected && <p role="alert">{t('err.stale')}</p>}
      {done && footer?.(done, clear)}
      {clear && (
        <details className="why">
          <summary>{t('play.why')}</summary>
          <p>{t(clue('why', m))}</p>
        </details>
      )}
      <div className="next">
        {clear ? (
          <>
            {onNext && (
              <button type="button" className="go" onClick={onNext}>
                {nextLabel ?? t('play.next')}
              </button>
            )}
            <button type="button" className="quiet" onClick={onReplay}>
              <Glyph name="play" />
              {t('play.watch')}
            </button>
            {round.mode === 'campaign' && (
              <button type="button" className="quiet" onClick={onAgain}>
                {t(s.stars < 3 ? 'play.stars.more' : 'play.retry')}
              </button>
            )}
          </>
        ) : (
          <>
            <button type="button" className="go" onClick={onFix}>
              {t('play.fix')}
            </button>
            <button type="button" className="quiet" onClick={onReplay}>
              <Glyph name="play" />
              {t('miss.see')}
            </button>
            <button type="button" className="quiet" onClick={onAgain}>
              {t('play.retry')}
            </button>
            {at.phase > 0 && (
              <button type="button" className="quiet" onClick={onRestart}>
                {t('play.restart')}
              </button>
            )}
          </>
        )}
        {past && (
          <button
            type="button"
            className="quiet"
            onClick={() => {
              onPast(past)
            }}
          >
            <Glyph name="shadow" />
            {t('shadow.seepast')}
          </button>
        )}
      </div>
      {shown
        ? done && !done.pending && !done.rejected && <p className="small">{t('sync.saved')}</p>
        : clear && <p className="small">{t(round.mode === 'campaign' ? 'profile.guest.line' : 'sync.local')}</p>}
    </section>
  )
}
