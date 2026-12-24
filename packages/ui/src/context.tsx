import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { translator, type Locale, type Translate } from '@bhed/i18n'

interface Look {
  readonly t: Translate
  readonly locale: Locale
  readonly calm: boolean
}
const LookContext = createContext<Look>({ t: translator('hi-Latn'), locale: 'hi-Latn', calm: false })
const query = (): MediaQueryList | null => (typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null)
const watch = (f: () => void): (() => void) => {
  const q = query()
  q?.addEventListener('change', f)
  return () => q?.removeEventListener('change', f)
}
const TALK: Readonly<Record<Locale, Translate>> = { en: translator('en', warn), 'hi-Latn': translator('hi-Latn', warn) }
function warn(key: string): void {
  console.warn(`Missing text: ${key}`)
}

/** Language and motion for everything below. Switching either never remounts the game. */
export function LookProvider({
  locale,
  reduced,
  contrast,
  children,
}: {
  locale: Locale
  reduced: boolean
  contrast: boolean
  children: ReactNode
}): ReactNode {
  const system = useSyncExternalStore(
    watch,
    () => query()?.matches ?? false,
    () => false,
  )
  const calm = reduced || system
  useEffect(() => {
    const el = document.documentElement
    el.lang = locale
    el.toggleAttribute('data-calm', calm)
    el.toggleAttribute('data-contrast', contrast)
  }, [locale, calm, contrast])
  return <LookContext value={{ t: TALK[locale], locale, calm }}>{children}</LookContext>
}
export const useLook = (): Look => useContext(LookContext)
export const useT = (): Translate => useContext(LookContext).t
