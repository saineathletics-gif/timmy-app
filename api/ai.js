import Anthropic from "@anthropic-ai/sdk";
import { guarded } from "./_lib.js";

let client; // created on first use; reads ANTHROPIC_API_KEY

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "points", "matches", "newTasks"],
  properties: {
    summary: { type: "string" },
    points: { type: "array", items: { type: "string" } },
    matches: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["taskId", "why"],
        properties: { taskId: { type: "string" }, why: { type: "string" } },
      },
    },
    newTasks: { type: "array", items: { type: "string" } },
  },
};

// POST { text, tasks: [{id, text, due}], today } -> { summary, points, matches, newTasks }
export default guarded(async (req, res) => {
  if (req.method !== "POST") return res.status(405).end();
  if (!process.env.ANTHROPIC_API_KEY) return res.status(501).json({ error: "AI summaries are not set up." });
  client = client || new Anthropic();
  const { text, tasks = [], today } = req.body || {};
  if (!text || !String(text).trim()) return res.status(400).json({ error: "empty note" });

  const taskLines = tasks.slice(0, 80).map((t) => `${t.id} | ${String(t.text).slice(0, 200)} | ${t.due || "someday"}`).join("\n") || "(none)";
  const prompt =
    `You help one busy person line up their notes with their daily tasks. Today is ${today || "unknown"}.\n\n` +
    `Summarize the note in at most 2 sentences, give up to 4 short key points, list up to 3 open tasks this note clearly helps with ` +
    `(use the exact ids from the list, with a reason under 12 words), and suggest up to 3 short, concrete new tasks the note implies ` +
    `that are not already on the list. Leave a list empty when nothing fits.\n\n` +
    `<open_tasks>\nid | task | due\n${taskLines}\n</open_tasks>\n\n<note>\n${String(text).slice(0, 20000)}\n</note>`;

  try {
    const msg = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: prompt }],
    });
    if (msg.stop_reason === "refusal") return res.status(422).json({ error: "Claude declined to summarize this note." });
    const out = msg.content.find((b) => b.type === "text");
    const r = JSON.parse(out ? out.text : "{}");
    const ids = new Set(tasks.map((t) => String(t.id)));
    return res.status(200).json({
      summary: String(r.summary || ""),
      points: (r.points || []).map(String).slice(0, 4),
      matches: (r.matches || []).filter((m) => ids.has(String(m.taskId))).slice(0, 3),
      newTasks: (r.newTasks || []).map(String).slice(0, 3),
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return res.status(429).json({ error: "Too many requests. Try again in a minute." });
    if (e instanceof Anthropic.AuthenticationError) return res.status(500).json({ error: "ANTHROPIC_API_KEY is missing or wrong." });
    if (e instanceof Anthropic.APIError) return res.status(502).json({ error: "Claude is unavailable right now." });
    throw e;
  }
});
