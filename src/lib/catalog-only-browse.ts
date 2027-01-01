export function catalogOnlyBrowseActive(input: {
  accessReady: boolean;
  streamSignedIn: boolean;
  hasCreds: boolean;
  sourcesMode: boolean;
}): boolean {
  return (
    input.accessReady &&
    input.streamSignedIn &&
    !input.hasCreds &&
    input.sourcesMode
  );
}