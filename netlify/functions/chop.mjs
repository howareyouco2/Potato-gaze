// 2026-12-28 鹹蔬雞加工室（冷凍部門之光榜單）。資料都放在 ch/ 底下，跟釣魷魚同一套做法。
// GET ?limit=10：本月分數最高的前幾名（每台裝置只留最好的一筆，同分先到的在前面）。
// POST {start:1}：開工領號碼牌。POST {token, log, sec, name, pid}：收工交成績，分數由這裡照刀數重算。
// log 每一刀一個字：1 歪掉 2 不錯 3 漂亮、x 切到沒點的、m 卡到砧板；出單是 a/b/c（加 3/4/5 分）。
import { randomUUID } from "node:crypto";
import { json, store, cleanName, twDate, twMonth } from "../lib/board.mjs";

const pad = (n, w) => String(n).padStart(w, "0");

async function top(st, month, n) {
  const { blobs } = await st.list({ prefix: `ch/m/${month}/` });
  const keys = blobs.map((b) => b.key).sort();
  const rows = await Promise.all(keys.slice(0, n).map((k) => st.get(k, { type: "json" })));
  const tot = await st.get(`ch/t/${month}`, { type: "json" }).catch(() => null);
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
      await st.setJSON("ch/r/" + token, { t: now, used: false });
      try { const k = `ch/t/${month}`, t = await st.get(k, { type: "json" }); await st.setJSON(k, { n: ((t && t.n) || 0) + 1 }); } catch (_) {}
      return json({ token });
    }
    const token = String(b.token || "").replace(/\W/g, "").slice(0, 40);
    if (!token) return json({ error: "這局沒有號碼牌" }, 400);
    const run = await st.get("ch/r/" + token, { type: "json" });
    if (!run || now - run.t > 2 * 3600 * 1000) return json({ error: "號碼牌過期了" }, 400);
    if (run.used) return json({ error: "這局已經登記過了" }, 400);
    const sec = Number(b.sec);
    if (!(sec >= 2 && sec <= 50) || now - run.t < (sec - 1.5) * 1000) return json({ error: "時間對不上" }, 400);
    const pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32);
    if (pid.length < 8) return json({ error: "pid" }, 400);
    const log = String(b.log || ""), bad = () => json({ error: "這局資料不完整" }, 400);
    if (!/^[123xmabc]*$/.test(log) || log.length > 260 || log.length > sec / 0.16 + 4) return bad();
    let p = 0, n = 0, run3 = 0, cut = 0;   // n：出單數；run3：連續漂亮；cut：這張單切了幾刀
    const size = () => Math.min(5, 2 + (n >= 1) + (n >= 3) + (n >= 5));
    for (const c of log) {
      if (c === "m") run3 = 0;
      else if (c === "x") { run3 = 0; p = Math.max(0, p - 2); }
      else if (c === "a" || c === "b" || c === "c") { if (cut !== size()) return bad(); p += c === "a" ? 3 : c === "b" ? 4 : 5; n++; cut = 0; }
      else { if (++cut > size()) return bad(); run3 = c === "3" ? run3 + 1 : 0; p += +c * (run3 >= 3 ? 2 : 1); }
    }
    if (n > 24) return bad();
    if (!p) return json({ error: "這局 0 分，不用登記" }, 400);
    await st.setJSON("ch/r/" + token, { ...run, used: true });
    const { name, renamed } = cleanName(b.name);
    const pk = `ch/p/${month}/${pid}`, prev = await st.get(pk, { type: "json" });
    let k = prev && prev.k, improved = false;
    if (!prev || p > prev.p) {
      if (prev && prev.k) await st.delete(`ch/m/${month}/${prev.k}`);
      k = `${pad(9999 - p, 4)}-${pad(now, 14)}-${pid}`;
      const rec = { name, p, n, date: twDate(now), k };
      await st.setJSON(`ch/m/${month}/${k}`, rec);
      await st.setJSON(pk, rec);
      improved = true;
    } else if (b.own && !renamed && prev.name !== name) {   // 12/28 沒破紀錄，但這次自己填了名字：把榜上系統發的名字換掉
      const rec = { ...prev, name };
      await st.setJSON(`ch/m/${month}/${prev.k}`, rec); await st.setJSON(pk, rec);
    }
    const t = await top(st, month, 10);
    const rank = t.keys.filter((x) => x.slice(x.lastIndexOf("/") + 1) < k).length + 1;
    return json({ ok: true, name, renamed, improved, rank, best: improved ? p : prev.p, list: t.list, total: t.total });
  } catch (_) {
    return json({ error: "排行榜忙線中，等一下再試" }, 503);
  }
};

export const config = { path: "/api/chop" };
