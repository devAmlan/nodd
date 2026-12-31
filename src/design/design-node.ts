/**
 * The design as a flat list of nodes linked by parentId. This is the source of truth, and
 * HTML is only one way to draw it. Lengths are in pixels. Colours are #rrggbb or #rrggbbaa.
 */
export type DesignNode = FrameNode | ShapeNode | TextNode | VectorNode

type NodeBase = {
  id: string
  name: string
  /** null for the root of an imported frame. */
  parentId: string | null
  /** Sort key among siblings, compared by character code. Later nodes are drawn on top. */
  order: string
  /** A flow node is placed by its parent's layout. An absolute one sits at x and y. */
  position: 'flow' | 'absolute'
  /** Position inside the parent. For a flow node, this is only where it last ended up. */
  x: number
  y: number
  /** The size when fixed. Otherwise, only the size it last ended up with. */
  width: number
  height: number
  sizing: { width: Sizing; height: Sizing }
  /** Space kept clear on every side in a layout, for a border drawn outside the node. */
  margin?: number
  limits?: { minWidth?: number; minHeight?: number; maxWidth?: number; maxHeight?: number }
  /** Rotation, flip and skew around the top left corner. Left out when there is none. */
  transform?: LinearTransform
  opacity: number
  blendMode?: BlendMode
  shadows: Shadow[]
  layerBlur?: number
  backgroundBlur?: number
}

/** Hug shrinks to fit the contents. Fill takes the space the parent has left. */
export type Sizing = 'fixed' | 'hug' | 'fill'

/** Auto layout: places flow children in a row or column. */
export type Layout = {
  direction: 'row' | 'column'
  /** Space between children. Negative makes them overlap. */
  gap: number
  /** Top, right, bottom, left. */
  padding: [number, number, number, number]
  /** Along the direction. */
  justify: 'start' | 'center' | 'end' | 'space-between' | 'space-around' | 'space-evenly'
  /** Across the direction. */
  align: 'start' | 'center' | 'end' | 'baseline'
  wrap?: { gap: number; spread: boolean }
  /** Draws earlier children on top of later ones. */
  firstOnTop: boolean
}

type BoxStyle = {
  fills: Paint[]
  border?: Border
  /** Top left, top right, bottom right, bottom left. */
  radius: [number, number, number, number]
}

export type FrameNode = NodeBase &
  BoxStyle & {
    type: 'frame'
    clip: boolean
    layout?: Layout
    /** Children only show where these outlines are painted. */
    mask?: Outline[]
  }

export type ShapeNode = NodeBase & BoxStyle & { type: 'rect' | 'ellipse' }

export type TextNode = NodeBase & {
  type: 'text'
  runs: TextRun[]
  /** Extra space between paragraphs, which are separated by line breaks. */
  paragraphSpacing: number
  align: 'left' | 'center' | 'right' | 'justify'
  verticalAlign: 'top' | 'center' | 'bottom'
  /** False when the box grows with its text, so lines only break where the text does. */
  wrap: boolean
}

export type VectorNode = NodeBase & {
  type: 'vector'
  paths: VectorPath[]
  /** The size the paths were drawn at, once the node has been resized. They stretch to fit. */
  drawnAt?: { width: number; height: number }
}

export type VectorPath = Outline & {
  fills: Paint[]
  /** Only the part inside this outline shows. */
  clip?: Outline
}

export type Outline = {
  /** SVG path data, relative to the node's top left corner. */
  d: string
  fillRule: 'nonzero' | 'evenodd'
}

export type TextRun = { text: string; style: TextStyle }

export type TextStyle = {
  fontFamily: string
  fontWeight: number
  italic: boolean
  fontSize: number
  lineHeight: number
  letterSpacing: number
  decoration: 'none' | 'underline' | 'line-through'
  textCase: 'none' | 'uppercase' | 'lowercase' | 'capitalize'
  color: string
}

export type Border = { color: string; width: number; align: 'inside' | 'center' | 'outside' }

export type Shadow = {
  kind: 'drop' | 'inner'
  x: number
  y: number
  blur: number
  spread: number
  color: string
}

export type Paint = { blendMode?: BlendMode } & (
  | { type: 'solid'; color: string }
  | GradientPaint
  | { type: 'image'; assetId: string; opacity: number; placement: ImagePlacement }
)

export type GradientPaint = {
  type: 'linear' | 'radial'
  /**
   * Maps the node's box, as 0 to 1 on each axis, into gradient space. A linear gradient runs
   * along x from 0 to 1. A radial one is centred on (0.5, 0.5) with a radius of 0.5.
   */
  toGradient: Matrix
  stops: { position: number; color: string }[]
}

export type ImagePlacement =
  | { mode: 'cover' }
  | { mode: 'contain' }
  | { mode: 'tile'; width: number; height: number }
  | { mode: 'crop'; x: number; y: number; width: number; height: number }

/** x' = a·x + c·y + e and y' = b·x + d·y + f, in the same order as CSS matrix(). */
export type Matrix = { a: number; b: number; c: number; d: number; e: number; f: number }
export type LinearTransform = Omit<Matrix, 'e' | 'f'>

export type BlendMode =
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'
