// 2026-12-30 真魷味釣場（天才小釣手榜單，新玩法）。資料都放在 f2/ 底下，舊的釣魷魚成績還在 fi/，沒有刪。
// GET ?limit=10：本月總分最高的前幾名（每台裝置只留最好的一筆）。
// POST {start:1}：開始領號碼牌。POST {token, p, w, n, sec, name, own, pid}：收攤交成績。
// 裝備卡有隨機加成，後端算不出精確值，所以只擋不可能的成績（時間、件數、每竿分數上限）。
import { randomUUID } from "node:crypto";
import { json, store, cleanName, twDate, twMonth } from "../lib/board.mjs";

const pad = (n, w) => String(n).padStart(w, "0"), MAX = 9999999999;
const okRun = (p, w, n, sec) => [p, w, n].every(Number.isSafeInteger) && w >= 1 && w <= 200 && p >= 0 && p <= Math.min(MAX, 150 * w * Math.pow(1.25, w)) && n >= 0 && n <= sec / 0.5 + 10 && w <= sec / 2 + 1;

async function top(st, month, n) {
  const { blobs } = await st.list({ prefix: `f2/m/${month}/` });
  const keys = blobs.map((b) => b.key).sort();
  const rows = await Promise.all(keys.slice(0, n).map((k) => st.get(k, { type: "json" })));
  const tot = await st.get(`f2/t/${month}`, { type: "json" }).catch(() => null);
  return { list: rows.filter(Boolean).map((r) => ({ name: r.name, p: r.p, w: r.w, n: r.n, date: r.date })), keys, total: (tot && tot.n) || 0 };
}

export default async (req) => {
  const st = store(), now = Date.now(), month = twMonth(now);
  if (req.method === "GET") {
    const n = Math.max(1, Math.min(20, +new URL(req.url).searchParams.get("limit") || 10));
    try { const t = await top(st, month, n); return json({ list: t.list, total: t.total }); } catch (_) { return json({ error: "store" }, 503); }
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const raw = await req.text();
  if (raw.length > 2000) return json({ error: "too big" }, 413);
  let b;
  try { b = JSON.parse(raw); } catch (_) { return json({ error: "資料格式不對" }, 400); }
  if (!b || typeof b !== "object") return json({ error: "資料格式不對" }, 400);
  try {
    if (b.start) {
      const token = randomUUID().replace(/-/g, "");
      await st.setJSON("f2/r/" + token, { t: now, used: false });
      try { const k = `f2/t/${month}`, t = await st.get(k, { type: "json" }); await st.setJSON(k, { n: ((t && t.n) || 0) + 1 }); } catch (_) {}
      return json({ token });
    }
    const token = String(b.token || "").replace(/\W/g, "").slice(0, 40);
    if (!token) return json({ error: "這局沒有號碼牌" }, 400);
    const run = await st.get("f2/r/" + token, { type: "json" });
    if (!run || now - run.t > 24 * 3600 * 1000) return json({ error: "號碼牌過期了" }, 400);
    if (run.used) return json({ error: "這局已經登記過了" }, 400);
    const [p, w, n, sec] = [b.p, b.w, b.n, b.sec].map(Number);
    if (!(sec >= 3 && sec <= 86400) || now - run.t < (sec - 2) * 1000) return json({ error: "時間對不上" }, 400);
    if (!okRun(p, w, n, sec)) return json({ error: "這局資料不完整" }, 400);
    if (!p) return json({ error: "0 分，再試一次吧" }, 400);
    const pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32);
    if (pid.length < 8) return json({ error: "pid" }, 400);
    await st.setJSON("f2/r/" + token, { ...run, used: true });
    const { name, renamed } = cleanName(b.name);
    const pk = `f2/p/${month}/${pid}`, prev = await st.get(pk, { type: "json" });
    let key = prev && prev.k, improved = false;
    if (!prev || p > prev.p) {
      if (prev && prev.k) await st.delete(`f2/m/${month}/${prev.k}`);
      key = `${pad(MAX - p, 10)}-${pad(now, 14)}-${pid}`;
      const rec = { name, p, w, n, date: twDate(now), k: key };
      await st.setJSON(`f2/m/${month}/${key}`, rec); await st.setJSON(pk, rec); improved = true;
    } else if (b.own && !renamed && prev.name !== name) {
      const rec = { ...prev, name }; await st.setJSON(`f2/m/${month}/${prev.k}`, rec); await st.setJSON(pk, rec);
    }
    const t = await top(st, month, 10);
    const rank = t.keys.filter((x) => x.slice(x.lastIndexOf("/") + 1) < key).length + 1;
    return json({ ok: true, name, renamed, improved, rank, best: improved ? p : prev.p, list: t.list, total: t.total });
  } catch (_) {
    return json({ error: "排行榜忙線中，等一下再試" }, 503);
  }
};

export const config = { path: "/api/fish2" };
