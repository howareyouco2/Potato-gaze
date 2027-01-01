// 2026-12-23 統計頁用：把某一天的匿名遊玩紀錄加總（結果快取 10 分鐘，過去的日子算一次就存起來）
import { json, store, twDate } from "../lib/board.mjs";

const inc = (o, k, v = 1) => { if (k === undefined || k === null || k === "") return; o[k] = (o[k] || 0) + v; };
const top = (o, n = 40) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

async function compute(st, date) {
  const { blobs } = await st.list({ prefix: `s/${date}/` });
  const keys = blobs.map((b) => b.key), t0 = Date.now(), recs = [];
  for (let i = 0; i < keys.length && Date.now() - t0 < 8000; i += 50) {
    const part = await Promise.all(keys.slice(i, i + 50).map((k) => st.get(k, { type: "json" }).catch(() => null)));
    recs.push(...part.filter(Boolean));
  }
  const A = { date, total: keys.length, counted: recs.length, started: 0, cleared: 0, lb: 0, help: 0, returning: 0,
    playMin: { "<1": 0, "1-3": 0, "3-5": 0, "5-10": 0, "10+": 0 }, playMed: 0, playAvg: 0,
    stunAvg: 0, chase: 0, escape: 0, caughtN: 0, caught: [], zones: {}, quit: {}, hide: {}, clicks: {}, fortune: {}, zodiac: {}, gacha: {},
    useCrouch: 0, useBack: 0, useRun: 0, loadAvg: 0, loadFailRuns: 0, loadFailFiles: {}, fps: { avg: 0, "<20": 0, "20-30": 0, "30-45": 0, "45+": 0 }, fpsByOs: {},
    os: {}, app: {}, country: {}, gpu: {}, appPlay: {},
    safe: { started: 0, cleared: 0, playMed: 0, normalPlayMed: 0, clicks: {}, zones: {}, returning: 0 },   // 2026-12-24 我怕怕模式
    funnel: { visits: 0, leftLoading: 0, leftTitle: 0, started: 0, leftLoadingMed: 0, titleMed: 0 },   // 12/25 更多數據
    setting: { hand: {}, calm: 0, sens: {} }, firstActMed: 0, noAct: 0,
    novel: { opened: 0, half: 0, done: 0 }, cat: { petRuns: 0, pets: 0, feedRuns: 0, hissRuns: 0 },
    gachaPerRun: 0, gachaRuns: 0, shares: {}, appClear: {},
    // 12/27 03:30 新東西
    scoop: { openRuns: 0, playRuns: 0, clearRuns: 0, regRuns: 0, againRuns: 0, bagRuns: 0, squidRuns: 0, plays: 0, clears: 0, drops: 0, wrongs: 0, bestMed: 0, best: 0, tiers: {} },
    duel: { runs: 0, opens: 0, poster: 0, btn: {}, starts: 0, games: 0, playRuns: 0, multi: 0, secMed: 0, lv: { 1: [0, 0, 0, 0], 2: [0, 0, 0, 0], 3: [0, 0, 0, 0] }, pick: {}, raid: 0, offline: 0, shots: 0, corner: 0, ctr: 0, low: 0, can: 0, falls: 0, ctrGames: 0, fps: 0, loseAt: [0, 0, 0] },
    fish: { openRuns: 0, opens: 0, playRuns: 0, againRuns: 0, regRuns: 0, boardRuns: 0, secMed: 0, games: 0, res: [0, 0, 0, 0], safeGames: 0, scoreMed: 0, best: 0, lostMed: 0, lostMax: 0, squids: 0, snaps: 0, streakMed: 0, holdMed: 0, fps: 0, safeMed: 0, tiers: {} },   // 12/28 釣魷魚
    staff: { runs: 0, opens: 0 },
    fish2: { openRuns: 0, opens: 0, playRuns: 0, againRuns: 0, regRuns: 0, boardRuns: 0, games: 0, left: 0, safeGames: 0, secMed: 0, lenMed: 0, rodMed: 0, scoreMed: 0, best: 0, bestRod: 0, hitMed: 0, dexMed: 0, fps: 0, perRun: 0, rod: {} },
    brawl: { openRuns: 0, opens: 0, playRuns: 0, againRuns: 0, dayRuns: 0, regRuns: 0, boardRuns: 0, games: 0, left: 0, secMed: 0, lenMed: 0, rdMed: 0, scoreMed: 0, best: 0, killMed: 0, fps: 0, perRun: 0, rd: {}, knock: 0, wall: 0, retry: 0, regFail: 0, next: 0, fresh: 0, book: 0, shop: 0, buy: {}, pick: {}, drop: {}, obj: {}, sch: {}, bossLost: 0, dayGames: 0, guideTo: 0, guideGo: 0, ldMed: 0 },
    enter: { n: 0, warmMed: 0, waitMed: 0, hitchMed: 0, hitch90: 0, slow: 0 },
    td: { openRuns: 0, opens: 0, playRuns: 0, againRuns: 0, regRuns: 0, boardRuns: 0, games: 0, left: 0, safeGames: 0, secMed: 0, lenMed: 0, waveMed: 0, best: 0, killMed: 0, handMed: 0, fps: 0, perRun: 0, wv: {}, lg: {} },
    bag: { openRuns: 0, opens: 0, playRuns: 0, againRuns: 0, regRuns: 0, boardRuns: 0, secMed: 0, games: 0, left: 0, lenMed: 0, scoreMed: 0, best: 0, nMed: 0, served: 0, gz: 0, fps: 0, safeGames: 0, perRun: 0, mx: {}, tiers: {}, vote: {}, asked: 0, card: {} },
    chop: { openRuns: 0, opens: 0, playRuns: 0, againRuns: 0, regRuns: 0, boardRuns: 0, bragRuns: 0, secMed: 0, games: 0, res: [0, 0, 0], scoreMed: 0, best: 0, orders: 0, orderBest: 0, good: 0, miss: 0, wrong: 0, streakMed: 0, fps: 0, safeGames: 0, safeMed: 0, tiers: {} },   // 12/28 鹹蔬雞加工室
    iab: { seen: 0, copy: 0, open: 0 }, anom: {}, shine: 0, roomF: {}, tex: { lostRuns: 0, k: 0, o: 0, slim: 0, lostBy: {} }, ball: { throwRuns: 0, throws: 0, swatRuns: 0, swats: 0 }, rtab: {}, radio: {}, load: { menuMusic: 0, gossipMed: 0, preMenuMusic: 0 } };
  const play = [], loads = [], fpsA = [], osF = {}, safePlay = [], normPlay = [];
  const fiB = [], fiL = [], fiK = [], fiH = [], fiF = [], fiSec = [], fiSafe = [];
  const chP = [], chK = [], chF = [], chSec = [], chSafe = [], chO = [];
  const f2T = [], f2P = [], f2W = [], f2H = [], f2D = [], f2F = [], f2Sec = [], f2C = [];
  const brT = [], brR = [], brP = [], brK = [], brF = [], brSec = [], brC = [], brLd = [], enW = [], enA = [], enH = [];
  const tdT = [], tdW = [], tdK = [], tdH = [], tdF = [], tdSec = [], tdC = [];
  const bgT = [], bgP = [], bgN = [], bgF = [], bgSec = [], bgC = [];
  const duSec = [], duFps = [], lvSec = { 1: [], 2: [], 3: [] }, rF = {};
  const leftL = [], titleT = [], firstA = [], scB = [], gosA = []; let gachaN = 0;
  for (const r of recs) {
    A.funnel.visits++;
    if (r.app && r.app !== "瀏覽器") A.iab.seen++; if (r.clicks?.iabCopy) A.iab.copy++; if (r.clicks?.iabOpen) A.iab.open++;   // 開場提醒用瀏覽器開（沒按開始就離開的也算）
    if (r.menuMusic) { A.load.menuMusic++; if (r.pre) A.load.preMenuMusic++; }
    if (r.gossip) gosA.push(r.gossip);
    if (r.pre) { if (r.stage === "loading") { A.funnel.leftLoading++; if (r.leftMs) leftL.push(r.leftMs); } else A.funnel.leftTitle++; continue; }   // 還沒按開始就走的人：只算漏斗
    if (r.titleMs) titleT.push(r.titleMs);
    const s = r.startMs > 0;
    if (s) A.started++;
    if (r.cleared) A.cleared++;
    if (r.lb) A.lb++;
    if (r.help) A.help++;
    if (r.plays > 1) A.returning++;
    inc(A.os, r.os); inc(A.app, r.app); inc(A.country, r.country); inc(A.gpu, r.gpu);
    if (r.loadMs) loads.push(r.loadMs);
    if (r.loadFail && r.loadFail.length) { A.loadFailRuns++; r.loadFail.forEach((f) => inc(A.loadFailFiles, f)); }
    if (!s) continue;
    A.funnel.started++;
    if (r.set && r.set.hand) { inc(A.setting.hand, r.set.hand); if (r.set.calm) A.setting.calm++; inc(A.setting.sens, r.set.sens); }
    if (r.firstActS >= 0) firstA.push(r.firstActS); else if (r.firstActS === -1 && r.stage === "play") A.noAct++;
    if (r.novel > 0) { A.novel.opened++; if (r.novel >= 50) A.novel.half++; if (r.novel >= 97) A.novel.done++; }
    if (r.cat) { if (r.cat.pet) { A.cat.petRuns++; A.cat.pets += r.cat.pet; } if (r.cat.feed) A.cat.feedRuns++; if (r.cat.hiss) A.cat.hissRuns++; }
    if (r.gacha && r.gacha.length) { A.gachaRuns++; gachaN += r.gacha.length; }
    if (r.sc) { const c = r.sc, K = A.scoop;   // 12/27 貓砂小遊戲
      if (c.open) K.openRuns++; if (c.start) { K.playRuns++; K.plays += c.start; } if (c.clear) { K.clearRuns++; K.clears += c.clear; }
      if (c.reg) K.regRuns++; if (c.again) K.againRuns++; if (c.bag) K.bagRuns++; if (c.squid) K.squidRuns++;
      K.drops += c.drop || 0; K.wrongs += c.wrong || 0;
      if (r.scBest) { scB.push(r.scBest); if (!K.best || r.scBest < K.best) K.best = r.scBest; }
      if (r.scQ >= 0) inc(K.tiers, r.scQ); }
    if (r.duel) { if (r.duel.open) { A.duel.runs++; A.duel.opens += r.duel.open; } if (r.duel.poster) A.duel.poster += r.duel.poster; for (const [k, v] of Object.entries(r.duel)) { if (/^start/.test(k)) A.duel.starts += v; else if (k !== "open" && k !== "poster") inc(A.duel.btn, k, v); } }
    if (r.fi) { const F = A.fish, c = r.fi;   // 12/28 釣魷魚
      if (c.open) { F.openRuns++; F.opens += c.open; } if (c.start) F.playRuns++; if (c.again) F.againRuns++; if (c.reg) F.regRuns++; if (c.board) F.boardRuns++;
      if (r.fiS) fiSec.push(r.fiS);
      for (const [safe, how, , p, lost, n, snap, mx, hold, fps] of r.fiG || []) {
        if (fps) fiF.push(fps); F.squids += n; F.snaps += snap;
        if (safe) { F.safeGames++; if (how !== 3) fiSafe.push(p); continue; }
        F.games++; if (F.res[how] !== undefined) F.res[how]++; if (how === 3) continue;
        fiB.push(p); fiK.push(mx); if (hold) fiH.push(hold); if (p > F.best) F.best = p; if (how === 2) { fiL.push(lost); if (lost > F.lostMax) F.lostMax = lost; }
        inc(F.tiers, p < 5 ? "0-4" : p < 12 ? "5-11" : p < 20 ? "12-19" : p < 28 ? "20-27" : "28+"); } }
    if (r.ch) { const F = A.chop, c = r.ch;   // 12/28 鹹蔬雞加工室
      if (c.open) { F.openRuns++; F.opens += c.open; } if (c.start) F.playRuns++; if (c.again) F.againRuns++; if (c.reg) F.regRuns++; if (c.board) F.boardRuns++; if (c.brag) F.bragRuns++;
      if (r.chS) chSec.push(r.chS);
      for (const [safe, how, , p, done, good, miss, wrong, mx, fps] of r.chG || []) {
        if (fps) chF.push(fps); if (safe) { F.safeGames++; if (how !== 2) chSafe.push(p); continue; }
        F.games++; if (F.res[how] !== undefined) F.res[how]++; F.good += good; F.miss += miss; F.wrong += wrong; if (how === 2) continue;
        chP.push(p); chK.push(mx); chO.push(done); if (p > F.best) F.best = p; if (done > F.orderBest) F.orderBest = done;
        inc(F.tiers, p < 12 ? "0-11" : p < 35 ? "12-34" : p < 60 ? "35-59" : p < 100 ? "60-99" : "100+"); } }
    if (r.sf) { A.staff.runs++; A.staff.opens += r.sf; }
    if (r.f2) { const F = A.fish2, c = r.f2;   // 12/30 真魷味釣場
      if (c.open) { F.openRuns++; F.opens += c.open; } if (c.start || c.again) F.playRuns++; if (c.again) F.againRuns++; if (c.reg) F.regRuns++; if (c.board) F.boardRuns++;
      if (r.f2S) f2Sec.push(r.f2S); if ((r.f2G || []).length) f2C.push(r.f2G.length);
      for (const [safe, how, sec, p, w, , hit, , dex, fps] of r.f2G || []) { F.games++; if (safe) F.safeGames++; if (fps) f2F.push(fps); if (how === 1) { F.left++; continue; } f2T.push(sec); f2P.push(p); f2W.push(w); f2H.push(hit); f2D.push(dex); if (p > F.best) F.best = p; if (w > F.bestRod) F.bestRod = w; inc(F.rod, w < 4 ? 0 : w < 7 ? 1 : w < 10 ? 2 : w < 14 ? 3 : 4); } }
    if (r.ent && r.ent[2]) { A.enter.n++; enW.push(r.ent[0]); enA.push(r.ent[1]); enH.push(r.ent[2]); if (r.ent[2] >= 500) A.enter.slow++; }
    { const c = r.clicks || {}; if (c.gd_to_brawl) A.brawl.guideTo++; if (c.gd_go_brawl) A.brawl.guideGo++; }
    if (r.br) { const F = A.brawl, c = r.br; if (c.knock) F.knock++; if (c.wall) F.wall++; if (c.next) F.next++; if (c.fresh) F.fresh++; if (c.book) F.book++; if (c.shopv) F.shop++; F.retry += c.retry || 0; F.regFail += c.regfail || 0; if (r.brLd) brLd.push(r.brLd);
      for (const [k, v] of Object.entries(c)) { if (k.startsWith("p_")) inc(F.pick, k.slice(2), v); else if (k.startsWith("d_")) inc(F.drop, k.slice(2), v); else if (k.startsWith("buy_")) inc(F.buy, k.slice(4), v); }   // 2027-01-01 廁所大亂鬥
      if (c.open) { F.openRuns++; F.opens += c.open; } if (c.start || c.again || c.day) F.playRuns++; if (c.again) F.againRuns++; if (c.day) F.dayRuns++; if (c.reg) F.regRuns++; if (c.board) F.boardRuns++;
      if (r.brS) brSec.push(r.brS); if ((r.brG || []).length) brC.push(r.brG.length);
      for (const [how, sec, rd, p, k, , day, , , fps, ob, bs, sc] of r.brG || []) { F.games++; if (day) F.dayGames++; if (fps) brF.push(fps); if (how === 1) { F.left++; continue; } brT.push(sec); brR.push(rd); brP.push(p); brK.push(k); if (p > F.best) F.best = p; inc(F.obj, ob || 0); inc(F.sch, sc || 0); if (bs) F.bossLost++; if (rd > (F.bestRd || 0)) F.bestRd = rd; inc(F.rd, rd < 3 ? 0 : rd < 5 ? 1 : rd < 8 ? 2 : rd < 12 ? 3 : 4); } }
    if (r.td) { const F = A.td, c = r.td;   // 12/30 鹹蔬餅別想溜
      if (c.open) { F.openRuns++; F.opens += c.open; } if (c.start || c.again) F.playRuns++; if (c.again) F.againRuns++; if (c.reg) F.regRuns++; if (c.board) F.boardRuns++;
      if (r.tdS) tdSec.push(r.tdS); if ((r.tdG || []).length) tdC.push(r.tdG.length);
      for (const [safe, how, sec, w, k, hk, lg, , , fps] of r.tdG || []) { F.games++; if (safe) F.safeGames++; if (fps) tdF.push(fps); if (how === 1) { F.left++; continue; } tdT.push(sec); tdW.push(w); tdK.push(k); tdH.push(hk); if (w > F.best) F.best = w; inc(F.wv, w < 5 ? 0 : w < 10 ? 1 : w < 15 ? 2 : w < 20 ? 3 : 4); inc(F.lg, lg); } }
    if (r.bg) { const F = A.bag, c = r.bg;   // 12/29 袋我走
      if (c.open) { F.openRuns++; F.opens += c.open; } if (c.start) F.playRuns++; if (c.again) F.againRuns++; if (c.reg) F.regRuns++; if (c.board) F.boardRuns++;
      for (const [k, v] of Object.entries(c)) { const m = /^([ot])(\d+)$/.exec(k); if (m) { const q = F.card[m[2]] ||= [0, 0]; q[m[1] === "o" ? 0 : 1] += v; } }
      if (r.bgS) bgSec.push(r.bgS); if ((r.bgG || []).length) bgC.push(r.bgG.length);
      for (const [safe, how, sec, p, n, mx, gz, served, , vote, fps] of r.bgG || []) {
        F.games++; if (safe) F.safeGames++; if (fps) bgF.push(fps); if (how === 1) { F.left++; continue; }
        bgT.push(sec); bgP.push(p); bgN.push(n); F.served += served; if (gz) F.gz++; if (p > F.best) F.best = p; inc(F.mx, mx); F.asked++; if (vote >= 2 && vote <= 7) inc(F.vote, vote);
        inc(F.tiers, p < 5000 ? "0" : p < 15000 ? "1" : p < 30000 ? "2" : p < 60000 ? "3" : "4"); } }
    if (r.duS) duSec.push(r.duS);
    if (r.duG && r.duG.length) { const D = A.duel; D.playRuns++; if (r.duG.length > 1) D.multi++;
      for (const [me, foe, lv, res, sec, falls, downs, shots, cor, ctr, low, can, raid, fps, net] of r.duG) {
        const L = D.lv[lv]; if (!L) continue; D.games++; L[res === 1 ? 0 : res === 0 ? 1 : 2]++; if (res === 1) lvSec[lv].push(sec);
        const p = D.pick[me] ||= [0, 0]; p[0]++; if (res === 1) p[1]++;
        if (raid) D.raid++; if (!net) D.offline++; if (fps) duFps.push(fps); if (ctr) D.ctrGames++; if (res === 0) D.loseAt[Math.min(2, downs)]++;
        D.shots += shots; D.corner += cor; D.ctr += ctr; D.low += low; D.can += can; D.falls += falls; } }
    for (const [k, v] of Object.entries(r.anom || {})) inc(A.anom, k, v);
    A.shine += r.shine || 0;
    for (const [k, v] of Object.entries(r.roomF || {})) if (v) (rF[k] ||= []).push(v);
    if (r.lost) { A.tex.lostRuns++; inc(A.tex.lostBy, `${r.os}・${r.app}`); } if (r.texk) A.tex.k++; if (r.texo) A.tex.o++; if (r.slim) A.tex.slim++;   // 12/27 華元：繼承之戰
    if (r.ball) { if (r.ball.throw) { A.ball.throwRuns++; A.ball.throws += r.ball.throw; } if (r.ball.swat) { A.ball.swatRuns++; A.ball.swats += r.ball.swat; } }   // 12/27 彈力球
    for (const [k, v] of Object.entries(r.rtab || {})) inc(A.rtab, k, v);
    for (const [k, v] of Object.entries(r.radio || {})) inc(A.radio, k, v);
    for (const [k, v] of Object.entries(r.clicks || {})) if (/^(share|save)_/.test(k)) inc(A.shares, k, v);
    (A.appClear[r.app] ||= [0, 0]); A.appClear[r.app][1]++; if (r.cleared) A.appClear[r.app][0]++;
    if (r.mode === "safe") {
      A.safe.started++; if (r.cleared) A.safe.cleared++; if (r.plays > 1) A.safe.returning++; safePlay.push(r.playS);
      for (const [k, v] of Object.entries(r.clicks || {})) inc(A.safe.clicks, k, v);
      for (const [k, v] of Object.entries(r.zones || {})) inc(A.safe.zones, k, v);
    } else normPlay.push(r.playS);
    const m = r.playS / 60; play.push(r.playS);
    inc(A.playMin, m < 1 ? "<1" : m < 3 ? "1-3" : m < 5 ? "3-5" : m < 10 ? "5-10" : "10+");
    (A.appPlay[r.app] ||= []).push(r.playS);
    A.stunAvg += r.stun || 0; A.chase += r.chase || 0; A.escape += r.escape || 0;
    (r.caught || []).forEach((c) => { A.caughtN++; if (A.caught.length < 3000) A.caught.push([c[1], c[2]]); });
    for (const [k, v] of Object.entries(r.zones || {})) inc(A.zones, k, v);
    if (!r.cleared && r.last) inc(A.quit, r.last);
    for (const [k, v] of Object.entries(r.hide || {})) inc(A.hide, k, v);
    for (const [k, v] of Object.entries(r.clicks || {})) inc(A.clicks, k, v);
    if (r.fortune !== null && r.fortune !== undefined) inc(A.fortune, r.fortune);
    if (r.zodiac) inc(A.zodiac, r.zodiac);
    (r.gacha || []).forEach((g) => inc(A.gacha, g));
    if (r.btn?.crouch) A.useCrouch++;
    if (r.btn?.back) A.useBack++;
    if (r.runS > 0) A.useRun++;
    if (r.fps) { fpsA.push(r.fps); inc(A.fps, r.fps < 20 ? "<20" : r.fps < 30 ? "20-30" : r.fps < 45 ? "30-45" : "45+"); (osF[r.os] ||= []).push(r.fps); }
  }
  Object.assign(A.fish, { secMed: median(fiSec), scoreMed: median(fiB), lostMed: median(fiL), streakMed: median(fiK), holdMed: median(fiH), fps: Math.round(median(fiF)), safeMed: median(fiSafe) });
  Object.assign(A.chop, { secMed: median(chSec), scoreMed: median(chP), streakMed: median(chK), orders: median(chO), fps: Math.round(median(chF)), safeMed: median(chSafe) });
  Object.assign(A.fish2, { secMed: median(f2Sec), lenMed: median(f2T), scoreMed: median(f2P), rodMed: median(f2W), hitMed: median(f2H), dexMed: median(f2D), fps: Math.round(median(f2F)), perRun: median(f2C) });
  Object.assign(A.brawl, { secMed: median(brSec), lenMed: median(brT), rdMed: median(brR), scoreMed: median(brP), killMed: median(brK), fps: Math.round(median(brF)), perRun: median(brC), ldMed: median(brLd) });
  { const s = [...enH].sort((a, b) => a - b); Object.assign(A.enter, { warmMed: median(enW), waitMed: median(enA), hitchMed: median(enH), hitch90: s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.9))] : 0 }); }
  A.brawl.pick = top(A.brawl.pick, 60); A.brawl.drop = top(A.brawl.drop, 20); A.brawl.buy = top(A.brawl.buy, 10);
  Object.assign(A.td, { secMed: median(tdSec), lenMed: median(tdT), waveMed: median(tdW), killMed: median(tdK), handMed: median(tdH), fps: Math.round(median(tdF)), perRun: median(tdC) });
  Object.assign(A.bag, { secMed: median(bgSec), lenMed: median(bgT), scoreMed: median(bgP), nMed: median(bgN), fps: Math.round(median(bgF)), perRun: median(bgC) });
  A.duel.secMed = median(duSec); A.duel.fps = median(duFps); for (const k in lvSec) A.duel.lv[k][3] = median(lvSec[k]);
  for (const [k, a] of Object.entries(rF)) A.roomF[k] = [median(a), a.length, a.filter((v) => v < 30).length];
  A.scoop.bestMed = median(scB); A.load.gossipMed = median(gosA);
  A.funnel.leftLoadingMed = Math.round(median(leftL)); A.funnel.titleMed = Math.round(median(titleT)); A.firstActMed = median(firstA);
  A.gachaPerRun = A.gachaRuns ? Math.round(gachaN / A.gachaRuns * 10) / 10 : 0;
  A.safe.playMed = median(safePlay); A.safe.normalPlayMed = median(normPlay); A.safe.clicks = top(A.safe.clicks, 20);
  A.playMed = median(play); A.playAvg = play.length ? Math.round(play.reduce((a, b) => a + b, 0) / play.length) : 0;
  A.stunAvg = A.started ? Math.round(A.stunAvg / A.started * 10) / 10 : 0;
  A.loadAvg = loads.length ? Math.round(median(loads)) : 0;
  A.fps.avg = fpsA.length ? Math.round(median(fpsA)) : 0;
  for (const [o, a] of Object.entries(osF)) A.fpsByOs[o] = [Math.round(median(a)), a.length];
  for (const [k, a] of Object.entries(A.appPlay)) A.appPlay[k] = [Math.round(median(a)), a.length];
  A.clicks = top(A.clicks, 60); A.quit = top(A.quit, 30); A.gpu = top(A.gpu, 15); A.country = top(A.country, 10); A.loadFailFiles = top(A.loadFailFiles, 20);
  return A;
}

export default async (req) => {
  const u = new URL(req.url), today = twDate();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(u.searchParams.get("date") || "") ? u.searchParams.get("date") : today;
  const st = store(), ck = `agg/${date}`;
  try {
    const c = await st.get(ck, { type: "json" });
    if (c && (c.final || Date.now() - c.at < 10 * 60 * 1000)) return json({ ...c.data, cachedAt: c.at });
    const data = await compute(st, date);
    const at = Date.now();
    await st.setJSON(ck, { at, final: date < today && data.counted === data.total, data });
    return json({ ...data, cachedAt: at });
  } catch (e) {
    return json({ error: "統計暫時算不出來" }, 500);
  }
};

export const config = { path: "/api/stats/summary" };
