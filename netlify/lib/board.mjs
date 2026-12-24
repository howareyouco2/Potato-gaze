import { getStore } from "@netlify/blobs";

export const store = () => getStore({ name: "potato-board", consistency: "strong" });

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const TZ = 8 * 3600 * 1000;
export const twDate = (t = Date.now()) => new Date(t + TZ).toISOString().slice(0, 10);
export const twMonth = (t = Date.now()) => new Date(t + TZ).toISOString().slice(0, 7);

const A = ["發抖的", "不敢回頭的", "跑很快的", "躲櫃子的", "拿手電筒的", "迷路的", "冷靜的", "餓肚子的", "膽小的", "愛吃蚵仔煎的", "半夜的", "最後的", "沒下班的", "踮腳走的"];
const B = ["夜班", "店員", "警衛", "新人", "巡夜人", "值班員", "理貨員"];
export const randName = () => A[(Math.random() * A.length) | 0] + B[(Math.random() * B.length) | 0] + (1 + ((Math.random() * 98) | 0)) + "號";

const BAD = ["幹", "靠北", "操你", "雞掰", "機掰", "王八", "屁眼", "去死", "fuck", "shit", "bitch", "nigger", "admin", "管理員", "店長"];
export function cleanName(raw) {
  const n = String(raw || "").replace(/[\u0000-\u001f<>&"'`\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 12);
  const low = n.toLowerCase();
  if ([...n].length < 2 || BAD.some((w) => low.includes(w))) return { name: randName(), renamed: true };
  return { name: n, renamed: false };
}

export function clearDesc(sec, stun, caught) {
  const t = sec < 150 ? "手腳超快" : sec < 300 ? "動作俐落" : sec < 600 ? "穩紮穩打" : "慢慢摸、終於下班";
  let title;
  if (caught === 0 && stun === 0) title = "無聲無息：沒被抓、也沒用過強光";
  else if (caught === 0 && stun >= 3) title = `強光達人：閃了馬鈴薯人 ${stun} 次，一次都沒被抓`;
  else if (caught === 0) title = "毫髮無傷：一次都沒被抓到";
  else if (caught >= 5) title = `打不死的夜班：被抓 ${caught} 次還是撐到下班`;
  else if (stun >= 3) title = `強光達人：閃了馬鈴薯人 ${stun} 次`;
  else title = `驚險過關：被抓 ${caught} 次`;
  return `${title}（${t}）`;
}

const pad = (n, w) => String(n).padStart(w, "0");
const keyOf = (r) => `${pad(r.ms, 9)}-${pad(r.id, 16)}`;
const row = (r) => ({ id: r.id, name: r.name, ms: r.ms, stun: r.stun, caught: r.caught, descr: r.descr, date: r.date });

async function keysUnder(st, prefix) {
  const { blobs } = await st.list({ prefix });
  return blobs.map((b) => b.key).sort();
}

export async function topList(st, scope, limit) {
  const n = Math.max(1, Math.min(100, limit | 0 || 10));
  const keys = (await keysUnder(st, scope === "all" ? "a/" : `m/${twMonth()}/`)).slice(0, n);
  const rows = await Promise.all(keys.map((k) => st.get(k, { type: "json" })));
  return rows.filter(Boolean).map(row);
}

export async function addScore(st, rec) {
  const k = keyOf(rec);
  if (rec.review) {
    await st.setJSON(`q/${rec.month}/${k}`, rec);
  } else {
    await st.setJSON(`m/${rec.month}/${k}`, rec);
    await st.setJSON(`a/${k}`, rec);
  }
  const keys = await keysUnder(st, `m/${rec.month}/`);
  return keys.filter((x) => x.slice(x.lastIndexOf("/") + 1) < k).length + 1;
}
