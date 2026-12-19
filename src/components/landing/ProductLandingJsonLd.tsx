type ProductLandingJsonLdProps = {
  graphs: readonly Record<string, unknown>[];
};

export function ProductLandingJsonLd({ graphs }: ProductLandingJsonLdProps) {
  return (
    <>
      {graphs.map((graph, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
        />
      ))}
    </>
  );
}