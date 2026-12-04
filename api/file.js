import { guarded, supabase, BUCKET } from "./_lib.js";

// GET ?path=...[&download=name] redirects to a short-lived signed link. DELETE ?path=... removes the file.
export default guarded(async (req, res) => {
  const path = String(req.query.path || "");
  if (!path || path.includes("..")) return res.status(400).json({ error: "path required" });
  const store = supabase().storage.from(BUCKET);
  if (req.method === "DELETE") {
    const { error } = await store.remove([path]);
    if (error) throw error;
    return res.status(200).json({ ok: true });
  }
  if (req.method !== "GET") return res.status(405).end();
  const opts = req.query.download ? { download: String(req.query.download) } : undefined;
  const { data, error } = await store.createSignedUrl(path, 60 * 60, opts);
  if (error) return res.status(404).json({ error: "File not found in storage: " + (error.message || "unknown") });
  res.setHeader("Cache-Control", "private, max-age=3000");
  res.writeHead(302, { Location: data.signedUrl });
  return res.end();
});
