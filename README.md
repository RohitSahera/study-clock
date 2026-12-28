# Study Clock

A **local-first Windows desktop application** (with a native always-on-top floating timer widget, system tray icon, and **MCP server**) — built on the exact same engine that can also run on **Cloudflare Workers & R2**.

No cloud required for daily use. Your sessions, streaks, Focus Lab analytics, and RPG progress are saved atomically on your own computer in `%LOCALAPPDATA%\StudyClock\data\`.

## What You Get

### 1. Windows Desktop App & Floating Widget
- **Real desktop shortcuts & icon** (`Desktop` + `Start Menu` → **Study Clock**).
- **Silent startup:** launches without a flashing terminal window.
- **Native always-on-top floating timer widget:** frameless dark card, draggable anywhere, remembers its position, live `HH:MM:SS` readout, Start/Pause, Finish, Open, and Minimize-to-Tray.
- **System tray icon:** right-click to open the full window, toggle the floating widget, start/pause, open your local data folder, or quit cleanly.
- **Local-first atomic storage:** crash-safe temp-write + rename with SHA-256 ETags mirroring R2 semantics.

### 2. Built-in MCP Server (`mcp/server.js`)
Standard **Model Context Protocol** (JSON-RPC 2.0 over stdio, zero external dependencies) so AI assistants (Antigravity, Claude Desktop, Cursor) can query your study history and control your live timer:

- `get_study_status` — live timer state, active task, elapsed time
- `get_today_focus` — today's sessions, focused minutes, daily goal progress
- `get_study_insights` — streaks, pacing, task speed trends, energy matrix, distractions
- `list_sessions` — filter recent sessions by date range, category, and limit
- `start_study_session` / `pause_study_session` / `resume_study_session` / `finish_study_session`
- `log_distraction` — attach distraction tags & notes to the running session
- `get_rpg_status` — hero level, XP, gold, quests, and dailies

### 3. Focus Lab & Security
- **Focus Lab insights:** streaks, pacing recommendations, energy matrix, mood & cognitive load tracking, distraction logs, and CSV export/import.
- **Security:** optional workspace PIN lock backed by **PBKDF2-SHA256** (100,000 iterations), constant-time comparisons (`timingSafeEqual`), and HMAC-signed `HttpOnly` session cookies.

## Quick Start (Windows Desktop)

### Install (Desktop & Start Menu shortcuts + icon)

```powershell
npm run install:windows
```

Add `-RunAtStartup` to auto-start in the background tray when Windows boots:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File desktop/install-windows.ps1 -RunAtStartup
```

### Uninstall

```powershell
npm run uninstall:windows
```

*(Keeps your local study history safe unless you pass `-DeleteData`.)*

### Run the MCP server in Antigravity / MCP client

Add this to your MCP config (adjust the path if you cloned elsewhere):

```json
{
  "mcpServers": {
    "study-clock": {
      "command": "node",
      "args": ["C:/path/to/study-clock/mcp/server.js"]
    }
  }
}
```

### Run the automated test suite

```bash
npm test
```

Runs **13/13 tests** locally with zero external dependencies (core clock, auth, insights, RPG, Worker API, local atomic storage, desktop server, and MCP server).

## Optional: Deploy to Cloudflare Workers

```bash
npx wrangler r2 bucket create study-clock-data
npx wrangler deploy
```

## Project Layout

```text
desktop/
  local-bucket.js       # Atomic local filesystem storage (R2-compatible contract)
  server.js             # Local HTTP server on 127.0.0.1:47831 reusing src/worker.js
  widget.ps1            # Native WinForms always-on-top mini timer + system tray icon
  launch.vbs            # Silent Windows launcher (no console window)
  install-windows.ps1   # Generates .ico + Desktop/Start Menu/Startup shortcuts
  uninstall-windows.ps1 # Clean uninstaller (preserves data by default)
mcp/
  server.js             # Zero-dependency MCP server (JSON-RPC 2.0 over stdio)
src/
  worker.js             # Shared API router & asset handler
  auth.js               # PBKDF2-SHA256 PIN hashing & HMAC session tokens
  storage.js            # Storage layer (works on both local disk and Cloudflare R2)
  insights.js           # Focus Lab analytics & reports
  rpg.js                # Optional companion, quests, skills & rewards
public/                 # Full Study Clock UI
tests/                  # 13 automated tests covering engine, desktop & MCP
```

## License

MIT — see [LICENSE](LICENSE). Built by [Rohit Sahera](https://rohitsahera.com/).
