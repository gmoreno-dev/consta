/** A small plate, for buttons and lists. The two notches make it look like it is rolling when it turns. */
export function Plate({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`plate-icon ${className}`}>
      <circle cx="12" cy="12" r="12" />
      <path d="M12 3.2v3.4M12 17.4v3.4" />
      <circle cx="12" cy="12" r="3.4" className="hole" />
    </svg>
  )
}
