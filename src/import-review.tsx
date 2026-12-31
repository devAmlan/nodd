import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { summarizeImport, type Difference, type ReviewedFrame } from './import-summary'
import type { PickedFrame } from './join-pages'
import { Button } from './ui/button'
import { Icon } from './ui/icon'

/** Converted frames, grouped by page, that are waiting to be opened. */
export type Review = { name: string; pages: ReviewedFrame[][] }

type ImportReviewProps = {
  review: Review
  isOpening: boolean
  error: string | null
  onBack: () => void
  onOpen: (pages: PickedFrame[][]) => void
}

export function ImportReview({ review, isOpening, error, onBack, onOpen }: ImportReviewProps) {
  const summary = useMemo(() => summarizeImport(review.pages), [review.pages])
  const { pages, notImported, counts, leftOut, simplified, missingFonts } = summary
  const frameCount = pages.flat().length
  const isExact = [notImported, leftOut, simplified, missingFonts].every(({ length }) => length === 0)
  const title = useRef<HTMLHeadingElement>(null)
  // The button that opened this is gone, so keyboard users would otherwise start from the top.
  useEffect(() => title.current?.focus(), [])

  return (
    <section aria-labelledby="review-title" className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-10 sm:px-8">
        <div className="mx-auto max-w-2xl">
          <h1
            ref={title}
            id="review-title"
            tabIndex={-1}
            className="text-2xl font-medium tracking-[-0.02em] text-balance outline-none"
          >
            {frameCount === 0
              ? 'Nothing could be imported'
              : frameCount === 1
                ? '1 frame is ready to edit'
                : `${frameCount} frames are ready to edit`}
          </h1>
          {frameCount > 0 && (
            <p className="mt-2 text-muted">
              {isExact
                ? 'Everything was converted, with no known differences from Figma.'
                : 'Most of it matches Figma. Here is what does not.'}
            </p>
          )}

          {counts.length > 0 && (
            <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 border-y border-line py-4">
              {counts.map(({ label, count }) => (
                <div key={label} className="flex flex-col-reverse">
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="text-lg font-medium tabular-nums">{count}</dd>
                </div>
              ))}
            </dl>
          )}

          {notImported.length > 0 && (
            <Group title="Frames not imported" note="These will not be in your design.">
              {notImported.map(({ id, name, reason }) => (
                <li key={id} className="border-t border-line py-3">
                  <p className="font-medium wrap-anywhere">{name}</p>
                  <p className="text-sm text-muted">{reason}</p>
                </li>
              ))}
            </Group>
          )}
          {leftOut.length > 0 && (
            <Group title="Left out" note="These layers or details are missing from your design.">
              {leftOut.map((difference) => (
                <DifferenceRow
                  key={difference.message}
                  difference={difference}
                  showsFrames={frameCount > 1}
                />
              ))}
            </Group>
          )}
          {simplified.length > 0 && (
            <Group title="Simplified" note="These are there, but may look a little different.">
              {simplified.map((difference) => (
                <DifferenceRow
                  key={difference.message}
                  difference={difference}
                  showsFrames={frameCount > 1}
                />
              ))}
            </Group>
          )}
          {missingFonts.length > 0 && (
            <Group
              title="Fonts replaced"
              note="These are not on Google Fonts. Unless you have them installed, a standard font shows instead."
            >
              {missingFonts.map((font) => (
                <li key={font} className="border-t border-line py-3">
                  {font}
                </li>
              ))}
            </Group>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
        {error && (
          <p role="alert" className="basis-full text-sm text-alert-ink">
            {error}
          </p>
        )}
        <button
          type="button"
          disabled={isOpening}
          onClick={onBack}
          className="h-9 cursor-pointer rounded-full px-3 text-sm font-medium text-muted hover:bg-chrome hover:text-ink disabled:cursor-default disabled:opacity-50"
        >
          Back to frames
        </button>
        <Button onClick={() => onOpen(pages)} disabled={isOpening || frameCount === 0}>
          {isOpening ? 'Opening…' : 'Open in editor'}
        </Button>
      </div>
    </section>
  )
}

function Group({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-medium">{title}</h2>
      <p className="mt-0.5 mb-3 text-sm text-muted">{note}</p>
      <ul className="border-b border-line">{children}</ul>
    </section>
  )
}

type DifferenceRowProps = { difference: Difference; showsFrames: boolean }

function DifferenceRow({ difference, showsFrames }: DifferenceRowProps) {
  const { message, layerCount, frames } = difference
  return (
    <li className="border-t border-line">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg py-3 -outline-offset-2 [&::-webkit-details-marker]:hidden">
          <Icon name="chevron" className="size-3 text-muted group-open:rotate-90" />
          <span className="min-w-0 flex-1">{message}</span>
          <span className="shrink-0 text-sm text-muted tabular-nums">
            {layerCount === 1 ? '1 layer' : `${layerCount} layers`}
          </span>
        </summary>
        <div className="space-y-2 pb-4 pl-6 text-sm wrap-anywhere text-muted">
          {frames.map(({ id, name, layers }) => (
            <p key={id}>
              {showsFrames && <span className="font-medium text-ink">{name}: </span>}
              {layers.join(', ')}
            </p>
          ))}
        </div>
      </details>
    </li>
  )
}
