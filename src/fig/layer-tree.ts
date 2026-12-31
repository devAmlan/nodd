import { FigError } from './fig-error'
import { isRecord } from './is-record'
import { readId, readNumber, readRecords, type NodeIndex, type RawRecord } from './raw-node'

/** A layer with its contents in place, including what an instance takes from its component. */
export type Layer = {
  id: string
  raw: RawRecord
  /** Back to front. */
  children: Layer[]
  /** What could not be worked out while building this layer. */
  problems: string[]
}

/** Changes to one layer inside an instance. The path goes through any instances in between. */
type Change = { path: string[]; fields: RawRecord }

/** What an instance passes down to the layers it takes from its component. */
type Scope = {
  /** Later changes win. */
  changes: Change[]
  /** Component property values, by property ID. */
  props: Map<string, RawRecord>
  /** Components being filled in, outermost first. */
  components: string[]
}

const MAX_LAYERS = 100_000
const TOP_SCOPE: Scope = { changes: [], props: new Map(), components: [] }

/**
 * Builds the tree under a layer. An instance only stores a link to its component and what
 * differs from it, so the component's layers are copied in and the differences applied.
 */
export function buildLayerTree(root: RawRecord, { byId, childrenOf }: NodeIndex): Layer | null {
  let count = 0
  return build(root, '', TOP_SCOPE, new Set())

  function build(
    source: RawRecord,
    idPrefix: string,
    scope: Scope,
    ancestors: Set<string>,
  ): Layer | null {
    const sourceId = readId(source.guid)
    // A damaged file could nest a layer inside itself.
    if (!sourceId || ancestors.has(sourceId)) return null
    count += 1
    if (count > MAX_LAYERS) throw new FigError('This frame has too many layers to open.')

    const id = idPrefix + sourceId
    const raw = applyScope(source, scope)
    if (raw.type === 'INSTANCE') return buildInstance(raw, id, keysOf(source), scope)

    const inside = new Set(ancestors).add(sourceId)
    const children = (childrenOf.get(sourceId) ?? []).flatMap(
      (child) => build(child, idPrefix, scope, inside) ?? [],
    )
    return { id, raw, children, problems: [] }
  }

  function buildInstance(instance: RawRecord, id: string, keys: string[], outer: Scope): Layer {
    const link = isRecord(instance.symbolData) ? instance.symbolData : {}
    const componentId = readId(instance.overriddenSymbolID) ?? readId(link.symbolID)
    const component = componentId ? byId.get(componentId) : undefined
    if (!componentId || !component) {
      const problems = ['The main component is not in the file, so the instance is empty.']
      return { id, raw: instance, children: [], problems }
    }
    if (outer.components.includes(componentId)) {
      const problems = ['Component contains itself, so the inner copy is empty.']
      return { id, raw: instance, children: [], problems }
    }

    const scope: Scope = {
      changes: [
        ...readChanges(link.symbolOverrides),
        ...readChanges(instance.derivedSymbolData),
        // Changes made further out are applied last, so they win.
        ...outer.changes.flatMap(({ path, fields }) =>
          path.length > 1 && keys.includes(path[0] ?? '') ? [{ path: path.slice(1), fields }] : [],
        ),
      ],
      props: readProps(instance, component),
      components: [...outer.components, componentId],
    }
    const children = (childrenOf.get(componentId) ?? []).flatMap(
      (child) => build(child, `${id};`, scope, new Set([componentId])) ?? [],
    )
    // The instance keeps its own place and name, and takes everything it does not set itself.
    const raw = { ...applyScope(component, scope), ...instance }
    return { id, raw, children, problems: findProblems(instance, component, scope) }
  }
}

function findProblems(instance: RawRecord, component: RawRecord, scope: Scope): string[] {
  const problems: string[] = []
  const link = isRecord(instance.symbolData) ? instance.symbolData : {}
  if (readNumber(link.uniformScaleFactor, 1) !== 1) {
    problems.push('Scaled instance may show text, borders and corners at their original size.')
  }
  // Figma stores where everything ended up after a resize, and that arrives as changes.
  const hasNewLayout = scope.changes.some(({ fields }) => fields.size || fields.transform)
  if (!hasSameSize(instance.size, component.size) && !hasNewLayout) {
    problems.push('Resized instance kept its contents at their original size and position.')
  }
  return problems
}

function hasSameSize(a: unknown, b: unknown): boolean {
  if (!isRecord(a) || !isRecord(b)) return true
  return (
    Math.abs(readNumber(a.x, 0) - readNumber(b.x, 0)) < 0.5 &&
    Math.abs(readNumber(a.y, 0) - readNumber(b.y, 0)) < 0.5
  )
}

/** Overrides refer to a layer by its override key when it has one, and by its ID otherwise. */
function keysOf(node: RawRecord): string[] {
  return [readId(node.overrideKey), readId(node.guid)].filter((key) => key !== null)
}

function readChanges(value: unknown): Change[] {
  return readRecords(value).flatMap((entry) => {
    const { guidPath, ...fields } = entry
    const path = isRecord(guidPath) ? readRecords(guidPath.guids).map(readId) : []
    const known = path.filter((id) => id !== null)
    return known.length > 0 && known.length === path.length ? [{ path: known, fields }] : []
  })
}

function readProps(instance: RawRecord, component: RawRecord): Map<string, RawRecord> {
  const props = new Map<string, RawRecord>()
  for (const { defID, value } of readRecords(instance.componentPropAssignments)) {
    const id = readId(defID)
    if (id && isRecord(value)) props.set(id, value)
  }
  // A variant can declare its own copy of a property that belongs to the whole set.
  for (const { id, parentPropDefId } of readRecords(component.componentPropDefs)) {
    const ownId = readId(id)
    const inherited = props.get(readId(parentPropDefId) ?? '')
    if (ownId && inherited && !props.has(ownId)) props.set(ownId, inherited)
  }
  return props
}

function applyScope(node: RawRecord, scope: Scope): RawRecord {
  if (scope === TOP_SCOPE) return node
  const keys = keysOf(node)
  let result = { ...node, ...readPropFields(node, scope.props) }
  for (const { path, fields } of scope.changes) {
    if (path.length === 1 && keys.includes(path[0] ?? '')) result = mergeFields(result, fields)
  }
  return result
}

function mergeFields(node: RawRecord, fields: RawRecord): RawRecord {
  return {
    ...node,
    ...fields,
    // These say what and where the layer is, which a change never alters.
    guid: node.guid,
    parentIndex: node.parentIndex,
    type: node.type,
    // Each entry sets one property, so the ones not mentioned must survive.
    componentPropAssignments: [
      ...readRecords(node.componentPropAssignments),
      ...readRecords(fields.componentPropAssignments),
    ],
  }
}

/** The fields of a layer that are controlled by a component property. */
function readPropFields(node: RawRecord, props: Map<string, RawRecord>): RawRecord {
  const fields: RawRecord = {}
  for (const ref of readRecords(node.componentPropRefs)) {
    const value = props.get(readId(ref.defID) ?? '')
    if (!value || ref.isDeleted === true) continue
    switch (ref.componentPropNodeField) {
      case 'VISIBLE':
        if (typeof value.boolValue === 'boolean') fields.visible = value.boolValue
        break
      case 'TEXT_DATA':
        if (isRecord(value.textValue)) fields.textData = value.textValue
        break
      case 'OVERRIDDEN_SYMBOL_ID':
        if (readId(value.guidValue)) fields.overriddenSymbolID = value.guidValue
        break
    }
  }
  return fields
}
