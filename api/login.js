import { passwordOk, makeSession, setSessionCookie } from "./_lib.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "DELETE") { setSessionCookie(res, "", 0); return res.status(200).json({ ok: true }); }
  if (req.method !== "POST") return res.status(405).end();
  // Slow down guessing a little.
  await new Promise((r) => setTimeout(r, 400));
  if (!passwordOk(req.body && req.body.password)) return res.status(401).json({ error: "wrong password" });
  setSessionCookie(res, makeSession());
  return res.status(200).json({ ok: true });
}
