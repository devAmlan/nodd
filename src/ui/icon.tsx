const PATHS = {
  upload: 'M8 10.5v-8M4.75 5.5 8 2.25 11.25 5.5M2.5 10.5v1.75c0 .7.55 1.25 1.25 1.25h8.5c.7 0 1.25-.55 1.25-1.25V10.5',
  frame: 'M2.5 4c0-.8.7-1.5 1.5-1.5h8c.8 0 1.5.7 1.5 1.5v8c0 .8-.7 1.5-1.5 1.5H4c-.8 0-1.5-.7-1.5-1.5zM2.5 6h11M6.25 6v7.5',
  component: 'M8 1.75 14.25 8 8 14.25 1.75 8zM4.9 4.9l6.2 6.2M11.1 4.9l-6.2 6.2',
  instance: 'M8 1.75 14.25 8 8 14.25 1.75 8z',
  lock: 'M4.5 7V5a3.5 3.5 0 0 1 7 0v2M4 7h8c.55 0 1 .45 1 1v4.5c0 .55-.45 1-1 1H4c-.55 0-1-.45-1-1V8c0-.55.45-1 1-1z',
  help: 'M6 6.1a2 2 0 1 1 2.9 1.8c-.6.3-.9.7-.9 1.35M8 11.5v.01M14.25 8a6.25 6.25 0 1 1-12.5 0 6.25 6.25 0 0 1 12.5 0z',
  close: 'm4 4 8 8M12 4l-8 8',
  select: 'M3.5 2.5 13 7.25 8.75 8.75 7.25 13z',
  hand: 'M5.25 8V4a1 1 0 0 1 2 0v3-4.25a1 1 0 0 1 2 0V7 3.75a1 1 0 0 1 2 0V8 5.75a1 1 0 0 1 2 0v3.5a4.75 4.75 0 0 1-4.75 4.75c-1.8 0-2.9-.8-3.8-2.2L2.6 9.2c-.5-.9.7-1.8 1.45-1.1z',
  rect: 'M2.5 3.5h11v9h-11z',
  ellipse: 'M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0z',
  text: 'M3 4.75V3h10v1.75M8 3v10M6.25 13h3.5',
  vector: 'M3 12.5C3 6.5 13 9.5 13 3.5M1.75 11.25h2.5v2.5h-2.5zM11.75 2.25h2.5v2.5h-2.5z',
  row: 'M2.5 4.5h3v7h-3zM6.5 4.5h3v7h-3zM10.5 4.5h3v7h-3z',
  column: 'M4.5 2.5h7v3h-7zM4.5 6.5h7v3h-7zM4.5 10.5h7v3h-7z',
  undo: 'M5.5 3 2.5 6l3 3M2.75 6H9.5a4 4 0 0 1 0 8H7',
  redo: 'm10.5 3 3 3-3 3M13.25 6H6.5a4 4 0 0 0 0 8H9',
  chevron: 'm6 4 4 4-4 4',
  chat: 'M13.5 7.5c0 2.75-2.45 4.75-5.5 4.75-.7 0-1.4-.1-2-.3L2.75 13l.9-2.55A4.4 4.4 0 0 1 2.5 7.5c0-2.75 2.45-4.75 5.5-4.75s5.5 2 5.5 4.75z',
  sliders: 'M2.5 5h6.25M12.25 5h1.25M2.5 11h1.25M7.25 11h6.25M8.75 5a1.75 1.75 0 1 0 3.5 0 1.75 1.75 0 0 0-3.5 0zM3.75 11a1.75 1.75 0 1 0 3.5 0 1.75 1.75 0 0 0-3.5 0z',
  collapse: 'm5 2.75 3 3 3-3M5 13.25l3-3 3 3',
  down: 'm4 6 4 4 4-4',
  send: 'M8 13V3M3.75 7.25 8 3l4.25 4.25',
  stop: 'M4.5 4.5h7v7h-7z',
  trash: 'M2.75 4.25h10.5M6.25 4V2.75h3.5V4M4 4.25l.6 8.3c.05.55.5.95 1.05.95h4.7c.55 0 1-.4 1.05-.95l.6-8.3M6.75 7v3.75M9.25 7v3.75',
  check: 'm3 8.5 3.25 3.25L13 5',
  plus: 'M8 3v10M3 8h10',
  minus: 'M3 8h10',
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
