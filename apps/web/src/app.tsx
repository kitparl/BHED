import { Component, useEffect, useState, type ReactNode } from 'react'
import { metaOf } from '@bhed/content'
import { LOCALES, LOCALE_NAMES } from '@bhed/i18n'
import { Glyph, LookProvider, Valley, useT } from '@bhed/ui'
import { applyUpdate, onUpdate } from './pwa.ts'
import { Link, usePath } from './router.tsx'
import { Home, Level, WorldMap } from './screens/campaign.tsx'
import { Duel, Blitz } from './screens/live.tsx'
import { Daily, Endless, Modes, Mystery, Shadow } from './screens/modes.tsx'
import { Profile } from './screens/profile.tsx'
import { setPrefs, signedIn, sync, useApp } from './state.ts'
import { Waiting } from './screens/common.tsx'

const NAV = [
  ['/', 'nav.play', 'play'],
  ['/map', 'nav.map', 'map'],
  ['/modes', 'nav.modes', 'modes'],
  ['/profile', 'nav.profile', 'person'],
] as const
const CHALLENGES = new Set(['modes', 'daily', 'shadow', 'endless', 'mystery', 'blitz', 'duel'])
const tabOf = (first: string): string =>
  first === 'map' ? '/map' : first === 'profile' ? '/profile' : CHALLENGES.has(first) ? '/modes' : '/'

function Screen({ path }: { path: string }): ReactNode {
  const [a = '', b] = path.split('/').filter(Boolean)
  switch (a) {
    case 'play':
      return b && metaOf(b) ? <Level key={b} id={b} /> : <Home />
    case 'map':
      return <WorldMap {...(b ? { world: b } : {})} />
    case 'modes':
      return <Modes />
    case 'daily':
      return <Daily key={path} {...(b && /^[1-5]$/.test(b) ? { slot: Number(b) } : {})} />
    case 'shadow':
      return <Shadow {...(b ? { part: b } : {})} />
    case 'endless':
      return <Endless {...(b ? { pick: b } : {})} />
    case 'mystery':
      return <Mystery />
    case 'blitz':
      return <Blitz {...(b ? { part: b } : {})} />
    case 'duel':
      return <Duel {...(b ? { room: b } : {})} />
    case 'profile':
      return <Profile />
    default:
      return <Home />
  }
}
function Header({ first }: { first: string }): ReactNode {
  const t = useT()
  const locale = useApp((s) => s.prefs.locale)
  return (
    <header className="top">
      <a className="skip" href="#main">
        {t('nav.skip')}
      </a>
      <Link to="/" className="mark" aria-label={t('nav.home')}>
        BHED
      </Link>
      <nav aria-label={t('nav.main')}>
        {NAV.map(([to, k, g]) => (
          <Link key={to} to={to} aria-current={tabOf(first) === to ? 'page' : undefined}>
            <Glyph name={g} />
            <span>{t(k)}</span>
          </Link>
        ))}
      </nav>
      <div className="lang" role="group" aria-label={t('lang.switch')}>
        {LOCALES.map((l) => (
          <button
            key={l}
            type="button"
            lang={l}
            aria-pressed={locale === l}
            aria-label={LOCALE_NAMES[l]}
            onClick={() => {
              setPrefs({ locale: l })
            }}
          >
            <span className="wide">{LOCALE_NAMES[l]}</span>
            <span className="narrow" aria-hidden="true">
              {l === 'en' ? 'EN' : 'HI'}
            </span>
          </button>
        ))}
      </div>
    </header>
  )
}
function Notices({ playing }: { playing: boolean }): ReactNode {
  const t = useT()
  const net = useApp((s) => s.net)
  const pending = useApp((s) => s.pending)
  const durable = useApp((s) => s.durable)
  const account = useApp(signedIn)
  const [ready, setReady] = useState(false)
  const [later, setLater] = useState(false)
  useEffect(
    () =>
      onUpdate(() => {
        setReady(true)
      }),
    [],
  )
  return (
    <div className="notices" aria-live="polite">
      {ready && !(later && playing) && (
        <p>
          {t('update.ready')}{' '}
          <button type="button" onClick={applyUpdate}>
            {t('update.go')}
          </button>
          {playing && (
            <button
              type="button"
              onClick={() => {
                setLater(true)
              }}
            >
              {t('update.later')}
            </button>
          )}
        </p>
      )}
      {!durable && <p>{t('sync.storage')}</p>}
      {net === 'offline' && (
        <p>
          {t('sync.offline')}
          {pending > 0 && ` ${t('sync.pending', { n: pending })}`}
        </p>
      )}
      {net === 'expired' && (
        <p>
          {t('sync.expired')} <Link to="/profile">{t('auth.signin')}</Link>
        </p>
      )}
      {net === 'ok' && account && pending > 1 && (
        <p>
          {t('sync.pending', { n: pending })}{' '}
          <button
            type="button"
            onClick={() => {
              void sync()
            }}
          >
            {t('sync.retry')}
          </button>
        </p>
      )}
    </div>
  )
}
class Guard extends Component<{ children: ReactNode; text: { line: string; button: string } }, { broken: boolean }> {
  override state = { broken: false }
  static getDerivedStateFromError(): { broken: boolean } {
    return { broken: true }
  }
  override render(): ReactNode {
    return this.state.broken ? (
      <main className="page" id="main">
        <div className="panel" role="alert">
          <p>{this.props.text.line}</p>
          <button
            type="button"
            className="go"
            onClick={() => {
              location.reload()
            }}
          >
            {this.props.text.button}
          </button>
        </div>
      </main>
    ) : (
      this.props.children
    )
  }
}
function Shell(): ReactNode {
  const t = useT()
  const path = usePath()
  const ready = useApp((s) => s.ready)
  const last = useApp((s) => s.profile.last)
  const [first = '', second = ''] = path.split('/').filter(Boolean)
  const world =
    first === 'play' || first === 'map'
      ? (second[0] ?? last[0])
      : first === ''
        ? last[0]
        : (({ daily: 'N', shadow: 'M', endless: 'P', mystery: 'U', blitz: 'T', duel: 'D' } as Record<string, string>)[first] ?? 'G')
  const playing = first === '' || first === 'play' || second !== ''
  useEffect(() => {
    document.title = first
      ? t('title.page', {
          x: t(
            first === 'play'
              ? 'nav.play'
              : first === 'map'
                ? 'nav.map'
                : first === 'profile'
                  ? 'nav.profile'
                  : CHALLENGES.has(first) && first !== 'modes'
                    ? `mode.${first as 'daily'}`
                    : 'nav.modes',
          ),
        })
      : 'BHED'
  }, [first, t])
  return (
    <div className="app" data-world={world}>
      <Valley world={world ?? 'G'} />
      <Header first={first} />
      <Notices playing={playing} />
      <Guard key={path} text={{ line: t('err.crash'), button: t('err.reload') }}>
        {ready ? (
          <Screen path={path} />
        ) : (
          <main id="main">
            <Waiting />
          </main>
        )}
      </Guard>
    </div>
  )
}
export function App(): ReactNode {
  const p = useApp((s) => s.prefs)
  return (
    <LookProvider locale={p.locale} reduced={p.reducedMotion} contrast={p.contrast}>
      <Shell />
    </LookProvider>
  )
}
