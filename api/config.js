import { guarded } from "./_lib.js";

// Tells the app which optional features are set up, so it can hide the rest.
export default guarded(async (req, res) => res.status(200).json({
  ai: Boolean(process.env.ANTHROPIC_API_KEY),
  calendar: Boolean(process.env.CALENDAR_BRIDGE_URL && process.env.CALENDAR_BRIDGE_KEY),
}));
