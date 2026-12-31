const MB = 1024 * 1024
const MAX_FIG_BYTES = 30 * MB

/** Returns a message for the user, or null if the file is worth parsing. */
export function checkFigFile(file: File): string | null {
  if (!file.name.toLowerCase().endsWith('.fig')) {
    return `“${file.name}” is not a .fig file. In Figma, open the File menu and choose Save local copy.`
  }
  if (file.size === 0) {
    return `“${file.name}” is empty. Try saving it from Figma again.`
  }
  if (file.size > MAX_FIG_BYTES) {
    return `“${file.name}” is ${formatSize(file.size)}. The limit is 30 MB.`
  }
  return null
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < MB) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / MB).toFixed(2)} MB`
}
