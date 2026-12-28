// 2026-12-27 帳號B：《華元：繼承之戰》地盤戰。資料都放在 du/ 底下，跟其他排行榜分開。
// GET：本週、本月的陣營地盤和玩家貢獻榜，加上週、上個月的冠軍。?brief=1 只給當週第一名和上期冠軍（警衛室外的海報用）。
// POST {start:1, me, pid}：開打時領號碼牌，對手由後端隨機抽。加 raid:"編號" 是討伐，每人每天 3 次，可以自己挑。POST {token, win, ms, falls, downs, shots, name, pid}：打完交成績，輸了也要交（只還回自己今天替這隊搶到的格子）。falls 自己掉幾次、downs 對手掉幾次。
// 不用排程：過完的日子第一次有人查的時候才加總存起來。
import { randomUUID } from "node:crypto";
import { json, store, cleanName } from "../lib/board.mjs";
import { WAR, campOf, randomFoe, fresh, night, cells, dayOf, addDay, weekStart, monthStart, nextMonth, span, points, sumDay, tally, moraleOf } from "../lib/duelwar.mjs";
import { IDS } from "../lib/duelids.mjs";
import { BOT_ON, BOT, BOTS, BOT_PIDS, rng } from "../lib/duelbots.mjs";

const b64 = (s) => Buffer.from(s, "utf8").toString("base64url"), un = (s) => Buffer.from(s, "base64url").toString("utf8");
const LAUNCH = "2026-12-27", none = () => ({ ...sumDay([], fresh(), fresh()) });
// 檔名最前面是時間，列出來就是照順序，地盤才算得對
const keyOf = (e, now) => `du/e/${e.day}/${now.toString(36).padStart(9, "0")}.${e.pid}.${e.me}.${e.foe}.${e.win}.${e.left}.${e.raid ? 1 : 0}.${e.pts}.${e.ms}.${b64(e.name)}.${randomUUID().slice(0, 8)}`;
const parse = (k) => { const x = k.split("/")[3].split("."); return { pid: x[1], me: x[2], foe: x[3], win: +x[4], left: +x[5], raid: +x[6], pts: +x[7], ms: +x[8], name: un(x[9]) }; };
const evs = async (st, day) => (await st.list({ prefix: `du/e/${day}/` })).blobs.map((b) => b.key).sort().map((k) => { try { return parse(k); } catch (_) { return null; } }).filter(Boolean);
const memo = new Map();   // 過完的日子不會再變，記在記憶體裡
async function dayData(st, day, today) {   // 地盤是一天接一天算下來的：週一、每月一號重新從 100 格開始
  if (day < LAUNCH) return none();
  if (memo.has(day)) return memo.get(day);
  if (day < today) { const d = await st.get(`du/d/${day}`, { type: "json" }); if (d) { memo.set(day, d); return d; } }
  const y = await dayData(st, addDay(day, -1), today), d = sumDay(await evs(st, day), weekStart(day) === day ? fresh() : night(y.w), monthStart(day) === day ? fresh() : night(y.m));
  if (day < today && Date.now() - Date.parse(addDay(day, 1) + "T00:00:00+08:00") > 6e5) { await st.setJSON(`du/d/${day}`, d); memo.set(day, d); }   // 換日 10 分鐘後才定稿
  return d;
}
const range = async (st, a, b, today, k) => { await dayData(st, b, today); const L = await Promise.all(span(a, b).map((d) => dayData(st, d, today))); return tally(L, L[L.length - 1][k]); };
const raids = async (st, day, pid) => (await st.list({ prefix: `du/x/${day}/${pid}/` })).blobs.length;
async function champ(st, kind, a, b, today) {   // 上週／上個月的結算
  const k = `du/c/${kind}/${a}`, old = await st.get(k, { type: "json" }); if (old) return old;
  const t = await range(st, a, b, today, kind), c = t.camps.find((x) => x.wins > 0);   // 沒人幫忙贏過的陣營不能當冠軍
  const r = c ? { from: a, to: b, id: c.id, land: c.land, wins: c.wins, top: t.camps.filter((x) => x.wins > 0).slice(0, 3), givers: t.tops[c.id], mvp: t.tops[c.id][0] || null } : { from: a, to: b, id: null };
  if (Date.now() - Date.parse(addDay(b, 1) + "T00:00:00+08:00") > 6e5) await st.setJSON(k, r);
  return r;
}
// 當週第一名勢力＋那個陣營貢獻最多的人（警衛室外的海報用）
const leader = (w) => { const c = w.camps.find((x) => x.wins > 0); return c ? { ...c, mvp: w.tops[c.id][0] || null } : null; };
// 2026-12-28 帳號A：AI 玩家。不用排程：有人打開地盤戰時，把「上次到現在」AI 該打的場次補上（時間照他們本來該打的時間）
const TZH = 8 * 36e5;
async function botTick(st, now) {
  if (!BOT_ON) return;
  const last = (await st.get("du/b/last", { type: "json" }).catch(() => null)) || { t: 0 };
  if (now - last.t < 10 * 6e4) return;
  await st.setJSON("du/b/last", { t: now });
  const day = dayOf(now), d0 = Date.parse(day + "T00:00:00Z") - TZH, from = Math.max(last.t || 0, d0, Date.parse(LAUNCH + "T00:00:00Z"));
  const list = await evs(st, day), real = list.filter((e) => !BOT_PIDS.has(e.pid)), bots = list.length - real.length;
  const realBy = {}; real.forEach((e) => { const c = campOf(e.me); realBy[c] = (realBy[c] || 0) + 1; });
  let room = Math.max(BOT.CAP, Math.round(real.length * BOT.SHARE)) - bots;
  if (room <= 0) return;
  const plan = [];
  for (const b of BOTS) {   // 今天這位 AI 什麼時候上場
    const r = rng(b.pid + day), n = Math.min(BOT.MAX, BOT.PER_DAY[0] + Math.floor(r() * (BOT.PER_DAY[1] - BOT.PER_DAY[0] + 1)) + ((realBy[b.camp] || 0) < 3 ? BOT.BOOST : 0));
    for (let k = 0; k < n; k++) { const t = d0 + (b.hours[0] + r() * (b.hours[1] - b.hours[0])) * 36e5; plan.push({ b, t, k, r: rng(b.pid + day + k) }); }
  }
  const due = plan.filter((x) => x.t > from && x.t <= now && x.t < d0 + 864e5).sort((a, b) => a.t - b.t);
  if (!due.length) return;
  const td = await dayData(st, day, day), morale = {}, yd = await dayData(st, addDay(day, -1), day);
  const p = {}; for (const k in td.p) p[k] = { w: td.p[k][2], l: td.p[k][5] };
  for (const { b, t, k, r } of due.slice(0, room)) {
    const pool = IDS.filter((i) => campOf(i) === b.camp), me = pool[(r() * pool.length) | 0];
    if (!me) continue;
    const foe = randomFoe(me, IDS, r, td.w), win = r() < BOT.WIN ? 1 : 0, q = p[b.pid] || (p[b.pid] = { w: 0, l: 0 });
    const falls = win ? [0, 0, 1, 1, 2][(r() * 5) | 0] : 0, downs = win ? 3 : [0, 1, 1, 2, 2][(r() * 5) | 0];
    const ms = Math.round((win ? 22 + r() * 40 : 20 + r() * 50) * 1000);   // 22 秒以上，不會去搶最快榜
    const full = (win ? q.w : q.l) >= WAR.FULL, left = full ? 0 : 3 - (win ? falls : downs);
    if (!(b.camp in morale)) morale[b.camp] = moraleOf(b.camp, yd);
    const e = { day, pid: b.pid, name: b.name, me, foe, win, left, raid: false, ms, pts: win ? points({ ms, falls, foe }, morale[b.camp], q.w) : 0 };
    await st.setJSON(keyOf(e, Math.round(t)).replace(/\.[^.]+$/, ".b" + k), 1);   // 固定檔名：同一場重算也不會多出來
    win ? q.w++ : q.l++;
  }
  cache.t = 0;
}
let cache = { t: 0, v: null };
async function summary(st, now) {
  if (cache.v && now - cache.t < 20e3) return cache.v;
  try { await botTick(st, now); } catch (_) {}
  const today = dayOf(now), w0 = weekStart(today), m0 = monthStart(today), pw = addDay(w0, -7), pm = monthStart(addDay(m0, -1));
  const [week, month, cw, cm] = await Promise.all([range(st, w0, today, today, "w"), range(st, m0, today, today, "m"), champ(st, "w", pw, addDay(w0, -1), today), champ(st, "m", pm, addDay(m0, -1), today)]);
  const ye = await dayData(st, addDay(today, -1), today);
  const cut = (t) => ({ camps: t.camps.map((c) => ({ ...c, up: Math.round(moraleOf(c.id, ye) * 100) })), tops: t.tops, givers: t.givers.slice(0, 100), fast: t.fast.slice(0, 100) });
  const news = (await evs(st, today)).slice(-8).reverse().map((e) => ({ name: e.name || "無名夜班", camp: campOf(e.me), foe: campOf(e.foe), win: e.win }));   // 12/28 跑馬燈：今天最新 8 場
  const v = { week: { from: w0, end: addDay(w0, 7), ...cut(week) }, month: { from: m0, end: nextMonth(today), ...cut(month) }, champ: { week: cw, month: cm }, news };
  cache = { t: now, v }; return v;
}

export default async (req) => {
  const st = store(), now = Date.now();
  if (req.method === "GET") {
    try { const s = await summary(st, now), pid = String(new URL(req.url).searchParams.get("pid") || "").replace(/[^\w-]/g, "").slice(0, 32); if (pid.length >= 8) return json({ ...s, raids: Math.max(0, WAR.RAIDS - await raids(st, dayOf(now), pid)) }); return json(new URL(req.url).searchParams.get("brief") ? { champ: s.champ, lead: leader(s.week) } : s); } catch (_) { return json({ error: "store" }, 503); }
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const raw = await req.text();
  if (raw.length > 1000) return json({ error: "too big" }, 413);
  let b;
  try { b = JSON.parse(raw) || {}; } catch (_) { return json({ error: "資料格式不對" }, 400); }
  try {
    if (b.start) {
      const me = String(b.me), pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32); let foe = "", raid = false, left = null;
      if (!IDS.includes(me)) return json({ error: "沒有這個選手" }, 400);
      if (b.raid) {
        foe = String(b.raid); raid = true;
        if (!IDS.includes(foe) || campOf(foe) === campOf(me)) return json({ error: "不能討伐自己的陣營" }, 400);
        if (pid.length < 8) return json({ error: "pid" }, 400);
        const n = await raids(st, dayOf(now), pid); if (n >= WAR.RAIDS) return json({ error: "今天的討伐用完了，明天再來" }, 429);
        await st.setJSON(`du/x/${dayOf(now)}/${pid}/${randomUUID().slice(0, 8)}`, 1); left = WAR.RAIDS - n - 1;
      } else foe = randomFoe(me, IDS, Math.random, (await dayData(st, dayOf(now), dayOf(now))).w);
      const token = randomUUID().replace(/-/g, "");
      await st.setJSON("du/r/" + token, { t: now, me, foe, raid });
      return json({ token, foe, raid, raids: left });
    }
    const token = String(b.token || "").replace(/\W/g, "").slice(0, 40), pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 32);
    if (!token) return json({ error: "這局沒有號碼牌" }, 400);
    if (pid.length < 8) return json({ error: "pid" }, 400);
    const run = await st.get("du/r/" + token, { type: "json" });
    if (!run) return json({ error: "這局已經登記過，或號碼牌過期了" }, 400);
    const win = b.win ? 1 : 0, t = Math.round(Number(b.ms) || 0), falls = Math.round(Number(b.falls)), downs = Math.round(Number(b.downs)), shots = Math.round(Number(b.shots));
    if (now - run.t > 36e5) return json({ error: "號碼牌過期了" }, 400);
    if (!(t >= (win ? 3000 : 0) && t <= 18e5) || !(falls >= 0 && falls <= (win ? 2 : 3)) || !(win ? downs === 3 : downs >= 0 && downs <= 2) || !(shots >= 0 && shots <= 2000)) return json({ error: "這局資料不完整" }, 400);
    if (t - falls * 2000 > now - run.t + 3000) return json({ error: "時間對不上" }, 400);
    await st.delete("du/r/" + token);
    const day = dayOf(now), { name, renamed } = cleanName(b.name), td = await dayData(st, day, day), mine = campOf(run.me), his = campOf(run.foe), old = td.p[pid] || ["", 0, 0, 0, {}, 0];
    const morale = moraleOf(mine, await dayData(st, addDay(day, -1), day)), full = (win ? old[2] : old[5]) >= WAR.FULL, left = full ? 0 : 3 - (win ? falls : downs);
    const e = { day, pid, name, me: run.me, foe: run.foe, win, left, raid: run.raid, ms: t, pts: win ? points({ ms: t, falls, foe: run.foe }, morale, old[2]) : 0 };
    const land = left ? Math.min(win ? 9 : old[6]?.[mine] || 0, cells(td.w, win ? mine : his, win ? his : mine, left, run.raid && win)) : 0;
    await st.setJSON(keyOf(e, now), 1);
    cache.t = 0;
    const s = await summary(st, now), i = s.week.camps.findIndex((c) => c.id === mine);
    return json({ ok: true, name, renamed, win, pts: e.pts, cells: land, full, morale: Math.round(morale * 100), rank: i + 1, land: s.week.camps[i].land });
  } catch (_) {
    return json({ error: "地盤戰忙線中，等一下再試" }, 503);
  }
};

export const config = { path: "/api/duel" };
