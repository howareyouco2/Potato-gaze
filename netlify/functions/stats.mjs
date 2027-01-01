// 2026-12-23 匿名遊玩數據：每局在玩家關掉／切到背景時送來一筆（同一局 sid 會覆蓋）。不存名字、IP。
import { json, store, twDate } from "../lib/board.mjs";

const NUM = (v, max = 1e6) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
const STR = (v, n = 40) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, "").slice(0, n);
const MAP = (o, maxKeys = 400, maxV = 1e5) => {
  const out = {};
  if (o && typeof o === "object") for (const [k, v] of Object.entries(o).slice(0, maxKeys)) out[STR(k, 30)] = NUM(v, maxV);
  return out;
};

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const raw = await req.text();
  if (raw.length > 30000) return json({ error: "too big" }, 413);
  let b;
  try { b = JSON.parse(raw); } catch (_) { return json({ error: "bad json" }, 400); }
  const sid = STR(b.sid, 40).replace(/[^\w-]/g, "");
  if (sid.length < 8) return json({ error: "sid" }, 400);
  const now = Date.now();
  const rec = {
    t: now, sid, plays: NUM(b.plays, 9999),
    os: STR(b.os, 12), app: STR(b.app, 12), touch: !!b.touch, scr: STR(b.scr, 20), gpu: STR(b.gpu, 60), ref: STR(b.ref, 40),
    country: STR(context?.geo?.country?.code, 4),
    loadMs: NUM(b.loadMs, 600000), loadFail: (Array.isArray(b.loadFail) ? b.loadFail : []).slice(0, 20).map((x) => STR(x, 40)),
    startMs: NUM(b.startMs, 3.6e7), playS: NUM(b.playS, 36000), cleared: b.cleared ? 1 : 0, lb: b.lb ? 1 : 0, help: b.help ? 1 : 0,
    caught: (Array.isArray(b.caught) ? b.caught : []).slice(0, 50).map((c) => [NUM(c[0], 36000), Number(c[1]) || 0, Number(c[2]) || 0]),
    stun: NUM(b.stun, 999), chase: NUM(b.chase, 999), escape: NUM(b.escape, 999),
    hide: MAP(b.hide, 50, 999), zones: MAP(b.zones, 400, 36000), last: STR(b.last, 12), clicks: MAP(b.clicks, 200, 9999),
    fortune: b.fortune == null ? null : NUM(b.fortune, 999), zodiac: b.zodiac == null ? null : STR(b.zodiac, 6),
    gacha: (Array.isArray(b.gacha) ? b.gacha : []).slice(0, 10).map((x) => NUM(x, 999)),
    mode: b.mode === "safe" ? "safe" : "normal",   // 2026-12-24 我怕怕模式
    pre: b.pre ? 1 : 0, stage: ["loading", "title", "play"].includes(b.stage) ? b.stage : "", leftMs: NUM(b.leftMs, 3.6e6), titleMs: NUM(b.titleMs, 600000),   // 12/25 更多數據
    set: { hand: STR(b.set?.hand, 6), calm: b.set?.calm ? 1 : 0, sens: STR(b.set?.sens, 6), safe: b.set?.safe ? 1 : 0 },
    firstActS: b.firstActS == null ? -1 : Math.max(-1, Math.min(36000, Math.round(Number(b.firstActS) || -1))), novel: NUM(b.novel, 100),
    cat: { pet: NUM(b.cat?.pet, 999), feed: NUM(b.cat?.feed, 99), hiss: NUM(b.cat?.hiss, 99) },
    btn: MAP(b.btn, 10, 9999), runS: NUM(b.runS, 36000), fps: NUM(b.fps, 240), fpsLow: NUM(b.fpsLow, 240),
    // 12/27 03:30 博源：貓砂小遊戲、名冊分頁、收音機換台、載入畫面
    sc: MAP(b.sc, 20, 999), scBest: NUM(b.scBest, 600000), scQ: b.scQ == null ? -1 : Math.max(-1, Math.min(9, Math.round(Number(b.scQ)))),
    rtab: MAP(b.rtab, 8, 999), radio: MAP(b.radio, 20, 999), ball: MAP(b.ball, 4, 9999), duel: MAP(b.duel, 16, 999),
    // 12/27 17:32 博源：新內容都埋數據。duG 每場＝[自己,對手,實力,結果 1贏0輸2離開,秒,自己掉,對手掉,出手,角擊,反擊,沒力,罐頭,討伐,幀數,連線]
    duG: (Array.isArray(b.duG) ? b.duG : []).slice(0, 40).filter(Array.isArray).map((g) => Array.from({ length: 15 }, (_, i) => Math.max(0, Math.min(3600, Math.round((Number(g[i]) || 0) * 10) / 10)))),
    duS: NUM(b.duS, 36000), anom: MAP(b.anom, 60, 99), shine: NUM(b.shine, 999), roomF: MAP(b.roomF, 5, 240), lost: NUM(b.lost, 99), texk: NUM(b.texk, 20), texo: NUM(b.texo, 20), slim: NUM(b.slim, 1e6),
    // 12/28 釣魷魚。fiG 每局＝[模式 0一般 1怕怕, 結果 0時間到 1收竿 2被撲 3中途離開, 秒, 入袋分, 賠掉分, 支數, 斷線, 最長連釣, 倒影後撐幾秒, 幀數]
    fi: MAP(b.fi, 14, 999), fiS: NUM(b.fiS, 36000),
    fiG: (Array.isArray(b.fiG) ? b.fiG : []).slice(0, 40).filter(Array.isArray).map((g) => Array.from({ length: 10 }, (_, i) => Math.max(0, Math.min(999, Math.round((Number(g[i]) || 0) * 10) / 10)))),
    // 12/28 鹹蔬雞加工室。chG 每局＝[模式 0一般 1怕怕, 結果 0提早收工或時間到 1看到最後一單 2中途離開, 秒, 分數, 出單, 切準, 卡刀, 切錯, 最長連續漂亮, 幀數]
    ch: MAP(b.ch, 14, 999), chS: NUM(b.chS, 36000),
    chG: (Array.isArray(b.chG) ? b.chG : []).slice(0, 40).filter(Array.isArray).map((g) => Array.from({ length: 10 }, (_, i) => Math.max(0, Math.min(999, Math.round((Number(g[i]) || 0) * 10) / 10)))),
    // 12/29 袋我走。bg：open/start/again/reg/board、o卡號＝出現過、t卡號＝被選。bgG 每局＝[模式 0一般 1怕怕, 結果 0爆掉 1中途離開, 秒, 元, 丟幾個, 最大級, 凝視者幾次, 客人數, 最長連塞, 最想吃哪一包 2～7（0沒答）, 幀數]
    bg: MAP(b.bg, 80, 9999), bgS: NUM(b.bgS, 36000),
    bgG: (Array.isArray(b.bgG) ? b.bgG : []).slice(0, 40).filter(Array.isArray).map((g) => Array.from({ length: 11 }, (_, i) => NUM(g[i], i === 3 ? 9e15 : 1e8))),
    // 12/30 鹹蔬餅別想溜。tdG 每局＝[模式 0一般 1怕怕, 結果 0關店 1中途離開, 秒, 第幾波, 剁幾隻, 親手剁, 傳說卡, 遇過幾種, 最高等級, 幀數]
    td: MAP(b.td, 14, 9999), tdS: NUM(b.tdS, 36000),
    tdG: (Array.isArray(b.tdG) ? b.tdG : []).slice(0, 40).filter(Array.isArray).map((g) => Array.from({ length: 10 }, (_, i) => NUM(g[i], 99999))),
    // 2027-01-01 廁所大亂鬥。brG 每局＝[結果 0打完 1中途離開, 秒, 第幾場, 分數, 賣掉幾包, 出牌數, 同題, 打斷大招, 牌組張數, 幀數, 輸在哪種場 1拆箱 2三台 3盲箱 4推車, 是不是頭目場, 流派 1速攻 2人海 3加班]
    // br：open/knock/start/again/day/reg/regauto/regfail/board/boardday/wall/book/shopv/albv/golv/fresh/retry/next、p_卡＝選卡、d_卡＝丟卡、buy_＝福利社。ent＝[標題準備花幾毫秒, 按開始後等幾毫秒, 進場最卡的一格幾毫秒]
    br: MAP(b.br, 160, 9999), brS: NUM(b.brS, 36000), brLd: NUM(b.brLd, 120000), ent: [0, 1, 2].map((i) => NUM(Array.isArray(b.ent) ? b.ent[i] : 0, 60000)),
    brG: (Array.isArray(b.brG) ? b.brG : []).slice(0, 40).filter(Array.isArray).map((g) => Array.from({ length: 13 }, (_, i) => NUM(g[i], 9999999))),
    // 12/30 真魷味釣場。f2G 每局＝[模式 0一般 1怕怕, 結果 0用完愛心 1中途收攤, 秒, 總分, 第幾竿, 幾件, 被撲幾次, 最長連釣, 圖鑑數, 幀數]
    f2: MAP(b.f2, 14, 9999), f2S: NUM(b.f2S, 36000),
    f2G: (Array.isArray(b.f2G) ? b.f2G : []).slice(0, 40).filter(Array.isArray).map((g) => Array.from({ length: 10 }, (_, i) => NUM(g[i], i === 3 ? 9e9 : 99999))),
    sf: NUM(b.sf, 99),   // 12/30 打開本月最佳員工幾次
    menuMusic: b.menuMusic ? 1 : 0, gossip: NUM(b.gossip, 999),
  };
  try { await store().setJSON(`s/${twDate(now)}/${sid}`, rec); } catch (_) { return json({ error: "store" }, 503); }
  return new Response(null, { status: 204 });
};

export const config = { path: "/api/stats" };
