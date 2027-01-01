/** Pick a TMDB `t/p` profile so mobile heroes are not original-sized. */
export function tmdbProfileForHeroViewport(viewportWidth: number): "w780" | "w1280" {
  return viewportWidth <= 640 ? "w780" : "w1280";
}

export function tmdbSizedImageUrl(
  raw: string,
  profile: "w780" | "w1280" | "original" = "w780"
): string {
  const t = raw.trim();
  if (!t.includes("image.tmdb.org")) return t;
  if (profile === "original") return t;
  return t.replace(/\/t\/p\/[^/]+\//, `/t/p/${profile}/`);
}