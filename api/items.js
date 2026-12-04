import { guarded, supabase } from "./_lib.js";

const KINDS = new Set(["task", "idea", "note", "file"]);
const clean = (o) => { const { id, ...rest } = o || {}; return rest; };

export default guarded(async (req, res) => {
  const db = supabase().from("items");
  const id = req.query.id;

  if (req.method === "GET") {
    const { data, error } = await db.select("id,data").order("created_at", { ascending: true }).limit(5000);
    if (error) throw error;
    return res.status(200).json({ items: data.map((r) => ({ id: r.id, ...r.data })) });
  }

  if (req.method === "POST") { // create or replace one item: {id, kind, ...}
    const body = req.body || {};
    if (!body.id || !KINDS.has(body.kind)) return res.status(400).json({ error: "id and kind required" });
    const { error } = await db.upsert({ id: String(body.id), kind: body.kind, data: clean(body), updated_at: new Date().toISOString() });
    if (error) throw error;
    return res.status(200).json({ ok: true });
  }

  if (req.method === "PATCH") { // merge fields into one item
    if (!id) return res.status(400).json({ error: "id required" });
    const { data: row, error: e1 } = await db.select("data").eq("id", id).maybeSingle();
    if (e1) throw e1;
    if (!row) return res.status(404).json({ error: "not found" });
    const data = { ...row.data, ...clean(req.body) };
    const patch = { data, updated_at: new Date().toISOString() };
    if (KINDS.has(data.kind)) patch.kind = data.kind;
    const { error } = await db.update(patch).eq("id", id);
    if (error) throw error;
    return res.status(200).json({ ok: true });
  }

  if (req.method === "DELETE") {
    if (!id) return res.status(400).json({ error: "id required" });
    const { error } = await db.delete().eq("id", id);
    if (error) throw error;
    return res.status(200).json({ ok: true });
  }

  return res.status(405).end();
});
