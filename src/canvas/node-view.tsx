import type { CSSProperties } from 'react'
import type { DesignNode, FrameNode, Paint, ShapeNode, TextNode } from '../design/design-node'
import { nodeStyle } from './node-style'
import { paintStyle } from './paint-style'
import { VectorView } from './vector-view'

type NodeViewProps = {
  node: DesignNode
  /** Children by parent ID, back to front. */
  childrenOf: Map<string, DesignNode[]>
  imageUrls: Map<string, string>
}

export function NodeView({ node, childrenOf, imageUrls }: NodeViewProps) {
  const style = nodeStyle(node)
  switch (node.type) {
    case 'text':
      return (
        <div style={{ ...style, ...textBoxStyle(node) }}>
          <TextContent node={node} />
        </div>
      )
    case 'vector':
      return (
        <div style={style}>
          <VectorView node={node} />
        </div>
      )
    default: {
      const single = singleFill(node.fills)
      return (
        <div style={{ ...style, ...(single && paintStyle(single, node, imageUrls)) }}>
          {!single && <FillLayers node={node} imageUrls={imageUrls} />}
          {childrenOf.get(node.id)?.map((child) => (
            <NodeView key={child.id} node={child} childrenOf={childrenOf} imageUrls={imageUrls} />
          ))}
        </div>
      )
    }
  }
}

/** One ordinary fill can sit on the node itself. Anything else needs a layer for each fill. */
function singleFill(fills: Paint[]): Paint | null {
  const [fill] = fills
  if (!fill || fills.length > 1 || fill.blendMode) return null
  return fill.type === 'image' && fill.opacity < 1 ? null : fill
}

type FillLayersProps = {
  node: FrameNode | ShapeNode
  imageUrls: Map<string, string>
}

function FillLayers({ node, imageUrls }: FillLayersProps) {
  return node.fills.map((fill, index) => (
    <div
      key={index}
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius: 'inherit',
        mixBlendMode: fill.blendMode,
        opacity: fill.type === 'image' ? fill.opacity : undefined,
        ...paintStyle(fill, node, imageUrls),
      }}
    />
  ))
}

function textBoxStyle(node: TextNode): CSSProperties {
  return {
    display: 'flex',
    flexDirection: 'column',
    justifyContent: { top: 'flex-start', center: 'center', bottom: 'flex-end' }[node.verticalAlign],
    textAlign: node.align,
    whiteSpace: node.wrap ? 'pre-wrap' : 'pre',
    overflowWrap: node.wrap ? 'break-word' : undefined,
  }
}

function TextContent({ node }: { node: TextNode }) {
  // The block sets the smallest line height, so it needs the first run's font and size.
  const first = node.runs[0]?.style
  return (
    <div style={first && { font: `${first.fontSize}px/${first.lineHeight}px "${first.fontFamily}"` }}>
      {node.runs.map(({ text, style }, index) => (
        <span
          key={index}
          style={{
            fontFamily: `"${style.fontFamily}", sans-serif`,
            fontWeight: style.fontWeight,
            fontStyle: style.italic ? 'italic' : undefined,
            fontSize: style.fontSize,
            lineHeight: `${style.lineHeight}px`,
            letterSpacing: style.letterSpacing || undefined,
            textDecoration: style.decoration === 'none' ? undefined : style.decoration,
            textTransform: style.textCase === 'none' ? undefined : style.textCase,
            color: style.color,
          }}
        >
          {text}
        </span>
      ))}
    </div>
  )
}
