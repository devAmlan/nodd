type NoddCharacterProps = { isBusy: boolean; className?: string }

/** The logo's "n" on its feet. It nods once to say hello, and keeps nodding while it works. */
export function NoddCharacter({ isBusy, className = 'size-24' }: NoddCharacterProps) {
  return (
    <svg viewBox="0 0 112 112" className={className} aria-hidden="true">
      <ellipse cx="56" cy="103" rx="42" ry="4" className="fill-ink/10" />
      <g key={String(isBusy)} className={isBusy ? 'nodding nodding-on' : 'nodding'}>
        <path
          d="M25 91V50a31 31 0 0 1 62 0v6"
          fill="none"
          className="stroke-ink"
          strokeWidth="30"
        />
        <path d="M10 86h30v3a15 15 0 0 1-30 0z" className="fill-ink" />
        <path d="M72 61h30v28a15 15 0 0 1-30 0z" className="fill-nod" />
        <ellipse cx="57" cy="20" rx="4" ry="6" className="fill-sheet" />
        <ellipse cx="75" cy="25" rx="4" ry="6" className="fill-sheet" />
      </g>
    </svg>
  )
}
