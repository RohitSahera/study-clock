# Study Clock

A self-hostable personal study stopwatch, **Focus Lab** analytics workspace, task time tracker, and lightweight RPG companion running on **Cloudflare Workers & R2**.

No database migrations, no third-party tracking, and **10/10 automated tests** covering auth, R2 persistence, insights math, CSV import/export, and RPG mechanics.

## Features

- **Precision stopwatch & session tracker** with 7-segment display, pause/resume handling, and phantom-pause protection.
- **Focus Lab insights:** streaks, pacing recommendations, task speed trends, energy matrix, mood & cognitive load tracking, distraction logging, and weekly/monthly reports.
- **Optional RPG companion:** quests, skills, gold rewards, shop items, and dawn reset logic tied to real study sessions.
- **Self-contained storage & portability:** stores state directly in Cloudflare R2 with full JSON/CSV export and import.
- **Security:** optional workspace PIN lock backed by **PBKDF2-SHA256** (100,000 iterations), constant-time comparisons (`timingSafeEqual`), and HMAC-signed `HttpOnly` session cookies.

## Quick Start

### 1. Run the test suite (Node.js 20+)

```bash
npm test
```

All 10 tests run locally with zero external dependencies or Cloudflare account required:

```text
ℹ tests 10
ℹ pass 10
ℹ fail 0
```

### 2. Deploy to Cloudflare Workers

1. Create an R2 bucket matching `wrangler.jsonc` (or update `bucket_name`):
   ```bash
   npx wrangler r2 bucket create study-clock-data
   ```
2. Deploy with Wrangler:
   ```bash
   npx wrangler deploy
   ```

## Project Layout

```text
src/
  worker.js       # Edge API router & static asset handler
  auth.js         # PBKDF2-SHA256 PIN hashing & HMAC session tokens
  storage.js      # Cloudflare R2 persistence layer
  insights.js     # Focus Lab analytics, streaks, energy matrix & reports
  rpg.js          # Companion, quests, skills, shop & reward logic
public/
  index.html      # Single-page workspace shell
  styles.css      # Clean dark UI & responsive styles
  js/             # Stopwatch, 7-segment display, charts, views & sound
tests/
  clock.test.js   # Time formatting & 7-segment tests
  worker.test.js  # End-to-end Worker API, R2, auth, insights & RPG tests
```

## License

MIT — see [LICENSE](LICENSE). Built by [Rohit Sahera](https://rohitsahera.com/).
