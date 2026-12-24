import { useEffect, useState, type ReactNode } from 'react'
import { ALL_IDS } from '@bhed/content'
import type { DailyView, ShadowReason, ShadowView } from '@bhed/contracts'
import { formatDay } from '@bhed/i18n'
import type { Puzzle } from '@bhed/engine'
import { Glyph, useT } from '@bhed/ui'
import { call } from '../api.ts'
import { PlayRound } from '../game/play.tsx'
import { Link, go } from '../router.tsx'
import { discover, guestShadow, learned, loadDaily, openMode, resetGuestShadow, signedIn, useApp, type Round } from '../state.ts'
import { Failed, Page, Waiting, useLoad } from './common.tsx'

const MODES = [
  ['daily', 'day'],
  ['shadow', 'shadow'],
  ['mystery', 'unknown'],
  ['endless', 'loop'],
  ['blitz', 'bolt'],
  ['duel', 'duel'],
] as const
export function Modes(): ReactNode {
  const t = useT()
  return (
    <Page title={t('modes.title')}>
      <ul className="doors">
        {MODES.map(([m, g]) => (
          <li key={m} className={`door-${m}`}>
            <Link to={`/${m}`}>
              <Glyph name={g} />
              <span>
                <b>{t(`mode.${m}`)}</b>
                <span>{t(`mode.${m}.line`)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  )
}
const titleOf = (p: Puzzle): { k: string } => ({ k: `title.${p.phases[0]?.m ?? 'G01'}` })

export function useNow(every: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now())
    }, every)
    return () => {
      clearInterval(id)
    }
  }, [every])
  return now
}
const span = (ms: number): string => {
  const m = Math.max(0, Math.ceil(ms / 60_000))
  return `${Math.floor(m / 60)}h ${m % 60}m`
}
export function Daily({ slot }: { slot?: number }): ReactNode {
  return slot ? <DailyRound slot={slot} /> : <DailyList />
}
function DailyList(): ReactNode {
  const t = useT()
  const now = useNow(20_000)
  const owner = useApp((s) => s.owner)
  const [d, retry] = useLoad(() => loadDaily(), `daily/${owner}`)
  const [copied, setCopied] = useState(false)
  if (d.at !== 'ok')
    return (
      <Page title={t('mode.daily')} back="/modes">
        {d.at === 'wait' ? <Waiting /> : <Failed error={d.error} retry={retry} />}
      </Page>
    )
  const v: DailyView = d.value
  const share = t('daily.sharetext', { d: formatDay(v.day), n: v.solved.length })
  return (
    <Page title={t('mode.daily')} back="/modes">
      <p>{t('mode.daily.line')}</p>
      <p className="big-line">
        {t('daily.progress', { n: v.solved.length })}
        <span>{t('daily.left', { t: span(v.endsAt - now) })}</span>
      </p>
      <ol className="five">
        {(v.puzzles as Puzzle[]).map((p, i) => {
          const done = v.solved.includes(i + 1)
          return (
            <li key={p.id} className={done ? 'done' : ''}>
              <Link to={`/daily/${i + 1}`}>
                <b>{i + 1}</b>
                <span>
                  {t(titleOf(p))}
                  {done && <span className="sr">, {t('duel.didsolve')}</span>}
                </span>
                <Glyph name={done ? 'yes' : 'next'} />
              </Link>
            </li>
          )
        })}
      </ol>
      {v.complete && <p className="xp">{t(owner === 'guest' ? 'daily.done.guest' : 'daily.done')}</p>}
      {v.solved.length > 0 && (
        <button
          type="button"
          className="quiet"
          onClick={() => {
            void navigator.clipboard.writeText(share).then(
              () => {
                setCopied(true)
              },
              () => undefined,
            )
          }}
        >
          <Glyph name="copy" />
          {t(copied ? 'daily.copied' : 'daily.share')}
        </button>
      )}
    </Page>
  )
}
/** Opens a generated round and keeps it until the player asks for the next one. */
function useRound(
  open: (fresh: boolean) => Promise<Round>,
  key: string,
): { got: ReturnType<typeof useLoad<Round>>[0]; retry: () => void; replace: (r: Round) => void; another: () => void; turn: number } {
  const [turn, setTurn] = useState(0)
  const [got, retry, replace] = useLoad(() => open(turn > 0), `${key}/${turn}`)
  return {
    got,
    retry,
    replace,
    another: () => {
      setTurn((x) => x + 1)
    },
    turn,
  }
}
function DailyRound({ slot }: { slot: number }): ReactNode {
  const t = useT()
  const owner = useApp((s) => s.owner)
  const { got, retry, replace } = useRound(() => openMode('daily', { slot }), `daily/${owner}/${slot}`)
  const [today] = useLoad(() => loadDaily(), `today/${owner}/${slot}`)
  if (got.at !== 'ok') return <main id="main">{got.at === 'wait' ? <Waiting /> : <Failed error={got.error} retry={retry} />}</main>
  const r = got.value
  const old = today.at === 'ok' && r.day !== null && r.day !== today.value.day
  return (
    <main id="main">
      <PlayRound
        key={r.puzzle.id}
        round={r}
        onReplace={replace}
        heading={`${t('daily.slot', { n: slot })}: ${t(titleOf(r.puzzle))}`}
        note={old && r.day ? <p className="banner">{t('daily.old', { d: formatDay(r.day) })}</p> : undefined}
        footer={(d) =>
          d.dailyDone !== null && (
            <p>{d.dailyDone === 5 ? t(owner === 'guest' ? 'daily.done.guest' : 'daily.done') : t('daily.progress', { n: d.dailyDone })}</p>
          )
        }
        nextLabel={slot < 5 ? t('daily.slot', { n: slot + 1 }) : t('mode.daily')}
        onNext={() => {
          go(slot < 5 ? `/daily/${slot + 1}` : '/daily')
        }}
      />
    </main>
  )
}

const reasonText = (t: ReturnType<typeof useT>, r: ShadowReason): string => {
  const s = { k: `skill.${r.skill}` }
  return r.reason === 'neutral'
    ? t('shadow.neutral')
    : t(r.reason === 'explore' ? 'shadow.explore' : r.reason === 'miss' ? 'shadow.reason.miss' : 'shadow.reason.hint', { s, n: r.count })
}
export function Shadow({ part }: { part?: string }): ReactNode {
  const kind = part === 'play' ? 'shadow' : part === 'weekly' || part === 'mix' ? part : null
  return kind ? <ShadowRound key={kind} kind={kind} /> : <ShadowHome />
}
function ShadowHome(): ReactNode {
  const t = useT()
  const account = useApp(signedIn)
  const [v, retry] = useLoad<ShadowView>(
    () =>
      account
        ? call<ShadowView>('GET', '/shadow')
        : Promise.resolve({ pick: guestShadow(), weekly: { open: false, week: '', done: false }, mix: false }),
    `shadow/${String(account)}`,
  )
  const [reset, setReset] = useState(false)
  if (v.at !== 'ok')
    return (
      <Page title={t('mode.shadow')} back="/modes">
        {v.at === 'wait' ? <Waiting /> : <Failed error={v.error} retry={retry} />}
      </Page>
    )
  const { pick, weekly, mix } = v.value
  return (
    <Page title={t('mode.shadow')} back="/modes">
      <section className="panel rival">
        <Glyph name="shadow" />
        <p className="big-line">{reasonText(t, pick)}</p>
        {pick.tag && <p>{t('shadow.last', { x: { k: `miss.${pick.tag}` } })}</p>}
        <Link to="/shadow/play" className="go">
          {t('mode.start')}
        </Link>
      </section>
      <ul className="doors">
        <li>
          <DoorOr
            on={weekly.open}
            to="/shadow/weekly"
            glyph="crown"
            title={t('shadow.weekly')}
            line={t(
              weekly.done ? 'shadow.weekly.done' : weekly.open ? 'shadow.weekly.line' : account ? 'shadow.weekly.wait' : 'mode.signin',
            )}
          />
        </li>
        <li>
          <DoorOr on={mix} to="/shadow/mix" glyph="cyc" title={t('shadow.mix')} line={t(mix ? 'shadow.mix.line' : 'shadow.mix.locked')} />
        </li>
      </ul>
      {reset ? (
        <p role="status">{t('shadow.reset.done')}</p>
      ) : (
        <button
          type="button"
          className="quiet"
          onClick={() => {
            void (account ? call('DELETE', '/shadow') : Promise.resolve().then(resetGuestShadow)).then(
              () => {
                setReset(true)
                retry()
              },
              () => undefined,
            )
          }}
        >
          {t('shadow.reset')}
        </button>
      )}
    </Page>
  )
}
const DoorOr = ({ on, to, glyph, title, line }: { on: boolean; to: string; glyph: string; title: string; line: string }): ReactNode => {
  const inner = (
    <>
      <Glyph name={on ? glyph : 'lock'} />
      <span>
        <b>{title}</b>
        <span>{line}</span>
      </span>
    </>
  )
  return on ? <Link to={to}>{inner}</Link> : <div className="shut">{inner}</div>
}
function ShadowRound({ kind }: { kind: 'shadow' | 'weekly' | 'mix' }): ReactNode {
  const t = useT()
  const { got, retry, replace, another } = useRound((fresh) => openMode(kind, fresh ? { fresh } : {}), kind)
  if (got.at !== 'ok') return <main id="main">{got.at === 'wait' ? <Waiting /> : <Failed error={got.error} retry={retry} />}</main>
  const r = got.value
  return (
    <main id="main">
      <PlayRound
        key={r.remote?.id ?? r.puzzle.id}
        round={r}
        onReplace={replace}
        heading={t(kind === 'shadow' ? 'mode.shadow' : kind === 'weekly' ? 'shadow.weekly' : 'shadow.mix')}
        note={r.reason ? <p className="twist">{reasonText(t, r.reason)}</p> : undefined}
        nextLabel={t(kind === 'weekly' ? 'mode.shadow' : 'endless.more')}
        onNext={() => {
          if (kind === 'weekly') go('/shadow')
          else another()
        }}
      />
    </main>
  )
}

export function Mystery(): ReactNode {
  const t = useT()
  const owner = useApp((s) => s.owner)
  const { got, retry, replace, another } = useRound((fresh) => openMode('mystery', fresh ? { fresh } : {}), `mystery/${owner}`)
  if (got.at !== 'ok') return <main id="main">{got.at === 'wait' ? <Waiting /> : <Failed error={got.error} retry={retry} />}</main>
  return (
    <main id="main">
      <PlayRound
        key={got.value.puzzle.id}
        round={got.value}
        onReplace={replace}
        heading={t('mode.mystery')}
        note={<p className="twist">{t('mystery.intro')}</p>}
        nextLabel={t('mystery.another')}
        onNext={another}
      />
    </main>
  )
}

export function Endless({ pick }: { pick?: string }): ReactNode {
  const t = useT()
  const owner = useApp((s) => s.owner)
  const best = useApp((s) => s.profile.endless)
  const open = useApp((s) => learned(s).join())
  if (pick) return <EndlessRound key={pick} pick={pick} owner={owner} />
  return (
    <Page title={t('mode.endless')} back="/modes">
      <p>{t('endless.learned')}</p>
      {best > 0 && <p className="big-line">{t('endless.best', { n: best })}</p>}
      <Link to="/endless/mix" className="go">
        {t('endless.mixed')}
      </Link>
      <ul className="chips">
        {open
          .split(',')
          .sort((a, b) => ALL_IDS.indexOf(discover(a)) - ALL_IDS.indexOf(discover(b)))
          .map((m) => (
            <li key={m}>
              <Link to={`/endless/${m}`}>{t({ k: `title.${m}` })}</Link>
            </li>
          ))}
      </ul>
    </Page>
  )
}
function EndlessRound({ pick, owner }: { pick: string; owner: string }): ReactNode {
  const t = useT()
  const { got, retry, replace, another } = useRound(
    (fresh) => openMode('endless', { ...(pick === 'mix' ? {} : { mechanic: pick }), ...(fresh ? { fresh } : {}) }),
    `endless/${owner}/${pick}`,
  )
  const streak = useApp((s) => s.profile.streak)
  if (got.at !== 'ok') return <main id="main">{got.at === 'wait' ? <Waiting /> : <Failed error={got.error} retry={retry} />}</main>
  const { puzzle } = got.value
  return (
    <main id="main">
      <PlayRound
        key={puzzle.id}
        round={got.value}
        onReplace={replace}
        heading={t(titleOf(puzzle))}
        note={<p className="twist">{t('endless.run', { n: streak })}</p>}
        footer={(d) => d.streak !== null && <p>{t('endless.run', { n: d.streak })}</p>}
        nextLabel={t('endless.more')}
        onNext={another}
      />
    </main>
  )
}
