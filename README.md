# Video Clipper

Upload a long video and get its best moments as scored, captioned 9:16 clips you can edit and export. Track the campaigns you clip for, the posts you publish and what they pay.

Inspired by cliptica.com

Built with [oss.new](https://oss.new) for [EveryApp](https://github.com/every-app/every-app).

## Features

- Upload a video with a title and an optional brief, then rename or delete the project.
- Transcribe it and get candidate clips with a headline, a reason and hook, retention, story, shareability and overall scores.
- Trim a clip, fix its captions and headline, pick a caption style and framing, and export a vertical MP4.
- Record campaigns with their payout model, rate, budget and deadline, and see views, earnings and budget left.
- Log posts and payouts, and see totals by state, a monthly chart, a posting heatmap and a CSV of the ledger.

Left out: accounts and sign-in, which your Gateway handles; plans and credits; automatic finishing effects; a multi-track timeline; importing by link; auto-posting; live-stream and channel watching; coaching reports; PDF briefs.

## Setup

```sh
pnpm install
pnpm dev          # run locally
pnpm test         # unit tests
pnpm run deploy   # deploy behind your Gateway
```

Install a release with `pnpm everyapp install <repository url>`. Storage (D1 and an R2 bucket) is created on deploy; R2 must be enabled on the Cloudflare account once.

Clip finding needs an OpenAI key on the Gateway: `pnpm everyapp provider add openai` ([get a key](https://platform.openai.com/api-keys)). It uses `whisper-1` for transcripts and `gpt-4o-mini` to pick and score clips. Everything else works without it. There are no other secrets or settings.

The checks in `checks/` run against a packaged release with a local stand-in for the model; real OpenAI calls and a real deployment are not part of them.

## Limitations

- Audio is extracted in the browser when you upload, so very long or large files need a desktop browser with plenty of memory.
- Analysis runs while the project page is open; if you leave, it continues when you come back.
- Face tracking and export run in your browser. Export renders in real time, and browsers that can't record MP4 save WebM instead.
- Projects, campaigns, posts and payouts are private to each member; nothing is shared within the team.
