import { json, store, topList } from "../lib/board.mjs";

export default async (req) => {
  const u = new URL(req.url);
  const scope = u.searchParams.get("scope") === "all" ? "all" : "month";
  const limit = parseInt(u.searchParams.get("limit") || "10", 10);
  try {
    return json({ list: await topList(store(), scope, limit) });
  } catch (e) {
    return json({ error: "排行榜暫時讀不到" }, 500);
  }
};

export const config = { path: "/api/top" };
