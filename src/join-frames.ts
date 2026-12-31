import type { ImportedFrame } from './fig/fig-worker'

const GAP = 100

/** Puts frames side by side in one design, in the order given. */
export function joinFrames(frames: readonly ImportedFrame[]): Pick<ImportedFrame, 'nodes' | 'images'> {
  let x = 0
  const nodes = frames.flatMap((frame) => {
    const left = x
    x += (frame.nodes[0]?.width ?? 0) + GAP
    return frame.nodes.map((node) => (node.parentId === null ? { ...node, x: left } : node))
  })
  return { nodes, images: new Map(frames.flatMap(({ images }) => [...images])) }
}
