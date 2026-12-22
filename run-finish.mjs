import { json, store, cleanName, twDate, twMonth, topList, clearDesc, addScore } from "../lib/board.mjs";

const MIN_MS = 45 * 1000;
const FAST_MS = 100 * 1000;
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

  let review = ms < FAST_MS;
  const track = Array.isArray(b.track) ? b.track.slice(0, 8000) : [];
  if (track.length < Math.min(30, ms / 1000 / 2)) review = true;
  const caughts = (Array.isArray(b.caughts) ? b.caughts : []).map(Number).filter(Number.isFinite);
  for (let i = 1; i < track.length; i++) {
    const [t0, x0, y0] = track[i - 1], [t1, x1, y1] = track[i];
    const dt = (t1 - t0) / 1000;
    if (!(dt > 0)) { review = true; break; }
    if (caughts.some((c) => c > t0 - 2500 && c < t1 + 2500)) continue;
    if (Math.hypot(x1 - x0, y1 - y0) / dt > 6.5) { review = true; break; }
  }

  await st.setJSON("r/" + token, { ...run, used: true });
  const { name, renamed } = cleanName(b.name);
  const rec = { id: now * 1000 + ((Math.random() * 1000) | 0), name, ms, stun, caught, descr: clearDesc(Math.round(ms / 1000), stun, caught), date: twDate(now), month: twMonth(now), review };
  let monthRank;
  try { monthRank = await addScore(st, rec); } catch (_) { return json({ error: "排行榜忙線中，再試一次" }, 503); }
  return json({ ok: true, name, renamed, review, monthRank, list: await topList(st, "month", 10) });
};

export const config = { path: "/api/run/finish" };
