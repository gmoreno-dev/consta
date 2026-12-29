const PLATES = [
  { x: 93, y: 0, width: 30, height: 184 },
  { x: 64, y: 8, width: 26, height: 168 },
  { x: 41, y: 36, width: 20, height: 112 },
  { x: 24, y: 56, width: 14, height: 72 },
]

/** The end of a barbell, with 1 to 4 plates on it. The CSS class gives the colors. */
export function BarEnd({ plates, className }: { plates: number; className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 170 184" className={`bar-end ${className}`}>
      <rect x="0" y="83" width="140" height="18" rx="3" className="steel" />
      <rect x="126" y="87" width="44" height="10" className="steel" />
      <rect x="127" y="70" width="12" height="44" rx="3" className="steel" />
      {PLATES.slice(0, plates).map((plate, i) => (
        <rect key={plate.x} {...plate} rx="6" className={`plate-${i + 1}`} />
      ))}
    </svg>
  )
}
