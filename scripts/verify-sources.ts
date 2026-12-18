import { DEFAULT_NEWS_PIPELINE_SOURCES } from "../lib/pipeline/sources";
import { isAllowedByRobotsTxt, parseOfficialPortalHtml, parseRssOrAtom } from "../lib/pipeline/parsers";

async function main() {
  console.log("Memeriksa 5 sumber berita & robots.txt...\n");
  for (const spec of DEFAULT_NEWS_PIPELINE_SOURCES) {
    const u = new URL(spec.feed_url);
    let robotsStatus = "N/A";
    let robotsAllowed = true;
    try {
      const rRes = await fetch(`${u.origin}/robots.txt`, {
        headers: { "User-Agent": "WakilKita-Bot/1.0 (+https://wakilkita.id)" },
        signal: AbortSignal.timeout(6000),
      });
      robotsStatus = `HTTP ${rRes.status}`;
      if (rRes.ok) {
        const txt = await rRes.text();
        robotsAllowed = isAllowedByRobotsTxt(txt, u.pathname || "/");
      }
    } catch (e) {
      robotsStatus = e instanceof Error ? e.message : "error";
    }

    let feedStatus = "error";
    let count = 0;
    try {
      const fRes = await fetch(spec.feed_url, {
        headers: {
          "User-Agent": "WakilKita-Bot/1.0 (+https://wakilkita.id)",
          Accept: "application/rss+xml, application/xml, text/xml, text/html;q=0.9",
        },
        signal: AbortSignal.timeout(10000),
      });
      feedStatus = `HTTP ${fRes.status}`;
      if (fRes.ok) {
        const body = await fRes.text();
        const isXml = /<rss\b|<feed\b|<channel\b/i.test(body.slice(0, 1200));
        const items = isXml
          ? parseRssOrAtom(body, spec.feed_url)
          : parseOfficialPortalHtml(body, spec.feed_url);
        count = items.length;
      }
    } catch (e) {
      feedStatus = e instanceof Error ? e.message : "error";
    }

    console.log(
      `${spec.name.padEnd(18)} | feed=${feedStatus.padEnd(10)} items=${String(count).padStart(2)} | robots=${robotsStatus.padEnd(9)} allowed=${robotsAllowed}`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
