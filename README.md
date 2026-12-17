# Hivemind

**What Hacker News really thinks, read from every comment.**

Hivemind collects every Hacker News comment that mentions a topic (8,527 of them for "vibe coding") and gives all of them to **SubQ Savant in a single request**, up to 1.5 million tokens. Savant maps the camps of opinion, how the conversation moved over time, and what people actually complain about. Every quote is checked word for word against the comment it links to.

Live site: https://hivemind-savant.vercel.app

Demo video (1:45, with narration): [docs/demo.mp4](docs/demo.mp4)

![Hivemind](docs/img/home.png)

## The problem

When you want to know what developers think about something, you read one thread. One thread is one moment and one crowd. The real opinion is spread across hundreds of threads and thousands of comments over months or years. Nobody can read that, and the tools that try (summarise a single thread, or score sentiment as positive or negative) can't tell you who the camps are or how they changed.

## How Hivemind solves it

1. **Every comment, not a sample.** `pipeline/hn.py` (saved reports) and `api/_engine.js` (live) pull every comment that mentions the topic from the public HN Algolia API. Typo matching is switched off and a strict whole-word filter keeps only real mentions, so "Rust" never matches "trust". Comments are lined up oldest first with dates.
2. **One request.** All of it goes to Savant at once. Seeing the whole period side by side is what lets it group people into camps and compare early comments with late ones. Chunking would lose exactly that.
3. **Every quote checked.** Savant has to cite the comment id for every quote. Hivemind looks up that comment and checks that the quote is in it word for word. Failures are removed, and the report says how many.

![A report](docs/img/report.png)

## Why this needs Savant's long context

Camps and shifts are only visible across the whole conversation. A topic like vibe coding is 1.5M tokens of comments over two years. Savant reads all of it in one pass, so it can say "early 2025 was about jokes and definitions, late 2026 is about security incidents", backed by a quote from each end.

We tested where quality holds up. A 3.75M-token run on a noisy topic verified only 2 of 20 quotes. Filtering to real mentions and staying around 1.5M or below gave 17 to 20 of 20. Hivemind keeps every run in that range, thinning evenly over time when a topic has more.

## Under the hood

![Under the hood](docs/img/hood.png)

The site shows the pipeline and the numbers from every real run, including the chart we built Hivemind around: quotes found word for word, out of 20, against how much text we sent. An unfiltered 3.75M-token run got 2 of 20. Filtered runs at 1.5M or below got 17 to 20 of 20.

## Saved reports

| Topic | Comments read | Tokens, one request | Period | Time | Quotes verified |
|---|---|---|---|---|---|
| Vibe coding | 8,527 | 1.51M | Feb 2025 to Dec 2026 | 131 s | 18 / 20 |
| Claude Code | 6,139 | 1.10M | Jul 2026 to Dec 2026 | 125 s | 18 / 20 |
| Rust | 8,978 | 1.50M | Aug 2026 to Dec 2026 | 209 s | 19 / 20 |
| Kubernetes | 5,579 | 1.28M | Jun 2025 to Dec 2026 | 305 s | 20 / 20 |
| Self-hosting | 4,047 | 692K | Jun 2025 to Dec 2026 | 152 s | 20 / 20 |
| Remote work and return to office | 3,193 | 739K | Jul 2024 to Dec 2026 | 139 s | 19 / 20 |

In total, 114 of 120 quotes were found word for word. The other 6 were removed before anything was shown.

## Try it

- **Saved reports** open instantly. Each has its own link, such as `#rust`, and a "Share on X" button.
- **Live runs** work on any topic from the last 7, 30 or 90 days, up to 350K tokens. They take about 2 to 4 minutes.
- The shared key allows a few live runs per visitor each hour. Paste your own SubQ key for more. It goes with that one request and is never stored.
- Quotes link to the comment on Hacker News. Usernames are not shown.

![Mobile](docs/img/mobile.png)

## Run it yourself

```bash
pip install requests
python pipeline/topics.py            # fetch comments for the saved topics into data/topics/
SUBQ_API_KEY=... node pipeline/reports.js   # build site/reports/*.json (Node 18+)
python pipeline/build_site.py        # build site/index.html
```

Deploy on Vercel with `SUBQ_API_KEY` set. `api/pulse.js` is a plain Node function with no dependencies.

## Files

- `api/_engine.js`: fetching, the prompt, the single Savant request (streamed), quote checks.
- `api/pulse.js`: the live endpoint. Streams NDJSON with keep-alives.
- `pipeline/hn.py`, `pipeline/topics.py`: fetch and filter comments for saved topics.
- `pipeline/reports.js`, `pipeline/build_site.py`: build the saved reports and the page.

Built for SubQ's Contextmaxxing competition, on `subq-savant-1.4`. Comment data comes from the public Hacker News API.
