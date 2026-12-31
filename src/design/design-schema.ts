import { z } from 'zod'
import type { DesignNode } from './design-node'

const color = z.string().regex(/^#([0-9a-f]{6}|[0-9a-f]{8})$/i)
const length = z.number().nonnegative()
const fourLengths = z.tuple([length, length, length, length])

const linearTransform = z.strictObject({ a: z.number(), b: z.number(), c: z.number(), d: z.number() })
const matrix = linearTransform.extend({ e: z.number(), f: z.number() })

const blendMode = z.enum([
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
])

const placement = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('cover') }),
  z.strictObject({ mode: z.literal('contain') }),
  z.strictObject({ mode: z.literal('tile'), width: length, height: length }),
  z.strictObject({
    mode: z.literal('crop'),
    x: z.number(),
    y: z.number(),
    width: length,
    height: length,
  }),
])

const paint = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('solid'), color, blendMode: blendMode.optional() }),
  z.strictObject({
    type: z.enum(['linear', 'radial']),
    toGradient: matrix,
    stops: z.array(z.strictObject({ position: z.number(), color })),
    blendMode: blendMode.optional(),
  }),
  z.strictObject({
    type: z.literal('image'),
    assetId: z.string(),
    opacity: z.number().min(0).max(1),
    placement,
    blendMode: blendMode.optional(),
  }),
])

const outline = z.strictObject({ d: z.string(), fillRule: z.enum(['nonzero', 'evenodd']) })
const sizing = z.enum(['fixed', 'hug', 'fill'])

const base = {
  id: z.string().min(1),
  name: z.string(),
  parentId: z.string().nullable(),
  order: z.string(),
  position: z.enum(['flow', 'absolute']),
  x: z.number(),
  y: z.number(),
  width: length,
  height: length,
  sizing: z.strictObject({ width: sizing, height: sizing }),
  margin: z.number().optional(),
  limits: z
    .strictObject({
      minWidth: length.optional(),
      minHeight: length.optional(),
      maxWidth: length.optional(),
      maxHeight: length.optional(),
    })
    .optional(),
  transform: linearTransform.optional(),
  opacity: z.number().min(0).max(1),
  blendMode: blendMode.optional(),
  shadows: z.array(
    z.strictObject({
      kind: z.enum(['drop', 'inner']),
      x: z.number(),
      y: z.number(),
      blur: length,
      spread: z.number(),
      color,
    }),
  ),
  layerBlur: length.optional(),
  backgroundBlur: length.optional(),
}

const box = {
  fills: z.array(paint),
  border: z
    .strictObject({ color, width: length, align: z.enum(['inside', 'center', 'outside']) })
    .optional(),
  radius: fourLengths,
}

const layout = z.strictObject({
  direction: z.enum(['row', 'column']),
  gap: z.number(),
  padding: fourLengths,
  justify: z.enum(['start', 'center', 'end', 'space-between', 'space-around', 'space-evenly']),
  align: z.enum(['start', 'center', 'end', 'baseline']),
  wrap: z.strictObject({ gap: z.number(), spread: z.boolean() }).optional(),
  firstOnTop: z.boolean(),
})

const textStyle = z.strictObject({
  fontFamily: z.string(),
  fontWeight: z.number(),
  italic: z.boolean(),
  fontSize: length,
  lineHeight: length,
  letterSpacing: z.number(),
  decoration: z.enum(['none', 'underline', 'line-through']),
  textCase: z.enum(['none', 'uppercase', 'lowercase', 'capitalize']),
  color,
})

export const nodeSchema: z.ZodType<DesignNode> = z.discriminatedUnion('type', [
  z.strictObject({
    ...base,
    ...box,
    type: z.literal('frame'),
    clip: z.boolean(),
    layout: layout.optional(),
    mask: z.array(outline).optional(),
  }),
  z.strictObject({ ...base, ...box, type: z.enum(['rect', 'ellipse']) }),
  z.strictObject({
    ...base,
    type: z.literal('text'),
    runs: z.array(z.strictObject({ text: z.string(), style: textStyle })),
    paragraphSpacing: z.number(),
    align: z.enum(['left', 'center', 'right', 'justify']),
    verticalAlign: z.enum(['top', 'center', 'bottom']),
    wrap: z.boolean(),
  }),
  z.strictObject({
    ...base,
    type: z.literal('vector'),
    paths: z.array(outline.extend({ fills: z.array(paint), clip: outline.optional() })),
    drawnAt: z.strictObject({ width: length, height: length }).optional(),
  }),
])
