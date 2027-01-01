// 2026-12-30 Matt：本月最佳員工（全部遊戲的綜合排行榜）。自己的資料放在 em/ 底下，其他遊戲的榜單只讀不寫。
// GET：前十名＋上個月冠軍。POST {me:1, pid}：多回傳自己的名次和各遊戲名次。
// POST {in:1, pid, name}：開始值班打卡（一天一次）。POST {say:編號, pid}：上個月冠軍選一句感言（只能選，不能自己打字）。
// 考績＝成績分（各遊戲看本月名次，只取最高的 6 個）＋出勤分（有值班的日子每天 5 分）＋全勤獎（有上榜的遊戲滿 6 個，50 分）。
// ★ 之後要加新遊戲：GAMES 加一行、index.html 的 SF_G 加一行就好。from 寫「從哪個月開始算」，月中上架就寫下個月，才不會月中變動名次。
//   因為只取最高的 6 個，遊戲變多也不會讓總分、職稱門檻跑掉；舊月份照當時的遊戲結算。
// 名次大約 10 分鐘重算一次；每月 1 號第一次有人打開時，結算上個月。不用排程。
import { json, store, cleanName, twDate, twMonth } from "../lib/board.mjs";
import { BOT_PIDS } from "../lib/duelbots.mjs";

const START = "2027-01", FRESH = 6e5, DAYP = 5, ALLP = 50, SAYS = 8;
const BEST = 6;   // 成績分取幾個遊戲；全勤獎也是滿這個數
// m：排名檔放哪（檔名由小排到大就是名次，結尾是裝置代號）；p：每台裝置最好成績（拿名字用）；繼承之戰比較特別，另外算
const GAMES = [
  { id: "run", from: "2027-01", m: "em/m/", p: "em/p/" },
  { id: "bag", from: "2027-01", m: "bg/m/", p: "bg/p/" },
  { id: "td", from: "2027-01", m: "td/m/", p: "td/p/" },
  { id: "fish", from: "2027-01", m: "f2/m/", p: "f2/p/" },
  { id: "scoop", from: "2027-01", m: "sc/m/", p: "sc/p/", re: /^\d+-(.+)$/ },
  { id: "duel", from: "2027-01" },
  { id: "brawl", from: "2027-01", m: "br/m/", p: "br/p/" },   // 廁所大亂鬥：1/1 上架，Matt 說當月就算
];
const gamesOf = (month) => { const L = GAMES.filter((g) => g.from <= month); return L.length ? L : GAMES.filter((g) => g.from === START); };
const clean = (p) => String(p || "").replace(/[^\w-]/g, "").slice(0, 32);
export const pts = (r, n) => !r ? 0 : r === 1 ? 100 : r <= 3 ? 80 : r <= 10 ? 60 : r <= Math.ceil(n / 2) ? 30 : 10;
const keys = async (st, prefix) => (await st.list({ prefix })).blobs.map((b) => b.key);
const daysOf = (month, now) => { const [y, m] = month.split("-").map(Number), n = new Date(Date.UTC(y, m, 0)).getUTCDate(), t = twDate(now), L = []; for (let d = 1; d <= n; d++) { const s = `${month}-${String(d).padStart(2, "0")}`; if (s <= t) L.push(s); } return L; };

async function rankOf(st, g, month) {   // 檔名由小排到大就是名次，後面接著裝置代號
  const base = g.m + month + "/", re = g.re || /-\d{14}-(.+)$/, seen = new Set();
  for (const k of (await keys(st, base)).sort()) { const m = re.exec(k.slice(base.length)); if (m) seen.add(m[1]); }
  return [...seen];
}
async function duelRank(st, days) {   // 繼承之戰：本月貢獻分加總，不算 AI 玩家
  const P = new Map(), add = (id, n) => { if (n > 0 && !BOT_PIDS.has(id)) P.set(id, (P.get(id) || 0) + n); };
  await Promise.all(days.map(async (d) => {
    const s = await st.get(`du/d/${d}`, { type: "json" });
    if (s && s.p) { for (const id in s.p) add(id, s.p[id][1]); return; }
    for (const k of await keys(st, `du/e/${d}/`)) { const x = k.split("/")[3].split("."); add(x[1], +x[7]); }
  }));
  return [...P].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map((x) => x[0]);
}
async function attend(st, days, today) {   // 過完的日子把打卡紀錄收成一份，之後不用再一筆一筆列
  const A = new Map();
  await Promise.all(days.map(async (d) => {
    let L = d < today ? await st.get(`em/dd/${d}`, { type: "json" }) : null;
    if (!L) { const p = `em/d/${d}/`; L = (await keys(st, p)).map((k) => k.slice(p.length)); if (d < today) await st.setJSON(`em/dd/${d}`, L); }
    for (const id of new Set(L)) A.set(id, (A.get(id) || 0) + 1);
  }));
  return A;
}
const total = (r, tot, d) => r.map((x, g) => pts(x, tot[g])).sort((a, b) => b - a).slice(0, BEST).reduce((s, x) => s + x, 0) + d * DAYP + (r.filter(Boolean).length >= BEST ? ALLP : 0);
export async function compute(st, month, now) {
  const days = daysOf(month, now), today = twDate(now), GS = gamesOf(month);
  const [att, ...L] = await Promise.all([attend(st, days, today), ...GS.map((g) => g.id === "duel" ? duelRank(st, days) : rankOf(st, g, month))]);
  const M = new Map();
  L.forEach((ids, g) => ids.forEach((id, i) => { if (!M.has(id)) M.set(id, GS.map(() => 0)); M.get(id)[g] = i + 1; }));
  const tot = L.map((x) => x.length);
  const rows = [...M].map(([id, r]) => { const d = att.get(id) || 0; return [id, total(r, tot, d), d, r]; });
  const cnt = (r) => r[3].filter(Boolean).length, sum = (r) => r[3].reduce((s, x, g) => s + (x ? x / tot[g] : 1), 0);
  rows.sort((a, b) => b[1] - a[1] || cnt(b) - cnt(a) || sum(a) - sum(b) || (a[0] < b[0] ? -1 : 1));   // 同分：玩過的遊戲多、平均名次好的在前面
  return { t: now, g: GS.map((g) => g.id), tot, rows };
}
async function board(st, month, now) {
  const k = `em/t/${month}`, old = await st.get(k, { type: "json" });
  if (old && now - old.t < FRESH) return old;
  if (old) await st.setJSON(k, { ...old, t: now - FRESH + 3e4 });   // 正在重算，30 秒內其他人先看舊的
  const b = await compute(st, month, now); await st.setJSON(k, b); return b;
}
async function nameOf(st, id, r, month) {
  const n = await st.get(`em/n/${id}`, { type: "json" }); if (n && n.n) return n.n;
  const GS = gamesOf(month);
  for (let g = 0; g < GS.length; g++) if (r[g] && GS[g].p) { const x = await st.get(`${GS[g].p}${month}/${id}`, { type: "json" }); if (x && x.name) return x.name; }
  return "無名夜班";
}
async function champ(st, month, now) {   // 上個月的最佳員工
  const d = new Date(now + 288e5), prev = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  if (prev < START) return null;
  const k = `em/c/${prev}`, old = await st.get(k, { type: "json" }); if (old) return old;
  if (now - Date.parse(month + "-01T00:00:00+08:00") < 6e5) return null;   // 換月 10 分鐘後才定稿
  const b = await compute(st, prev, now), top = b.rows.slice(0, 3), nm = await Promise.all(top.map((r) => nameOf(st, r[0], r[3], prev)));
  const c = { month: prev, pid: top[0] ? top[0][0] : "", name: nm[0] || "", score: top[0] ? top[0][1] : 0, days: top[0] ? top[0][2] : 0, say: -1, top: top.map((r, i) => ({ name: nm[i], score: r[1] })), n: b.rows.length };
  await st.setJSON(k, c); return c;
}
const picOf = (m) => +m.slice(5);   // 每個月換一張馬鈴薯紳士卡（assets/staff/1～12.webp）
async function view(st, now, pid) {
  const month = twMonth(now), [b, c] = await Promise.all([board(st, month, now), champ(st, month, now)]), top = b.rows.slice(0, 10);
  const nm = await Promise.all(top.map((r) => nameOf(st, r[0], r[3], month)));
  const out = { month, pic: picOf(month), t: b.t, n: b.rows.length, list: top.map((r, i) => ({ name: nm[i], score: r[1], days: r[2], games: r[3].filter(Boolean).length })), champ: c && c.name ? { month: c.month, pic: picOf(c.month), name: c.name, score: c.score, days: c.days, say: c.say, top: c.top } : null };
  if (pid) {
    const i = b.rows.findIndex((r) => r[0] === pid), r = b.rows[i], up = i > 0 ? b.rows[i - 1][1] - r[1] : 0;
    out.me = { rank: i + 1, score: r ? r[1] : 0, days: r ? r[2] : 0, r: r ? r[3] : b.g.map(() => 0), up }; out.tot = b.tot; out.g = b.g; out.best = BEST; out.mine = !!(c && c.pid === pid);
  }
  return out;
}

export default async (req) => {
  const st = store(), now = Date.now();
  try {
    if (req.method === "GET") return json(await view(st, now, ""));
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const raw = await req.text(); if (raw.length > 1000) return json({ error: "too big" }, 413);
    let b; try { b = JSON.parse(raw); } catch (_) { return json({ error: "資料格式不對" }, 400); }
    const pid = clean(b && b.pid); if (pid.length < 8 || BOT_PIDS.has(pid)) return json({ error: "pid" }, 400);
    if (b.in) {
      const { name, renamed } = cleanName(b.name), old = await st.get(`em/n/${pid}`, { type: "json" });
      if (!renamed && (!old || old.n !== name)) await st.setJSON(`em/n/${pid}`, { n: name });
      await st.setJSON(`em/d/${twDate(now)}/${pid}`, 1);
      return json({ ok: true });
    }
    if (b.say !== undefined) {
      const c = await champ(st, twMonth(now), now), s = Number(b.say);
      if (!c || c.pid !== pid) return json({ error: "只有上個月的最佳員工可以留言" }, 403);
      if (!Number.isInteger(s) || s < 0 || s >= SAYS) return json({ error: "沒有這句" }, 400);
      await st.setJSON(`em/c/${c.month}`, { ...c, say: s }); return json({ ok: true, say: s });
    }
    return json(await view(st, now, pid));
  } catch (_) { return json({ error: "考績還在算，等一下再試" }, 503); }
};

export const config = { path: "/api/staff" };
