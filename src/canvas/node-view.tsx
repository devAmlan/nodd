import { memo, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import type { DesignNode, FrameNode, Layout, Paint, ShapeNode, TextNode } from '../design/design-node'
import { useChildren, useDesignSource, useNode } from './design-source'
import { nodeStyle, siblingStyle } from './node-style'
import { paintStyle } from './paint-style'
import { TextContent } from './text-content'
import { VectorView } from './vector-view'

type NodeViewProps = {
  id: string
  /** What the parent's layout means for this node. Plain values, so an unchanged node is skipped. */
  parentLayout?: Layout | null
  parentHugsWidth?: boolean
  flowIndex?: number
  flowCount?: number
}

export const NodeView = memo(function NodeView(props: NodeViewProps) {
  const { id, parentLayout = null, parentHugsWidth = false, flowIndex = 0, flowCount = 0 } = props
  const node = useNode(id)
  if (!node) return null
  const style = {
    ...nodeStyle(node, parentLayout, parentHugsWidth),
    ...(node.position === 'flow' && siblingStyle(parentLayout, node, flowIndex, flowCount)),
  }
  switch (node.type) {
    case 'text':
      return (
        <div data-node-id={node.id} style={{ ...style, ...textBoxStyle(node) }}>
          <TextContent node={node} />
        </div>
      )
    case 'vector':
      return (
        <div data-node-id={node.id} style={style}>
          <VectorView node={node} />
        </div>
      )
    default:
      return <BoxView node={node} style={style} />
  }
})

function BoxView({ node, style }: { node: FrameNode | ShapeNode; style: CSSProperties }) {
  const { imageUrls } = useDesignSource()
  const element = useRef<HTMLDivElement>(null)
  const size = useDrawnSize(node, element)
  const single = singleFill(node.fills)
  return (
    <div
      ref={element}
      data-node-id={node.id}
      style={{ ...style, ...(single && paintStyle(single, size, imageUrls)) }}
    >
      {!single &&
        node.fills.map((fill, index) => (
          <div
            key={index}
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 'inherit',
              mixBlendMode: fill.blendMode,
              opacity: fill.type === 'image' ? fill.opacity : undefined,
              ...paintStyle(fill, size, imageUrls),
            }}
          />
        ))}
      {node.type === 'frame' && <NodeChildren frame={node} />}
    </div>
  )
}

function NodeChildren({ frame }: { frame: FrameNode }) {
  const children = useChildren(frame.id)
  const flowCount = children.filter(isInFlow).length
  let flowIndex = 0
  return children.map((child) => (
    <NodeView
      key={child.id}
      id={child.id}
      parentLayout={frame.layout}
      parentHugsWidth={frame.sizing.width === 'hug'}
      flowIndex={isInFlow(child) ? flowIndex++ : 0}
      flowCount={flowCount}
    />
  ))
}

function isInFlow(node: DesignNode): boolean {
  return node.position === 'flow'
}

/** Gradients are worked out in pixels, so they need the real size of a box that can stretch. */
function useDrawnSize(node: FrameNode | ShapeNode, element: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const isStretchy =
    (node.sizing.width !== 'fixed' || node.sizing.height !== 'fixed') &&
    node.fills.some(({ type }) => type === 'linear' || type === 'radial')
  useEffect(() => {
    if (!isStretchy || !element.current) return
    const observer = new ResizeObserver(([entry]) => {
      const box = entry?.borderBoxSize[0]
      if (box) setSize({ width: box.inlineSize, height: box.blockSize })
    })
    observer.observe(element.current)
    return () => observer.disconnect()
  }, [isStretchy, element])
  return isStretchy && size ? size : node
}

/** One ordinary fill can sit on the node itself. Anything else needs a layer for each fill. */
function singleFill(fills: Paint[]): Paint | null {
  const [fill] = fills
  if (!fill || fills.length > 1 || fill.blendMode) return null
  return fill.type === 'image' && fill.opacity < 1 ? null : fill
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
