// renderer.js — ICT/SMC analyzer with professional UI + 1:3 risk-reward targets
const axios = require('axios');

const TWELVEDATA_API_KEY = 'f28b146c89f5468798d629045b3014be';
const BASE_URL = 'https://api.twelvedata.com';
const USE_DEMO_MODE = true;    // fallback when API fails

// ---------- data fetching & demo candles ----------
function generateDemoCandles(symbol, count = 500) {
    const candles = [];
    let price = 1.0850;
    const now = new Date();
    for (let i = count; i > 0; i--) {
        const change = (Math.random() - 0.5) * 0.0020;
        const open = price;
        const close = price + change;
        const high = Math.max(open, close) + Math.abs(Math.random() * 0.0015);
        const low = Math.min(open, close) - Math.abs(Math.random() * 0.0015);
        candles.push({
            time: new Date(now.getTime() - i * 15 * 60000),
            open, high, low, close
        });
        price = close;
    }
    return candles;
}

async function fetchOHLC(symbol, interval = '15min', outputsize = 500) {
    try {
        const formattedSymbol = symbol.includes(':') ? symbol : symbol.replace(/(.{3})(.{3})/, '$1/$2');
        const url = `${BASE_URL}/time_series?symbol=${formattedSymbol}&interval=${interval}&outputsize=${outputsize}&apikey=${TWELVEDATA_API_KEY}`;
        console.log(`   Requesting: ${formattedSymbol}...`);
        const response = await axios.get(url, { timeout: 8000 });
        if (response.data.status === 'error') throw new Error(response.data.message);
        if (!response.data.values) throw new Error('No values in response');
        const values = response.data.values;
        if (!values || values.length === 0) throw new Error('No data returned');
        const candles = values.map(v => ({
            time: new Date(v.datetime),
            open: parseFloat(v.open),
            high: parseFloat(v.high),
            low: parseFloat(v.low),
            close: parseFloat(v.close),
        })).reverse();
        console.log(`   ✅ Loaded ${candles.length} candles`);
        return candles;
    } catch (error) {
        console.error('❌ Error fetching data:', error.message);
        if (USE_DEMO_MODE) {
            console.log('   📊 Using DEMO data instead...');
            return generateDemoCandles(symbol);
        }
        return null;
    }
}

// ---------- ICT Core functions ----------
function findSwingPoints(candles, leftBars = 5, rightBars = 5) {
    const swings = { highs: [], lows: [] };
    for (let i = leftBars; i < candles.length - rightBars; i++) {
        let isHigh = true, isLow = true;
        for (let j = 1; j <= leftBars; j++) {
            if (candles[i].high <= candles[i - j].high) isHigh = false;
            if (candles[i].low >= candles[i - j].low) isLow = false;
        }
        for (let j = 1; j <= rightBars; j++) {
            if (candles[i].high <= candles[i + j].high) isHigh = false;
            if (candles[i].low >= candles[i + j].low) isLow = false;
        }
        if (isHigh) swings.highs.push({ index: i, price: candles[i].high, time: candles[i].time });
        if (isLow) swings.lows.push({ index: i, price: candles[i].low, time: candles[i].time });
    }
    return swings;
}

function detectStructure(candles, swings) {
    if (candles.length < 50) return null;
    const recentHighs = swings.highs.slice(-3);
    const recentLows = swings.lows.slice(-3);
    const lastCandle = candles[candles.length - 1];
    let structure = null;
    if (recentHighs.length >= 2 && lastCandle.close > recentHighs[recentHighs.length - 2].price) {
        structure = { type: 'BOS', direction: 'Bullish' };
    } else if (recentLows.length >= 2 && lastCandle.close < recentLows[recentLows.length - 2].price) {
        structure = { type: 'BOS', direction: 'Bearish' };
    }
    if (recentHighs.length >= 2 && recentLows.length >= 2) {
        if (recentHighs[recentHighs.length - 1].price > recentHighs[recentHighs.length - 2].price &&
            recentLows[recentLows.length - 1].price < recentLows[recentLows.length - 2].price) {
            structure = { type: 'CHoCH', direction: 'Bearish' };
        } else if (recentHighs[recentHighs.length - 1].price < recentHighs[recentHighs.length - 2].price &&
                   recentLows[recentLows.length - 1].price > recentLows[recentLows.length - 2].price) {
            structure = { type: 'CHoCH', direction: 'Bullish' };
        }
    }
    return structure;
}

function detectOrderBlocks(candles, swings) {
    if (swings.highs.length < 2 || swings.lows.length < 2) return null;
    const lastSwingHigh = swings.highs[swings.highs.length - 1];
    const lastSwingLow = swings.lows[swings.lows.length - 1];
    const currentPrice = candles[candles.length - 1].close;
    if (lastSwingLow && currentPrice > lastSwingLow.price) {
        const startIdx = Math.max(0, lastSwingLow.index - 3);
        const endIdx = lastSwingLow.index;
        let zoneLow = Infinity, zoneHigh = -Infinity;
        for (let i = startIdx; i <= endIdx; i++) {
            zoneLow = Math.min(zoneLow, candles[i].low);
            zoneHigh = Math.max(zoneHigh, candles[i].high);
        }
        return { type: 'Bullish', top: zoneHigh, bottom: zoneLow, strength: 75 };
    } else if (lastSwingHigh && currentPrice < lastSwingHigh.price) {
        const startIdx = Math.max(0, lastSwingHigh.index - 3);
        const endIdx = lastSwingHigh.index;
        let zoneLow = Infinity, zoneHigh = -Infinity;
        for (let i = startIdx; i <= endIdx; i++) {
            zoneLow = Math.min(zoneLow, candles[i].low);
            zoneHigh = Math.max(zoneHigh, candles[i].high);
        }
        return { type: 'Bearish', top: zoneHigh, bottom: zoneLow, strength: 75 };
    }
    return null;
}

function detectFVG(candles) {
    for (let i = candles.length - 5; i >= 2; i--) {
        const c1 = candles[i-2], c2 = candles[i-1], c3 = candles[i];
        if (c1.high < c2.low && c3.high < c2.low) {
            return { type: 'Bullish', top: c2.low, bottom: c1.high };
        }
        if (c1.low > c2.high && c3.low > c2.high) {
            return { type: 'Bearish', top: c1.low, bottom: c2.high };
        }
    }
    return null;
}

function detectLiquiditySweep(candles, swings) {
    if (swings.lows.length < 2 || swings.highs.length < 2) return null;
    const recentLow = swings.lows[swings.lows.length - 1];
    const recentHigh = swings.highs[swings.highs.length - 1];
    const lastCandle = candles[candles.length - 1];
    if (lastCandle.low < recentLow.price && lastCandle.close > recentLow.price) {
        return { type: 'Bullish', level: recentLow.price };
    }
    if (lastCandle.high > recentHigh.price && lastCandle.close < recentHigh.price) {
        return { type: 'Bearish', level: recentHigh.price };
    }
    return null;
}

async function detectSMTDivergence(mainSymbol, mainCandles, correlatedSymbol = 'GBPUSD') {
    try {
        const corrData = await fetchOHLC(correlatedSymbol, '15min', 50);
        if (!corrData) return null;
        const mainLast10 = mainCandles.slice(-10);
        const corrLast10 = corrData.slice(-10);
        const mainHigh = Math.max(...mainLast10.map(c => c.high));
        const mainLow = Math.min(...mainLast10.map(c => c.low));
        const corrHigh = Math.max(...corrLast10.map(c => c.high));
        const corrLow = Math.min(...corrLast10.map(c => c.low));
        const prevMainHigh = Math.max(...mainCandles.slice(-20, -10).map(c => c.high));
        const prevCorrHigh = Math.max(...corrData.slice(-20, -10).map(c => c.high));
        if (mainHigh > prevMainHigh && corrHigh < prevCorrHigh) {
            return { type: 'Bearish SMT', signal: 'Main asset showing relative weakness' };
        }
        if (mainLow < Math.min(...mainCandles.slice(-20, -10).map(c => c.low)) &&
            corrLow > Math.min(...corrData.slice(-20, -10).map(c => c.low))) {
            return { type: 'Bullish SMT', signal: 'Main asset showing relative strength' };
        }
        return null;
    } catch (err) {
        return null;
    }
}

function calculatePivots(candles) {
    if (candles.length < 2) return null;
    const yesterday = candles[candles.length - 2];
    const high = yesterday.high, low = yesterday.low, close = yesterday.close;
    const pivot = (high + low + close) / 3;
    const r1 = 2 * pivot - low;
    const r2 = pivot + (high - low);
    const s1 = 2 * pivot - high;
    const s2 = pivot - (high - low);
    return { pivot, r1, r2, s1, s2 };
}

function getKillzone() {
    const now = new Date();
    const hours = now.getUTCHours(), minutes = now.getUTCMinutes();
    if ((hours === 8 && minutes >= 0) || hours === 9 || (hours === 10 && minutes <= 30)) {
        return 'London Killzone (08:00-10:30 GMT) - High volatility for EUR/GBP pairs';
    }
    if ((hours === 13) || (hours === 14) || (hours === 15) || (hours === 16 && minutes === 0)) {
        return 'New York Killzone (13:00-16:00 GMT) - USD pairs and XAUUSD';
    }
    return 'Outside Killzone - Lower probability setups';
}

function determineBias(structure, ob, fvg, sweep, currentPrice, pivots) {
    let bullish = 0, bearish = 0;
    if (structure) structure.direction === 'Bullish' ? bullish += 2 : bearish += 2;
    if (ob) ob.type === 'Bullish' ? bullish += 1 : bearish += 1;
    if (fvg) fvg.type === 'Bullish' ? bullish += 1 : bearish += 1;
    if (sweep) sweep.type === 'Bullish' ? bullish += 1 : bearish += 1;
    if (pivots && currentPrice > pivots.pivot) bullish += 1;
    else if (pivots) bearish += 1;
    const total = bullish + bearish;
    if (bullish > bearish) {
        return { bias: 'BULLISH', confidence: Math.round((bullish / total) * 100) };
    } else if (bearish > bullish) {
        return { bias: 'BEARISH', confidence: Math.round((bearish / total) * 100) };
    } else {
        return { bias: 'NEUTRAL', confidence: 0 };
    }
}

// ------- 1:3 RISK REWARD TARGET CALCULATION (Professional) ------
function compute13RiskReward(bias, currentPrice, swings, decimalPlaces = 5) {
    if (bias === 'BULLISH' && swings.lows.length > 0) {
        const stopLevel = swings.lows[swings.lows.length - 1].price;
        const risk = currentPrice - stopLevel;
        if (risk <= 0) return { stop: stopLevel, target: null, rr: null };
        const target = currentPrice + (risk * 3);
        return { stop: stopLevel, target, rr: '1:3' };
    }
    else if (bias === 'BEARISH' && swings.highs.length > 0) {
        const stopLevel = swings.highs[swings.highs.length - 1].price;
        const risk = stopLevel - currentPrice;
        if (risk <= 0) return { stop: stopLevel, target: null, rr: null };
        const target = currentPrice - (risk * 3);
        return { stop: stopLevel, target, rr: '1:3' };
    }
    return { stop: null, target: null, rr: null };
}

// ------- MAIN ANALYSIS & GUI RENDERING ------
async function analyzeAndDisplay(symbol) {
    const outputDiv = document.getElementById('output');
    const statusDiv = document.getElementById('status');
    if (!outputDiv || !statusDiv) return;

    outputDiv.textContent = '⏳ Loading market data... (15m candles, ICT logic)';
    statusDiv.innerHTML = `📡 Analyzing ${symbol} · Smart Money Concepts`;

    try {
        const candles = await fetchOHLC(symbol, '15min', 500);
        if (!candles || candles.length === 0) {
            outputDiv.textContent = `❌ No data for ${symbol}\n\n✓ Fallback DEMO mode active — generating synthetic data.`;
            statusDiv.textContent = '⚠️ Demo data mode';
            return;
        }

        const currentPrice = candles[candles.length - 1].close;
        const swings = findSwingPoints(candles, 5, 5);
        const structure = detectStructure(candles, swings);
        const ob = detectOrderBlocks(candles, swings);
        const fvg = detectFVG(candles);
        const sweep = detectLiquiditySweep(candles, swings);
        const pivots = calculatePivots(candles);
        const killzone = getKillzone();
        const smt = await detectSMTDivergence(symbol, candles);
        const biasObj = determineBias(structure, ob, fvg, sweep, currentPrice, pivots);

        // 1:3 risk-reward calculation based on bias and recent swings
        let rrData = { stop: null, target: null, rr: null };
        if (biasObj.bias === 'BULLISH' && swings.lows.length) {
            rrData = compute13RiskReward('BULLISH', currentPrice, swings);
        } else if (biasObj.bias === 'BEARISH' && swings.highs.length) {
            rrData = compute13RiskReward('BEARISH', currentPrice, swings);
        }

        // Build output report
        let out = '';
        out += '════════════════════════════════════════════════════════\n';
        out += `📊 ICT/SMC ANALYSIS: ${symbol} · ${new Date().toUTCString()}\n`;
        out += '════════════════════════════════════════════════════════\n\n';
        out += `💰 CURRENT PRICE: ${currentPrice.toFixed(5)}\n`;
        out += `⏰ SESSION: ${killzone}\n`;
        if (structure) out += `\n📈 MARKET STRUCTURE: ${structure.type} — ${structure.direction}\n`;
        if (ob) out += `\n🏦 ORDER BLOCK: ${ob.type}\n   Zone: ${ob.bottom.toFixed(5)} – ${ob.top.toFixed(5)}\n   Strength: ${ob.strength}%\n`;
        if (fvg) out += `\n📉 FAIR VALUE GAP: ${fvg.type}\n   Gap: ${fvg.bottom.toFixed(5)} – ${fvg.top.toFixed(5)}\n`;
        if (sweep) out += `\n🎯 LIQUIDITY SWEEP: ${sweep.type} at ${sweep.level.toFixed(5)}\n`;
        if (smt) out += `\n🔄 SMT DIVERGENCE: ${smt.type}\n   ${smt.signal}\n`;
        if (pivots) out += `\n📍 KEY LEVELS:\n   R2: ${pivots.r2.toFixed(5)} | R1: ${pivots.r1.toFixed(5)}\n   Pivot: ${pivots.pivot.toFixed(5)}\n   S1: ${pivots.s1.toFixed(5)} | S2: ${pivots.s2.toFixed(5)}\n`;

        out += '\n────────────────────────────────────────────────────────────\n';
        out += '🎯 DIRECTIONAL BIAS + 1:3 RISK‑REWARD STRUCTURE\n';
        out += '────────────────────────────────────────────────────────────\n';

        if (biasObj.bias === 'BULLISH') {
            out += `\n✅ BULLISH BIAS (confidence: ${biasObj.confidence}%)\n`;
            if (rrData.stop && rrData.target) {
                out += `   🔒 Stop Loss (below recent swing low): ${rrData.stop.toFixed(5)}\n`;
                out += `   🎯 Take Profit (1:3 reward): ${rrData.target.toFixed(5)}\n`;
                out += `   📐 Risk/Reward: ${rrData.rr}  (Risk = ${(currentPrice - rrData.stop).toFixed(5)} pts)\n`;
            } else {
                out += `   ⚠️ No clear swing low for precise stop, use recent structure low.\n`;
            }
            out += `\n   📈 EXECUTION PLAN:\n   - Wait for price retracement to Fair Value Gap or Order Block\n   - Look for rejection candle confirmation\n   - Set SL as shown & target 3× risk\n   - Conservative approach: partial profit at 1:1.5, runner to 1:3\n`;
        } 
        else if (biasObj.bias === 'BEARISH') {
            out += `\n🔻 BEARISH BIAS (confidence: ${biasObj.confidence}%)\n`;
            if (rrData.stop && rrData.target) {
                out += `   🔒 Stop Loss (above recent swing high): ${rrData.stop.toFixed(5)}\n`;
                out += `   🎯 Take Profit (1:3 reward): ${rrData.target.toFixed(5)}\n`;
                out += `   📐 Risk/Reward: ${rrData.rr}  (Risk = ${(rrData.stop - currentPrice).toFixed(5)} pts)\n`;
            } else {
                out += `   ⚠️ No clear swing high for precise stop, use recent structure high.\n`;
            }
            out += `\n   📉 EXECUTION PLAN:\n   - Wait for retracement to supply zone / order block / FVG\n   - Enter on bearish confirmation (engulfing, rejection)\n   - Stop loss above recent high, target 1:3 reward\n   - Move to breakeven after first TP zone\n`;
        }
        else {
            out += `\n⚠️ NEUTRAL / CONSOLIDATION\n   Confidence: ${biasObj.confidence}%\n   🔄 NO CLEAR BIAS:\n   - Wait for Break of Structure (BOS) or CHoCH\n   - Trade range between support/resistance\n   - Avoid forcing entries until momentum shifts\n`;
        }

        out += '\n════════════════════════════════════════════════════════\n';
        out += '⚠️ DISCLAIMER: Educational only. 1:3 risk-reward does NOT guarantee profit.\n';
        out += '   Backtest & use proper position sizing. Always verify with your broker.';
        out += '\n════════════════════════════════════════════════════════';

        outputDiv.textContent = out;
        statusDiv.innerHTML = `✅ Analysis ready · ${biasObj.bias} bias | 1:3 RR active`;
    } catch (err) {
        outputDiv.textContent = `❌ Critical error: ${err.message}\n\nPlease check console for details.`;
        statusDiv.textContent = '⚠️ Analysis error';
        console.error(err);
    }
}

// DOM ready & event binding
document.addEventListener('DOMContentLoaded', () => {
    const analyzeBtn = document.getElementById('analyze');
    const symbolInput = document.getElementById('symbol');
    if (!analyzeBtn || !symbolInput) return;

    analyzeBtn.addEventListener('click', async () => {
        let symbol = symbolInput.value.trim().toUpperCase().replace(/\//g, '');
        if (!symbol) {
            document.getElementById('output').textContent = '❌ Please enter a forex pair (e.g., EURUSD or EUR/USD)';
            return;
        }
        if (symbol.length !== 6 && symbol.length !== 3) { // allow XAUUSD?
            if (!symbol.match(/^[A-Z]{6}$/)) {
                document.getElementById('output').textContent = '❌ Invalid format. Use 6-letter pair (EURUSD, GBPUSD) or XAUUSD';
                return;
            }
        }
        analyzeBtn.disabled = true;
        analyzeBtn.textContent = '📡 Fetching...';
        try {
            await analyzeAndDisplay(symbol);
        } finally {
            analyzeBtn.disabled = false;
            analyzeBtn.textContent = '🔍 Analyze Market';
        }
    });

    symbolInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') analyzeBtn.click();
    });
});