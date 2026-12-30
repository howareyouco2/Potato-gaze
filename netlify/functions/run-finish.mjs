import { json, store, cleanName, twDate, twMonth, topList, clearDesc, addScore } from "../lib/board.mjs";

const MIN_MS = 5 * 1000;   // 12/26 Matt：少於 5 秒直接擋（原本 45 秒）
const FAST_MS = 10 * 1000;   // 12/26 Matt：只有 10 秒內破關才要審核（原本 100 秒）；軌跡、瞬移等作弊檢查照舊
const MAX_MS = 3 * 3600 * 1000;

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b;
  try { b = await req.json(); } catch (_) { return json({ error: "資料格式不對" }, 400); }
  const st = store(), now = Date.now();
  const token = String(b.token || "").slice(0, 64);
  if (!token) return json({ error: "這局沒有號碼牌（開局時沒連上）" }, 400);
  const run = await st.get("r/" + token, { type: "json" });
  if (!run) return json({ error: "號碼牌過期了" }, 400);
  if (run.used) return json({ error: "這局已經登記過了" }, 400);
  if (now - run.t > 86400000) return json({ error: "號碼牌過期了" }, 400);

  const ms = Math.round(Number(b.ms) || 0);
  const stun = Math.max(0, Math.min(999, Math.round(Number(b.stun) || 0)));
  const caught = Math.max(0, Math.min(999, Math.round(Number(b.caught) || 0)));
  if (!(ms >= MIN_MS && ms <= MAX_MS)) return json({ error: "時間不合理" }, 400);
  if (ms > now - run.t + 15000) return json({ error: "時間對不上" }, 400);

  // 2026-12-23 防作弊加強：成績先照收，可疑的放進「待審」（q/），不上排行榜
  let review = ms < FAST_MS;
  const why = [];
  if (review) why.push("太快");
  const track = (Array.isArray(b.track) ? b.track.slice(0, 8000) : []).filter((p) => Array.isArray(p) && p.length >= 3 && p.every(Number.isFinite));
  const picks = (Array.isArray(b.picks) ? b.picks.slice(0, 200) : []).filter((p) => Array.isArray(p) && p.length >= 3 && p.every(Number.isFinite));
  const caughts = (Array.isArray(b.caughts) ? b.caughts : []).map(Number).filter(Number.isFinite);
  const inStore = (x, y) => x > -2 && x < 40 && y > -2 && y < 42;
  // 1. 軌跡要夠密（原本就有的規則）；2026-12-23 Matt：「從警衛室出發／回到警衛室」和「記到最後」這兩條拿掉
  if (track.length < Math.min(30, ms / 1000 / 2)) { review = true; why.push("軌跡太少"); }
  // 3. 速度：衝刺 3.3 m/s，每秒一點最多容許 5 m/s；被抓那幾秒會被送回警衛室，不算
  let fast = 0;
  for (let i = 1; i < track.length; i++) {
    const [t0, x0, y0] = track[i - 1], [t1, x1, y1] = track[i];
    const dt = (t1 - t0) / 1000;
    if (!(dt > 0)) { review = true; why.push("時間倒退"); break; }
    if (!inStore(x1, y1)) { review = true; why.push("跑出店外"); break; }
    if (caughts.some((c) => c > t0 - 2500 && c < t1 + 2500)) continue;
    const v = Math.hypot(x1 - x0, y1 - y0) / dt;
    if (v > 9) { review = true; why.push("瞬間移動"); break; }
    if (v > 5 && ++fast >= 3) { review = true; why.push("移動太快"); break; }
  }
  // 4. 要真的撿過三樣不同的零食，而且撿的時候人就在那附近
  const uniq = new Set(picks.map((p) => `${Math.round(p[1] * 2)},${Math.round(p[2] * 2)}`));
  if (uniq.size < 3) { review = true; why.push("零食不足三樣"); }
  for (const [pt, px, py] of picks) {
    const near = track.some(([t, x, y]) => Math.abs(t - pt) < 3000 && Math.hypot(x - px, y - py) < 3);
    if (!near) { review = true; why.push("撿零食的位置對不上"); break; }
  }
  await st.setJSON("r/" + token, { ...run, used: true });
  const { name, renamed } = cleanName(b.name);
  const rec = { id: now * 1000 + ((Math.random() * 1000) | 0), name, ms, stun, caught, descr: clearDesc(Math.round(ms / 1000), stun, caught), date: twDate(now), month: twMonth(now), review, why: review ? why.slice(0, 5) : undefined };
  let monthRank;
  try { monthRank = await addScore(st, rec); } catch (_) { return json({ error: "排行榜忙線中，再試一次" }, 503); }
  // 2026-12-30 綜合排行榜（本月最佳員工）：另外記一份「每台裝置本月最快的一次」在 em/，原本的榜單不動
  const pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32);
  if (!review && pid.length >= 8) try {
    const pk = `em/p/${rec.month}/${pid}`, prev = await st.get(pk, { type: "json" });
    if (!prev || ms < prev.ms) {
      if (prev && prev.k) await st.delete(`em/m/${rec.month}/${prev.k}`);
      const k = `${String(ms).padStart(9, "0")}-${String(now).padStart(14, "0")}-${pid}`;
      await st.setJSON(`em/m/${rec.month}/${k}`, 1); await st.setJSON(pk, { name, ms, k });
    }
  } catch (_) {}
  return json({ ok: true, name, renamed, review, monthRank, list: await topList(st, "month", 10) });
};

export const config = { path: "/api/run/finish" };
