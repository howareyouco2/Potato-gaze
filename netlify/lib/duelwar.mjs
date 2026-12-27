// 2026-12-27 帳號B：《華元：繼承之戰》地盤戰規則。後端和試玩版共用同一份，改這裡就好（試玩版由 build 腳本貼進 duel/index.html）。
// 博源 12/27 12:37：三國鼎立加一個其他。對手平常隨機，每人每天 3 次討伐可以自己挑。
export const CAMPS = [
  { id: "oy", n: "蚵仔煎", flag: "001", c: "#b9d532", has: ["001", "002"] },
  { id: "egg", n: "荷包蛋", flag: "031", c: "#46c2b3", has: ["031", "054", "051", "052", "053"] /* 12/27 13:04 博源：蛋系列都算荷包蛋 */ },
  { id: "sq", n: "真魷味", flag: "065", c: "#e2447a", has: ["065", "069", "072"] /* 12/27 13:49 博源：玉黍叔、鹹蔬餅移回其他聯盟 */ },
  { id: "etc", n: "其他聯盟", flag: "047", c: "#5b6fd8", has: [] },   // 沒列在上面的全部算這裡，焗烤起司當代表
];
export const campOf = (id) => (CAMPS.find((c) => c.has.includes(id)) || CAMPS[3]).id;
// 對手實力（12/27 13:58 博源：有的強、有的弱）：1 弱、2 普通、3 強。只影響當對手的時候，自己選誰都一樣
export const LEVEL = { "002": 3, "054": 3, "072": 3, "085": 3, "103": 3, "051": 1, "052": 1, "019": 1, "080": 1, "074": 1, "087": 1, "096": 1 };
export const levelOf = (id) => LEVEL[id] || 2;
export const WAR = {
  // 地盤（12/27 13:56 博源）：一共 400 格，每個陣營 100 格開始。每場贏最多搶 3 格，搶多少對方就少多少
  // 12/27 17:58 博源：怕有人選敵隊故意輸、幫自己隊加地盤 → 輸了只還回「自己今天替這隊搶來的格子」，最多 3 格，沒搶過就不用還
  LAND: 100, MAX: 3,
  KEEP: 10,             // 大本營 10 格搶不走，不會有陣營整個消失
  NIGHT: 5,             // 每天半夜，不到 100 格的陣營拿回最多 5 格，從最大的陣營拿（蚵仔煎沒有）
  RAIDS: 3,             // 每人每天討伐幾次；討伐贏了直接算 3 格
  FULL: 10,             // 每人每天前 10 勝、前 10 敗會動到地盤
  // 貢獻分（只影響貢獻榜，不影響地盤）。LV：打贏普通 +2、強 +5
  LV: [0, 0, 2, 5], BASE: 10, FAST: [[16, 5], [24, 3], [34, 1]], CLEAN: 2, AFTER: 1,   // 贏一場、越快越多、一次都沒掉下去；超過 10 勝之後每勝 1 分
  MAXM: .5,             // 士氣：昨天勝場占比低於四分之一的陣營，今天貢獻分最多多 50%（蚵仔煎沒有）
};
export const fresh = () => Object.fromEntries(CAMPS.map((c) => [c.id, WAR.LAND]));
// 這場搶幾格：贏的人剩幾包就是幾格。打比自己小的陣營只能搶 1 格，免得大的一直吃小的
export function cells(land, a, b, left, raid) {
  let n = raid ? WAR.MAX : Math.max(1, Math.min(WAR.MAX, left));
  if (land[a] > land[b]) n = Math.min(n, 1);   // 模擬過：這樣就算一半的人都選同一家，別家也還有機會
  return Math.max(0, Math.min(n, land[b] - WAR.KEEP));
}
export function night(l) {
  const land = { ...l };
  for (const k of ["egg", "sq", "etc"].sort((a, b) => land[a] - land[b])) for (let i = 0; i < WAR.NIGHT && land[k] < WAR.LAND; i++) {
    const top = Object.keys(land).filter((x) => x !== k).sort((a, b) => land[b] - land[a])[0]; if (land[top] <= WAR.LAND) break; land[top]--; land[k]++;
  }
  return land;
}
const TZ = 8 * 36e5, DAY = 864e5;
export const dayOf = (t) => new Date(t + TZ).toISOString().slice(0, 10);
const ms = (d) => Date.parse(d + "T00:00:00Z");
export const addDay = (d, n) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
export const weekStart = (d) => addDay(d, -((new Date(ms(d)).getUTCDay() + 6) % 7));   // 週一開始
export const monthStart = (d) => d.slice(0, 8) + "01";
export const nextMonth = (d) => addDay(monthStart(d), 32).slice(0, 8) + "01";
export const span = (a, b) => { const o = []; for (let d = a; d <= b; d = addDay(d, 1)) o.push(d); return o; };
// 地盤越大的陣營越常被抽到當對手，人多的隊才不會一直贏（模擬過：4 成的人選同一隊，那隊大約一半的週拿冠軍）
const heavy = (cs, land, rnd) => { const v = cs.map((c) => (land ? land[c.id] : 1) ** 6); let r = rnd() * v.reduce((a, b) => a + b, 0); return cs.find((c, i) => (r -= v[i]) < 0) || cs[0]; };
// 隨機對手：先隨機抽一個敵對陣營，再從裡面抽一包，三國才不會被「其他」的數量淹沒
export function randomFoe(me, ids, rnd = Math.random, land = null) {
  const mine = campOf(me), cs = CAMPS.filter((c) => c.id !== mine), c = heavy(cs, land, rnd), pool = ids.filter((i) => campOf(i) === c.id);
  const bag = pool.flatMap((i) => Array([0, 4, 4, 1][levelOf(i)]).fill(i));   // 12/27 18:41 博源：少遇到強的（弱 4、普通 4、強 1）
  return bag[(rnd() * bag.length) | 0];
}
// 贏一場的貢獻分
export function points(m, morale, already) {
  if (already >= WAR.FULL) return WAR.AFTER;
  const s = m.ms / 1000, f = WAR.FAST.find((x) => s < x[0]);
  return Math.round((WAR.BASE + WAR.LV[levelOf(m.foe)] + (f ? f[1] : 0) + (m.falls ? 0 : WAR.CLEAN)) * (1 + morale));
}
// 照時間順序把一天的比賽跑一遍。e.win 1／0，e.left 贏的人剩幾包（0＝不動地盤）
// f[陣營]=[貢獻分, 勝場, 敗場]，p[玩家]=[名字, 分, 勝, 最快毫秒, {陣營:分}, 敗]，w／m：這天結束時的本週／本月地盤
export function sumDay(evs, w0, m0) {
  const f = {}, p = {}, w = { ...w0 }, m = { ...m0 }; CAMPS.forEach((c) => (f[c.id] = [0, 0, 0]));
  for (const e of evs) {
    const me = campOf(e.me), foe = campOf(e.foe), a = e.win ? me : foe, b = e.win ? foe : me;
    const q = p[e.pid] || (p[e.pid] = ["", 0, 0, 1e9, {}, 0, {}]); if (e.name) q[0] = e.name;
    if (e.left) { const cap = e.win ? 9 : q[6][me] || 0, d = [w, m].map((l) => { const n = Math.min(cap, cells(l, a, b, e.left, e.raid && e.win)); l[a] += n; l[b] -= n; return n; })[0]; q[6][me] = Math.max(0, (q[6][me] || 0) + (e.win ? d : -d)); }   // q[6]：今天替每個陣營搶到、還沒還回去的格子
    if (!e.win) { f[me][2]++; q[5]++; continue; }
    f[me][0] += e.pts; f[me][1]++; q[1] += e.pts; q[2]++; if (levelOf(e.foe) === 3) q[3] = Math.min(q[3], e.ms); q[4][me] = (q[4][me] || 0) + e.pts;
  }
  return { f, p, w, m };
}
// 一段期間（週或月）的戰況
export function tally(days, land) {
  const f = {}, p = {}; CAMPS.forEach((c) => (f[c.id] = [0, 0]));
  days.forEach((d) => {
    for (const k in f) { f[k][0] += d.f[k][1]; f[k][1] += d.f[k][2]; }
    for (const k in d.p) { const s = d.p[k]; if (!s[2]) continue; const q = p[k] || (p[k] = [s[0], 0, 0, 1e9, {}]); if (s[0]) q[0] = s[0]; q[1] += s[1]; q[2] += s[2]; q[3] = Math.min(q[3], s[3]); for (const j in s[4]) q[4][j] = (q[4][j] || 0) + s[4][j]; }
  });
  const camps = CAMPS.map((c) => ({ id: c.id, land: land[c.id], wins: f[c.id][0], loss: f[c.id][1] })).sort((a, b) => b.land - a.land || b.wins - a.wins);
  const people = Object.values(p).map((q) => ({ name: q[0] || "無名夜班", pts: q[1], wins: q[2], ms: q[3], fav: Object.entries(q[4]).sort((a, b) => b[1] - a[1])[0][0] }));
  // 12/27 13:51 博源：每個陣營貢獻前五名（只算替那個陣營拿的分）
  const tops = {}; CAMPS.forEach((c) => { tops[c.id] = Object.values(p).filter((q) => q[4][c.id]).map((q) => ({ name: q[0] || "無名夜班", pts: q[4][c.id] })).sort((a, b) => b.pts - a.pts).slice(0, 5); });
  return { camps, tops, givers: [...people].sort((a, b) => b.pts - a.pts || a.ms - b.ms), fast: people.filter((q) => q.ms < 1e9).sort((a, b) => a.ms - b.ms) };
}
export function moraleOf(camp, yesterday) {
  const all = CAMPS.reduce((s, c) => s + yesterday.f[c.id][1], 0);
  if (camp === "oy" || !all) return 0;
  return Math.round(Math.max(0, Math.min(WAR.MAXM, (.25 - yesterday.f[camp][1] / all) * 2)) * 20) / 20;
}
