import { json } from "../lib/board.mjs";

export default async () => json({ ok: "potato-gaze" });

export const config = { path: "/api/ping" };
