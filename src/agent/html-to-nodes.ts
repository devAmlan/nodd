import type {
  Border,
  DesignNode,
  FrameNode,
  Layout,
  Paint,
  Sizing,
  TextNode,
  TextRun,
  TextStyle,
} from '../design/design-node'
import { orderKeys } from '../design/order-key'
import { readGradient, readShadows, toHex } from './css-values'

/** Where the new layers go, and what they take from around them. */
export type HtmlTarget = {
  rootId: string
  parentId: string | null
  order: string
  /** Null when the parent has no layout, so that the root sits at x and y. */
  layout: Layout | null
  parentHugsWidth: boolean
  /** Used for anything the HTML does not say. */
  fallback: {
    name: string | null
    x: number
    y: number
    width: { sizing: Sizing; value: number } | null
    height: { sizing: Sizing; value: number } | null
  }
  text: TextStyle
  newId: () => string
}

/** An existing layer that the HTML puts somewhere, written as <img src="layer:ID">. */
export type KeptLayer = { id: string; parentId: string; order: string; position: DesignNode['position'] }

export type ConvertedHtml = {
  /** Parents before children. */
  nodes: DesignNode[]
  kept: KeptLayer[]
  /** What the HTML asked for that could not be used. */
  ignored: string[]
}

type Surroundings = {
  parentId: string | null
  order: string
  layout: Layout | null
  /** Children fill the space across the layout unless they say otherwise, as in CSS. */
  stretches: boolean
  hugsWidth: boolean
  text: TextStyle
  align: TextNode['align']
}

const BLOCKS = new Set([
  'div', 'section', 'header', 'footer', 'nav', 'main', 'article', 'aside', 'form', 'ul', 'ol', 'li',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'hr', 'figure', 'blockquote',
])
const INLINE = new Set(['span', 'strong', 'b', 'em', 'i', 'u', 's', 'small', 'a', 'label', 'button'])
/** Tags that only change the look of some words. */
const WORDS = new Set(['span', 'strong', 'b', 'em', 'i', 'u', 's', 'small', 'a', 'label'])

const TAG_TEXT: Record<string, Partial<TextStyle>> = {
  h1: { fontSize: 32, fontWeight: 700 },
  h2: { fontSize: 24, fontWeight: 700 },
  h3: { fontSize: 20, fontWeight: 600 },
  h4: { fontWeight: 600 },
  h5: { fontWeight: 600 },
  h6: { fontWeight: 600 },
  strong: { fontWeight: 700 },
  b: { fontWeight: 700 },
  em: { italic: true },
  i: { italic: true },
  u: { decoration: 'underline' },
  s: { decoration: 'line-through' },
}

const SUPPORTED = new Set([
  'display', 'flex', 'flex-grow', 'flex-direction', 'flex-wrap', 'gap', 'row-gap', 'column-gap',
  'justify-content', 'align-items', 'padding', 'padding-top', 'padding-right', 'padding-bottom',
  'padding-left', 'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
  'position', 'left', 'top', 'background', 'background-color', 'background-image', 'border',
  'border-width', 'border-color', 'border-style', 'border-radius', 'box-shadow', 'opacity',
  'overflow', 'color', 'font', 'font-family', 'font-size', 'font-weight', 'font-style',
  'line-height', 'letter-spacing', 'text-align', 'text-decoration', 'text-transform', 'white-space',
  // These change nothing in a design, so there is no need to mention them.
  'box-sizing', 'cursor', 'flex-shrink', 'flex-basis', 'transition', 'user-select',
])

const JUSTIFY: Record<string, Layout['justify']> = {
  'flex-start': 'start',
  start: 'start',
  center: 'center',
  'flex-end': 'end',
  end: 'end',
  'space-between': 'space-between',
  'space-around': 'space-around',
  'space-evenly': 'space-evenly',
}
const ALIGN: Record<string, Layout['align']> = {
  'flex-start': 'start',
  start: 'start',
  center: 'center',
  'flex-end': 'end',
  end: 'end',
  baseline: 'baseline',
}

/** Turns HTML with inline CSS into layers. Nothing in the HTML is ever run or loaded. */
export function htmlToNodes(html: string, target: HtmlTarget): ConvertedHtml {
  const page = new DOMParser().parseFromString(html, 'text/html')
  const [root, ...others] = page.body.children
  if (!(root instanceof HTMLElement) || others.length > 0) {
    throw new Error('The HTML needs exactly one root element. Wrap everything in one div.')
  }
  const nodes: DesignNode[] = []
  const kept: KeptLayer[] = []
  const ignored = new Set<string>()

  const top: Surroundings = {
    parentId: target.parentId,
    order: target.order,
    layout: target.layout,
    stretches: target.layout?.direction === 'column',
    hugsWidth: target.parentHugsWidth,
    text: target.text,
    align: 'left',
  }
  build(root, top)
  if (nodes[0]?.id !== target.rootId) throw new Error('The root element must be a box or some text.')
  return { nodes, kept, ignored: [...ignored] }

  function build(element: HTMLElement, around: Surroundings) {
    const tag = element.localName
    if (tag === 'img') {
      keepLayer(element, around)
      return
    }
    if (!BLOCKS.has(tag) && !INLINE.has(tag)) {
      ignored.add(`<${tag}>`)
      return
    }
    noteUnsupported(element)
    const text = textStyleOf(element, around.text)
    const align = textAlignOf(element) ?? around.align
    if (isWordsOnly(element) && !isBox(element)) {
      const runs = runsOf(element, text)
      if (runs.length > 0) addText(element, runs, align, around)
      return
    }
    addFrame(element, text, align, around)
  }

  function keepLayer(element: HTMLElement, { parentId, order, layout }: Surroundings) {
    const source = element.getAttribute('src') ?? ''
    if (!source.startsWith('layer:') || parentId === null || nodes.length === 0) {
      ignored.add('an image that is not an existing layer')
      return
    }
    kept.push({
      id: source.slice('layer:'.length),
      parentId,
      order,
      position: layout ? 'flow' : 'absolute',
    })
  }

  function baseOf(element: HTMLElement, around: Surroundings, name: string) {
    const isRoot = nodes.length === 0
    const { style } = element
    const isAbsolute = !around.layout || (!isRoot && style.position === 'absolute')
    const width = sizeOf(element, 'width', around, isAbsolute)
    const height = sizeOf(element, 'height', around, isAbsolute)
    const fallback = isRoot ? target.fallback : null
    const shadows = readShadows(style.boxShadow)
    if (!shadows) ignored.add('box-shadow')
    const own = {
      width: width ?? fallback?.width ?? defaultSize(element, 'width', around, isAbsolute),
      height: height ?? fallback?.height ?? defaultSize(element, 'height', around, isAbsolute),
    }
    return {
      id: isRoot ? target.rootId : target.newId(),
      name: element.dataset.name?.trim().slice(0, 100) || (fallback?.name ?? name),
      parentId: around.parentId,
      order: around.order,
      position: isAbsolute ? ('absolute' as const) : ('flow' as const),
      x: lengthOf(style.left) ?? fallback?.x ?? 0,
      y: lengthOf(style.top) ?? fallback?.y ?? 0,
      width: own.width.value,
      height: own.height.value,
      sizing: { width: own.width.sizing, height: own.height.sizing },
      ...limitsOf(style),
      opacity: Math.min(1, Math.max(0, Number.parseFloat(style.opacity || '1') || 0)),
      shadows: shadows ?? [],
    }
  }

  function addText(
    element: HTMLElement,
    runs: TextRun[],
    align: TextNode['align'],
    around: Surroundings,
  ) {
    const words = runs.map(({ text }) => text).join('')
    const base = baseOf(element, around, words.split('\n')[0]?.slice(0, 40) ?? 'Text')
    nodes.push({
      ...base,
      type: 'text',
      runs,
      paragraphSpacing: 0,
      align,
      verticalAlign: 'top',
      wrap: base.sizing.width !== 'hug' && element.style.whiteSpace !== 'nowrap',
    })
  }

  function addFrame(
    element: HTMLElement,
    text: TextStyle,
    align: TextNode['align'],
    around: Surroundings,
  ) {
    const { style, localName: tag } = element
    const layout = layoutOf(element)
    const base = baseOf(element, around, tag === 'div' ? 'Box' : tag[0]?.toUpperCase() + tag.slice(1))
    const frame: FrameNode = {
      ...base,
      type: 'frame',
      clip: style.overflow === 'hidden' || style.overflow === 'clip',
      fills: fillsOf(style, base),
      ...borderOf(style),
      radius: radiusOf(style, base),
      layout,
    }
    nodes.push(frame)

    const inside = {
      parentId: frame.id,
      layout,
      stretches: tag !== 'button' && ['', 'normal', 'stretch'].includes(style.alignItems),
      hugsWidth: frame.sizing.width === 'hug',
      text,
      align,
    }
    if (isWordsOnly(element)) {
      const runs = runsOf(element, text)
      // A plain element stands in for the words, so that the box's own style is not used twice.
      if (runs.length > 0) {
        const words = element.ownerDocument.createElement(tag === 'button' ? 'span' : 'p')
        words.style.whiteSpace = style.whiteSpace
        addText(words, runs, align, { ...inside, order: orderKeys(1)[0] ?? '' })
      }
      return
    }
    const children = [...element.childNodes].flatMap((child): HTMLElement[] => {
      if (child instanceof HTMLElement) return [child]
      if (child instanceof Element) ignored.add(`<${child.localName}>`)
      if (child.nodeType !== Node.TEXT_NODE || !child.textContent?.trim()) return []
      const words = element.ownerDocument.createElement('span')
      words.textContent = child.textContent
      return [words]
    })
    const keys = orderKeys(children.length)
    children.forEach((child, index) => build(child, { ...inside, order: keys[index] ?? '' }))
  }

  /** What the CSS says about one side, or null if it says nothing. */
  function sizeOf(
    element: HTMLElement,
    side: 'width' | 'height',
    around: Surroundings,
    isAbsolute: boolean,
  ): { sizing: Sizing; value: number } | null {
    const written = element.style[side]
    const pixels = lengthOf(written)
    if (pixels !== null) return { sizing: 'fixed', value: Math.max(0, pixels) }
    const hugs = { sizing: 'hug', value: 0 } as const
    if (['fit-content', 'max-content', 'min-content'].includes(written)) return hugs
    const { layout, hugsWidth } = around
    const canFill = layout !== null && !isAbsolute && !(side === 'width' && hugsWidth)
    const isAlong = (layout?.direction === 'row') === (side === 'width')
    const grows = Number.parseFloat(element.style.flexGrow || '0') > 0
    if (written === '100%' || (canFill && isAlong && grows)) {
      return canFill ? { sizing: 'fill', value: 0 } : null
    }
    if (written !== '' && written !== 'auto') ignored.add(`${side}: ${written}`)
    return null
  }

  function defaultSize(
    element: HTMLElement,
    side: 'width' | 'height',
    { layout, stretches, hugsWidth }: Surroundings,
    isAbsolute: boolean,
  ): { sizing: Sizing; value: number } {
    const isBlock = BLOCKS.has(element.localName)
    const isAcross = layout !== null && (layout.direction === 'row') === (side === 'height')
    const canFill = !isAbsolute && isAcross && stretches && isBlock
    // Boxes in a row are as tall as each other. For words it makes no difference.
    const fills = side === 'width' ? canFill && !hugsWidth : canFill && !isWordsOnly(element)
    return { sizing: fills ? 'fill' : 'hug', value: 0 }
  }

  function noteUnsupported(element: HTMLElement) {
    for (const declaration of (element.getAttribute('style') ?? '').split(';')) {
      const [name = '', ...value] = declaration.split(':')
      const property = name.trim().toLowerCase()
      const isZero = /^0(px)?$/.test(value.join(':').trim())
      if (!/^[a-z-]+$/.test(property) || SUPPORTED.has(property) || isZero) continue
      if (/^border-(top|right|bottom|left)-(left|right)-radius$/.test(property)) continue
      ignored.add(property)
    }
    if (element.style.display.includes('grid')) ignored.add('display: grid')
    if (['fixed', 'sticky'].includes(element.style.position)) ignored.add('position: fixed')
    for (const { name } of element.attributes) {
      if (name === 'class' || name === 'id' || name.startsWith('on')) ignored.add(name)
    }
  }

  function fillsOf(style: CSSStyleDeclaration, size: Pick<FrameNode, 'sizing' | 'width' | 'height'>): Paint[] {
    const fills: Paint[] = []
    const color = style.backgroundColor && toHex(style.backgroundColor)
    if (color && !/^#.{6}00$/.test(color)) {
      fills.push({ type: 'solid', color })
    }
    const image = style.backgroundImage
    if (image && !['none', 'initial'].includes(image)) {
      const isFixed = size.sizing.width === 'fixed' && size.sizing.height === 'fixed'
      const gradient = readGradient(image, isFixed && size.width && size.height ? size : null)
      if (gradient) fills.push(gradient)
      else ignored.add('background-image')
    }
    return fills
  }

  function borderOf(style: CSSStyleDeclaration): { border?: Border } {
    const sides = ['top', 'right', 'bottom', 'left'].map((side) =>
      ['width', 'style', 'color'].map((part) => style.getPropertyValue(`border-${side}-${part}`)),
    )
    if (new Set(sides.map((side) => side.join())).size > 1) {
      ignored.add('a border on only some sides')
      return {}
    }
    const [width = '', line = '', color = ''] = sides[0] ?? []
    const thickness = lengthOf(width)
    if (!thickness || line === '' || line === 'none') return {}
    return { border: { width: thickness, color: toHex(color) ?? '#000000', align: 'inside' } }
  }
}

function radiusOf(
  style: CSSStyleDeclaration,
  { width, height, sizing }: Pick<FrameNode, 'sizing' | 'width' | 'height'>,
): FrameNode['radius'] {
  const isFixed = sizing.width === 'fixed' && sizing.height === 'fixed'
  const read = (corner: string) => {
    const value = style.getPropertyValue(`border-${corner}-radius`)
    const percent = /^([\d.]+)%/.exec(value)?.[1]
    if (percent === undefined) return Math.max(0, lengthOf(value.split(' ')[0] ?? '') ?? 0)
    return isFixed ? (Math.min(width, height) * Number(percent)) / 100 : Number(percent) > 0 ? 999 : 0
  }
  return [read('top-left'), read('top-right'), read('bottom-right'), read('bottom-left')]
}

function limitsOf(style: CSSStyleDeclaration): Pick<DesignNode, 'limits'> {
  const limits = Object.fromEntries(
    (['minWidth', 'minHeight', 'maxWidth', 'maxHeight'] as const).flatMap((name) => {
      const value = lengthOf(style[name])
      return value === null || value < 0 ? [] : [[name, value]]
    }),
  )
  return Object.keys(limits).length > 0 ? { limits } : {}
}

function layoutOf(element: HTMLElement): Layout {
  const { style, localName } = element
  const isFlex = style.display.includes('flex')
  const isButton = localName === 'button'
  const isRow = isFlex ? !style.flexDirection.startsWith('column') : isButton
  const padding = (side: string) => Math.max(0, lengthOf(style.getPropertyValue(`padding-${side}`)) ?? 0)
  const rowGap = lengthOf(style.rowGap) ?? 0
  const columnGap = lengthOf(style.columnGap) ?? 0
  return {
    direction: isRow ? 'row' : 'column',
    gap: isRow ? columnGap : rowGap,
    padding: [padding('top'), padding('right'), padding('bottom'), padding('left')],
    justify: JUSTIFY[style.justifyContent] ?? (isButton ? 'center' : 'start'),
    align: ALIGN[style.alignItems] ?? (isButton ? 'center' : 'start'),
    ...(style.flexWrap === 'wrap' && { wrap: { gap: isRow ? rowGap : columnGap, spread: false } }),
    firstOnTop: false,
  }
}

/** A length in pixels, or null if it is anything else. */
function lengthOf(value: string, em = 16): number | null {
  const match = /^(-?[\d.]+)(px|rem|em)?$/.exec(value.trim())
  if (!match) return null
  const amount = Number(match[1])
  if (!Number.isFinite(amount) || (match[2] === undefined && amount !== 0)) return null
  return match[2] === 'rem' ? amount * 16 : match[2] === 'em' ? amount * em : amount
}

/** Whether an element has a look or a size of its own, beyond that of its words. */
function isBox({ style, localName }: HTMLElement): boolean {
  if (localName === 'button' || localName === 'hr') return true
  if (style.display.includes('flex') || lengthOf(style.height) !== null) return true
  const names = ['background-color', 'background-image', 'border-top-width', 'box-shadow']
  const paddings = ['top', 'right', 'bottom', 'left'].map((side) => `padding-${side}`)
  return (
    names.some((name) => !['', 'initial', 'none', 'transparent'].includes(style.getPropertyValue(name))) ||
    paddings.some((name) => (lengthOf(style.getPropertyValue(name)) ?? 0) > 0)
  )
}

/** Whether everything inside can be the words of one text layer. */
function isWordsOnly(element: HTMLElement): boolean {
  if (!element.textContent?.trim()) return false
  const inside = [...element.querySelectorAll('*')]
  if (inside.length === 0) return true
  // Each child of a flex box is a separate item.
  if (element.style.display.includes('flex')) return false
  return inside.every(
    (child) =>
      child.localName === 'br' ||
      (child instanceof HTMLElement && WORDS.has(child.localName) && !isBox(child)),
  )
}

function runsOf(element: HTMLElement, style: TextStyle): TextRun[] {
  const runs: TextRun[] = []
  const add = (text: string, style: TextStyle) => {
    const last = runs.at(-1)
    // A space after another space, or at the start of a line, does not show in HTML.
    const words = !last || /[ \n]$/.test(last.text) ? text.replace(/^ +/, '') : text
    if (words !== '') runs.push({ text: words, style })
  }
  const walk = (parent: HTMLElement, style: TextStyle) => {
    for (const child of parent.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) add((child.textContent ?? '').replace(/\s+/g, ' '), style)
      else if (!(child instanceof HTMLElement)) continue
      else if (child.localName === 'br') runs.push({ text: '\n', style })
      else walk(child, textStyleOf(child, style))
    }
  }
  walk(element, style)
  const last = runs.at(-1)
  if (last) last.text = last.text.replace(/ +$/, '')
  return runs.filter(({ text }) => text !== '')
}

function textAlignOf({ style, localName }: HTMLElement): TextNode['align'] | null {
  switch (style.textAlign) {
    case 'center':
    case 'right':
    case 'justify':
    case 'left':
      return style.textAlign
    default:
      return localName === 'button' ? 'center' : null
  }
}

function textStyleOf(element: HTMLElement, around: TextStyle): TextStyle {
  const { style } = element
  const tag = TAG_TEXT[element.localName] ?? {}
  const family = style.fontFamily.split(',')[0]?.trim().replace(/^["']|["']$/g, '') ?? ''
  const isRealFamily = !/^(|inherit|initial|sans-serif|serif|monospace|system-ui|ui-sans-serif|-apple-system)$/i.test(family)
  const fontSize = lengthOf(style.fontSize, around.fontSize) ?? tag.fontSize ?? around.fontSize
  const isPlainNumber = /^[\d.]+$/.test(style.lineHeight)
  const lineHeight = isPlainNumber
    ? Number(style.lineHeight) * fontSize
    : (lengthOf(style.lineHeight, fontSize) ?? (around.lineHeight / (around.fontSize || 1)) * fontSize)
  const weight = { normal: 400, bold: 700 }[style.fontWeight] ?? Number.parseFloat(style.fontWeight)
  const line = style.textDecorationLine || style.textDecoration
  return {
    fontFamily: isRealFamily ? family : around.fontFamily,
    fontWeight: Number.isFinite(weight) ? weight : (tag.fontWeight ?? around.fontWeight),
    italic: style.fontStyle ? style.fontStyle !== 'normal' : (tag.italic ?? around.italic),
    fontSize,
    lineHeight: Math.round(lineHeight * 100) / 100,
    letterSpacing: lengthOf(style.letterSpacing, fontSize) ?? around.letterSpacing,
    decoration: line.includes('underline')
      ? 'underline'
      : line.includes('line-through')
        ? 'line-through'
        : line.includes('none')
          ? 'none'
          : (tag.decoration ?? around.decoration),
    textCase:
      style.textTransform === 'uppercase' ||
      style.textTransform === 'lowercase' ||
      style.textTransform === 'capitalize' ||
      style.textTransform === 'none'
        ? style.textTransform
        : around.textCase,
    color: (style.color && toHex(style.color)) || around.color,
  }
}
