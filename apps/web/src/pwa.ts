let waiting: ServiceWorker | null = null
const listeners = new Set<() => void>()
export const onUpdate = (f: () => void): (() => void) => {
  listeners.add(f)
  if (waiting) f()
  return () => listeners.delete(f)
}
/** Chromium offers its own install dialog. Everywhere else the settings page explains the steps. */
interface InstallPrompt extends Event {
  prompt(): Promise<unknown>
}
let offer: InstallPrompt | null = null
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  offer = e as InstallPrompt
})
export const installed = (): boolean => matchMedia('(display-mode: standalone)').matches
export const canInstall = (): boolean => offer !== null
export const install = (): void => {
  void offer?.prompt()
  offer = null
}
/** The player decides when a new version takes over. It never swaps in the middle of a round. */
export const applyUpdate = (): void => {
  waiting?.postMessage('take-over')
}

export function startWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  // The very first install also changes the controller. Only an update should reload.
  let controlled = !!navigator.serviceWorker.controller
  let reloaded = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const first = !controlled
    controlled = true
    if (!first && !reloaded) {
      reloaded = true
      location.reload()
    }
  })
  void navigator.serviceWorker.register('/sw.js').then(
    (r) => {
      const found = (w: ServiceWorker | null): void => {
        if (!w || !navigator.serviceWorker.controller) return
        waiting = w
        for (const f of listeners) f()
      }
      found(r.waiting)
      r.addEventListener('updatefound', () => {
        const w = r.installing
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed') found(w)
        })
      })
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void r.update().catch(() => undefined)
      })
    },
    () => undefined,
  )
}
