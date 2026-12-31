import type { Border, Shadow } from '../design/design-node'
import { update } from '../design/operations'
import { ColorField } from '../ui/color-field'
import { IconButton } from '../ui/icon-button'
import { NumberField } from '../ui/number-field'
import { SelectField } from '../ui/select-field'
import { replaceSide } from './layout-section'
import { PanelRow, PanelSection } from './panel-section'
import { isAny, isBox, sharedValue, useSelectionEdit } from './use-selection-edit'

const NEW_BORDER: Border = { color: '#d5dad6', width: 1, align: 'inside' }

const BORDER_ALIGN: { value: Border['align']; label: string }[] = [
  { value: 'inside', label: 'Inside' },
  { value: 'center', label: 'Centre' },
  { value: 'outside', label: 'Outside' },
]

export function BorderSection() {
  const { nodes, edit } = useSelectionEdit()
  const borders = nodes.filter(isBox).flatMap(({ border }) => border ?? [])
  if (borders.length === 0) {
    return (
      <PanelSection
        title="Border"
        action={{
          icon: 'plus',
          label: 'Add border',
          onClick: () => edit('add border', isBox, (node) => update(node, { border: NEW_BORDER })),
        }}
      />
    )
  }
  const change = (label: string, patch: Partial<Border>) =>
    edit(label, isBox, (node) =>
      update(node, { border: { ...(node.border ?? NEW_BORDER), ...patch } }),
    )
  return (
    <PanelSection
      title="Border"
      action={{
        icon: 'minus',
        label: 'Remove border',
        onClick: () => edit('remove border', isBox, (node) => update(node, { border: undefined })),
      }}
    >
      <PanelRow>
        <ColorField
          label="Border colour"
          value={sharedValue(borders, ({ color }) => color)}
          onChange={(color) => change('border colour', { color })}
        />
      </PanelRow>
      <PanelRow>
        <NumberField
          label="Border width"
          prefix="Width"
          value={sharedValue(borders, ({ width }) => width)}
          min={0}
          onChange={(width) => change('border width', { width })}
        />
        <SelectField
          label="Border position"
          options={BORDER_ALIGN}
          value={sharedValue(borders, ({ align }) => align)}
          onChange={(align) => change('border position', { align })}
        />
      </PanelRow>
    </PanelSection>
  )
}

const CORNERS = [
  ['Top left', '↖'],
  ['Top right', '↗'],
  ['Bottom right', '↘'],
  ['Bottom left', '↙'],
] as const

export function RadiusSection() {
  const { nodes, edit } = useSelectionEdit()
  const boxes = nodes.filter(isBox)
  return (
    <PanelSection title="Radius">
      <PanelRow>
        <NumberField
          label="Radius of every corner"
          prefix="All"
          value={sharedValue(boxes.flatMap(({ radius }) => radius), (corner) => corner)}
          min={0}
          onChange={(value) =>
            edit('radius', isBox, (node) => update(node, { radius: [value, value, value, value] }))
          }
        />
      </PanelRow>
      <PanelRow>
        {CORNERS.map(([corner, prefix], index) => (
          <NumberField
            key={corner}
            label={`${corner} radius`}
            prefix={prefix}
            value={sharedValue(boxes, ({ radius }) => radius[index])}
            min={0}
            onChange={(value) =>
              edit(`radius ${corner}`, isBox, (node) =>
                update(node, { radius: replaceSide(node.radius, index, value) }),
              )
            }
          />
        ))}
      </PanelRow>
    </PanelSection>
  )
}

const NEW_SHADOW: Shadow = { kind: 'drop', x: 0, y: 4, blur: 12, spread: 0, color: '#0000001f' }

const SHADOW_FIELDS = [
  ['x', 'X', 'Shadow offset to the right'],
  ['y', 'Y', 'Shadow offset down'],
  ['blur', 'B', 'Shadow blur'],
  ['spread', 'S', 'Shadow spread'],
] as const

export function ShadowSection() {
  const { nodes, edit } = useSelectionEdit()
  const count = sharedValue(nodes, ({ shadows }) => shadows.length)
  const setShadows = (label: string, change: (shadows: Shadow[]) => Shadow[]) =>
    edit(label, isAny, (node) => update(node, { shadows: change(node.shadows) }))
  const change = (index: number, field: string, patch: Partial<Shadow>) =>
    setShadows(`shadow ${index} ${field}`, (shadows) =>
      shadows.map((shadow, at) => (at === index ? { ...shadow, ...patch } : shadow)),
    )

  return (
    <PanelSection
      title="Shadow"
      action={{
        icon: 'plus',
        label: 'Add shadow',
        onClick: () => setShadows('add shadow', (shadows) => [...shadows, NEW_SHADOW]),
      }}
    >
      {count === null ? (
        <p className="text-sm text-muted">These layers have different shadows.</p>
      ) : (
        Array.from({ length: count }, (_, index) => (
          <div key={index} role="group" aria-label={`Shadow ${index + 1}`} className="grid gap-1.5">
            <PanelRow>
              <ColorField
                label="Shadow colour"
                value={sharedValue(nodes, ({ shadows }) => shadows[index]?.color)}
                onChange={(color) => change(index, 'colour', { color })}
              />
              <IconButton
                icon="minus"
                label="Remove shadow"
                onClick={() =>
                  setShadows('remove shadow', (shadows) => shadows.filter((_, at) => at !== index))
                }
              />
            </PanelRow>
            <PanelRow>
              {SHADOW_FIELDS.map(([field, prefix, label]) => (
                <NumberField
                  key={field}
                  label={label}
                  prefix={prefix}
                  value={sharedValue(nodes, ({ shadows }) => shadows[index]?.[field])}
                  min={field === 'blur' ? 0 : undefined}
                  onChange={(value) => change(index, field, { [field]: value })}
                />
              ))}
            </PanelRow>
          </div>
        ))
      )}
    </PanelSection>
  )
}
