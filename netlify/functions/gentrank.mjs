// 2026-12-31 Matt：牆上「紳士抽卡機排行榜」要的本週業績前 10 名、卡片收藏前 10 名，兩張都跟抽卡機網站同一份。跟抽卡機的伺服器拿，存 5 分鐘，不管多少人在看都只問一次。
import { json, store } from "../lib/board.mjs";
const SRC = "https://wondrous-torrone-51c246.netlify.app/api/board", KEY = "gr/top2", TTL = 3e5;
export default async (req) => {
  if (req.method !== "GET") return json({ error: "method" }, 405);
  const st = store(), now = Date.now(); let old = null;
  try { old = await st.get(KEY, { type: "json" }); } catch (_) {}
  if (old && now - old.t < TTL) return json(old.d);
  try {
    const r = await fetch(SRC, { method: "POST", headers: { "content-type": "application/json" }, body: "{}", signal: AbortSignal.timeout(6000) }); if (!r.ok) throw 0;
    const q = await r.json(); if (!Array.isArray(q.top)) throw 0;
    const d = { list: q.top.filter((x) => x.pt > 0).slice(0, 10).map((x) => ({ name: String(x.n || "").slice(0, 12), pt: +x.pt || 0, g: +x.g || 0, win: +x.win || 0, c: x.team && Array.isArray(x.team.c) ? x.team.c.slice(0, 3) : [] })), total: +q.n || 0,
      col: (q.lists && Array.isArray(q.lists[4]) ? q.lists[4] : []).slice(0, 10).map((x) => ({ name: String(x.n || "").slice(0, 12), n: +x.cards || 0, f: +x.foils || 0 })) };
    try { await st.setJSON(KEY, { t: now, d }); } catch (_) {}
    return json(d);
  } catch (_) { return old ? json(old.d) : json({ error: "source" }, 503); }
};
export const config = { path: "/api/gentrank" };
