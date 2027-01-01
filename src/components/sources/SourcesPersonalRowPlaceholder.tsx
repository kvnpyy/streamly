/** Skeleton shelf row — matches MediaShelf + horizontal cards footprint. */
export function SourcesPersonalRowPlaceholder({
  titleWidth = "w-44",
}: {
  titleWidth?: string;
}) {
  return (
    <div className="space-y-3" aria-hidden>
      <div className={`h-5 ${titleWidth} rounded-md skeleton`} />
      <div className="flex gap-3 overflow-hidden pb-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="shrink-0 w-[clamp(6.75rem,30vw,10rem)] max-sm:w-[30vw] max-sm:min-w-[6.5rem] max-sm:max-w-[7.25rem] aspect-[2/3] rounded-xl skeleton"
          />
        ))}
      </div>
    </div>
  );
}