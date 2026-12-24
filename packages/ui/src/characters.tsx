import type { ReactNode } from 'react'

const EYE = '#10162A'
/** Neel, Tara and Pip. Each has its own outline, so they stay apart without colour. */
export function Spirit({ i }: { i: number }): ReactNode {
  if (i === 0)
    return (
      <svg className="spirit-art" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M32 12c-3-7 6-10 7-4 1 4-4 4-4 1" fill="none" stroke="#77CFFF" strokeWidth="4" strokeLinecap="round" />
        <path
          d="M10 36a22 22 0 0144 0v20c-4 0-4-4-7.300-4s-3.700 5-7.400 5-3.600-5-7.300-5-3.700 5-7.400 5-3.600-5-7.300-5S14 56 10 56z"
          fill="#77CFFF"
        />
        <path d="M16 34a16 16 0 0110-14" stroke="#D3F0FF" strokeWidth="3.500" strokeLinecap="round" fill="none" />
        <circle cx="25" cy="36" r="4" fill={EYE} />
        <circle cx="41" cy="36" r="4" fill={EYE} />
        <circle cx="26.500" cy="34.500" r="1.300" fill="#fff" />
        <circle cx="42.500" cy="34.500" r="1.300" fill="#fff" />
        <path d="M29 44c2 2.500 6 2.500 8 0" stroke={EYE} strokeWidth="2.600" strokeLinecap="round" fill="none" />
      </svg>
    )
  if (i === 1)
    return (
      <svg className="spirit-art" viewBox="0 0 64 64" aria-hidden="true">
        <path
          d="M12 30L14 6l13 11h10L50 6l2 24v26c-3.500 0-4-4-7-4s-3.500 5-6.500 5-3.500-5-6.500-5-3.500 5-6.500 5-3.500-5-6.500-5-3.500 4-7 4z"
          fill="#FFC36D"
        />
        <path d="M17 13l6 6-5 3zM47 13l-6 6 5 3z" fill="#D9803C" />
        <path d="M21 35l8 2M43 35l-8 2" stroke={EYE} strokeWidth="3" strokeLinecap="round" />
        <circle cx="26" cy="38.500" r="3" fill={EYE} />
        <circle cx="38" cy="38.500" r="3" fill={EYE} />
        <path
          d="M32 42.500v2.500M27.500 46c1.500 1.600 3.500 1.200 4.500-1 1 2.200 3 2.600 4.500 1"
          stroke={EYE}
          strokeWidth="2.400"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M13 42h7M44 42h7" stroke="#A85E23" strokeWidth="2" strokeLinecap="round" />
      </svg>
    )
  return (
    <svg className="spirit-art" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M12 20c0-5 4-9 9-9h22c5 0 9 4 9 9v36H44v-5h-7v5H27v-5h-7v5H12z" fill="#95F6CE" />
      <path d="M32 11V5" stroke="#95F6CE" strokeWidth="4" strokeLinecap="round" />
      <circle cx="32" cy="4.500" r="3.500" fill="#FFC36D" />
      <path d="M12 27h40v3H12z" fill="#2B6D5C" />
      <rect x="16" y="22" width="14" height="13" rx="3" fill="#F4F7FF" stroke="#2B6D5C" strokeWidth="3" />
      <rect x="34" y="22" width="14" height="13" rx="3" fill="#F4F7FF" stroke="#2B6D5C" strokeWidth="3" />
      <circle cx="24" cy="29" r="3" fill={EYE} />
      <circle cx="40" cy="29" r="3" fill={EYE} />
      <path d="M27 42h10" stroke={EYE} strokeWidth="2.800" strokeLinecap="round" />
    </svg>
  )
}

/** One keeper per world. They appear on the map and beside the mission. */
export function Keeper({ world }: { world: string }): ReactNode {
  const art: Readonly<Record<string, ReactNode>> = {
    G: (
      <>
        <path d="M14 34a18 18 0 0136 0v22l-6-4-6 4-6-4-6 4-6-4-6 4z" fill="#77CFFF" />
        <path d="M32 17c-2-7 7-9 7-3" stroke="#77CFFF" strokeWidth="3.500" fill="none" strokeLinecap="round" />
        <circle cx="26" cy="35" r="3.500" fill={EYE} />
        <circle cx="38" cy="35" r="3.500" fill={EYE} />
      </>
    ),
    N: (
      <>
        <path d="M12 14v40M52 14v40" stroke="#C98B4B" strokeWidth="6" strokeLinecap="round" />
        <path d="M12 24h40M12 44h40" stroke="#6B4A2C" strokeWidth="3" />
        <circle cx="26" cy="24" r="8" fill="#6FE3D0" />
        <circle cx="42" cy="24" r="8" fill="#FFC36D" />
        <circle cx="24" cy="44" r="8" fill="#FF9C8A" />
        <circle cx="24" cy="22.500" r="2" fill={EYE} />
        <circle cx="28.500" cy="22.500" r="2" fill={EYE} />
      </>
    ),
    P: (
      <>
        <path d="M32 34L10 14l4 26zM32 34l22-20-4 26z" fill="#B7E36B" />
        <path d="M32 36L16 42l8 14zM32 36l16 6-8 14z" fill="#6FBF73" />
        <ellipse cx="32" cy="35" rx="4.500" ry="14" fill="#2E4A2C" />
        <circle cx="30" cy="27" r="1.700" fill="#F4F7FF" />
        <circle cx="34" cy="27" r="1.700" fill="#F4F7FF" />
      </>
    ),
    D: (
      <>
        <path d="M14 24c0-8 6-12 18-12s18 4 18 12v18c0 9-8 14-18 14S14 51 14 42z" fill="#A9B7D6" />
        <path d="M14 20l2-10 9 5M50 20l-2-10-9 5" fill="#A9B7D6" />
        <circle cx="24" cy="30" r="8" fill="#F4F7FF" />
        <circle cx="41" cy="30" r="9.500" fill="#FFE6B8" stroke="#C98B4B" strokeWidth="3.500" />
        <path d="M48 37l7 9" stroke="#C98B4B" strokeWidth="4" strokeLinecap="round" />
        <circle cx="25" cy="30" r="3" fill={EYE} />
        <circle cx="41" cy="30" r="4" fill={EYE} />
        <path d="M30 37l2.500 4 2.500-4z" fill="#FFC36D" />
      </>
    ),
    T: (
      <>
        <path d="M31 32C25 8 6 12 9 26c2 7 12 8 22 7zM33 32c6-24 25-20 22-6-2 7-12 8-22 7z" fill="#FF9F6E" />
        <path d="M31 35c-10 0-17 6-13 14 5 7 12 0 13-13zM33 35c10 0 17 6 13 14-5 7-12 0-13-13z" fill="#C878D8" />
        <path d="M32 22v30" stroke="#2A1C3E" strokeWidth="5" strokeLinecap="round" />
        <circle cx="19" cy="24" r="3.500" fill="#FFE1C9" />
        <circle cx="45" cy="24" r="3.500" fill="#FFE1C9" />
      </>
    ),
    M: (
      <>
        <path d="M32 56C16 56 10 44 10 34L14 10l12 11h6z" fill="#E6ECFF" />
        <path d="M32 56c16 0 22-12 22-22L50 10 38 21h-6z" fill="#8C9BD0" />
        <circle cx="23" cy="35" r="3.200" fill={EYE} />
        <circle cx="41" cy="35" r="3.200" fill="#E6ECFF" />
        <path d="M32 44l-4-3h8z" fill={EYE} />
        <path d="M32 8v50" stroke="#77CFFF" strokeWidth="1.500" strokeDasharray="3 3" />
      </>
    ),
    U: (
      <>
        <path d="M10 58c0-26 6-46 22-46s22 20 22 46z" fill="#3D3470" />
        <path d="M20 28c0-9 5-13 12-13s12 4 12 13-5 14-12 14-12-5-12-14z" fill="#0C0F1E" />
        <path d="M24 27l6 2M40 27l-6 2" stroke="#95F6CE" strokeWidth="3.500" strokeLinecap="round" />
        <path d="M27 50h.1M37 53h.1M20 53h.1M44 49h.1" stroke="#95F6CE" strokeWidth="2.500" strokeLinecap="round" />
      </>
    ),
  }
  return (
    <svg className="keeper" viewBox="0 0 64 64" aria-hidden="true">
      {art[world] ?? art['G']}
    </svg>
  )
}

const RIDGES: Readonly<Record<string, readonly [string, string, string]>> = {
  G: [
    'M0 250L90 170l70 50 120-130 90 100 80-60 130 120 110-150 120 120 90-70 110 110 90-60 100 80v300H0z',
    'M0 330c120-60 220-70 340-20s240 60 380-10 300-60 480 20v300H0z',
    'M0 430c180-50 380-40 560-10s420 30 640-20v220H0z',
  ],
  N: [
    'M0 260l150-110 110 80 160-150 170 160 140-90 190 130 280-120v440H0z',
    'M0 350c200-70 380-60 560-20s440 40 640-30v300H0z',
    'M0 440c260-40 560-50 1200 0v180H0z',
  ],
  P: [
    'M0 240c80-90 160-90 240 0 90-120 200-120 290 0 80-70 160-70 230 0 100-110 240-110 440 20v360H0z',
    'M0 340c100-60 190-60 300 0s230 50 340-10 260-60 560 30v260H0z',
    'M0 440c220-50 480-30 700-10s340 10 500-20v210H0z',
  ],
  D: [
    'M0 260h90v-70h50v50h80v-110h40l20-40 20 40h40v120h90v-60h70v80h110v-130h60v90h90v-40h80v70h100v-90h60v50h200v390H0z',
    'M0 360c200-40 420-40 620-10s380 20 580-20v290H0z',
    'M0 450c300-30 700-30 1200 0v170H0z',
  ],
  T: [
    'M0 280l120-60 80 40 140-170 60 70 90-30 130 130 150-110 130 90 120-60 180 70v370H0z',
    'M0 350c160-80 320-40 460-10s320 50 740-40v320H0z',
    'M0 440c240-60 480-20 700 0s380 0 500-20v200H0z',
  ],
  M: [
    'M0 270l200-140 200 140 200-170 200 170 200-140 200 140v350H0z',
    'M0 350c200-60 400-60 600 0 200-60 400-60 600 0v270H0z',
    'M0 450h1200v170H0z',
  ],
  U: [
    'M0 300l60-120 30 110 90-180 50 190 110-90 70 110 100-220 60 200 120-130 60 130 90-90 60 100 120-170 80 160 100-60v380H0z',
    'M0 370c220-50 440-20 640-10s360 10 560-30v290H0z',
    'M0 450c300-20 760-40 1200 10v160H0z',
  ],
}
const FLIES = [
  [8, 62],
  [17, 78],
  [29, 55],
  [41, 70],
  [54, 60],
  [66, 80],
  [78, 57],
  [90, 72],
] as const
/** The dusk valley behind every screen. Decorative, still when motion is reduced. */
export function Valley({ world }: { world: string }): ReactNode {
  const [far, mid, near] = RIDGES[world] ?? ['', '', '']
  return (
    <div className="valley" data-world={world} aria-hidden="true">
      <svg viewBox="0 0 1200 600" preserveAspectRatio="xMidYMax slice">
        <circle className="moon" cx="930" cy="110" r="34" />
        <g className="stars">
          {Array.from({ length: 46 }, (_, i) => (
            <circle key={i} cx={(i * 263) % 1200} cy={(i * 97) % 230} r={i % 7 === 0 ? 1.9 : 1.1} />
          ))}
        </g>
        <path className="far" d={far} />
        <path className="mid" d={mid} />
        <g className="terrace">
          <path d="M0 372c160-50 330-50 520-12s380 30 680-26" />
          <path d="M0 396c170-46 350-46 540-12s380 26 660-22" />
          <path d="M0 422c190-42 370-40 560-10s380 22 640-16" />
        </g>
        <path className="near" d={near} />
      </svg>
      {FLIES.map(([x, y], i) => (
        <i key={i} className={`fly fly-${i}`} style={{ left: `${x}%`, top: `${y}%` }} />
      ))}
    </div>
  )
}
