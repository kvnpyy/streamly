import "server-only";

import {
  getSiteSettingJson,
  setSiteSettingJson,
} from "@/lib/site-settings";
import type {
  AdminStreamSource,
  StreamSourceProtocol,
} from "@/lib/stream-sources/types";
import { parseHttpOrHttpsUrlTemplate } from "@/lib/stream-sources/embed-template";
import { parseAdminHttpsUrl } from "@/lib/safe-https-url";
import { randomUUID } from "node:crypto";

export const SITE_SETTING_STREAM_SOURCES = "admin_stream_sources";

type StoredStreamSources = { sources: AdminStreamSource[] };

const EMPTY: StoredStreamSources = { sources: [] };

export async function listAdminStreamSources(): Promise<AdminStreamSource[]> {
  const row = await getSiteSettingJson<StoredStreamSources>(
    SITE_SETTING_STREAM_SOURCES,
    EMPTY
  );
  const rows = Array.isArray(row)
    ? (row as unknown as AdminStreamSource[])
    : row.sources;
  if (!Array.isArray(rows)) return [];
  return [...rows]
    .filter((r) => r && typeof r === "object")
    .map(normalizeRow)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

function normalizeProtocol(raw: AdminStreamSource["protocol"]): StreamSourceProtocol {
  if (raw === "json_template") return "json_template";
  if (raw === "embed_player") return "embed_player";
  return "stremio_addon";
}

function normalizeRow(raw: AdminStreamSource): AdminStreamSource {
  const protocol = normalizeProtocol(raw.protocol);
  return {
    id: String(raw.id || randomUUID()),
    name: String(raw.name || "Source").trim().slice(0, 80),
    enabled: Boolean(raw.enabled),
    baseUrl: String(raw.baseUrl || "").trim(),
    protocol,
    streamUrlTemplate: raw.streamUrlTemplate
      ? String(raw.streamUrlTemplate).trim().slice(0, 500)
      : undefined,
    embedMovieUrlTemplate: raw.embedMovieUrlTemplate
      ? String(raw.embedMovieUrlTemplate).trim().slice(0, 500)
      : undefined,
    embedTvUrlTemplate: raw.embedTvUrlTemplate
      ? String(raw.embedTvUrlTemplate).trim().slice(0, 500)
      : undefined,
    sortOrder: Number.isFinite(raw.sortOrder) ? Math.floor(raw.sortOrder) : 0,
  };
}

export async function saveAdminStreamSources(
  sources: AdminStreamSource[]
): Promise<AdminStreamSource[]> {
  const normalized = sources.map(normalizeRow).sort((a, b) => a.sortOrder - b.sortOrder);
  await setSiteSettingJson(SITE_SETTING_STREAM_SOURCES, { sources: normalized });
  return normalized;
}

export function validateStreamSourcesPayload(
  body: unknown
): { ok: true; value: AdminStreamSource[] } | { ok: false; error: string } {
  if (!Array.isArray(body)) return { ok: false, error: "Expected an array" };
  const out: AdminStreamSource[] = [];
  for (const row of body) {
    if (!row || typeof row !== "object") {
      return { ok: false, error: "Invalid source row" };
    }
    const o = row as Record<string, unknown>;
    const name = String(o.name ?? "").trim();
    if (!name) return { ok: false, error: "Each source needs a name" };
    const protocol =
      o.protocol === "json_template"
        ? "json_template"
        : o.protocol === "embed_player"
          ? "embed_player"
          : "stremio_addon";
    const movieEmbed = String(o.embedMovieUrlTemplate ?? "").trim();
    const tvEmbed = String(o.embedTvUrlTemplate ?? "").trim();
  let baseUrl = "";
    let streamUrlTemplate: string | undefined;
    let embedMovieUrlTemplate: string | undefined;
    let embedTvUrlTemplate: string | undefined;

    if (protocol === "embed_player") {
      if (!movieEmbed || !tvEmbed) {
        return {
          ok: false,
          error: `Embed player “${name}” needs movie and TV URL templates`,
        };
      }
      const movieOk = parseHttpOrHttpsUrlTemplate(movieEmbed);
      const tvOk = parseHttpOrHttpsUrlTemplate(tvEmbed);
      if (!movieOk || !tvOk) {
        return {
          ok: false,
          error: `Embed templates for “${name}” must use http or https`,
        };
      }
      embedMovieUrlTemplate = movieOk;
      embedTvUrlTemplate = tvOk;
    } else {
      const base = parseAdminHttpsUrl(String(o.baseUrl ?? ""));
      if (!base) return { ok: false, error: `Invalid HTTPS URL for “${name}”` };
      baseUrl = base.replace(/\/+$/, "");
      const template = String(o.streamUrlTemplate ?? "").trim();
      if (protocol === "json_template") {
        if (!template.includes("{type}") || !template.includes("{id}")) {
          return {
            ok: false,
            error: `Template for “${name}” must include {type} and {id}`,
          };
        }
        streamUrlTemplate = template;
      }
    }
    out.push({
      id: String(o.id ?? randomUUID()),
      name: name.slice(0, 80),
      enabled: Boolean(o.enabled),
      baseUrl,
      protocol,
      streamUrlTemplate,
      embedMovieUrlTemplate,
      embedTvUrlTemplate,
      sortOrder: Number.isFinite(Number(o.sortOrder))
        ? Math.floor(Number(o.sortOrder))
        : out.length,
    });
  }
  return { ok: true, value: out };
}