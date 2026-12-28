// 2026-12-28 釣魷魚小遊戲（天才小釣手榜單）。跟其他排行榜分開，資料都放在 fi/ 底下。
// GET ?limit=10：本月分數最高的前幾名（每台裝置只留最好的一筆，同分先到的在前面）。
// POST {start:1}：開始時領號碼牌。POST {token, log:"s1b2g3…", lost, sec, name, pid}：釣完交成績，分數由這裡算。
// log 是依序釣到的東西＋倍數（連釣或倒影 2 倍、同時 3 倍）；lost 是馬鈴薯人撲上來時賠掉的分數。我怕怕模式不送。
import { randomUUID } from "node:crypto";
import { json, store, cleanName, twDate, twMonth } from "../lib/board.mjs";

const PTS = { s: 1, b: 3, g: 5, hat: 2, slip: 0, bag: 0 }, MAX_N = 24;
const pad = (n, w) => String(n).padStart(w, "0");

async function top(st, month, n) {
  const { blobs } = await st.list({ prefix: `fi/m/${month}/` });
  const keys = blobs.map((b) => b.key).sort();
  const rows = await Promise.all(keys.slice(0, n).map((k) => st.get(k, { type: "json" })));
  const tot = await st.get(`fi/t/${month}`, { type: "json" }).catch(() => null);
  return { list: rows.filter(Boolean).map((r) => ({ name: r.name, p: r.p, n: r.n, date: r.date })), keys, total: (tot && tot.n) || 0 };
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
      await st.setJSON("fi/r/" + token, { t: now, used: false });
      try { const k = `fi/t/${month}`, t = await st.get(k, { type: "json" }); await st.setJSON(k, { n: ((t && t.n) || 0) + 1 }); } catch (_) {}
      return json({ token });
    }
    const token = String(b.token || "").replace(/\W/g, "").slice(0, 40);
    if (!token) return json({ error: "這局沒有號碼牌" }, 400);
    const run = await st.get("fi/r/" + token, { type: "json" });
    if (!run || now - run.t > 2 * 3600 * 1000) return json({ error: "號碼牌過期了" }, 400);
    if (run.used) return json({ error: "這局已經登記過了" }, 400);
    const sec = Number(b.sec);
    if (!(sec >= 2 && sec <= 31) || now - run.t < (sec - 1.5) * 1000) return json({ error: "時間對不上" }, 400);
    const pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32);
    if (pid.length < 8) return json({ error: "pid" }, 400);
    const log = String(b.log || ""), ev = log.match(/(hat|slip|bag|s|b|g)[123]/g) || [], bad = () => json({ error: "這局資料不完整" }, 400);
    if (ev.join("") !== log || ev.length > MAX_N || ev.length > sec / 0.9 + 1) return bad();
    let p = 0, n = 0, hot = 0, squid = 0;   // hot：倒影出現後才可能拿到的分數上限
    for (const x of ev) {
      const k = x.slice(0, -1), m = +x.slice(-1), sq = k === "s" || k === "b" || k === "g";
      if (!sq && m !== 1) return bad();
      if (m === 3 && (squid < 3 || sec < 10)) return bad();       // 3 倍：先連釣 3 支，而且倒影出現了（最早第 10 秒）
      if (m === 2 && squid < 3 && sec < 10) return bad();
      p += PTS[k] * m; if (m > 1 || !sq) hot += PTS[k] * m; if (sq) { squid++; n++; }
    }
    const lost = Number(b.lost) || 0; if (!Number.isInteger(lost) || lost < 0 || lost > hot) return bad();
    p -= lost;
    if (!p) return json({ error: "這局 0 分，不用登記" }, 400);
    await st.setJSON("fi/r/" + token, { ...run, used: true });
    const { name, renamed } = cleanName(b.name);
    const pk = `fi/p/${month}/${pid}`, prev = await st.get(pk, { type: "json" });
    let k = prev && prev.k, improved = false;
    if (!prev || p > prev.p) {
      if (prev && prev.k) await st.delete(`fi/m/${month}/${prev.k}`);
      k = `${pad(9999 - p, 4)}-${pad(now, 14)}-${pid}`;
      const rec = { name, p, n, date: twDate(now), k };
      await st.setJSON(`fi/m/${month}/${k}`, rec);
      await st.setJSON(pk, rec);
      improved = true;
    } else if (b.own && !renamed && prev.name !== name) {   // 12/28 沒破紀錄，但這次自己填了名字：把榜上系統發的名字換掉
      const rec = { ...prev, name };
      await st.setJSON(`fi/m/${month}/${prev.k}`, rec); await st.setJSON(pk, rec);
    }
    const t = await top(st, month, 10);
    const rank = t.keys.filter((x) => x.slice(x.lastIndexOf("/") + 1) < k).length + 1;
    return json({ ok: true, name, renamed, improved, rank, best: improved ? p : prev.p, list: t.list, total: t.total });
  } catch (_) {
    return json({ error: "排行榜忙線中，等一下再試" }, 503);
  }
};

export const config = { path: "/api/fish" };
