import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from 'react'

const listeners = new Set<() => void>()
const tell = (): void => {
  for (const f of listeners) f()
}
addEventListener('popstate', tell)
export const usePath = (): string =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f)
      return () => listeners.delete(f)
    },
    () => location.pathname,
  )
export function go(to: string, replace = false): void {
  if (to !== location.pathname) history[replace ? 'replaceState' : 'pushState'](null, '', to)
  tell()
  scrollTo(0, 0)
}
/** A real link, so opening in a new tab and assistive tech both keep working. */
export function Link({
  to,
  children,
  ...rest
}: { to: string; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>): ReactNode {
  const click = (e: MouseEvent): void => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    go(to)
  }
  return (
    <a href={to} onClick={click} {...rest}>
      {children}
    </a>
  )
}
