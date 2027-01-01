export function playFromPickerSources<T>(
  sourcesMode: boolean,
  sources: T[]
): T[] {
  return sourcesMode ? [] : sources;
}
