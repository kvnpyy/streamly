export function SearchCatalogOnlyLiveHint() {
  return (
    <p
      data-search-catalog-only-hint
      className="text-xs text-(--text-muted) rounded-lg border border-(--line) bg-(--bg-2)/60 px-3 py-2"
    >
      Live channel and TV guide matches need an IPTV provider. Catalog movie and
      series results are below.
    </p>
  );
}