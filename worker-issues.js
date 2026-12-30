// Optional relay for the start-of-career issue search. It accepts only a level, a state and place names, builds the
// question itself, and keeps answers for six hours. It cannot be used to fetch any other address.
import { read, searches, validAsk } from "./src/app/issue-query.ts";

const reply = (body, status, seconds) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": seconds ? `public, max-age=${seconds}` : "no-store", "x-content-type-options": "nosniff" } });

export async function handleIssues(request, ctx) {
  if (request.method !== "GET") return reply({ error: "Use GET." }, 405, 0);
  const from = new URL(request.url), ask = validAsk(Object.fromEntries(["level", "place", "county", "state"].map((k) => [k, from.searchParams.get(k)])));
  if (!ask) return reply({ error: "Unknown place." }, 400, 0);
  if (ask.level !== "local") ask.place = ask.county = "";
  if (ask.level === "federal") ask.state = "KS";
  const key = new Request(`${from.origin}/mandate/api/issues?${new URLSearchParams(ask)}`), store = globalThis.caches?.default, kept = await store?.match(key);
  if (kept) return kept;
  try {
    const answer = await fetch(searches(ask)[0], { signal: AbortSignal.timeout(12000), headers: { accept: "application/json" } });
    if (!answer.ok) throw new Error(`status ${answer.status}`);
    const list = read(await answer.text(), ask);
    // A thin answer is handed back as a failure, so the game asks again with a wider search.
    if (list.length < 5) return reply({ error: "Too little news." }, 404, 0);
    const out = reply({ articles: list.map((h) => ({ title: h.title, url: h.url, domain: h.site, seendate: h.date })) }, 200, 21600), save = store?.put(key, out.clone());
    if (save) { if (ctx?.waitUntil) ctx.waitUntil(save); else await save; }
    return out;
  } catch {
    return reply({ error: "The news service did not answer." }, 502, 0);
  }
}
