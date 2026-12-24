import type { ReactNode } from 'react'
import type { Face } from '@bhed/engine'
import { Glyph } from './glyphs.tsx'

/** Draws a symbol, number or small pattern. The caller supplies the accessible name. */
export function FaceView({ face }: { face: Face }): ReactNode {
  const { bits, glyph, text, tone } = face
  return (
    <span className={`face ${tone ? `tone-${tone}` : ''}`} aria-hidden="true">
      {bits && <Bits w={bits.w} on={bits.on} />}
      {glyph && <Glyph name={glyph} />}
      {text !== undefined && (
        <span className={glyph || bits ? 'face-tag' : `face-text ${String(text).length > 3 ? 'long' : ''}`}>
          {typeof text === 'number' ? String(text).replace('-', '−') : text}
        </span>
      )}
    </span>
  )
}
function Bits({ w, on }: { w: number; on: readonly number[] }): ReactNode {
  return (
    <svg className="bits" viewBox={`0 0 ${w} ${w}`}>
      {Array.from({ length: w * w }, (_, i) => (
        <rect
          key={i}
          x={(i % w) + 0.07}
          y={Math.floor(i / w) + 0.07}
          width=".86"
          height=".86"
          rx=".16"
          className={on.includes(i) ? 'bit on' : 'bit'}
        />
      ))}
    </svg>
  )
}
