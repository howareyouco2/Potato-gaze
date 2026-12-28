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
  // 12/27 01:05 博源：排行榜加「遊玩次數」——每台裝置本月玩了幾局（sc/n/月/pid），全站本月總局數（sc/t/月）
  const plays = await Promise.all(keys.slice(0, n).map((k) => st.get(`sc/n/${month}/${k.slice(k.indexOf("-", k.lastIndexOf("/")) + 1)}`, { type: "json" }).catch(() => null)));
  const tot = await st.get(`sc/t/${month}`, { type: "json" }).catch(() => null);
  return { list: rows.map((r, i) => r && ({ name: r.name, ms: r.ms, date: r.date, plays: (plays[i] && plays[i].n) || 1 })).filter(Boolean), keys, total: (tot && tot.n) || 0 };
}

export default async (req) => {
  const st = store(), now = Date.now(), month = twMonth(now);
  if (req.method === "GET" && new URL(req.url).searchParams.get("all")) {   // 12/27 01:10 博源：警衛室床上的名冊加「貓砂歷年紀錄」
    try {
      const tot = await st.get("sc/t/all", { type: "json" }).catch(() => null);
      const mp = (await st.list({ prefix: "sc/mp/" })).blobs.map((x) => x.key).sort().slice(0, 40);
      const most = (await Promise.all(mp.map((k) => st.get(k, { type: "json" })))).filter((r) => r && r.name).slice(0, 10)   /* 12/27 01:22 博源：鏟最多次只要前 10 名 */.map((r) => ({ name: r.name, plays: r.n }));
      const fk = (await st.list({ prefix: "sc/a/" })).blobs.map((x) => x.key).sort().slice(0, 100);   // 12/27 01:20 博源：名冊分頁，各 100 名
      const fast = (await Promise.all(fk.map((k) => st.get(k, { type: "json" })))).filter(Boolean).map((r) => ({ name: r.name, ms: r.ms, date: r.date }));
      // 12/27 01:30 博源：摸貓最多次（顏巴最愛的人）前 10 名
      const pk = (await st.list({ prefix: "sc/pk/" })).blobs.map((x) => x.key).sort().slice(0, 10);
      const pets = (await Promise.all(pk.map((k) => st.get(k, { type: "json" })))).filter(Boolean).map((r) => ({ name: r.name, pets: r.n }));
      const pt = await st.get("sc/pt/all", { type: "json" }).catch(() => null);
      return json({ total: (tot && tot.n) || 0, most, fast, pets, petTotal: (pt && pt.n) || 0 });
    } catch (_) { return json({ error: "store" }, 503); }
  }
  if (req.method === "GET") {
    const n = Math.max(1, Math.min(20, +new URL(req.url).searchParams.get("limit") || 5));
    try { const t = await top(st, month, n); return json({ list: t.list, total: t.total }); } catch (_) { return json({ error: "store" }, 503); }
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const raw = await req.text();
  if (raw.length > 2000) return json({ error: "too big" }, 413);
  let b;
  try { b = JSON.parse(raw); } catch (_) { return json({ error: "資料格式不對" }, 400); }
  try {
    if (b.pet) {   // 摸貓次數：遊戲每隔一陣子把這段時間摸的次數送上來（一次最多算 40 下，3 秒內重複送的不算）
      const sp = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32);
      if (sp.length < 8) return json({ error: "pid" }, 400);
      const n = Math.max(0, Math.min(40, Math.round(Number(b.pet) || 0)));
      const rec = (await st.get("sc/pp/" + sp, { type: "json" })) || { n: 0, name: "", t: 0 };
      if (!n || now - rec.t < 3000) return json({ ok: true, pets: rec.n });
      const nm = cleanName(b.name).name;
      if (rec.k) await st.delete(rec.k);
      rec.n += n; rec.t = now; rec.name = nm; rec.k = `sc/pk/${pad(1e9 - rec.n, 10)}-${sp}`;
      await st.setJSON("sc/pp/" + sp, rec); await st.setJSON(rec.k, { name: nm, n: rec.n });
      const pt = await st.get("sc/pt/all", { type: "json" }); await st.setJSON("sc/pt/all", { n: ((pt && pt.n) || 0) + n });
      return json({ ok: true, pets: rec.n });
    }
    if (b.start) {
      const token = randomUUID().replace(/-/g, "");
      await st.setJSON("sc/r/" + token, { t: now, used: false });
      try {   // 遊玩次數：按下開始（倒數）就算一局
        const tk = `sc/t/${month}`, tt = await st.get(tk, { type: "json" }); await st.setJSON(tk, { n: ((tt && tt.n) || 0) + 1 });
        const sp = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32);
        if (sp.length >= 8) { const nk = `sc/n/${month}/${sp}`, nn = await st.get(nk, { type: "json" }); await st.setJSON(nk, { n: ((nn && nn.n) || 0) + 1 }); }
        const ta = await st.get("sc/t/all", { type: "json" }); await st.setJSON("sc/t/all", { n: ((ta && ta.n) || 0) + 1 });
        if (sp.length >= 8) {   // 歷年每人局數（sc/na/pid），另外存一份照局數排好的索引（sc/mp/…）
          const na = (await st.get("sc/na/" + sp, { type: "json" })) || { n: 0, name: "" };
          if (na.k) await st.delete(na.k);
          na.n += 1; na.k = `sc/mp/${pad(1e8 - na.n, 9)}-${sp}`;
          await st.setJSON("sc/na/" + sp, na); await st.setJSON(na.k, { name: na.name, n: na.n });
        }
      } catch (_) {}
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
    } else if (b.own && !renamed && prev.name !== name) {   // 12/28 沒破紀錄，但這次自己填了名字：把榜上系統發的名字換掉
      const rec = { ...prev, name };
      await st.setJSON(`sc/m/${month}/${prev.k}`, rec); await st.setJSON(pk, rec);
    }
    try {   // 歷年：名字寫回局數紀錄；歷年最快（每台裝置只留最好的一次）
      const na = await st.get("sc/na/" + pid, { type: "json" });
      if (na && na.k) { na.name = name; await st.setJSON("sc/na/" + pid, na); await st.setJSON(na.k, { name, n: na.n }); }
      const ap = await st.get("sc/ap/" + pid, { type: "json" });
      if (!ap || ms < ap.ms) {
        if (ap && ap.k) await st.delete(ap.k);
        const ak = `sc/a/${pad(ms, 9)}-${pid}`;
        await st.setJSON(ak, { name, ms, date: twDate(now) }); await st.setJSON("sc/ap/" + pid, { ms, k: ak });
      } else if (ap.k) await st.setJSON(ap.k, { name, ms: ap.ms, date: (await st.get(ap.k, { type: "json" }) || {}).date || "" });
    } catch (_) {}
    const t = await top(st, month, 20);
    const rank = t.keys.filter((x) => x.slice(x.lastIndexOf("/") + 1) < k).length + 1;
    return json({ ok: true, name, renamed, improved, rank, best: improved ? ms : prev.ms, list: t.list, total: t.total });
  } catch (_) {
    return json({ error: "排行榜忙線中，等一下再試" }, 503);
  }
};

export const config = { path: "/api/scoop" };
