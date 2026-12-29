# InstaSavedReelFinder

Save public Instagram reels and find them later in plain English. Built in phases.

**Phase 4 (current):** web app, folders you can edit, the worker that reads reels, and plain-English search.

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

## Check
```
npm run db         # tests need the local database
npm test
npm run typecheck
npm run check:folders   # AI quality checks: these use your OpenAI key
npm run check:search
```
Database changes: edit `src/db/schema.ts`, then `npm run db:generate`. `npm run dev` applies them.
