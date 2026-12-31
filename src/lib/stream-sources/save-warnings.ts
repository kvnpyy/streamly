import type { AdminStreamSource } from "@/lib/stream-sources/types";

function hostOf(template: string): string | null {
  const probe = template
    .replaceAll("{tmdbId}", "550")
    .replaceAll("{imdbId}", "tt0000001")
    .replaceAll("{season}", "1")
    .replaceAll("{episode}", "1");
  try {
    return new URL(probe).hostname;
  } catch {
    return null;
  }
}

function isBareIp(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("[");
}

export function streamSourceSaveWarnings(
  source: Pick<AdminStreamSource, "protocol" | "baseUrl"> &
    Partial<AdminStreamSource>,
  opts: { siteIsHttps: boolean }
): string[] {
  const warnings: string[] = [];
  if (source.protocol === "json_template") {
    const joined = `${source.baseUrl ?? ""} ${source.streamUrlTemplate ?? ""}`;
    if (/\/embed\//i.test(joined)) {
      warnings.push(
        "This URL contains /embed/, which looks like an embed player page. Consider switching the type to Embed player."
      );
    }
  }
  if (source.protocol === "embed_player" && opts.siteIsHttps) {
    const templates = [
      source.embedMovieUrlTemplate,
      source.embedTvUrlTemplate,
    ].filter((t): t is string => Boolean(t?.trim()));
    const insecure = templates.some((t) => /^\s*http:\/\//i.test(t));
    const bareIp = templates.some((t) => {
      const host = hostOf(t.trim());
      return host != null && isBareIp(host);
    });
    if (insecure) {
      warnings.push(
        "This embed uses http://. Streamly is served over HTTPS, so browsers block it as mixed content. Serve the embed over HTTPS."
      );
    }
    if (bareIp) {
      warnings.push(
        "This embed uses a bare IP address, which usually has no valid HTTPS certificate, so browsers block it (mixed content or certificate errors). Use an HTTPS hostname."
      );
    }
  }
  return warnings;
}
