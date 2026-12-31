import type { DesignNode } from '../design/design-node'

const requested = new Map<string, Promise<boolean>>()

/** Loads the fonts a design uses from Google Fonts. Returns the ones it could not find. */
export async function loadFonts(nodes: DesignNode[]): Promise<string[]> {
  const fonts = new Map<string, { family: string; weight: number; italic: boolean }>()
  for (const node of nodes) {
    if (node.type !== 'text') continue
    for (const { style } of node.runs) {
      const { fontFamily: family, fontWeight: weight, italic } = style
      fonts.set(`${family} ${weight}${italic ? ' italic' : ''}`, { family, weight, italic })
    }
  }

  const results = await Promise.all(
    [...fonts].map(async ([name, font]) => {
      let request = requested.get(name)
      if (!request) {
        request = loadFont(font.family, font.weight, font.italic)
        requested.set(name, request)
      }
      return (await request) ? [] : [name]
    }),
  )
  return results.flat()
}

async function loadFont(family: string, weight: number, italic: boolean): Promise<boolean> {
  // Asked for one at a time, because Google rejects the whole request if any font is unknown.
  const query = `family=${encodeURIComponent(family)}:ital,wght@${italic ? 1 : 0},${weight}`
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = `https://fonts.googleapis.com/css2?${query}&display=block`
  const isKnown = await new Promise<boolean>((resolve) => {
    link.onload = () => resolve(true)
    link.onerror = () => resolve(false)
    document.head.append(link)
  })
  if (!isKnown) {
    link.remove()
    return false
  }
  try {
    const faces = await document.fonts.load(`${italic ? 'italic ' : ''}${weight} 16px "${family}"`)
    return faces.length > 0
  } catch {
    return false
  }
}
