import type { CSSProperties } from 'react'
export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
    diagonal: <path d="M6 18 18 6M6 6h12v12" />,
    phone: (
      <path d="m7 3 3 5-2.5 2c1.3 3 3.3 5 6.5 6.5l2-2.5 5 3c-.7 3.2-2.4 4.6-5 4C9 19.5 4.5 15 3 8c-.5-2.4.7-4.2 4-5Z" />
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="3.5" />
        <path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" />
      </>
    ),
    moon: <path d="M20 15A9 9 0 0 1 9 4a8 8 0 1 0 11 11Z" />,
    menu: <path d="M3 8h18M3 16h18" />,
    close: <path d="m5 5 14 14M19 5 5 19" />,
    pin: (
      <>
        <path d="M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0Z" />
        <circle cx="12" cy="10" r="2.3" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 6v6l4 2" />
      </>
    ),
    check: <path d="m4 13 5 5L20 6" />,
    back: <path d="M20 12H4m6-6-6 6 6 6" />,
    instagram: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17" cy="7" r=".6" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="1.5" />
        <path d="M7 3v5m10-5v5M3 10h18" />
      </>
    ),
  }
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name] ?? paths.arrow}
    </svg>
  )
}
export function Scissors() {
  return (
    <svg
      className="shears"
      viewBox="0 0 94 55"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <g className="blade">
        <ellipse cx="14" cy="13" rx="9" ry="7" transform="rotate(18 14 13)" />
        <path d="m23 17 21 10 43 13-39-19Z" fill="currentColor" />
      </g>
      <g className="blade second">
        <ellipse cx="14" cy="42" rx="9" ry="7" transform="rotate(-18 14 42)" />
        <path d="m22 38 22-11 43-13-39 19Z" fill="currentColor" />
      </g>
      <circle cx="44" cy="27" r="2.5" fill="var(--paper)" />
    </svg>
  )
}
export function Clipper() {
  return (
    <svg
      viewBox="0 0 216 92"
      className="clipper"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <g transform="rotate(-13 108 46)">
        <path d="M23 36Q14 40 19 52l11 9q20 5 60 2l89-4 7-20-15-8-72 6Z" />
        <path d="m33 40 65 1 64-7m-122 22 48 3 73-4m-15-18 18-2-1 16-22 2z" />
        <g className="teeth">
          <path d="m177 31 14 4-5 28-15-4Z" />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={'m' + (182 - i * 0.5) + ' ' + (35 + i * 2.6) + ' 10 2'} />
          ))}
        </g>
        <circle cx="61" cy="49" r="3" />
        <path d="M20 48 8 50" />
      </g>
    </svg>
  )
}
export function Comb() {
  return (
    <svg
      className="comb"
      aria-hidden="true"
      width="60"
      height="16"
      viewBox="0 0 60 16"
      fill="none"
      stroke="currentColor"
    >
      <path d="M1 3h56q3 0 2 4H2Z" fill="currentColor" />
      {Array.from({ length: 21 }, (_, i) => (
        <path key={i} d={'M' + (3 + i * 2.5) + ' 6v8'} />
      ))}
    </svg>
  )
}
export function Strand() {
  return (
    <svg
      aria-hidden="true"
      className="strand"
      viewBox="0 0 150 44"
      fill="none"
      stroke="currentColor"
    >
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          d={'M0 ' + (39 - i * 4) + 'C51 37 69 ' + (8 + i * 2) + ' 149 ' + (3 + i * 5)}
          style={{ '--i': i } as CSSProperties}
        />
      ))}
    </svg>
  )
}
