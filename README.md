# InstaSavedReelFinder

Save public Instagram reels and find them later in plain English. Built in phases.

The website can run online; the worker that reads reels runs on your PC, because Instagram often blocks servers.

## Setup
Needs Node 24+, [uv](https://docs.astral.sh/uv/), ffmpeg on PATH, and Docker Desktop.

```
npm install
npm run setup
copy .env.example .env.local
```
Then put your OpenAI key in `.env.local` (git ignores it).

## Use
```
npm run dev      # starts the database and web app, and prints the address to open
npm run worker   # reads all waiting reels, then exits (same as "Read them now" in the app)
npm run analyze -- <link>                # reads one reel without saving it
npm run analyze -- --fetch-only <link>   # tests downloading only, without OpenAI
```
**Ports:** the web app uses 3000, or the next free port. Pages and backend share that one port.
Docker gives the database a free port of its own.

**If a reel fails,** it is retried on the next runs, 3 times in total, then shows "Couldn't read". You can then
paste its caption or upload the video, and it is read from that instead.
When started from the app, the worker writes to `worker.log`. If all downloads start failing, raise the
yt-dlp version in `requirements.txt` and run `npm run setup`; Instagram changes often.

Reels are fetched without logging in. The video is deleted after reading; a small thumbnail is kept.

## Put it online
Needs free [Neon](https://neon.com) and [Vercel](https://vercel.com) accounts.

1. Import this repo in Vercel and add three environment variables: `DATABASE_URL` (Neon connection string),
   `OPENAI_API_KEY`, and `APP_PASSCODE` (at least 8 characters). Deploy.
2. On the PC, add the same `DATABASE_URL` to `.env.local`. The app and worker there now use the online reels.
3. `npm run db:copy-online` copies reels saved on the PC before that. Safe to run again.
4. `npm run schedule` reads waiting reels every 3 hours while you are signed in to Windows.
   Change it with `npm run schedule -- -Hours 6`, stop it with `npm run schedule -- -Remove`. See `worker.log`.

Online, videos added by hand can be at most 4 MB; add larger ones from the PC. Changing `APP_PASSCODE` and
redeploying signs out every device. `vercel.json` sets the region (Singapore); keep it close to your Neon region.

## Folders that suit you
- **New folder** lets you describe what belongs in it. New reels that fit the description are filed there.
- Moving a reel teaches the AI: your recent moves are shown to it as examples when it files new reels.
- After a rename or merge, reels the AI would have put under the old name go to the new folder.

## Save from Instagram's share button
On the online site, open **Save straight from Instagram's share button** for steps. On Android, install the site as an
app and it appears in the share menu. iPhones do not allow that for websites, so a small Shortcut does the same.

## Check
```
npm run db         # tests need the local database
npm test
npm run typecheck
npm run check:folders   # AI quality checks: these use your OpenAI key
npm run check:search
```
Database changes: edit `src/db/schema.ts`, then `npm run db:generate`. `npm run dev` applies them.
