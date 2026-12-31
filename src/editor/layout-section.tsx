import type { FrameNode, Layout } from '../design/design-node'
import { update } from '../design/operations'
import { NumberField } from '../ui/number-field'
import { Segmented } from '../ui/segmented'
import { SelectField } from '../ui/select-field'
import { useEditor } from './editor-context'
import { PanelRow, PanelSection } from './panel-section'
import { isFrame, sharedValue, useSelectionEdit } from './use-selection-edit'

const DIRECTIONS: { value: Layout['direction']; label: string }[] = [
  { value: 'column', label: 'Column' },
  { value: 'row', label: 'Row' },
]

const JUSTIFY: { value: Layout['justify']; label: string }[] = [
  { value: 'start', label: 'At the start' },
  { value: 'center', label: 'In the middle' },
  { value: 'end', label: 'At the end' },
  { value: 'space-between', label: 'Space between' },
  { value: 'space-around', label: 'Space around' },
  { value: 'space-evenly', label: 'Space evenly' },
]

const ALIGN: { value: Layout['align']; label: string }[] = [
  { value: 'start', label: 'Start' },
  { value: 'center', label: 'Centre' },
  { value: 'end', label: 'End' },
  { value: 'baseline', label: 'Baseline' },
]

const SIDES = [
  ['Top', 'T'],
  ['Right', 'R'],
  ['Bottom', 'B'],
  ['Left', 'L'],
] as const

/** Auto layout of one frame. */
export function LayoutSection({ frame }: { frame: FrameNode }) {
  const { actions } = useEditor()
  const { edit } = useSelectionEdit()
  const { layout } = frame
  // Masked layers are drawn at set positions, so a layout cannot move them.
  if (frame.mask) return null
  if (!layout) {
    return (
      <PanelSection
        title="Auto layout"
        action={{ icon: 'plus', label: 'Add auto layout (Shift A)', onClick: actions.toggleLayout }}
      />
    )
  }

  const change = (label: string, patch: (layout: Layout) => Partial<Layout>) =>
    edit(label, isFrame, (node) =>
      node.layout ? update(node, { layout: { ...node.layout, ...patch(node.layout) } }) : [],
    )

  return (
    <PanelSection
      title="Auto layout"
      action={{
        icon: 'minus',
        label: 'Remove auto layout (Shift A)',
        onClick: actions.toggleLayout,
      }}
    >
      <PanelRow>
        <Segmented
          label="Direction"
          options={DIRECTIONS}
          value={layout.direction}
          onChange={(direction) => change('direction', () => ({ direction }))}
        />
        <NumberField
          label="Gap"
          prefix="Gap"
          value={sharedValue([layout], ({ gap }) => gap)}
          onChange={(gap) => change('gap', () => ({ gap }))}
        />
      </PanelRow>
      <PanelRow>
        <SelectField
          label="Placement along the direction"
          options={JUSTIFY}
          value={layout.justify}
          onChange={(justify) => change('justify', () => ({ justify }))}
        />
        <SelectField
          label="Alignment across the direction"
          options={ALIGN}
          value={layout.align}
          onChange={(align) => change('align', () => ({ align }))}
        />
      </PanelRow>
      <PanelRow>
        {SIDES.map(([side, prefix], index) => (
          <NumberField
            key={side}
            label={`${side} padding`}
            prefix={prefix}
            value={layout.padding[index] ?? 0}
            min={0}
            onChange={(value) =>
              change(`padding ${side}`, ({ padding }) => ({
                padding: replaceSide(padding, index, value),
              }))
            }
          />
        ))}
      </PanelRow>
    </PanelSection>
  )
}

type FourSides = Layout['padding']

export function replaceSide([a, b, c, d]: FourSides, index: number, value: number): FourSides {
  const pick = (own: number, at: number) => (at === index ? value : own)
  return [pick(a, 0), pick(b, 1), pick(c, 2), pick(d, 3)]
}
