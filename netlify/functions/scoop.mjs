// 2026-12-26 貓砂小遊戲（鏟屎官排行榜）。跟主遊戲排行榜分開，資料都放在 sc/ 底下。
// GET ?limit=20：本月前幾名（每台裝置只留最好的一筆）。
// POST {start:1}：倒數時領號碼牌。POST {token, ms, pen, board, buries, scoops, name, pid}：玩完交成績。
import { randomUUID } from "node:crypto";
import { json, store, cleanName, twDate, twMonth } from "../lib/board.mjs";

const MIN_MS = 8 * 1000, MAX_MS = 30 * 60 * 1000, SLACK = 3000;
const pad = (n, w) => String(n).padStart(w, "0");

async function top(st, month, n) {
  const { blobs } = await st.list({ prefix: `sc/m/${month}/` });
  const keys = blobs.map((b) => b.key).sort();
  const rows = await Promise.all(keys.slice(0, n).map((k) => st.get(k, { type: "json" })));
  return { list: rows.filter(Boolean).map((r) => ({ name: r.name, ms: r.ms, date: r.date })), keys };
}

export default async (req) => {
  const st = store(), now = Date.now(), month = twMonth(now);
  if (req.method === "GET") {
    const n = Math.max(1, Math.min(20, +new URL(req.url).searchParams.get("limit") || 5));
    try { return json({ list: (await top(st, month, n)).list }); } catch (_) { return json({ error: "store" }, 503); }
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const raw = await req.text();
  if (raw.length > 2000) return json({ error: "too big" }, 413);
  let b;
  try { b = JSON.parse(raw); } catch (_) { return json({ error: "資料格式不對" }, 400); }
  try {
    if (b.start) {
      const token = randomUUID().replace(/-/g, "");
      await st.setJSON("sc/r/" + token, { t: now, used: false });
      return json({ token });
    }
    const token = String(b.token || "").replace(/\W/g, "").slice(0, 40);
    if (!token) return json({ error: "這局沒有號碼牌" }, 400);
    const run = await st.get("sc/r/" + token, { type: "json" });
    if (!run) return json({ error: "號碼牌過期了" }, 400);
    if (run.used) return json({ error: "這局已經登記過了" }, 400);
    if (now - run.t > 2 * 3600 * 1000) return json({ error: "號碼牌過期了" }, 400);
    const ms = Math.round(Number(b.ms) || 0), pen = Math.max(0, Math.min(600, Math.round(Number(b.pen) || 0)));
    const board = Math.round(Number(b.board)), flip = Math.round(Number(b.flip) || 0), buries = Math.round(Number(b.buries)), scoops = Math.round(Number(b.scoops));
    if (!(ms >= MIN_MS && ms <= MAX_MS)) return json({ error: "時間不合理" }, 400);
    if (ms - pen * 1000 > now - run.t + SLACK) return json({ error: "時間對不上" }, 400);
    if (buries !== 6 || !(scoops >= 12) || !(board >= 0 && board <= 7) || !(flip >= 0 && flip <= 3)) return json({ error: "這局資料不完整" }, 400);
    await st.setJSON("sc/r/" + token, { ...run, used: true });
    const pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32);
    if (pid.length < 8) return json({ error: "pid" }, 400);
    const { name, renamed } = cleanName(b.name);
    const pk = `sc/p/${month}/${pid}`, prev = await st.get(pk, { type: "json" });
    let k = prev && prev.k, improved = false;
    if (!prev || ms < prev.ms) {
      if (prev && prev.k) await st.delete(`sc/m/${month}/${prev.k}`);
      k = `${pad(ms, 9)}-${pid}`;
      const rec = { name, ms, board, flip, pen, date: twDate(now), k };
      await st.setJSON(`sc/m/${month}/${k}`, rec);
      await st.setJSON(pk, rec);
      improved = true;
    }
    const t = await top(st, month, 20);
    const rank = t.keys.filter((x) => x.slice(x.lastIndexOf("/") + 1) < k).length + 1;
    return json({ ok: true, name, renamed, improved, rank, best: improved ? ms : prev.ms, list: t.list });
  } catch (_) {
    return json({ error: "排行榜忙線中，等一下再試" }, 503);
  }
};

export const config = { path: "/api/scoop" };
