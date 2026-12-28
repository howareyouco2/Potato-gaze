// 2026-12-28 帳號A（代主席）：地盤戰 AI 玩家。博源 12/28：冷門陣營沒人玩很可憐，放 AI 去搶地盤；AI 當成一般玩家（不標示）、會上貢獻榜，但一天不會玩太多場。
// 每個陣營 5 位，固定 pid（看起來跟真人一樣），各自有上線時段。BOT_ON 改 false 就整個停掉（已經打過的場次留著；要清掉就刪 pid 是下面這些的事件）。
export const BOT_ON = true;
export const BOT = {
  PER_DAY: [1, 3],      // 每位每天基本 1～3 場
  BOOST: 1,             // 陣營今天真人不到 3 場：每位多 1 場（最多 4 場）
  MAX: 4,
  CAP: 30,              // 全部 AI 一天最多幾場……
  SHARE: 0.43,          // ……或真人場數的 43%（約占全部的 3 成），取大的
  WIN: 0.5,             // 勝率五五波
};
const N = {
  oy: ["阿凱值夜班", "蚵仔煎狂熱", "肉鬆蛋餅", "下班別找我", "Ray"],
  egg: ["小葉子", "Jenny🌙", "荷包蛋要半熟", "睡不飽", "Momo"],
  sq: ["夜貓子阿哲", "小魷", "鹹酥雞配可樂", "Yuki", "阿芬"],
  etc: ["洋芋片控", "阿嬤的孫", "今天也加班", "大雄", "小胖"],
};
// 上線時段（台灣時間，小時）：大部分晚上，少數下午或半夜
const H = [[20, 24], [21, 25], [19, 23], [13, 18], [22, 26]];
export const BOTS = Object.entries(N).flatMap(([camp, names], ci) => names.map((name, i) => ({
  pid: "p" + ((ci * 7919 + i * 104729 + 12345) * 2654435761 >>> 0).toString(36).padStart(7, "0") + "a" + ci + i,   // 長得像一般裝置編號
  name, camp, hours: H[(i + ci) % H.length],
})));
export const BOT_PIDS = new Set(BOTS.map((b) => b.pid));
// 同一天同一位 AI 的行程固定（重算也一樣）
export function rng(seed) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
