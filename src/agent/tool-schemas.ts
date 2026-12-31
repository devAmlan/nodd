import { z } from 'zod'

const change = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .describe(
    'What the user is asked to approve, as a short plain label such as "Highlight the middle plan". Reuse the same label for edits that belong together.',
  )
const id = z.string().min(1)
const color = z
  .string()
  .regex(/^#([0-9a-f]{6}|[0-9a-f]{8})$/i, 'Use a hex colour such as #1a2b3c')
const size = z.union([z.number().positive().max(20_000), z.enum(['hug', 'fill'])])
const length = z.number().nonnegative().max(10_000)

const fields = z
  .strictObject({
    name: z.string().min(1).max(200),
    text: z.string().max(10_000).describe('New words for a text layer'),
    x: z.number(),
    y: z.number(),
    width: size,
    height: size,
    opacity: z.number().min(0).max(1),
    fill: z
      .union([color, z.literal('none')])
      .describe('Background of a box, or the colour of a vector. For text use color'),
    borderColor: color,
    borderWidth: length,
    radius: length,
    shadow: z.string().describe('CSS box-shadow, or none'),
    color: color.describe('Text colour'),
    fontFamily: z.string().min(1).max(100),
    fontSize: z.number().positive().max(1000),
    fontWeight: z.number().min(100).max(900),
    lineHeight: z.number().positive().max(2000).describe('In pixels'),
    letterSpacing: z.number().min(-100).max(100),
    textAlign: z.enum(['left', 'center', 'right', 'justify']),
    layout: z
      .enum(['row', 'column', 'none'])
      .describe('Auto layout of a frame. none leaves its layers where they are'),
    gap: z.number().min(-1000).max(1000),
    padding: z
      .union([length, z.array(length).length(4)])
      .describe('One number, or top, right, bottom, left'),
    justify: z.enum(['start', 'center', 'end', 'space-between', 'space-around', 'space-evenly']),
    align: z.enum(['start', 'center', 'end', 'baseline']),
  })
  .partial()
export type FieldChanges = z.infer<typeof fields>

/** The only ways a model can read or change a design. Every write goes to a draft. */
export const TOOLS = {
  get_tree: {
    description:
      'Reads a layer and what is inside it, one line per layer, back to front. Deeper layers are counted, not listed.',
    input: z.strictObject({
      id: id.nullish().describe('Leave out for the whole design'),
      depth: z.number().int().min(1).max(10).nullish().describe('Levels to list. Usually 3'),
    }),
    example: '{"id":"12:3","depth":3}',
  },
  find_nodes: {
    description: 'Finds layers by name, words or type, anywhere in the design or inside one layer.',
    input: z.strictObject({
      query: z.string().max(200).nullish().describe('Part of the name or the words'),
      type: z.enum(['frame', 'text', 'rect', 'ellipse', 'vector']).nullish(),
      inside: id.nullish(),
    }),
    example: '{"query":"sign up","type":"text"}',
  },
  write_html: {
    description: `Adds a section, or replaces a layer, from HTML with inline CSS. Give parentId to add, or replaceId to replace. Give neither to make a new screen, with a width in px on its root.
Use one root element. Use div, headings, p, span, button and img, laid out with flexbox: display, flex-direction, flex-wrap, gap, padding, justify-content, align-items, flex: 1.
Also supported: width, height, min and max sizes, position: absolute with left and top, background colours and simple gradients, border on all sides, border-radius, box-shadow, opacity, overflow: hidden, and text styles. Lengths are in px. There are no margins, grid, classes, scripts or outside images.
To keep an existing layer when replacing, such as a picture or an icon, put <img src="layer:ID"> where it should go. Name a box with data-name.`,
    input: z.strictObject({
      change,
      html: z.string().min(1).max(40_000),
      parentId: id.nullish().describe('Frame to add to'),
      beforeId: id.nullish().describe('Sibling to put it before. Leave out to put it last'),
      replaceId: id.nullish().describe('Layer to replace. It keeps its ID and place'),
    }),
    example:
      '{"change":"Add a banner","parentId":"12:3","html":"<div data-name=\\"Banner\\" style=\\"display:flex;padding:16px;background:#04623a\\"><p style=\\"color:#ffffff\\">Now open</p></div>"}',
  },
  update_nodes: {
    description:
      'Changes properties or words on one or more layers. Applies all of the updates or none of them.',
    input: z.strictObject({
      change,
      updates: z.array(z.strictObject({ id, set: fields })).min(1).max(100),
    }),
    example: '{"change":"Make the title bigger","updates":[{"id":"12:3","set":{"fontSize":40}}]}',
  },
  move_nodes: {
    description:
      'Moves layers into a frame, or to another place in the order. Later layers are drawn on top, and come later in a layout.',
    input: z.strictObject({
      change,
      ids: z.array(id).min(1).max(100),
      parentId: id,
      beforeId: id.nullish().describe('Sibling to put them before. Leave out to put them last'),
    }),
    example: '{"change":"Move the price up","ids":["12:3"],"parentId":"12:1","beforeId":"12:2"}',
  },
  delete_nodes: {
    description: 'Removes layers and everything inside them.',
    input: z.strictObject({ change, ids: z.array(id).min(1).max(100) }),
    example: '{"change":"Remove the badge","ids":["12:3"]}',
  },
  check_design: {
    description:
      'Lists overflow, low contrast, tiny text and uneven spacing in a layer. Writes already report the problems they cause.',
    input: z.strictObject({ id }),
    example: '{"id":"12:3"}',
  },
} as const

export type ToolName = keyof typeof TOOLS

export function isToolName(name: string): name is ToolName {
  return Object.hasOwn(TOOLS, name)
}
