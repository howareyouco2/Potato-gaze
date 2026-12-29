// 2026-12-29 袋我走（一袋宗師榜單）。資料都放在 bg/ 底下，跟釣魷魚、加工室同一套做法。
// GET ?limit=10：本月金額最高的前幾名（每台裝置只留最好的一筆）。
// POST {start:1}：開局領號碼牌。POST {token, p, sec, n, served, mx, name, own, pid}：一局結束交成績。
// 金額有很多隨機加成，後端算不出精確值，所以只擋不可能的成績（時間、丟的數量、金額上限）。
import { randomUUID } from "node:crypto";
import { json, store, cleanName, twDate, twMonth } from "../lib/board.mjs";

const pad = (n, w) => String(n).padStart(w, "0"), MAX = 99999999, BIG = 9e15;
// 2026-12-30：玩家塞到百億被擋。升級會互相相乘，所以上限改用「每一次合成都拿到最高加成」去算，不再寫死一億。
const cap = (n, served) => n * (5100 * (1 + 0.09 * served) * (1 + 0.1 * n) * (1 + 1.25 * n) + 4000);
const okRun = (p, n, served, mx, sec) => [p, n, served, mx].every(Number.isSafeInteger) && p % 10 === 0 && p >= 0 && p < BIG && n >= 1 && n <= sec / 0.4 + 2 && served >= 0 && served <= n && mx >= 0 && mx <= 9 && p <= cap(n, served);
const oldOk = (p, n, sec) => p <= MAX && p <= 600 * n + 6 * n * n && sec <= 21600;   // 舊版會收的成績，不用補登
// 檔名由小排到大＝金額由大排到小。一億以上的加「-」開頭，會排在舊的數字檔名前面
const keyOf = (p, now, pid) => `${p > MAX ? "-" + pad(BIG - p, 16) : pad(MAX - p, 8)}-${pad(now, 14)}-${pid}`;

async function top(st, month, n) {
  const { blobs } = await st.list({ prefix: `bg/m/${month}/` });
  const keys = blobs.map((b) => b.key).sort();
  const rows = await Promise.all(keys.slice(0, n).map((k) => st.get(k, { type: "json" })));
  const tot = await st.get(`bg/t/${month}`, { type: "json" }).catch(() => null);
  return { list: rows.filter(Boolean).map((r) => ({ name: r.name, p: r.p, n: r.n, mx: r.mx, date: r.date })), keys, total: (tot && tot.n) || 0 };
}

async function put(st, month, now, b, p, n, mx, pid) {   // 每台裝置每月只留最好的一筆
  const { name, renamed } = cleanName(b.name);
  const pk = `bg/p/${month}/${pid}`, prev = await st.get(pk, { type: "json" });
  let k = prev && prev.k, improved = false;
  if (!prev || p > prev.p) {
    if (prev && prev.k) await st.delete(`bg/m/${month}/${prev.k}`);
    k = keyOf(p, now, pid);
    const rec = { name, p, n, mx, date: twDate(now), k };
    await st.setJSON(`bg/m/${month}/${k}`, rec);
    await st.setJSON(pk, rec);
    improved = true;
  } else if (b.own && !renamed && prev.name !== name) {   // 沒破紀錄，但這次自己填了名字：換掉系統發的
    const rec = { ...prev, name };
    await st.setJSON(`bg/m/${month}/${prev.k}`, rec); await st.setJSON(pk, rec);
  }
  const t = await top(st, month, 10);
  const rank = t.keys.filter((x) => x.slice(x.lastIndexOf("/") + 1) < k).length + 1;
  return json({ ok: true, name, renamed, improved, rank, best: improved ? p : prev.p, list: t.list, total: t.total });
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
      await st.setJSON("bg/r/" + token, { t: now, used: false });
      try { const k = `bg/t/${month}`, t = await st.get(k, { type: "json" }); await st.setJSON(k, { n: ((t && t.n) || 0) + 1 }); } catch (_) {}
      return json({ token });
    }
    if (b.fix) {   // 補登：舊版擋掉的高分（只收 12 月底以前的、舊規則真的會擋的，每台裝置一次）
      const at = Number(b.at), [p, n, served, mx, sec] = [b.p, b.n, b.served, b.mx, b.sec].map(Number), pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32);
      if (!(at > Date.parse("2026-12-29T00:00:00+08:00") && at < Date.parse("2026-12-31T00:00:00+08:00")) || month !== twMonth(at)) return json({ error: "補登過期了" }, 400);
      if (pid.length < 8 || !(sec >= 5 && sec <= 172800) || !okRun(p, n, served, mx, sec)) return json({ error: "這局資料不完整" }, 400);
      if (oldOk(p, n, sec) || await st.get("bg/fix/" + pid, { type: "json" })) return json({ error: "這局不用補登" }, 400);
      const res = await put(st, month, now, b, p, n, mx, pid);
      await st.setJSON("bg/fix/" + pid, { t: now, p });
      return res;
    }
    const token = String(b.token || "").replace(/\W/g, "").slice(0, 40);
    if (!token) return json({ error: "這局沒有號碼牌" }, 400);
    const run = await st.get("bg/r/" + token, { type: "json" });
    if (!run || now - run.t > 24 * 3600 * 1000) return json({ error: "號碼牌過期了" }, 400);
    if (run.used) return json({ error: "這局已經登記過了" }, 400);
    const sec = Number(b.sec), p = Number(b.p), n = Number(b.n), served = Number(b.served), mx = Number(b.mx);
    if (!(sec >= 5 && sec <= 86400) || now - run.t < (sec - 2) * 1000) return json({ error: "時間對不上" }, 400);
    if (!okRun(p, n, served, mx, sec)) return json({ error: "這局資料不完整" }, 400);
    if (!p) return json({ error: "這局 0 元，不用登記" }, 400);
    const pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32);
    if (pid.length < 8) return json({ error: "pid" }, 400);
    await st.setJSON("bg/r/" + token, { ...run, used: true });
    return await put(st, month, now, b, p, n, mx, pid);
  } catch (_) {
    return json({ error: "排行榜忙線中，等一下再試" }, 503);
  }
};

export const config = { path: "/api/bag" };
