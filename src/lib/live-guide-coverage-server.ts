import {
  channelHasXmltvGuideInWindow,
  type EpgLookupContext,
} from "@/lib/epg-channel-match";
import {
  getCountryIndex,
  resolveExternalEpgCountry,
  type CountryIndex,
} from "@/lib/external-epg";

export type GuideCoverageChannelInput = {
  stream_id: number;
  name: string;
  epg_channel_id?: string | null;
  tvg_id?: string | null;
  country_code?: string | null;
};

export type GuideCoverageResult = {
  withGuide: number[];
};

const HORIZON_SEC = 24 * 60 * 60;
const LOOKBACK_SEC = 120;

function ctxForChannel(ch: GuideCoverageChannelInput): EpgLookupContext {
  return {
    epgChannelId: ch.epg_channel_id,
    tvgId: ch.tvg_id,
    countryCode: ch.country_code,
  };
}

function countryForChannel(ch: GuideCoverageChannelInput): string | null {
  return resolveExternalEpgCountry(
    ch.name,
    ch.country_code,
    ch.tvg_id,
    ch.epg_channel_id
  );
}

export function computeGuideCoverageFromIndex(
  index: CountryIndex,
  channels: GuideCoverageChannelInput[],
  nowSec: number
): GuideCoverageResult {
  const fromUnix = nowSec - LOOKBACK_SEC;
  const toUnix = nowSec + HORIZON_SEC;
  const withGuide: number[] = [];
  for (const ch of channels) {
    if (
      channelHasXmltvGuideInWindow(index, ch.name, fromUnix, toUnix, ctxForChannel(ch))
    ) {
      withGuide.push(ch.stream_id);
    }
  }
  return { withGuide };
}

export async function computeGuideCoverageLive(
  channels: GuideCoverageChannelInput[],
  nowSec: number
): Promise<GuideCoverageResult> {
  const byCountry = new Map<string, GuideCoverageChannelInput[]>();
  for (const ch of channels) {
    const cc = countryForChannel(ch) ?? "US";
    const list = byCountry.get(cc);
    if (list) list.push(ch);
    else byCountry.set(cc, [ch]);
  }

  const withGuide: number[] = [];
  const fromUnix = nowSec - LOOKBACK_SEC;
  const toUnix = nowSec + HORIZON_SEC;

  for (const [cc, list] of byCountry) {
    const index = await getCountryIndex(cc);
    if (!index) continue;
    for (const ch of list) {
      if (
        channelHasXmltvGuideInWindow(
          index,
          ch.name,
          fromUnix,
          toUnix,
          ctxForChannel(ch)
        )
      ) {
        withGuide.push(ch.stream_id);
      }
    }
  }

  return { withGuide };
}