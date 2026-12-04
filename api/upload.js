import crypto from "node:crypto";
import { guarded, supabase, BUCKET } from "./_lib.js";

// Returns a one-time signed URL the browser uploads the file to directly (skips Vercel's 4.5 MB body limit).
export default guarded(async (req, res) => {
  if (req.method !== "POST") return res.status(405).end();
  const name = String((req.body && req.body.name) || "file").replace(/[^\w.\- ]+/g, "_").slice(-120) || "file";
  const path = new Date().toISOString().slice(0, 7) + "/" + crypto.randomUUID() + "-" + name;
  const { data, error } = await supabase().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error) throw error;
  return res.status(200).json({ path: data.path, signedUrl: data.signedUrl });
});
