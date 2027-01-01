// 2027-01-01 廁所大亂鬥排行榜。資料都放在 br/ 底下。
// GET ?limit=10：本月榜；加 &day=1：今天的同題榜。每台裝置只留最好的一筆。
// POST {fix:1, s, f, name, own, pid}：補登第一版誤擋的成績（只到 2027-01-08），一律做記號 q:2。
// POST {start:1, day}：開打領號碼牌（一般 30 天內有效，可以隔天接著打；同題 2 天）。POST {token, s, f, k, c, sec, name, own, pid}：交成績。
// 真的打出來的高分不能刪：可疑的只做記號（q:1），只有根本不可能的資料才退件。
import { randomUUID } from "node:crypto";
import { json, store, cleanName, twDate, twMonth } from "../lib/board.mjs";

const pad = (n, w) => String(n).padStart(w, "0"), MAX = 99999999, TOP = 99999999999, DAY = 864e5;
// 本月榜：先比打到第幾場，同場次再比分數。今日同題：比分數。同分先到的在前面
const val = (s, f, day) => day ? s : f * 1e8 + s;
// 分數＝每贏一場 場次×300＋最多 660、打斷大招每次最多 30、賣掉一包 8～38（頭目再加 300）、拆掉一座 150
// 2027-01-01 18:39 Matt 打完被擋：第一版漏算賣零食和拆箱子，真的成績也被退。現在 cap 只用來做記號，超過兩倍多才算不可能
const cap = (f, c, k) => 150 * f * (f + 1) + 660 * f + 30 * c + 38 * k + 300 * (f + 3) + 450 * (f + 2);
const okRun = (s, f, k, c, sec) => [s, f, k, c, sec].every(Number.isSafeInteger) && s >= 0 && s < MAX && f >= 1 && f <= 500 && k >= 0 && k <= 1e6 && c >= 0 && c <= 1e5 && sec >= 0 && s <= cap(f, c, k) * 2 + 20000;

async function top(st, base, n) {
  const { blobs } = await st.list({ prefix: base });
  const keys = blobs.map((b) => b.key).sort(), rows = await Promise.all(keys.slice(0, n).map((k) => st.get(k, { type: "json" })));
  return { list: rows.filter(Boolean).map((r) => ({ name: r.name, s: r.s, f: r.f, date: r.date })), keys, total: keys.length };
}

export default async (req) => {
  const st = store(), now = Date.now();
  if (req.method === "GET") {
    const u = new URL(req.url).searchParams, n = Math.max(1, Math.min(20, +u.get("limit") || 10));
    try { const t = await top(st, u.get("day") ? `br/d/${twDate(now)}/` : `br/m/${twMonth(now)}/`, n); return json({ list: t.list, total: t.total }); } catch (_) { return json({ error: "store" }, 503); }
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
      await st.setJSON("br/r/" + token, { t: now, d: b.day ? twDate(now) : "", used: false });
      return json({ token });
    }
    if (b.fix) {
      const [s, f] = [b.s, b.f].map(Number), pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32);
      if (now > Date.parse("2027-01-09T00:00:00+08:00") || pid.length < 8 || !okRun(s, f, f * 45, f * 15, 0)) return json({ error: "補登不了" }, 400);
      const per = "2027-01", pk = `br/p/${per}/${pid}`, prev = await st.get(pk, { type: "json" }), v = val(s, f, 0);
      if (prev && prev.p >= v) return json({ ok: true, improved: false });
      const { name } = cleanName(b.name), key = `${pad(TOP - v, 11)}-${pad(now, 14)}-${pid}`, rec = { name, p: v, s, f, n: 0, c: 0, sec: 0, date: twDate(now), k: key, q: 2 };
      await st.setJSON(`br/m/${per}/${key}`, rec); await st.setJSON(pk, rec); if (prev && prev.k) await st.delete(`br/m/${per}/${prev.k}`);
      return json({ ok: true, improved: true });
    }
    const token = String(b.token || "").replace(/\W/g, "").slice(0, 40);
    if (!token) return json({ error: "這輪沒有號碼牌" }, 400);
    const run = await st.get("br/r/" + token, { type: "json" });
    if (!run || now - run.t > (run.d ? 2 : 30) * DAY) return json({ error: "號碼牌過期了" }, 400);
    if (run.used) return json({ error: "這輪已經登記過了" }, 400);
    const [s, f, k, c, sec] = [b.s, b.f, b.k, b.c, b.sec].map(Number);
    if (!okRun(s, f, k, c, sec)) return json({ error: "這輪資料不完整" }, 400);
    const pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32);
    if (pid.length < 8) return json({ error: "pid" }, 400);
    await st.setJSON("br/r/" + token, { ...run, used: true });
    const odd = (now - run.t) / 1000 < sec * 0.9 - 5 || sec < (f - 1) * 15 || c > sec || s > cap(f, c, k) ? 1 : 0;
    const { name, renamed } = cleanName(b.name), per = run.d || twMonth(now), P = run.d ? "br/dp/" : "br/p/", M = run.d ? "br/d/" : "br/m/";
    const pk = `${P}${per}/${pid}`, prev = await st.get(pk, { type: "json" });
    let key = prev && prev.k, improved = false;
    const v = val(s, f, run.d);
    if (!prev || v > prev.p) {
      key = `${pad(TOP - v, 11)}-${pad(now, 14)}-${pid}`;
      const rec = { name, p: v, s, f, n: k, c, sec, date: twDate(now), k: key, ...(odd ? { q: 1 } : {}) };
      await st.setJSON(`${M}${per}/${key}`, rec); await st.setJSON(pk, rec); if (prev && prev.k) await st.delete(`${M}${per}/${prev.k}`); improved = true;
    } else if (b.own && !renamed && prev.name !== name) {
      const rec = { ...prev, name }; await st.setJSON(`${M}${per}/${prev.k}`, rec); await st.setJSON(pk, rec);
    }
    const t = await top(st, `${M}${per}/`, 10);
    const rank = t.keys.filter((x) => x.slice(x.lastIndexOf("/") + 1) < key).length + 1;
    return json({ ok: true, name, renamed, improved, rank, best: improved ? { s, f } : { s: prev.s, f: prev.f }, list: t.list, total: t.total });
  } catch (_) {
    return json({ error: "排行榜忙線中，等一下再試" }, 503);
  }
};

export const config = { path: "/api/brawl" };
