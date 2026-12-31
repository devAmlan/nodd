import type { Paint, VectorNode } from '../design/design-node'
import { update } from '../design/operations'
import { ColorField } from '../ui/color-field'
import { IconButton } from '../ui/icon-button'
import { PanelRow, PanelSection } from './panel-section'
import { isBox, isVector, sharedValue, useSelectionEdit } from './use-selection-edit'

const NEW_FILL: Paint = { type: 'solid', color: '#d5dad6' }

const FILL_NAMES = {
  solid: 'Colour',
  linear: 'Linear gradient',
  radial: 'Radial gradient',
  image: 'Image',
}

export function FillSection() {
  const { nodes, edit } = useSelectionEdit()
  const boxes = nodes.filter(isBox)
  const count = sharedValue(boxes, ({ fills }) => fills.length)
  const setFills = (label: string, change: (fills: Paint[]) => Paint[]) =>
    edit(label, isBox, (node) => update(node, { fills: change(node.fills) }))

  return (
    <PanelSection
      title="Fill"
      action={{
        icon: 'plus',
        label: 'Add fill',
        onClick: () => setFills('add fill', (fills) => [...fills, NEW_FILL]),
      }}
    >
      {count === null ? (
        <p className="text-ui text-muted">These layers have different fills.</p>
      ) : (
        // The last fill is painted on top, so it is listed first.
        Array.from({ length: count }, (_, index) => count - 1 - index).map((index) => {
          const type = sharedValue(boxes, ({ fills }) => fills[index]?.type)
          return (
            <PanelRow key={index}>
              {type === 'solid' ? (
                <ColorField
                  label="Fill colour"
                  value={sharedValue(boxes, ({ fills }) => solidColor(fills[index]))}
                  onChange={(color) =>
                    setFills(`fill ${index}`, (fills) =>
                      fills.map((fill, at) =>
                        at === index && fill.type === 'solid' ? { ...fill, color } : fill,
                      ),
                    )
                  }
                />
              ) : (
                <span className="flex-1 text-ui">{type ? FILL_NAMES[type] : 'Mixed'}</span>
              )}
              <IconButton
                icon="minus"
                label="Remove fill"
                onClick={() =>
                  setFills('remove fill', (fills) => fills.filter((_, at) => at !== index))
                }
              />
            </PanelRow>
          )
        })
      )}
    </PanelSection>
  )
}

function solidColor(paint: Paint | undefined): string | undefined {
  return paint?.type === 'solid' ? paint.color : undefined
}

/** One colour for a whole drawing, such as an icon. Gradients and images in it stay as they are. */
export function VectorColorSection() {
  const { nodes, edit } = useSelectionEdit()
  const colors = nodes.filter(isVector).flatMap(solidColors)
  if (colors.length === 0) return null
  return (
    <PanelSection title="Colour">
      <ColorField
        label="Drawing colour"
        value={sharedValue(colors, (color) => color)}
        onChange={(color) =>
          edit('vector colour', isVector, (node) =>
            update(node, {
              paths: node.paths.map((path) => ({
                ...path,
                fills: path.fills.map((fill) => (fill.type === 'solid' ? { ...fill, color } : fill)),
              })),
            }),
          )
        }
      />
    </PanelSection>
  )
}

function solidColors(node: VectorNode): string[] {
  return node.paths.flatMap(({ fills }) => fills.flatMap((fill) => solidColor(fill) ?? []))
}
