import { guarded } from "./_lib.js";

// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD  -> { events: [...] } read through the Apps Script bridge on Timmy's Google account.
export default guarded(async (req, res) => {
  const base = process.env.CALENDAR_BRIDGE_URL, key = process.env.CALENDAR_BRIDGE_KEY;
  if (!base || !key) return res.status(501).json({ error: "calendar not configured" });
  const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
  if (!ok(req.query.from) || !ok(req.query.to)) return res.status(400).json({ error: "from and to required" });
  const url = new URL(base);
  url.searchParams.set("key", key);
  url.searchParams.set("from", req.query.from);
  url.searchParams.set("to", req.query.to);
  const r = await fetch(url, { redirect: "follow" });
  const text = await r.text();
  let body;
  try { body = JSON.parse(text); } catch { return res.status(502).json({ error: "calendar bridge did not return JSON. Check the deployment is set to 'Anyone'." }); }
  if (body.error) return res.status(502).json({ error: "calendar bridge: " + body.error });
  return res.status(200).json({ events: Array.isArray(body.events) ? body.events : [] });
});
