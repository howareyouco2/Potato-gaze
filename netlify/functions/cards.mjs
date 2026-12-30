// 2026-12-30 Matt：馬鈴薯紳士卡收藏排行榜（/api/cards）。資料都放在 gc/ 底下。不分月份，收到的種類越多越前面；一樣多先比 S 卡、再比 A 卡，最後比誰先收到。
// GET：前 10 名。POST {pid, name, got:[第幾張，從 0 開始]}：把手機裡的收藏同步上來，回傳自己的名次。
// 卡是在手機抽的（一局 3 張）。第一次同步會收下全部，因為老玩家本來就有卡；之後只擋短時間暴增。
// ★ 加新卡：TIER 最後面補等級字母就好，一張一個，順序跟 index.html 的 GACHA 一樣。只能往後加，不要改前面的。已經上榜的人不用重算。
import { json, store, cleanName, twDate } from "../lib/board.mjs";

const TIER = "SSAAAABBBBBBBCCCCCCCCDDDDDDDDD", ALL = TIER.length, pad = (n, w) => String(n).padStart(w, "0");

async function board(st, pid) {
  const { blobs } = await st.list({ prefix: "gc/r/" });
  const keys = blobs.map((b) => b.key).sort(), rows = await Promise.all(keys.slice(0, 10).map((k) => st.get(k, { type: "json" })));
  return { list: rows.filter(Boolean).map((r) => ({ name: r.name, n: r.n, s: r.s, a: r.a, date: r.date })), total: keys.length, all: ALL, rank: pid ? keys.findIndex((k) => k.endsWith("-" + pid)) + 1 : 0 };
}

export default async (req) => {
  const st = store(), now = Date.now();
  if (req.method === "GET") { try { return json(await board(st)); } catch (_) { return json({ error: "store" }, 503); } }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const raw = await req.text(); if (raw.length > 3000) return json({ error: "too big" }, 413);
  let b; try { b = JSON.parse(raw); } catch (_) { return json({ error: "bad json" }, 400); }
  if (!b || typeof b !== "object") return json({ error: "bad json" }, 400);
  const pid = String(b.pid || "").replace(/\W/g, "").slice(0, 32); if (pid.length < 8) return json({ error: "pid" }, 400);
  try {
    const old = await st.get(`gc/p/${pid}`, { type: "json" }), have = old ? old.got : [];
    const want = [...new Set(Array.isArray(b.got) ? b.got : [])].filter((x) => Number.isInteger(x) && x >= 0 && x < ALL && !have.includes(x));
    const add = old ? want.slice(0, 3 + Math.floor((now - old.t) / 15e3)) : want;
    if (!old && !add.length) return json({ ok: true, ...(await board(st)) });
    let name = old ? old.name : ""; { const c = cleanName(b.name); if (!old || !c.renamed) name = c.name; }
    if (add.length || name !== old.name) {
      const got = have.concat(add), s = got.filter((x) => TIER[x] === "S").length, a = got.filter((x) => TIER[x] === "A").length, t = add.length ? now : old.t;
      const k = add.length ? `gc/r/${pad(999 - got.length, 3)}-${pad(99 - s, 2)}-${pad(99 - a, 2)}-${pad(now, 14)}-${pid}` : old.k;
      await st.setJSON(k, { name, n: got.length, s, a, date: twDate(t) }); if (old && old.k !== k) await st.delete(old.k);
      await st.setJSON(`gc/p/${pid}`, { name, got, t, k });
    }
    return json({ ok: true, name, ...(await board(st, pid)) });
  } catch (_) { return json({ error: "store" }, 503); }
};

export const config = { path: "/api/cards" };
