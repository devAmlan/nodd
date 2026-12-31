/** An error whose message is written for the user. Anything else is a bug or a corrupt file. */
export class FigError extends Error {
  override name = 'FigError'
}
