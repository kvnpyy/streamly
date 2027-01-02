import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { getEmbedProxyJarClientVisibleCookies } from "@/lib/stream-sources/embed-proxy-cookie-jar";
import { validateUrlForSsrfProtection } from "@/lib/ssrf-protection";
import {
  EMBED_PROXY_BASE_PATH,
  buildEmbedProxyPublicUrl,
} from "@/lib/stream-sources/embed-proxy-config";
import { redactSource } from "@/lib/stream-sources/redact";

export { EMBED_PROXY_BASE_PATH, buildEmbedProxyPublicUrl as buildEmbedProxyUrl };

const DEFAULT_TOKEN_TTL_MS = 6 * 60 * 60 * 1000;
const STREAMLY_COOKIE_RE =
  /^(?:__Secure-|__Host-)?(?:next-auth|authjs|streamly|iptv)/i;
type TokenPayload = { u: string; s: string; e: number; d?: string };
type RateBucket = { count: number; resetAt: number };

const rateBuckets = new Map<string, RateBucket>();

function tokenSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "streamly-embed-proxy-dev-secret"
  );
}

function signPayload(encoded: string): string {
  return createHmac("sha256", tokenSecret()).update(encoded).digest("base64url");
}

export function createEmbedProxyToken(input: {
  userId: string;
  sourceId: string;
  directUrl?: string;
  nowMs?: number;
  ttlMs?: number;
}): string {
  const now = input.nowMs ?? Date.now();
  const ttl = input.ttlMs ?? DEFAULT_TOKEN_TTL_MS;
  const payload: TokenPayload = {
    u: input.userId,
    s: input.sourceId,
    e: Math.floor((now + ttl) / 1000),
    ...(input.directUrl ? { d: input.directUrl } : {}),
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifyEmbedProxyToken(
  token: string,
  nowMs: number = Date.now()
): { userId: string; sourceId: string; directUrl?: string } | null {
  if (!token || typeof token !== "string") return null;
  const dot = token.indexOf(".");
  if (dot <= 0 || dot === token.length - 1) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = signPayload(encoded);
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<TokenPayload>;
    if (
      typeof parsed.u !== "string" ||
      !parsed.u ||
      typeof parsed.s !== "string" ||
      !parsed.s ||
      typeof parsed.e !== "number"
    ) {
      return null;
    }
    if (parsed.e * 1000 <= nowMs) return null;
    const directUrl =
      typeof parsed.d === "string" && parsed.d.trim() ? parsed.d.trim() : undefined;
    return { userId: parsed.u, sourceId: parsed.s, ...(directUrl ? { directUrl } : {}) };
  } catch {
    return null;
  }
}

/** Signed new-tab URL: https only, origin must match an admin embed template. */
export function validateEmbedHandoffDirectUrl(
  directUrl: string | undefined,
  source: {
    embedMovieUrlTemplate?: string;
    embedTvUrlTemplate?: string;
  }
): string | null {
  if (!directUrl) return null;
  let parsed: URL;
  try {
    parsed = new URL(directUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  const origins = new Set(
    [
      extractTemplateOrigin(source.embedMovieUrlTemplate),
      extractTemplateOrigin(source.embedTvUrlTemplate),
    ].filter(Boolean) as string[]
  );
  if (!origins.has(parsed.origin)) return null;
  return parsed.href;
}

export function serializeJsonForHtmlScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function extractTemplateOrigin(template: string | undefined): string | null {
  if (!template) return null;
  const probe = template
    .trim()
    .replaceAll("{tmdbId}", "550")
    .replaceAll("{tmdb_id}", "550")
    .replaceAll("{imdbId}", "tt0000001")
    .replaceAll("{imdb_id}", "tt0000001")
    .replaceAll("{season}", "1")
    .replaceAll("{episode}", "1")
    .replaceAll("{autoplay}", "1")
    .replaceAll("{muted}", "0");
  try {
    const parsed = new URL(probe);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function clearEmbedProxyRateLimitBuckets(): void {
  rateBuckets.clear();
}

export function limitEmbedProxyRequest(
  userId: string,
  nowMs: number = Date.now()
): { ok: true } | { ok: false; retryAfterSec: number } {
  if (process.env.EMBED_PROXY_RATE_LIMIT_DISABLED === "1") {
    return { ok: true };
  }
  const windowMs = Math.max(
    10_000,
    Number.parseInt(process.env.EMBED_PROXY_RATE_WINDOW_MS || "60000", 10) || 60_000
  );
  const maxRequests = Math.max(
    1,
    Number.parseInt(process.env.EMBED_PROXY_RATE_MAX || "600", 10) || 600
  );
  let bucket = rateBuckets.get(userId);
  if (!bucket || bucket.resetAt <= nowMs) {
    bucket = { count: 0, resetAt: nowMs + windowMs };
    rateBuckets.set(userId, bucket);
  }
  if (bucket.count >= maxRequests) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - nowMs) / 1000)),
    };
  }
  bucket.count += 1;
  return { ok: true };
}

export function filterUpstreamRequestCookies(cookieHeader: string | null): string {
  if (!cookieHeader) return "";
  const kept: string[] = [];
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const name = trimmed.slice(0, eq).trim();
    if (STREAMLY_COOKIE_RE.test(name)) continue;
    kept.push(trimmed);
  }
  return kept.join("; ");
}

export function rewriteUpstreamSetCookie(
  setCookie: string,
  isHttps: boolean
): string {
  const cleaned = setCookie
    .replace(/;\s*Domain=[^;]*/gi, "")
    .replace(/;\s*Path=[^;]*/gi, "")
    .replace(/;\s*SameSite=[^;]*/gi, "")
    .replace(/;\s*Secure/gi, "");
  return `${cleaned}; Path=${EMBED_PROXY_BASE_PATH}/; SameSite=Lax${isHttps ? "; Secure" : ""}`;
}

export function buildProxyBootstrapScript(
  proxyPrefix: string,
  seedCookies: Record<string, string> = {}
): string {
  const p = JSON.stringify(proxyPrefix);
  const jarPath = JSON.stringify(`${proxyPrefix}/_jar`);
  const csSeed = JSON.stringify(seedCookies);
  return [
    "<script>(function(){",
    `var P=${p};var J=${jarPath};var CS=Object.assign({},${csSeed});`,
    "function jarSync(){var p=[];for(var k in CS){if(Object.prototype.hasOwnProperty.call(CS,k))p.push(k+'='+CS[k]);}var b=p.join('; ');try{fetch(J,{method:'POST',credentials:'same-origin',headers:{'content-type':'text/plain;charset=UTF-8'},body:b});}catch(e){}}",
    "function jarPut(s){var i=s.indexOf('=');if(i<=0)return;var n=s.slice(0,i).trim();var r=s.slice(i+1);var j=r.indexOf(';');var v=j>=0?r.slice(0,j):r;v=v.trim();if(/;\\s*max-age=\\s*0\\b/i.test(s)||v==='')delete CS[n];else CS[n]=v;jarSync();}",
    "var dCookie=Object.getOwnPropertyDescriptor(Document.prototype,'cookie')||Object.getOwnPropertyDescriptor(HTMLDocument.prototype,'cookie');",
    "if(dCookie&&dCookie.configurable){Object.defineProperty(Document.prototype,'cookie',{configurable:true,enumerable:dCookie.enumerable,get:function(){var p=[];for(var k in CS){if(Object.prototype.hasOwnProperty.call(CS,k))p.push(k+'='+CS[k]);}return p.join('; ');},set:function(v){if(typeof v==='string')jarPut(v);}});}",
    "function rw(u){",
    'if(typeof u!=="string")return u;',
    'if(u.startsWith(P+"/")||u===P)return u;',
    'if(u.startsWith("/")&&!u.startsWith("//"))return P+u;',
    'if(u.startsWith("https://")&&!u.startsWith(location.origin+"/")){',
    "try{var h=new URL(u).hostname;",
    'if(h.indexOf("tmdb.org")<0&&h.indexOf("themoviedb.org")<0&&h.indexOf("gstatic.com")<0&&h.indexOf("googleapis.com")<0&&h.indexOf("google.com")<0){',
    'if(u.indexOf("/hls/")>=0||u.indexOf(".m3u8")>=0||u.indexOf(".mpd")>=0||u.indexOf(".m4s")>=0||u.indexOf("/v4/media")>=0)return P+"/_ext?u="+encodeURIComponent(u);',
    "}}catch{}}",
    'if(u.startsWith(location.origin+"/")){var rest=u.slice(location.origin.length);if(!rest.startsWith(P+"/"))return location.origin+P+rest;}',
    "return u;}",
    "var ofetch=window.fetch;",
    'window.fetch=function(input,init){if(typeof input==="string")input=rw(input);else if(input instanceof Request){var nu=rw(input.url);if(nu!==input.url)input=new Request(nu,input);}else if(input&&typeof input==="object"&&"href"in input){input=rw(String(input.href));}return ofetch.call(this,input,init);};',
    "var oxhr=XMLHttpRequest.prototype.open;",
    'XMLHttpRequest.prototype.open=function(m,u){var a=Array.prototype.slice.call(arguments);if(typeof u==="string")a[1]=rw(u);return oxhr.apply(this,a);};',
    "var OW=window.Worker;",
    'if(OW){window.Worker=function(u,o){return new OW(typeof u==="string"?rw(u):u,o);};window.Worker.prototype=OW.prototype;}',
    "function pp(pr,k){var d=Object.getOwnPropertyDescriptor(pr,k);if(!d||!d.set)return;Object.defineProperty(pr,k,{configurable:true,enumerable:d.enumerable,get:d.get,set:function(v){return d.set.call(this,typeof v==='string'?rw(v):v);}});}",
    'pp(HTMLScriptElement.prototype,"src");pp(HTMLLinkElement.prototype,"href");pp(HTMLImageElement.prototype,"src");pp(HTMLMediaElement.prototype,"src");',
    "function nav(u){return typeof u==='string'?rw(u):u;}",
    'var L=window.Location&&window.Location.prototype;',
    "if(L){var oA=L.assign,oR=L.replace;",
    'L.assign=function(u){return oA.call(this,nav(u));};',
    'L.replace=function(u){return oR.call(this,nav(u));};',
    "var dHref=Object.getOwnPropertyDescriptor(L,'href');",
    "if(dHref&&dHref.set){Object.defineProperty(L,'href',{configurable:true,enumerable:dHref.enumerable,get:dHref.get,set:function(v){return dHref.set.call(this,nav(v));}});}",
    "}",
    "var oSet=Element.prototype.setAttribute;",
    'Element.prototype.setAttribute=function(k,v){if((k==="src"||k==="href")&&typeof v==="string")v=rw(v);return oSet.call(this,k,v);};',
    "var oGet=Element.prototype.getAttribute;",
    'Element.prototype.getAttribute=function(k){var v=oGet.call(this,k);if((k==="src"||k==="href")&&typeof v==="string"&&v.startsWith(P+"/"))return v.slice(P.length);return v;};',
    "var lastSent=-1;",
    "function emitProg(v){try{var t=v&&typeof v.currentTime==='number'?v.currentTime:0;if(t>0&&Math.abs(t-lastSent)>=1){lastSent=t;window.parent&&window.parent.postMessage({type:'streamly:progress',currentTime:t},location.origin);}}catch{}}",
    'document.addEventListener("timeupdate",function(e){emitProg(e.target);},true);',
    'document.addEventListener("playing",function(e){emitProg(e.target);},true);',
    "})();</script>",
  ].join("");
}

export function buildProxyWorkerShim(proxyPrefix: string): string {
  const p = JSON.stringify(proxyPrefix);
  return `(function(){var P=${p};function rw(u){if(typeof u!=="string")return u;if(u.startsWith(P+"/"))return u;if(u.startsWith("/")&&!u.startsWith("//"))return P+u;return u;}var of=self.fetch;if(of)self.fetch=function(i,n){if(typeof i==="string")i=rw(i);return of.call(this,i,n);};var oi=self.importScripts;if(oi)self.importScripts=function(){var a=Array.prototype.slice.call(arguments).map(rw);return oi.apply(this,a);};})();\n`;
}

export function rewriteProxiedHtml(
  html: string,
  upstreamOrigin: string,
  proxyPrefix: string,
  token?: string
): string {
  let out = html.replaceAll(upstreamOrigin, proxyPrefix);
  out = out.replace(
    /(src|href)=(["'])\/(?!\/|api\/sources\/embed-proxy\/)/gi,
    `$1=$2${proxyPrefix}/`
  );
  const seedCookies =
    token !== undefined ? getEmbedProxyJarClientVisibleCookies(token) : {};
  const bootstrap = buildProxyBootstrapScript(proxyPrefix, seedCookies);
  if (/<head\b[^>]*>/i.test(out)) {
    return out.replace(/<head\b[^>]*>/i, (m) => m + bootstrap);
  }
  return bootstrap + out;
}

export function rewriteProxiedCss(
  css: string,
  upstreamOrigin: string,
  proxyPrefix: string
): string {
  return css
    .replaceAll(upstreamOrigin, proxyPrefix)
    .replace(
      /url\((["']?)\/(?!\/|api\/sources\/embed-proxy\/)/gi,
      `url($1${proxyPrefix}/`
    );
}

export function rewriteProxiedJs(
  js: string,
  upstreamOrigin: string,
  proxyPrefix: string,
  isWorker: boolean
): string {
  const cleaned = js.replaceAll(upstreamOrigin, "");
  return isWorker ? buildProxyWorkerShim(proxyPrefix) + cleaned : cleaned;
}

export function rewriteProxiedM3u8(
  text: string,
  targetUrl: string,
  proxyPrefix: string
): string {
  const wrap = (ref: string) => {
    try {
      const abs = new URL(ref.trim(), targetUrl).href;
      return `${proxyPrefix}/_ext?u=${encodeURIComponent(abs)}`;
    } catch {
      return ref;
    }
  };
  return text
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (_, u: string) => `URI="${wrap(u)}"`);
      }
      return wrap(trimmed);
    })
    .join("\n");
}

export function parseSafeExtTargetUrl(raw: string | null): URL | null {
  if (!raw || raw.length > 2048) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  try {
    validateUrlForSsrfProtection(parsed, "stream");
  } catch {
    return null;
  }
  return parsed;
}

export function logEmbedProxyError(userId: string, reason: string): void {
  console.warn(
    JSON.stringify(
      redactSource({
        event: "embed_proxy_error",
        userId,
        reason,
      })
    )
  );
}

export function embedProxyTokenLogHash(token: string): string {
  return createHash("sha256").update(token).digest("hex").slice(0, 8);
}

export type EmbedProxyPathKind = "page" | "_ext" | "_jar" | "static";

export function shouldLogEmbedProxyUpstreamStatus(status: number): boolean {
  return status < 200 || status >= 400;
}

/** Frame / top-level navigation (not a subresource like script or image). */
export function isEmbedProxyDocumentNavigation(input: {
  secFetchDest: string | null;
  accept: string | null;
}): boolean {
  const dest = (input.secFetchDest ?? "").trim().toLowerCase();
  if (
    dest === "document" ||
    dest === "iframe" ||
    dest === "nested-navigate"
  ) {
    return true;
  }
  const accept = (input.accept ?? "").trim().toLowerCase();
  if (!accept.includes("text/html")) return false;
  if (accept.startsWith("*/*")) return false;
  return true;
}

export function shouldEmbedProxyChallengeHandoff(input: {
  isExt: boolean;
  documentNavigation: boolean;
  upstreamStatus: number;
  contentType: string;
  cfMitigated: string | null;
}): boolean {
  if (input.isExt || !input.documentNavigation) return false;
  return isEmbedProxyPageChallengeRefusal({
    upstreamStatus: input.upstreamStatus,
    pathKind: "page",
    contentType: input.contentType,
    cfMitigated: input.cfMitigated,
  });
}

/** Top-level embed HTML that the VPS cannot load (Cloudflare / edge refusal). */
export function isEmbedProxyPageChallengeRefusal(input: {
  upstreamStatus: number;
  pathKind: EmbedProxyPathKind;
  contentType: string;
  cfMitigated: string | null;
}): boolean {
  if (input.pathKind !== "page") return false;
  const mitigated = (input.cfMitigated ?? "").trim().toLowerCase();
  if (mitigated === "challenge") return true;
  const ct = input.contentType.toLowerCase();
  if (input.upstreamStatus === 403 && ct.includes("text/html")) return true;
  return false;
}

export function buildEmbedProxyChallengedHandoffHtml(sourceId: string): string {
  const json = serializeJsonForHtmlScript({ sourceId });
  return [
    "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>Loading</title>",
    `<script type="application/json" id="streamly-handoff-data">${json}</script>`,
    "</head><body><script>",
    '(function(){try{var el=document.getElementById("streamly-handoff-data");',
    'var data=JSON.parse(el.textContent);',
    'if(window.parent&&data&&typeof data.sourceId==="string"){',
    'window.parent.postMessage({type:"streamly:embed-challenged",sourceId:data.sourceId},"*");',
    "}}catch(e){}})();",
    "</script></body></html>",
  ].join("");
}

export function logEmbedProxyDirectHandoff(input: {
  userId: string;
  tokenHash: string;
  upstreamStatus: number;
  pathKind: EmbedProxyPathKind;
}): void {
  console.warn(
    JSON.stringify(
      redactSource({
        event: "embed_proxy_direct_handoff",
        userId: input.userId,
        tokenHash: input.tokenHash,
        upstreamStatus: input.upstreamStatus,
        pathKind: input.pathKind,
      })
    )
  );
}

export function logEmbedProxyUpstreamResponse(input: {
  userId: string;
  tokenHash: string;
  upstreamStatus: number;
  pathKind: EmbedProxyPathKind;
  contentType: string;
}): void {
  console.warn(
    JSON.stringify(
      redactSource({
        event: "embed_proxy_upstream",
        userId: input.userId,
        tokenHash: input.tokenHash,
        upstreamStatus: input.upstreamStatus,
        pathKind: input.pathKind,
        contentType: input.contentType,
      })
    )
  );
}
