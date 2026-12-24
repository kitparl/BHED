import { useEffect, useRef, type ReactNode } from 'react'
import { ALL_IDS, WORLDS, levelId, metaOf, nextOf, previousOf, type WorldId } from '@bhed/content'
import { Glyph, Keeper, useT } from '@bhed/ui'
import { PlayRound } from '../game/play.tsx'
import { Link, go } from '../router.tsx'
import { getState, isOpen, nextLevel, openLevel, useApp } from '../state.ts'
import { Failed, Page, Waiting, useLoad } from './common.tsx'

export function Level({ id }: { id: string }): ReactNode {
  const t = useT()
  const open = useApp((s) => isOpen(s, id))
  const owner = useApp((s) => s.owner)
  const [round, retry, replace] = useLoad(() => openLevel(id), `${owner}/${id}`)
  const meta = metaOf(id)
  if (!open)
    return (
      <Page title={t('play.locked.title')}>
        <div className="panel">
          <p>{t('play.locked', { id: previousOf(id) ?? 'G01' })}</p>
          <div className="next">
            <Link to={`/play/${nextLevel(getState())}`} className="go">
              {t('map.continue', { id: nextLevel(getState()) })}
            </Link>
          </div>
        </div>
      </Page>
    )
  if (round.at === 'wait' || !meta)
    return (
      <main id="main">
        <Waiting />
      </main>
    )
  if (round.at === 'fail')
    return (
      <main id="main">
        <Failed error={round.error} retry={retry} />
      </main>
    )
  const next = nextOf(id)
  const boss = meta.encounter === 'boss' || meta.encounter === 'final'
  const name = boss ? t({ k: `boss.${id}` }) : t({ k: `title.${meta.mechanic}` })
  return (
    <main id="main">
      <PlayRound
        key={`${owner}/${id}/${round.value.theirs ? 'x' : ''}${round.value.draft.rev}`}
        round={round.value}
        onReplace={replace}
        heading={`${id} ${name}`}
        note={<p className="twist">{t(`pos.${meta.encounter}`)}</p>}
        nextLabel={t(next && meta.n === 50 ? 'map.open' : 'play.nextlevel', { w: { k: `world.${next?.[0] ?? 'G'}` } })}
        onNext={() => {
          go(next ? `/play/${next}` : '/map')
        }}
      />
    </main>
  )
}
export function Home(): ReactNode {
  const last = useApp((s) => {
    const { last: l, progress } = s.profile
    return progress[l]?.stars ? nextLevel(s) : l
  })
  // Finishing a level must not swap the board away before the player presses Next.
  const [id] = useLoad(() => Promise.resolve(last), 'home')
  return id.at === 'ok' ? (
    <Level id={isOpen(getState(), id.value) ? id.value : nextLevel(getState())} />
  ) : (
    <main id="main">
      <Waiting />
    </main>
  )
}

export function WorldMap({ world }: { world?: string }): ReactNode {
  const t = useT()
  const progress = useApp((s) => s.profile.progress)
  const next = ALL_IDS.find((id) => !progress[id]?.stars) ?? 'U50'
  const chosen = WORLDS.find((w) => w === world) ?? (next[0] as WorldId)
  const cleared = (w: WorldId): number => ALL_IDS.filter((id) => id.startsWith(w) && progress[id]?.stars).length
  const unlocked = (w: WorldId): boolean => {
    const need = previousOf(levelId(w, 1))
    return !need || !!progress[need]?.stars
  }
  const before = WORLDS[WORLDS.indexOf(chosen) - 1]
  const strip = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = strip.current
    const tab = nav?.querySelector<HTMLElement>('[aria-current]')
    if (nav && tab) nav.scrollLeft = tab.offsetLeft - nav.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2
  }, [chosen])
  return (
    <main className="page map" id="main">
      <header className="page-head">
        <h1>{t('map.title')}</h1>
        <Link to={`/play/${next}`} className="go">
          {t('map.continue', { id: next })}
        </Link>
      </header>
      <nav className="worlds" ref={strip} aria-label={t('map.title')}>
        {WORLDS.map((w) => (
          <Link key={w} to={`/map/${w}`} aria-current={w === chosen ? 'page' : undefined} className={unlocked(w) ? '' : 'locked'}>
            <Keeper world={w} />
            <span>
              <b>{t(`world.${w}`)}</b>
              <small>{t('map.progress', { n: cleared(w) })}</small>
            </span>
          </Link>
        ))}
      </nav>
      <section className="trek" data-world={chosen}>
        <header>
          <h2>{t(`world.${chosen}`)}</h2>
          <p>{unlocked(chosen) || !before ? t(`world.${chosen}.line`) : t('map.locked', { w: { k: `world.${before}` } })}</p>
        </header>
        {([0, 1, 2, 3, 4] as const).map((tier) => (
          <section key={tier}>
            <h3>{t(`tier.${tier}`)}</h3>
            <ol className="path">
              {Array.from({ length: 10 }, (_, i) => {
                const id = levelId(chosen, tier * 10 + i + 1)
                const meta = metaOf(id)
                const stars = progress[id]?.stars ?? 0
                const need = previousOf(id)
                const ok = !need || !!progress[need]?.stars
                const boss = meta?.encounter === 'boss' || meta?.encounter === 'final'
                const title = { k: boss ? `boss.${id}` : `title.${meta?.mechanic ?? ''}` }
                const label = ok
                  ? boss
                    ? t('map.node.boss', { id, title, n: stars })
                    : t('map.node', { i: tier * 10 + i + 1, id, title, n: stars })
                  : t('map.node.locked', { id })
                const inner = (
                  <>
                    <span aria-hidden="true">{ok ? boss ? <Glyph name="crown" /> : tier * 10 + i + 1 : <Glyph name="lock" />}</span>
                    {stars > 0 && (
                      <span className="pips" aria-hidden="true">
                        {[1, 2, 3].map((n) => (
                          <i key={n} className={n <= stars ? 'on' : ''} />
                        ))}
                      </span>
                    )}
                  </>
                )
                return (
                  <li key={id} className={`${boss ? 'boss' : ''} ${id === next ? 'here' : ''} ${stars ? 'done' : ''}`}>
                    {ok ? (
                      <Link to={`/play/${id}`} aria-label={label}>
                        {inner}
                      </Link>
                    ) : (
                      <span role="img" aria-label={label}>
                        {inner}
                      </span>
                    )}
                  </li>
                )
              })}
            </ol>
          </section>
        ))}
      </section>
    </main>
  )
}
