# InstaSavedReelFinder

Save public Instagram reels and find them later in plain English. Built in phases.

**Phase 1 (current):** a command that reads a reel and reports what it is about.

## Setup
Needs Node 24+, [uv](https://docs.astral.sh/uv/) and ffmpeg on PATH.

```
npm install
npm run setup
copy .env.example .env.local
```
Then put your OpenAI key in `.env.local` (git ignores it).

## Use
```
npm run analyze -- https://www.instagram.com/reel/XXXX/
npm run analyze -- --fetch-only https://www.instagram.com/reel/XXXX/
npm test
npm run typecheck
```
`--fetch-only` tests downloading without using OpenAI. If downloads start failing, run `npm run setup`
after raising the yt-dlp version in `requirements.txt`; Instagram changes often.

Reels are fetched without logging in. The video is deleted after analysis.
