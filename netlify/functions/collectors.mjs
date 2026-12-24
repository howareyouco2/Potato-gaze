// 2026-12-23 23:09 卡片收集家名冊：抽到 S 卡的玩家留名。GET 看最新 200 筆；POST {name, card, pid} 簽名。
// 只存名字、卡號、日期；同一次抽卡（pid）只能簽一次。名字過濾沿用排行榜的 cleanName。
import { json, store, twDate, cleanName } from "../lib/board.mjs";

const pad = (n, w) => String(n).padStart(w, "0");

export default async (req) => {
  const st = store();
  if (req.method === "GET") {
    try {
      const { blobs } = await st.list({ prefix: "c/" });
      const keys = blobs.map((b) => b.key).sort().reverse().slice(0, 200);
      const rows = (await Promise.all(keys.map((k) => st.get(k, { type: "json" })))).filter(Boolean);
      return json({ list: rows.map((r) => ({ name: r.name, card: r.card, date: r.date })), total: blobs.length });
    } catch (_) { return json({ error: "store" }, 503); }
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const raw = await req.text();
  if (raw.length > 2000) return json({ error: "too big" }, 413);
  let b;
  try { b = JSON.parse(raw); } catch (_) { return json({ error: "bad json" }, 400); }
  const pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 48);
  const card = Math.round(Number(b.card));
  if (pid.length < 8) return json({ error: "pid" }, 400);
  if (!(card >= 0 && card < 200)) return json({ error: "card" }, 400);
  const { name, renamed } = cleanName(b.name);
  try {
    if (await st.get(`cp/${pid}`)) return json({ error: "這張卡已經簽過名了" }, 409);
    const t = Date.now();
    await st.setJSON(`cp/${pid}`, { t });
    await st.setJSON(`c/${pad(t, 14)}-${pid.slice(0, 12)}`, { name, card, date: twDate(t), t });
    return json({ ok: true, name, renamed });
  } catch (_) { return json({ error: "store" }, 503); }
};

export const config = { path: "/api/collectors" };
