# 📊 ICT / SMC Pro Analyzer

A desktop trading analysis app built with **Electron** and **Node.js** that applies **ICT (Inner Circle Trader) / Smart Money Concepts (SMC)** to live forex market data. Get instant institutional-grade analysis — Order Blocks, Fair Value Gaps, Liquidity Sweeps, Market Structure, and automated **1:3 Risk-Reward** trade plans — all in a clean dark-themed GUI.

---

## 🖼️ Overview

Enter any forex pair (e.g. `EUR/USD`, `GBP/USD`, `XAU/USD`) and get a full ICT/SMC report in seconds. The app fetches 15-minute OHLC candles via the **TwelveData API**, runs Smart Money analysis, and displays a ready-to-use directional bias with stop-loss and take-profit levels.

> 📡 If the API is unreachable, the app automatically falls back to **demo mode** with realistic simulated candle data — so it's always usable.

---

## ✨ Features

- **Market Structure Detection** — Identifies Break of Structure (BOS) and Change of Character (CHoCH)
- **Order Block Detection** — Finds bullish/bearish institutional order blocks with zone strength scoring
- **Fair Value Gap (FVG)** — Detects unfilled price imbalances on the 15-minute chart
- **Liquidity Sweep Detection** — Spots stop hunts above swing highs and below swing lows
- **SMT Divergence** — Compares correlated pairs (e.g. EUR/USD vs GBP/USD) for divergence signals
- **Pivot Levels** — Calculates daily R1, R2, S1, S2, and Pivot from the previous session
- **Killzone Awareness** — Highlights London (08:00–10:30 GMT) and New York (13:00–16:00 GMT) sessions
- **1:3 Risk-Reward Calculator** — Auto-generates stop-loss and take-profit based on recent swing structure
- **Directional Bias Engine** — Weighted scoring across all signals for a BULLISH / BEARISH / NEUTRAL verdict with confidence %
- **Demo Mode Fallback** — Generates synthetic OHLC data if the API is unavailable
- **CLI Mode** — Also runs as a standalone Node.js terminal tool (`ict-bot.js`)

---

## 📁 Project Structure

```
├── main.js           # Electron main process — creates the BrowserWindow
├── preload.js        # Preload script (runs before renderer)
├── renderer.js       # All ICT/SMC logic + GUI rendering (runs in Electron renderer)
├── index.html        # App UI — glassmorphic dark dashboard
├── ict-bot.js        # Standalone CLI version (Node.js terminal)
├── package.json      # Dependencies and Electron build config
└── package-lock.json
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** v18 or higher
- **npm** v9 or higher

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/your-username/ict-smc-analyzer.git
cd ict-smc-analyzer

# 2. Install dependencies
npm install

# 3. Launch the Electron desktop app
npm start
```

### Run as CLI (Terminal Mode)

If you prefer a terminal-based workflow, use the standalone bot directly:

```bash
node ict-bot.js
```

Then enter any forex pair when prompted:

```
📊 Enter forex pair (e.g., EUR/USD, GBP/USD) or "quit": EUR/USD
```

---

## 🔑 API Configuration

This app uses the **TwelveData** API for live forex data.

1. Get a free API key at [twelvedata.com](https://twelvedata.com)
2. Replace the key in both `renderer.js` and `ict-bot.js`:

```js
const TWELVEDATA_API_KEY = 'your_api_key_here';
```

> **Demo Mode:** If you don't have a key or the API is unreachable, set `USE_DEMO_MODE = true` (already the default). The app will generate synthetic candle data so you can explore all features without a live connection.

---

## 📈 ICT Concepts Explained

| Concept | What It Detects |
|---|---|
| **BOS** (Break of Structure) | Price closes beyond a prior swing high/low, confirming trend continuation |
| **CHoCH** (Change of Character) | Higher highs & lower lows simultaneously — signals a possible trend reversal |
| **Order Block** | Last bearish candle before a bullish move (or vice versa) — institutional supply/demand zone |
| **Fair Value Gap (FVG)** | A 3-candle pattern leaving an unfilled price gap — price often returns to fill it |
| **Liquidity Sweep** | Price wicks beyond a swing point then closes back — stop hunt by institutions |
| **SMT Divergence** | One correlated pair makes a new high/low while the other doesn't — signals weakness |
| **1:3 Risk-Reward** | Stop placed at recent swing, target set at 3× the risk distance from entry |

---

## ⏰ Session Killzones

| Session | UTC Time | Best Pairs |
|---|---|---|
| London Killzone | 08:00 – 10:30 | EUR/USD, GBP/USD |
| New York Killzone | 13:00 – 16:00 | USD pairs, XAU/USD |
| Outside Killzone | — | Lower probability — avoid forcing entries |

---

## 📦 Building a Standalone Executable

To package the app as a distributable `.exe` (Windows) or `.dmg` (macOS):

```bash
npm run build
```

Output will be placed in the `/dist` folder. Configured via `electron-builder` in `package.json`.

> **Note:** Add an `icon.ico` file to the project root before building on Windows to set a custom app icon.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Desktop shell | Electron 41 |
| Data fetching | Axios |
| Market data | TwelveData REST API |
| UI | Vanilla HTML/CSS (glassmorphic dark theme) |
| Analysis logic | Pure JavaScript (no trading libraries) |
| Packaging | electron-builder |

---

## ⚠️ Disclaimer

This tool is for **educational purposes only**. The analysis, signals, and risk-reward targets generated do **not** constitute financial advice. A 1:3 risk-reward ratio does not guarantee profit. Always backtest any strategy, use proper position sizing, and verify results with your broker before trading real money.

---

## 📄 License

ISC
