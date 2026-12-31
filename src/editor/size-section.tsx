import type { DesignNode, Sizing } from '../design/design-node'
import { update } from '../design/operations'
import { NumberField } from '../ui/number-field'
import { SelectField } from '../ui/select-field'
import { setSizing, sizingOptions } from './auto-layout'
import { useEditor, useEditorState, useNodeRects } from './editor-context'
import { PanelRow, PanelSection } from './panel-section'
import { resizeNode } from './resize-node'
import { isAny, sharedValue, useSelectionEdit } from './use-selection-edit'

const SIZING_LABELS: Record<Sizing, string> = { fixed: 'Fixed', hug: 'Hug', fill: 'Fill' }

export function SizeSection() {
  const { geometry } = useEditor()
  const { nodes, edit } = useSelectionEdit()
  const document = useEditorState('document')
  const rects = new Map(
    useNodeRects(useEditorState('selection')).map(({ id, rect }) => [id, rect]),
  )
  const isPlaced = nodes.some(({ position }) => position === 'flow')
  // A mask is drawn at a set size, so its frame has to keep that size.
  const isMasked = nodes.some((node) => node.type === 'frame' && node.mask)

  /** A side set by a layout has to be measured. A rotated box would measure too large. */
  function sizeOf(node: DesignNode) {
    const rect = rects.get(node.id)
    return {
      width: node.sizing.width === 'fixed' || node.transform ? node.width : (rect?.width ?? node.width),
      height:
        node.sizing.height === 'fixed' || node.transform ? node.height : (rect?.height ?? node.height),
    }
  }

  const position = (side: 'x' | 'y') => (
    <NumberField
      label={side === 'x' ? 'Left' : 'Top'}
      prefix={side.toUpperCase()}
      value={sharedValue(nodes, (node) => node[side])}
      disabled={isPlaced}
      onChange={(value) => edit(side, isAny, (node) => update(node, { [side]: value }))}
    />
  )
  const size = (side: 'width' | 'height') => (
    <NumberField
      label={side === 'width' ? 'Width' : 'Height'}
      prefix={side === 'width' ? 'W' : 'H'}
      value={sharedValue(nodes, (node) => sizeOf(node)[side])}
      min={1}
      disabled={isMasked}
      onChange={(value) =>
        edit(side, isAny, (node) => update(node, resizeNode(node, sizeOf(node), { [side]: value })))
      }
    />
  )
  const sizing = (side: 'width' | 'height') => {
    const options = nodes
      .map((node) => sizingOptions(document, node))
      .reduce((all, own) => all.filter((option) => own.includes(option)))
    return (
      <SelectField
        label={side === 'width' ? 'Width sizing' : 'Height sizing'}
        options={options.map((value) => ({ value, label: SIZING_LABELS[value] }))}
        value={sharedValue(nodes, (node) => node.sizing[side])}
        onChange={(value) =>
          edit(`${side} sizing`, isAny, (node) =>
            setSizing(document, node, side, value, geometry.worldRect),
          )
        }
      />
    )
  }
  const canSize = !isMasked && nodes.some((node) => sizingOptions(document, node).length > 1)

  return (
    <PanelSection title="Position and size">
      <PanelRow>
        {position('x')}
        {position('y')}
      </PanelRow>
      <PanelRow>
        {size('width')}
        {size('height')}
      </PanelRow>
      {canSize && (
        <PanelRow>
          {sizing('width')}
          {sizing('height')}
        </PanelRow>
      )}
      <PanelRow>
        <NumberField
          label="Opacity in percent"
          prefix="Opacity %"
          value={sharedValue(nodes, ({ opacity }) => Math.round(opacity * 100))}
          min={0}
          max={100}
          onChange={(value) =>
            edit('opacity', isAny, (node) => update(node, { opacity: value / 100 }))
          }
        />
      </PanelRow>
    </PanelSection>
  )
}
