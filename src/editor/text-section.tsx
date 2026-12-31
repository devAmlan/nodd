import type { TextNode, TextStyle } from '../design/design-node'
import { update } from '../design/operations'
import { ColorField } from '../ui/color-field'
import { EditableName } from '../ui/editable-name'
import { NumberField } from '../ui/number-field'
import { SelectField } from '../ui/select-field'
import { restyleText } from './edit-text'
import { useEditor } from './editor-context'
import { PanelRow, PanelSection } from './panel-section'
import { isText, sharedValue, useSelectionEdit } from './use-selection-edit'

const WEIGHTS = [
  ['100', 'Thin'],
  ['200', 'Extra light'],
  ['300', 'Light'],
  ['400', 'Regular'],
  ['500', 'Medium'],
  ['600', 'Semibold'],
  ['700', 'Bold'],
  ['800', 'Extra bold'],
  ['900', 'Black'],
].map(([value = '', label = '']) => ({ value, label }))

const ALIGN: { value: TextNode['align']; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Centre' },
  { value: 'right', label: 'Right' },
  { value: 'justify', label: 'Justify' },
]

export function TextSection() {
  const { store } = useEditor()
  const { nodes, edit } = useSelectionEdit()
  const texts = nodes.filter(isText)
  const [only, ...others] = texts
  const styles = texts.flatMap(({ runs }) => runs.map(({ style }) => style))
  const change = (label: string, style: Partial<TextStyle>) =>
    edit(label, isText, (node) => update(node, { runs: restyleText(node, style) }))
  const number = (
    field: 'fontSize' | 'lineHeight' | 'letterSpacing',
    prefix: string,
    label: string,
  ) => (
    <NumberField
      label={label}
      prefix={prefix}
      value={sharedValue(styles, (style) => style[field])}
      min={field === 'letterSpacing' ? undefined : 1}
      onChange={(value) => change(field, { [field]: value })}
    />
  )

  return (
    <PanelSection title="Text">
      {only && others.length === 0 && (
        <button
          type="button"
          title="Or double-click the text"
          onClick={() => store.setTyping({ id: only.id, isNew: false })}
          className="h-8 cursor-pointer rounded-lg text-ui font-medium ring ring-line ring-inset hover:bg-chrome"
        >
          Edit text
        </button>
      )}
      <EditableName
        label="Font, by its Google Fonts name"
        value={sharedValue(styles, ({ fontFamily }) => fontFamily) ?? 'Mixed'}
        onChange={(fontFamily) => change('font', { fontFamily })}
        className="h-8 rounded-lg bg-chrome/70 px-2 text-ui"
      />
      <PanelRow>
        <SelectField
          label="Font weight"
          options={WEIGHTS}
          value={sharedValue(styles, ({ fontWeight }) => String(fontWeight))}
          onChange={(weight) => change('weight', { fontWeight: Number(weight) })}
        />
        {number('fontSize', 'Size', 'Font size')}
      </PanelRow>
      <PanelRow>
        {number('lineHeight', 'Line', 'Line height')}
        {number('letterSpacing', 'Spacing', 'Letter spacing')}
      </PanelRow>
      <PanelRow>
        <SelectField
          label="Text alignment"
          options={ALIGN}
          value={sharedValue(texts, ({ align }) => align)}
          onChange={(align) => edit('text align', isText, (node) => update(node, { align }))}
        />
      </PanelRow>
      <PanelRow>
        <ColorField
          label="Text colour"
          value={sharedValue(styles, ({ color }) => color)}
          onChange={(color) => change('text colour', { color })}
        />
      </PanelRow>
    </PanelSection>
  )
}
