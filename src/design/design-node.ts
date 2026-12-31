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
  /** Position inside the parent. */
  x: number
  y: number
  width: number
  height: number
  /** Rotation, flip and skew around the top left corner. Left out when there is none. */
  transform?: LinearTransform
  opacity: number
  blendMode?: BlendMode
  shadows: Shadow[]
  layerBlur?: number
  backgroundBlur?: number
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
    /** Children only show where these outlines are painted. */
    mask?: Outline[]
  }

export type ShapeNode = NodeBase & BoxStyle & { type: 'rect' | 'ellipse' }

export type TextNode = NodeBase & {
  type: 'text'
  runs: TextRun[]
  align: 'left' | 'center' | 'right' | 'justify'
  verticalAlign: 'top' | 'center' | 'bottom'
  /** False when the box grows with its text, so lines only break where the text does. */
  wrap: boolean
}

export type VectorNode = NodeBase & {
  type: 'vector'
  paths: VectorPath[]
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
