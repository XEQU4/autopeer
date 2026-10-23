import type { ExtractionRun } from './extraction-types'

export function mergeExtractionRuns(current: ExtractionRun[], incoming: ExtractionRun[]) {
  const runs = new Map(current.map(run => [run.id, run]))
  for (const run of incoming) {
    const previous = runs.get(run.id)
    // A delayed processing response cannot undo an observed terminal result.
    if (previous && previous.status !== 'processing' && run.status === 'processing') continue
    runs.set(run.id, run)
  }
  return [...runs.values()].sort((left, right) => right.creation_order - left.creation_order)
}
