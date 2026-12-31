# Kazakh Duolingo

A Duolingo-style app for learning Kazakh, A1 to B1. The player presses one button and plays five short games a day. Spaced repetition picks the words and grammar, and topics open quietly in the background.

## Run it

```
npm install
npm run dev            # local version
npm test               # word endings, content, scheduling
npm run build          # dist/, ready for any static host
npm run build:single   # dist-single/index.html, one self-contained file
```

## Testing mode

The app opens in testing mode. Test progress is saved separately from real progress. Settings has tools to jump ahead a day or a week, open more topics and clear test progress. "Start learning for real" switches to an empty, separate save.

Progress lives in the browser (`localStorage`). Settings can copy and restore a backup.

## Publish to GitHub Pages

Pages serves the root of `main`. The root `index.html` is the finished app, made from `app/` and `src/`. After changing anything, run `npm run site`, then commit and push.

## Where things are

| Path | What |
| --- | --- |
| `src/engine/kazakh.ts` | Builds Kazakh endings: harmony, cases, possessives, tenses |
| `src/core/store.ts` | Memory (FSRS through `ts-fsrs`), saving, test and real modes |
| `src/core/planner.ts` | The daily run, hidden topics, which game suits what |
| `src/games/gen.ts` | Makes the rounds for each game |
| `src/games/action.tsx`, `scenes.tsx` | The games on screen |
| `src/data/sentences.txt`, `chats.txt`, `story.txt` | Sentences, conversations and the story, as plain text |
| `data/words.csv` | The word list. After editing, run `npm run words` |
| `scripts/play.mjs` | A bot that plays every game in a real browser |

## Needs a Kazakh speaker's check

The sentences, conversations, story and proverbs were written by Claude, and 325 words in `data/words.csv` are marked `needs_native_review`. None of it has been checked by a native speaker yet.
