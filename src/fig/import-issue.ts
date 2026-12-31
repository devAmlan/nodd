/** Something is gone from the design, or it is there but does not look exactly the same. */
export type IssueKind = 'left-out' | 'simplified'

/** Something that could not be brought over exactly, and the layers it affects. */
export type ImportIssue = { kind: IssueKind; message: string; layers: string[] }

export type Report = (kind: IssueKind, message: string) => void
