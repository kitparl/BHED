import { useEffect, useId, useState, type SubmitEvent, type ReactNode } from 'react'
import { RANKS, WORLDS, ALL_IDS, rankOf } from '@bhed/content'
import { SKILLS } from '@bhed/engine'
import type { Stats } from '@bhed/contracts'
import { LOCALES, LOCALE_NAMES, formatDay } from '@bhed/i18n'
import { useT } from '@bhed/ui'
import { ApiError, call, codeOf, type FailCode } from '../api.ts'
import {
  closeImport,
  enter,
  failText,
  guestWins,
  importGuest,
  leave,
  removeAccount,
  setPrefs,
  signedIn,
  sync,
  useApp,
  type Profile as Local,
} from '../state.ts'
import { canInstall, install, installed } from '../pwa.ts'
import { Page } from './common.tsx'

export function Profile(): ReactNode {
  const t = useT()
  const account = useApp(signedIn)
  const me = useApp((s) => s.me)
  const owner = useApp((s) => s.owner)
  const profile = useApp((s) => s.profile)
  const net = useApp((s) => s.net)
  const offer = useApp((s) => s.offerImport)
  const rank = rankOf(profile.xp)
  const top = RANKS[rank + 1]
  return (
    <Page title={account ? owner.slice(5) : t('profile.guest')}>
      <section className="rank-card">
        <p className="rank-name">{t({ k: `rank.${rank}` })}</p>
        <p className="big-line">
          {t('profile.xp', { n: profile.xp })}
          <span>
            {top === undefined ? t('profile.toprank') : t('profile.nextrank', { n: top - profile.xp, r: { k: `rank.${rank + 1}` } })}
          </span>
        </p>
        <progress max={(top ?? profile.xp) - (RANKS[rank] ?? 0) || 1} value={profile.xp - (RANKS[rank] ?? 0) || 0} aria-hidden="true" />
      </section>
      {offer && <Import />}
      {(!account || net === 'expired') && <Enter />}
      <StatsView stats={account && me ? me.stats : localStats(profile)} profile={profile} />
      <Settings />
      <Install />
      {account && <Data />}
    </Page>
  )
}
function localStats(p: Local): Stats {
  const cleared = Object.values(p.progress).filter((x) => x.stars > 0).length
  const tags = new Map<string, number>()
  for (const r of p.rounds) if (r.tag) tags.set(r.tag, (tags.get(r.tag) ?? 0) + 1)
  const miss = [...tags].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  const day = (i: number): string | null => {
    const r = p.rounds.at(i)
    return r ? new Date(r.at + 330 * 60_000).toISOString().slice(0, 10) : null
  }
  return {
    rounds: p.total,
    hinted: p.hinted,
    cleared,
    firstTry: p.firstTry,
    blitz: 0,
    endless: p.endless,
    miss,
    from: day(-1),
    to: day(0),
    skills: SKILLS.flatMap((skill) => {
      const f = p.rounds.filter((r) => r.first && r.skill === skill)
      return f.length ? [{ skill, fresh: f.length, firstTry: f.filter((r) => r.outcome === 'clear' && !r.hints).length }] : []
    }),
  }
}
function StatsView({ stats: s, profile }: { stats: Stats; profile: Local }): ReactNode {
  const t = useT()
  if (!s.rounds)
    return (
      <section>
        <h2>{t('stats.title')}</h2>
        <p>{t('stats.none')}</p>
      </section>
    )
  const fresh = s.skills.reduce((n, x) => n + x.fresh, 0)
  const rows: [string, string][] = [
    [t('stats.cleared'), t('stats.first.of', { n: s.cleared, m: ALL_IDS.length })],
    [t('stats.attempts'), String(s.rounds)],
    [t('stats.first'), t('stats.first.of', { n: s.firstTry, m: Math.max(fresh, s.firstTry) })],
    [t('stats.hints'), String(s.hinted)],
    ...(s.blitz ? [[t('stats.blitz'), String(s.blitz)] as [string, string]] : []),
    ...(s.endless ? [[t('stats.endless'), String(s.endless)] as [string, string]] : []),
    ...(s.miss ? [[t('stats.miss'), t({ k: `miss.${s.miss}` })] as [string, string]] : []),
  ]
  return (
    <section className="stats">
      <h2>{t('stats.title')}</h2>
      {s.from && s.to && <p className="small">{t('stats.range', { a: formatDay(s.from), b: formatDay(s.to) })}</p>}
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {s.skills.length > 0 && (
        <>
          <h3>{t('stats.skills')}</h3>
          <ul className="bars">
            {s.skills.map((x) => (
              <li key={x.skill}>
                <span>{t({ k: `skill.${x.skill}` })}</span>
                <progress
                  max={x.fresh}
                  value={x.firstTry}
                  aria-label={t('stats.skill.row', { s: { k: `skill.${x.skill}` }, n: x.firstTry, m: x.fresh })}
                />
                <b aria-hidden="true">{t('stats.first.of', { n: x.firstTry, m: x.fresh })}</b>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>{t('stats.worlds')}</h3>
      <ul className="bars">
        {WORLDS.map((w) => {
          const n = ALL_IDS.filter((id) => id.startsWith(w) && profile.progress[id]?.stars).length
          return (
            <li key={w}>
              <span>{t(`world.${w}`)}</span>
              <progress max={50} value={n} aria-label={`${t(`world.${w}`)}: ${t('map.progress', { n })}`} />
              <b aria-hidden="true">{n}</b>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
function Enter(): ReactNode {
  const t = useT()
  const id = useId()
  const locale = useApp((s) => s.prefs.locale)
  const expired = useApp((s) => s.net === 'expired')
  const [join, setJoin] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ code: FailCode; n: number } | null>(null)
  const send = (e: SubmitEvent<HTMLFormElement>): void => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const get = (k: string): string => {
      const v = f.get(k)
      return typeof v === 'string' ? v : ''
    }
    setBusy(true)
    setError(null)
    enter(join ? 'register' : 'login', {
      handle: get('handle').trim(),
      password: get('password'),
      ...(join ? { invite: get('invite').trim(), locale } : {}),
    })
      .catch((x: unknown) => {
        setError({ code: codeOf(x), n: x instanceof ApiError ? Number(x.params['n'] ?? 30) : 30 })
      })
      .finally(() => {
        setBusy(false)
      })
  }
  return (
    <section className="panel">
      <h2>{t(join ? 'auth.signup' : 'auth.signin')}</h2>
      <p>
        {expired ? (
          t('err.expired')
        ) : (
          <>
            {t('profile.guest.line')} {t('auth.why')}
          </>
        )}
      </p>
      <form onSubmit={send}>
        <label htmlFor={`${id}h`}>{t('auth.handle')}</label>
        <input
          id={`${id}h`}
          name="handle"
          required
          minLength={3}
          maxLength={24}
          pattern="[A-Za-z0-9_]+"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={join ? `${id}hh` : undefined}
        />
        {join && <small id={`${id}hh`}>{t('auth.handle.help')}</small>}
        <label htmlFor={`${id}p`}>{t('auth.password')}</label>
        <input
          id={`${id}p`}
          name="password"
          type="password"
          required
          minLength={join ? 10 : 1}
          maxLength={128}
          autoComplete={join ? 'new-password' : 'current-password'}
          aria-describedby={join ? `${id}ph` : undefined}
        />
        {join && <small id={`${id}ph`}>{t('auth.password.help')}</small>}
        {join && (
          <>
            <label htmlFor={`${id}i`}>{t('auth.invite')}</label>
            <input
              id={`${id}i`}
              name="invite"
              required
              minLength={8}
              maxLength={64}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
          </>
        )}
        {error && (
          <p role="alert" className="error">
            {t(failText(error.code), { n: error.n })}
          </p>
        )}
        <button type="submit" className="go" disabled={busy}>
          {t(join ? 'auth.signup' : 'auth.signin')}
        </button>
        <button
          type="button"
          className="quiet"
          onClick={() => {
            setJoin(!join)
            setError(null)
          }}
        >
          {t(join ? 'auth.have' : 'auth.need')}
        </button>
      </form>
    </section>
  )
}
function Import(): ReactNode {
  const t = useT()
  const [n, setN] = useState(0)
  const [state, setState] = useState<{ done?: number; error?: FailCode; busy?: boolean }>({})
  useEffect(() => {
    void guestWins().then(setN)
  }, [])
  if (state.done !== undefined)
    return (
      <section className="panel" role="status">
        <p>{t('auth.import.done', { n: state.done })}</p>
        <button type="button" className="quiet" onClick={closeImport}>
          {t('close')}
        </button>
      </section>
    )
  return (
    <section className="panel">
      <h2>{t('auth.import')}</h2>
      <p>{t('auth.import.line', { n })}</p>
      {state.error && (
        <p role="alert" className="error">
          {t(failText(state.error))}
        </p>
      )}
      <div className="next">
        <button
          type="button"
          className="go"
          disabled={state.busy}
          onClick={() => {
            setState({ busy: true })
            importGuest().then(
              (done) => {
                setState({ done })
              },
              (e: unknown) => {
                setState({ error: codeOf(e) })
              },
            )
          }}
        >
          {t('auth.import.go')}
        </button>
        <button type="button" className="quiet" onClick={closeImport}>
          {t('auth.import.skip')}
        </button>
      </div>
    </section>
  )
}
const Switch = ({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }): ReactNode => (
  <label className="switch">
    <span>{label}</span>
    <input
      type="checkbox"
      role="switch"
      checked={on}
      onChange={(e) => {
        onChange(e.target.checked)
      }}
    />
  </label>
)
const APPLE = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
function Install(): ReactNode {
  const t = useT()
  const [asked, setAsked] = useState(false)
  if (installed()) return null
  return (
    <section className="panel">
      <h2>{t('set.install')}</h2>
      <p>{t('set.install.line')}</p>
      {canInstall() && !asked ? (
        <button
          type="button"
          className="go"
          onClick={() => {
            install()
            setAsked(true)
          }}
        >
          {t('set.install')}
        </button>
      ) : (
        <p>{t(APPLE ? 'set.install.ios' : 'set.install.menu')}</p>
      )}
    </section>
  )
}
function Settings(): ReactNode {
  const t = useT()
  const p = useApp((s) => s.prefs)
  return (
    <section className="settings">
      <h2>{t('set.title')}</h2>
      <fieldset>
        <legend>{t('lang.switch')}</legend>
        {LOCALES.map((l) => (
          <label key={l} className="choice">
            <input
              type="radio"
              name="locale"
              checked={p.locale === l}
              onChange={() => {
                setPrefs({ locale: l })
              }}
            />
            <span lang={l}>{LOCALE_NAMES[l]}</span>
          </label>
        ))}
      </fieldset>
      <Switch
        on={p.reducedMotion}
        label={t('set.motion')}
        onChange={(v) => {
          setPrefs({ reducedMotion: v })
        }}
      />
      <Switch
        on={p.contrast}
        label={t('set.contrast')}
        onChange={(v) => {
          setPrefs({ contrast: v })
        }}
      />
      {'vibrate' in navigator && (
        <Switch
          on={p.haptics}
          label={t('set.haptics')}
          onChange={(v) => {
            setPrefs({ haptics: v })
          }}
        />
      )}
      {p.tutorialDone ? (
        <button
          type="button"
          className="quiet"
          onClick={() => {
            setPrefs({ tutorialDone: false })
          }}
        >
          {t('set.tutorial')}
        </button>
      ) : (
        <p className="small">{t('set.tutorial.done')}</p>
      )}
    </section>
  )
}
function Data(): ReactNode {
  const t = useT()
  const pending = useApp((s) => s.pending)
  const [ask, setAsk] = useState<'out' | 'delete' | null>(null)
  const [error, setError] = useState<FailCode | null>(null)
  const fail = (e: unknown): void => {
    setError(codeOf(e))
  }
  const download = (): void => {
    call<object>('GET', '/me/export').then((x) => {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([JSON.stringify(x, null, 2)], { type: 'application/json' }))
      a.download = 'bhed-export.json'
      a.click()
      setTimeout(() => {
        URL.revokeObjectURL(a.href)
      }, 10_000)
    }, fail)
  }
  return (
    <section className="data">
      <h2>{t('data.title')}</h2>
      {pending > 0 && (
        <p>
          {t('sync.pending', { n: pending })}{' '}
          <button
            type="button"
            className="quiet"
            onClick={() => {
              void sync()
            }}
          >
            {t('sync.retry')}
          </button>
        </p>
      )}
      <div className="next">
        <button type="button" className="quiet" onClick={download}>
          {t('data.export')}
        </button>
        <button
          type="button"
          className="quiet"
          onClick={() => {
            if (pending) setAsk('out')
            else leave().catch(fail)
          }}
        >
          {t('auth.signout')}
        </button>
        <button
          type="button"
          className="quiet danger"
          onClick={() => {
            setAsk('delete')
          }}
        >
          {t('data.delete')}
        </button>
      </div>
      {ask === 'out' && (
        <div className="panel" role="alertdialog" aria-label={t('auth.signout')}>
          <p>{t('auth.unsynced', { n: pending })}</p>
          <div className="next">
            <button
              type="button"
              className="go"
              onClick={() => {
                setAsk(null)
              }}
            >
              {t('auth.stay')}
            </button>
            <button
              type="button"
              className="quiet danger"
              onClick={() => {
                leave().catch(fail)
              }}
            >
              {t('auth.unsynced.go')}
            </button>
          </div>
        </div>
      )}
      {ask === 'delete' && (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault()
            const v = new FormData(e.currentTarget).get('password')
            removeAccount(typeof v === 'string' ? v : '').catch(fail)
          }}
        >
          <p>{t('data.delete.line')}</p>
          <label>
            {t('auth.password')}
            <input name="password" type="password" required autoComplete="current-password" />
          </label>
          <div className="next">
            <button
              type="button"
              className="go"
              onClick={() => {
                setAsk(null)
              }}
            >
              {t('data.cancel')}
            </button>
            <button type="submit" className="quiet danger">
              {t('data.delete.go')}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="error">
          {t(failText(error))}
        </p>
      )}
    </section>
  )
}
