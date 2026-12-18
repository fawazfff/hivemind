# Hivemind

**What Hacker News really thinks, read across the comments that matter.**

| 36,463 | 1.5M | 114 of 120 | 50 of 54 |
|---|---|---|---|
| comments read across 6 saved reports | tokens in a single Savant request | report quotes verified word for word | quotes verified across 3 head-to-head comparisons |

Hivemind collects matching Hacker News comments across the selected period, excluding monthly hiring threads, and gives the resulting corpus to **SubQ Savant in a single request**, up to 1.5 million tokens. Savant maps the camps of opinion, how the conversation moved over time, and what people actually complain about. Every quote is checked word for word against the comment it links to.

Live site: https://hivemind-savant.vercel.app
Built for SubQ Contextmaxxing, **Best Document Intelligence ($5,000 prize)**.

**Project owner and competition entrant:** Fawaz Ibrahim.

Demo video (1:45, with narration): [docs/demo.mp4](docs/demo.mp4)

![Hivemind](docs/img/home.png)

**New:**
- **Compare two topics.** Savant reads both crowds in one request and shows where they agree, where they split, and what only one side worries about. Saved: Rust vs Zig, Vibe coding vs Claude Code, Kubernetes vs Self-hosting. You can also run your own pair live.
- **Share any report.** Every saved report and comparison has its own link (like [hivemind-savant.vercel.app/rust](https://hivemind-savant.vercel.app/rust)) with a preview card showing the verdict, a real quote and the numbers.

![Share card](site/og/rust.png)

**X entry post:** [View the original SubQ competition post](https://x.com/fawaztechyt_/status/2133711244586828251).


## The problem

When you want to know what developers think about something, you read one thread. One thread is one moment and one crowd. The real opinion is spread across hundreds of threads and thousands of comments over months or years. Nobody can read that, and the tools that try (summarise a single thread, or score sentiment as positive or negative) can't tell you who the camps are or how they changed.

## How Hivemind solves it

**Savant integration:** The app calls `https://api.subq.ai/v1/responses` with `subq-savant-1.4`. It sends the selected Hacker News comment corpus in one request, up to about 1.5M tokens, so Savant can compare opinions and changes across the full period without chunking.

1. **A broad, filtered corpus.** `pipeline/hn.py` (saved reports) and `api/_engine.js` (live) collect comments that mention the topic from the public HN Algolia API. Typo matching is switched off and a strict whole-word filter keeps only real mentions, so "Rust" never matches "trust". The saved-data pipeline excludes monthly hiring threads, redacts email addresses, and lines comments up oldest first with dates.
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

Across the six saved reports, 114 of 120 quotes were found word for word. Across the three saved comparisons, 50 of 54 displayed quotes remain after verification and the additional hiring-thread evidence filter.


**Saved-report note:** The original reports were generated before the hiring-thread filter was added. The saved comparison evidence has since been sanitized to remove a claim supported by a monthly hiring-thread comment. This deterministic cleanup did not rerun Savant or use credits. The original corpus totals and analysis remain historical run metrics. Run `python pipeline/sanitize_reports.py` after adding or regenerating saved reports to apply the same evidence filter.

## Saved comparisons

Both sets of comments go into the same request. Comments are tagged by side, and a quote only counts if it is found in a comment from the side it is credited to.

| Pair | Comments read | Tokens, one request | Time | Quotes verified |
|---|---|---|---|---|
| [Rust vs Zig](https://hivemind-savant.vercel.app/rust-vs-zig) | 1,061 + 543 | 249K | 97 s | 18 / 18 |
| [Vibe coding vs Claude Code](https://hivemind-savant.vercel.app/vibe-coding-vs-claude-code) | 3,392 + 3,359 | 1.21M | 129 s | 15 / 18 |
| [Kubernetes vs Self-hosting](https://hivemind-savant.vercel.app/kubernetes-vs-self-hosting) | 2,629 + 3,537 | 1.21M | 113 s | 17 / 18 |

Rust vs Zig was run live from the site's compare form (last 90 days), then saved.

## Try it

- **Saved reports** open instantly. Each has its own link, such as `#rust`, and a "Share on X" button.
- **Live runs** search a 7, 30 or 90-day window and send up to 350K tokens to Savant. Collection requires at least 25 matching comments; if a topic is too quiet, the run stops before calling Savant and suggests a longer period or a more common topic.
- **Production spot-check (18 Dec 2026):** A 7-day search for “Bun” found 23 comments and correctly stopped without a Savant request. Expanding to 30 days found 65 comments across the full requested date range, sent approximately 10.8K tokens, and returned a report in 96 seconds. This is one measured run, not a latency guarantee.
- Live runs that hit the server's collection time budget are marked partial and show the requested date range alongside the range actually searched.
- Each visitor gets a few live runs per hour. The server holds the SubQ key, so nobody has to bring one.
- Quotes link to the comment on Hacker News. Usernames are not shown. Email addresses are redacted from locally generated raw datasets; those raw datasets are not committed to the public repository. The published saved-report JSON files were checked and contain no email addresses.

![Mobile](docs/img/mobile.png)

## Run it yourself

```bash
pip install requests
python pipeline/topics.py            # fetch comments for the saved topics into data/topics/
SUBQ_API_KEY=... node pipeline/reports.js   # build site/reports/*.json (Node 18+)
SUBQ_API_KEY=... node pipeline/compares.js rust:zig   # build site/compare/*.json from two saved topics
python pipeline/build_site.py        # build site/index.html
node pipeline/share.js               # share pages site/<slug>/ and preview cards site/og/ (needs Playwright)
```

Deploy on Vercel with `SUBQ_API_KEY` set. `api/pulse.js` is a plain Node function with no dependencies.

## Files

- `api/_engine.js`: fetching, the prompt, the single Savant request (streamed), quote checks.
- `api/pulse.js`: the live endpoint. Streams NDJSON with keep-alives.
- `pipeline/hn.py`, `pipeline/topics.py`, `pipeline/filters.py`: fetch, filter, and redact comments for saved topics. Raw topic datasets are generated locally and are intentionally gitignored because public HN comments can contain personal contact details.
- `pipeline/reports.js`, `pipeline/compares.js`, `pipeline/sanitize_reports.py`, `pipeline/build_site.py`: build the saved reports, remove hiring-thread evidence from saved outputs, and build the page.
- `pipeline/share.js`: one share page per report with its own link preview card.

Built for SubQ's Contextmaxxing competition, on `subq-savant-1.4`. Comment data comes from the public Hacker News API.

## Tests

```bash
node --test tests/quote-verification.test.js
python -m unittest discover -s tests
```

## AI assistance

AI tools were used to assist with parts of the implementation, debugging and documentation. The project direction and final submission are by Fawaz Ibrahim.
