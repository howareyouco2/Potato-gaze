// 2026-12-26 警衛室門上的交班留言。
// 01:56 Matt：改成自由留言，15 個字內，不能有髒話、貶低、辱罵、色情；不能留網址、電話。
// GET：最新 20 張（12/26 Matt：最多 20 張，新的蓋掉最舊的）（被檢舉 3 次的不顯示）。POST {text, name, pid}：貼一張（同一台裝置 3 分鐘一張）。POST {report:id, pid}：檢舉。
import { json, store, twDate, cleanName, randName } from "../lib/board.mjs";

const KEEP = 20, GAP = 3 * 60 * 1000, MAXLEN = 15, HIDE_AT = 3;

const BAD = [
  // 髒話
  "幹", "干你", "干妳", "操你", "操妳", "操他", "操死", "肏", "靠北", "靠杯", "靠腰", "靠夭", "靠么", "雞掰", "機掰", "基掰", "雞巴", "機巴", "雞八", "機八", "屌", "懶叫", "卵叫", "林北", "恁北", "恁娘", "你娘", "妳娘", "他娘", "娘的", "媽的", "你媽", "妳媽", "他媽", "三小", "殺小", "啥小", "北七", "白七", "87", "fuck", "fuk", "fck", "fk", "wtf", "shit", "damn", "ㄍㄢ", "ㄐㄅ", "ㄎㄅ", "ㄋㄋ", "ㄏㄏ你",
  // 貶低、辱罵、歧視
  "白痴", "白癡", "智障", "腦殘", "低能", "弱智", "廢物", "垃圾人", "你垃圾", "人渣", "去死", "死全家", "全家死", "王八", "畜生", "畜牲", "賤", "婊", "醜八怪", "肥豬", "死胖子", "神經病", "閉嘴", "你滾", "給我滾", "滾蛋", "支那", "黑鬼", "台巴子", "426", "娘炮", "死gay", "甲甲", "低端", "噁男", "噁女", "母狗", "公狗", "bitch", "bastard", "asshole", "retard", "idiot", "stupid", "loser", "kys", "nigg", "fag", "slut", "whore", "cunt",
  // 色情
  "做愛", "打砲", "打炮", "約砲", "約炮", "性交", "口交", "肛交", "自慰", "打手槍", "手淫", "色情", "a片", "av女", "裸", "淫", "騷", "屄", "鮑", "奶子", "乳頭", "胸部", "陰莖", "陰道", "陰蒂", "龜頭", "精液", "射精", "高潮", "強姦", "強暴", "援交", "嫖", "妓", "雞雞", "懶趴", "lp", "sex", "porn", "nude", "dick", "cock", "pussy", "penis", "boob", "tits", "rape", "horny",
];
const LINK = /https?:|www\.|\.(com|tw|net|org|io|app|cc|me|ly|gg)\b|line\s*id|@|加賴|加line|ig帳|\d{6,}/i;
const norm = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}_]/gu, "");
export const badText = (s) => { const n = norm(s); return BAD.some((w) => n.includes(w)) || LINK.test(String(s || "").normalize("NFKC")); };
const show = (list) => list.filter((r) => !(r.rep >= HIDE_AT)).map((r) => ({ id: r.id, x: r.x, t: r.t, w: r.w, name: r.name, date: r.date }));

export default async (req) => {
  const st = store();
  if (req.method === "GET") {
    try { return json({ list: show((await st.get("n/latest", { type: "json" })) || []) }); }
    catch (_) { return json({ error: "store" }, 503); }
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const raw = await req.text();
  if (raw.length > 1000) return json({ error: "too big" }, 413);
  let b;
  try { b = JSON.parse(raw); } catch (_) { return json({ error: "bad json" }, 400); }
  const pid = String(b.pid || "").replace(/[^\w-]/g, "").slice(0, 48);
  if (pid.length < 8) return json({ error: "pid" }, 400);
  try {
    if (b.report) {   // 檢舉：每台裝置每張只算一次，3 次就收起來
      const list = (await st.get("n/latest", { type: "json" })) || [];
      const r = list.find((x) => x.id === String(b.report));
      if (!r) return json({ ok: true });
      r.rp = r.rp || [];
      if (!r.rp.includes(pid.slice(0, 12))) { r.rp.push(pid.slice(0, 12)); r.rep = r.rp.length; await st.setJSON("n/latest", list); }
      return json({ ok: true, list: show(list) });
    }
    const text = String(b.text || "").replace(/[\u0000-\u001f<>&"'`\\]/g, "").replace(/\s+/g, " ").trim();
    const len = [...text].length;
    if (len < 1) return json({ error: "寫點什麼吧" }, 400);
    if (len > MAXLEN) return json({ error: `最多 ${MAXLEN} 個字` }, 400);
    if (badText(text)) return json({ error: "這句不能貼（不能有髒話、罵人、色情、網址或電話）" }, 400);
    let { name } = cleanName(b.name);
    if (badText(name)) name = randName();
    const now = Date.now();
    const last = await st.get(`np/${pid}`, { type: "json" });
    if (last && now - last.t < GAP) return json({ error: "剛剛才貼過，等 3 分鐘再貼" }, 429);
    await st.setJSON(`np/${pid}`, { t: now });
    const list = ((await st.get("n/latest", { type: "json" })) || []).slice(0, KEEP - 1);
    list.unshift({ id: now.toString(36) + pid.slice(0, 4), x: text, name, date: twDate(now), pid: pid.slice(0, 12) });
    await st.setJSON("n/latest", list);
    await st.setJSON(`n/log/${now}`, { x: text, name, pid: pid.slice(0, 12), t: now });   // 留底，之後要查誰亂貼用
    return json({ ok: true, list: show(list) });
  } catch (_) { return json({ error: "store" }, 503); }
};

export const config = { path: "/api/notes" };
