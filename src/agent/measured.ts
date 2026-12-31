import type { Rect } from '../editor/geometry'

/** What the browser made of each layer once it was drawn, by ID. */
export type Measured = ReadonlyMap<
  string,
  {
    rect: Rect
    /** The words are larger than the box they were given. */
    isTextCut: boolean
  }
>
