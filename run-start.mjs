import { json, store } from "../lib/board.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const token = crypto.randomUUID();
  await store().setJSON("r/" + token, { t: Date.now(), used: false });
  return json({ token });
};

export const config = { path: "/api/run/start" };
