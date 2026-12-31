/** Order keys use the characters from ! to ~, which is also the range Figma uses. */
const FIRST = 33
const COUNT = 94

/**
 * Returns a key that sorts between two others. Null means there is nothing on that side.
 * Moving a layer then only changes that layer, never its siblings.
 */
export function orderBetween(before: string | null, after: string | null): string {
  if (before !== null && after !== null && before >= after) {
    throw new Error('Order keys must be given in ascending order.')
  }
  return midpoint(before ?? '', after)
}

function midpoint(before: string, after: string | null): string {
  if (after !== null) {
    let shared = 0
    while (shared < after.length && (before[shared] ?? toChar(0)) === after[shared]) shared += 1
    if (shared > 0) {
      return after.slice(0, shared) + midpoint(before.slice(shared), after.slice(shared))
    }
  }
  const low = before ? toDigit(before) : 0
  const high = after === null ? COUNT : toDigit(after)
  if (high - low > 1) return toChar(Math.round((low + high) / 2))
  if (after !== null && after.length > 1) return after.slice(0, 1)
  return toChar(low) + midpoint(before.slice(1), null)
}

/** Evenly spaced keys for a whole list, in order. */
export function orderKeys(count: number): string[] {
  let width = 1
  while (COUNT ** width <= count) width += 1
  return Array.from({ length: count }, (_, index) => {
    let key = ''
    for (let rest = index, place = 0; place < width; place += 1) {
      key = toChar(rest % COUNT) + key
      rest = Math.floor(rest / COUNT)
    }
    // A key must not end in the lowest character, or nothing could be placed before it.
    return key + toChar(COUNT / 2)
  })
}

function toChar(digit: number): string {
  return String.fromCharCode(FIRST + digit)
}

function toDigit(text: string): number {
  return text.charCodeAt(0) - FIRST
}
