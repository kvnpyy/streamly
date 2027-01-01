export function searchResultsTotal(input: {
  sourcesMode: boolean;
  onAirCount: number;
  live: number;
  vod: number;
  series: number;
  catalogMovies: number;
  catalogSeries: number;
}): number {
  const catalog =
    input.sourcesMode ? input.catalogMovies + input.catalogSeries : 0;
  return (
    input.onAirCount + input.live + input.vod + input.series + catalog
  );
}