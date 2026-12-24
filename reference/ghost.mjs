// Behavioral oracle for G01. Independent of UI, network, wall clock and locale.
export const start = Object.freeze([2, 3, 5, 2])
export const tiles = Object.freeze([0, 1, 2, 3, 4, 5])
export function inspect(picks = []) {
  if (!Array.isArray(picks) || picks.length > 2 || new Set(picks).size !== picks.length ||
      !Array.from(picks).every(value => tiles.includes(value))) {
    throw new RangeError('INVALID_PICKS')
  }
  const trail = [...start, ...picks]
  const windows = [trail, trail.slice(-3), trail.slice(-2)]
  const gates = windows.map(window => Math.max(...window))
  const outcome = picks.length < 2 ? 'draft' : new Set(gates).size === 3 ? 'clear' : 'miss'
  return {trail, windows, gates, outcome}
}
export function replay(picks) {
  inspect(picks)
  return Array.from({length: picks.length + 1}, (_, step) => inspect(picks.slice(0, step)))
}
