# Setting up Timmy

About 45 minutes, once. You need four free accounts (Supabase, Vercel, Anthropic, and the Google account that owns the calendar) plus this GitHub repo.
Keep a note open as you go and paste each value next to its name. You'll enter them all at once in step 4.

| Name | Where it comes from |
|---|---|
| `APP_PASSWORD` | You choose it. It's what you type to unlock Timmy on each device. |
| `SESSION_SECRET` | 40 random letters and numbers, from any password generator. You never type it again. |
| `SUPABASE_URL` | Step 1 |
| `SUPABASE_SERVICE_ROLE_KEY` | Step 1 |
| `ANTHROPIC_API_KEY` | Step 2 |
| `CALENDAR_BRIDGE_URL` | Step 3 |
| `CALENDAR_BRIDGE_KEY` | Step 3 |

## 1. Supabase (stores tasks, notes and files)

1. Sign up at https://supabase.com and click **New project**. Pick a region close to you, such as Singapore. Save the database password somewhere, though Timmy doesn't need it.
2. Once the project is ready, open **SQL Editor**, then **New query**. Paste everything from `supabase/schema.sql` and click **Run**. You should see "Success".
3. Go to **Project Settings**, then **API Keys**. Under **Secret keys**, reveal the `default` key (it starts with `sb_secret_`) and copy it into `SUPABASE_SERVICE_ROLE_KEY`. Don't use the publishable key. On older projects, use the **service_role** key from the **Legacy API keys** tab instead. Never share this key or put it in the app itself.
4. Go to **Project Settings**, then **Data API**, and copy the project URL (`https://xxxx.supabase.co`) into `SUPABASE_URL`. It's also shown under **Connect** at the top of the project page.

## 2. Anthropic (optional: AI summaries for notes)

Skip this step if you don't want AI summaries. Leave `ANTHROPIC_API_KEY` out in step 4 and the Summarize button stays hidden. A Claude.ai subscription can't pay for this: the API is billed separately, only for what you use.


1. Sign up at https://console.anthropic.com and add a small amount of credit under **Billing**. $5 lasts a long time at a few summaries a day.
2. Go to **API Keys**, click **Create Key**, and copy it into `ANTHROPIC_API_KEY`.

## 3. Calendar bridge (on Timmy's Google account)

1. Sign in to Google as **Timmy**. Use a private window if you're signed in as yourself.
2. Go to https://script.new. Rename the project "Timmy bridge".
3. Delete the starter code, then paste everything from `apps-script/Code.gs`. Save with Cmd+S or Ctrl+S.
4. In the toolbar, select the function **setup** and click **Run**. Google asks for permission: click **Review permissions**, choose Timmy's account, then **Advanced**, then **Go to Timmy bridge (unsafe)**, then **Allow**. The warning appears because you wrote the script yourself and Google hasn't reviewed it.
5. Open **Execution log**. Copy the long key after "Your CALENDAR_BRIDGE_KEY is:" into `CALENDAR_BRIDGE_KEY`.
6. Click **Deploy**, then **New deployment**. Click the gear and choose **Web app**. Set **Execute as: Me** and **Who has access: Anyone**, then **Deploy**.
7. Copy the **Web app URL** (it ends in `/exec`) into `CALENDAR_BRIDGE_URL`.

"Anyone" is safe here: the bridge returns nothing unless the request carries the secret key, and only the Timmy server has that key.
The app shows every calendar that's visible in Timmy's Google Calendar, including calendars other people have shared with Timmy.

## 4. Vercel (hosts the app)

1. Sign up at https://vercel.com with **Continue with GitHub**.
2. Click **Add New…**, then **Project**, and **Import** the `timmy-app` repo. Leave Framework Preset set to **Other**.
3. Open **Environment Variables** and add each name from the table with its value. Skip `ANTHROPIC_API_KEY` if you skipped step 2.
4. Click **Deploy**. After about a minute you'll get a link like `timmy-app-xxxx.vercel.app`.

If you change an environment variable later, redeploy from **Deployments**, then the **…** menu, then **Redeploy**.

## 5. iPhone

1. Open your Vercel link in **Safari** and enter `APP_PASSWORD`.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Do the same on your computer's browser. Both stay signed in for 180 days.

## If something doesn't work

- **Password screen says "Server problem":** `APP_PASSWORD` or `SESSION_SECRET` is missing in Vercel. Add it, then redeploy.
- **Nothing saves:** check `SUPABASE_URL` and the service key, and that you ran `schema.sql`.
- **Today says "Calendar not set up yet":** the two `CALENDAR_BRIDGE_*` values are missing.
- **Calendar card says it may be out of date:** in the Apps Script, check the deployment is set to **Anyone**. If you edit `Code.gs`, use **Deploy**, then **Manage deployments**, then **Edit**, then **New version**, so the URL stays the same.
- **"Couldn't summarize":** check `ANTHROPIC_API_KEY` and that there's credit left in the Anthropic billing page.
