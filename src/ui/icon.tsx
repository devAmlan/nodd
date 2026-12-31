const PATHS = {
  upload: 'M8 10.5v-8M4.75 5.5 8 2.25 11.25 5.5M2.5 10.5v1.75c0 .7.55 1.25 1.25 1.25h8.5c.7 0 1.25-.55 1.25-1.25V10.5',
  frame: 'M2.5 4c0-.8.7-1.5 1.5-1.5h8c.8 0 1.5.7 1.5 1.5v8c0 .8-.7 1.5-1.5 1.5H4c-.8 0-1.5-.7-1.5-1.5zM2.5 6h11M6.25 6v7.5',
  component: 'M8 1.75 14.25 8 8 14.25 1.75 8zM4.9 4.9l6.2 6.2M11.1 4.9l-6.2 6.2',
  instance: 'M8 1.75 14.25 8 8 14.25 1.75 8z',
  lock: 'M4.5 7V5a3.5 3.5 0 0 1 7 0v2M4 7h8c.55 0 1 .45 1 1v4.5c0 .55-.45 1-1 1H4c-.55 0-1-.45-1-1V8c0-.55.45-1 1-1z',
  help: 'M6 6.1a2 2 0 1 1 2.9 1.8c-.6.3-.9.7-.9 1.35M8 11.5v.01M14.25 8a6.25 6.25 0 1 1-12.5 0 6.25 6.25 0 0 1 12.5 0z',
  close: 'm4 4 8 8M12 4l-8 8',
  report: 'M5.5 5.5h5M5.5 8h5M5.5 10.5h2.5M4 2h8c.55 0 1 .45 1 1v10c0 .55-.45 1-1 1H4c-.55 0-1-.45-1-1V3c0-.55.45-1 1-1z',
} as const

export type IconName = keyof typeof PATHS

/** Always decorative. Put the meaning in nearby text or an aria-label. */
export function Icon({ name, className = 'size-4' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
