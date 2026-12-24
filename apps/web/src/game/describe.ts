import { cost, msg, same, type Action, type Board, type Msg, type Scene } from '@bhed/engine'

/** Finds the words for an action from what is on screen, so hints and replays always match the controls. */
export function describe(board: Board, a: Action): Msg {
  if (cost(a) === 0) {
    const { go } = board.view()
    if (go && same(go.act, a)) return go.label
  }
  const v = board.view()
  const tiles = v.docks.flatMap((d) => d.tiles)
  const tile = tiles.find((x) => x.act && same(x.act, a))
  if (tile) return tile.face.label
  const spot = place(v.scenes, a)
  if (spot) return spot
  const turned = tiles.flatMap((x) =>
    (x.hold === undefined ? [] : [x.hold, ...(x.turn === undefined ? [] : [x.turn, 2 * x.turn - x.hold, 3 * x.turn - 2 * x.hold])]).map(
      (h) => ({ h, x }),
    ),
  )
  for (const { h, x } of turned) {
    const held = board.view(h)
    const where = place(held.scenes, a)
    const shown = held.docks.flatMap((d) => d.tiles).find((q) => q.hold === h) ?? x
    if (where) return msg('play.act.on', { x: shown.face.label, y: where })
    const second = held.docks.flatMap((d) => d.tiles).find((q) => q.act && same(q.act, a))
    if (second) return msg('play.act.on', { x: shown.face.label, y: second.face.label })
  }
  return msg('ui.choose')
}
function place(scenes: readonly Scene[], a: Action): Msg | null {
  const hit = (x: Action | undefined): boolean => !!x && same(x, a)
  const at = (i: number, w: number): Msg => msg('grid.at', { r: Math.floor(i / w) + 1, c: (i % w) + 1 })
  for (const s of scenes) {
    switch (s.kind) {
      case 'grids':
        for (const p of s.panes) {
          const i = p.cells.findIndex((c) => hit(c.act))
          if (i >= 0) return at(i, p.w)
        }
        break
      case 'towers': {
        const i = s.acts.findIndex(hit)
        if (i >= 0) return at(i, s.w)
        break
      }
      case 'row': {
        const i = s.cells.findIndex((c) => hit(c.act))
        if (i >= 0) return msg('n', { n: i + 1 })
        break
      }
      case 'seats': {
        const c = s.seats.find((x) => hit(x.act))
        if (c) return c.label ?? msg('ui.blank')
        break
      }
      case 'gauges': {
        const g = s.gauges.find((x) => hit(x.act))
        if (g) return g.name
        break
      }
      case 'cards': {
        const c = s.cards.find((x) => hit(x.act))
        if (c) return c.title
        break
      }
      case 'graph': {
        const n = s.nodes.find((x) => hit(x.act))
        if (n) return n.face.label
        const e = s.edges.find((x) => hit(x.act))
        const [p, q] = [s.nodes[e?.a ?? -1], s.nodes[e?.b ?? -1]]
        if (p && q) return msg('seq', { xs: [p.face.label, q.face.label] })
        break
      }
      default:
        break
    }
  }
  return null
}
