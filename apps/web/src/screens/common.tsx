import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useT } from '@bhed/ui'
import { ApiError, codeOf } from '../api.ts'
import { failText } from '../state.ts'
import { Link } from '../router.tsx'

type Loaded<T> = { readonly at: 'wait' } | { readonly at: 'ok'; readonly value: T } | { readonly at: 'fail'; readonly error: unknown }
/** Loads once per key. A late answer for an old key is ignored. */
export function useLoad<T>(load: () => Promise<T>, key: string): readonly [Loaded<T>, () => void, (v: T) => void] {
  const [s, setS] = useState<{ key: string; got: Loaded<T> }>({ key, got: { at: 'wait' } })
  const [turn, setTurn] = useState(0)
  const work = useRef(load)
  useEffect(() => {
    work.current = load
  })
  useEffect(() => {
    let live = true
    work.current().then(
      (value) => {
        if (live) setS({ key, got: { at: 'ok', value } })
      },
      (error: unknown) => {
        if (live) setS({ key, got: { at: 'fail', error } })
      },
    )
    return () => {
      live = false
    }
  }, [key, turn])
  const again = useCallback(() => {
    setS({ key, got: { at: 'wait' } })
    setTurn((x) => x + 1)
  }, [key])
  return [
    s.key === key ? s.got : { at: 'wait' },
    again,
    useCallback(
      (value: T) => {
        setS({ key, got: { at: 'ok', value } })
      },
      [key],
    ),
  ]
}
export const Waiting = (): ReactNode => {
  const t = useT()
  return (
    <p className="waiting" role="status">
      <i />
      <span>{t('play.loading')}</span>
    </p>
  )
}
export function Failed({ error, retry }: { error: unknown; retry?: () => void }): ReactNode {
  const t = useT()
  const code = codeOf(error)
  return (
    <div className="panel failed" role="alert">
      <p>{t(failText(code), error instanceof ApiError ? error.params : {})}</p>
      <div className="next">
        {code === 'expired' ? (
          <Link to="/profile" className="go">
            {t('auth.signin')}
          </Link>
        ) : (
          retry &&
          code !== 'forbidden' && (
            <button type="button" className="go" onClick={retry}>
              {t('play.retry')}
            </button>
          )
        )}
        <Link to="/" className={code === 'forbidden' ? 'go' : 'quiet'}>
          {t('nav.play')}
        </Link>
      </div>
    </div>
  )
}
export const Page = ({ title, back, children }: { title: string; back?: string; children: ReactNode }): ReactNode => {
  const t = useT()
  return (
    <main className="page" id="main">
      <header className="page-head">
        {back && (
          <Link to={back} className="quiet back">
            {t('mode.back')}
          </Link>
        )}
        <h1>{title}</h1>
      </header>
      {children}
    </main>
  )
}
