import { formatXmltvTimestamp } from "@/lib/epg-benchmark-fixture";

/** Regression XMLTV ids (epg.pw-style numerics). */
export const GUIDE_FIXTURE_CHANNELS = {
  hboEast: "464745",
  cnnUsa: "464746",
  espnHd: "464747",
  foxNews: "464748",
  providerIdOnly: "464749",
} as const;

export function buildGuideCoverageRegressionXmltv(nowSec: number): string {
  const start = formatXmltvTimestamp(nowSec - 300);
  const stop = formatXmltvTimestamp(nowSec + 7200);
  const startLater = formatXmltvTimestamp(nowSec + 86_500);
  const stopLater = formatXmltvTimestamp(nowSec + 90_000);

  return `<?xml version="1.0"?><tv>
<channel id="${GUIDE_FIXTURE_CHANNELS.hboEast}"><display-name>HBO East HD</display-name></channel>
<channel id="${GUIDE_FIXTURE_CHANNELS.cnnUsa}"><display-name>CNN USA HD</display-name></channel>
<channel id="${GUIDE_FIXTURE_CHANNELS.espnHd}"><display-name>ESPN HD</display-name></channel>
<channel id="${GUIDE_FIXTURE_CHANNELS.foxNews}"><display-name>Fox News Channel HD</display-name></channel>
<channel id="${GUIDE_FIXTURE_CHANNELS.providerIdOnly}"><display-name>Unused guide row</display-name></channel>
<programme channel="${GUIDE_FIXTURE_CHANNELS.hboEast}" start="${start}" stop="${stop}"><title>Westworld</title></programme>
<programme channel="${GUIDE_FIXTURE_CHANNELS.cnnUsa}" start="${start}" stop="${stop}"><title>CNN Newsroom</title></programme>
<programme channel="${GUIDE_FIXTURE_CHANNELS.foxNews}" start="${startLater}" stop="${stopLater}"><title>Late show</title></programme>
</tv>`;
}