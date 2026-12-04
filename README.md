# Timmy

A personal, installable web app for quick capture (tasks, ideas, notes), today's task list, AI note summaries matched to tasks, phone-to-computer file transfer, and a read-only view of a Google Calendar.

- `public/`: the app (static HTML/JS, installable on iPhone via Add to Home Screen; works offline and syncs when back online)
- `api/`: Vercel serverless functions: password login, items, file upload/download (Supabase Storage), AI summaries (Claude API), calendar
- `supabase/schema.sql`: database table and storage bucket
- `apps-script/Code.gs`: calendar bridge that runs on the calendar owner's Google account

Setup: see [SETUP.md](SETUP.md).
