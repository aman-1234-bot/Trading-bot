const axios = require('axios');
const readline = require('readline');

// ---------- YOUR API KEY ----------
const TWELVEDATA_API_KEY = 'f28b146c89f5468798d629045b3014be';
const BASE_URL = 'https://api.twelvedata.com';
const USE_DEMO_MODE = true; // Set to false when API works

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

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
            open,
            high,
            low,
            close
        });
        
        price = close;
    }
    
    return candles;
}

async function fetchOHLC(symbol, interval = '15min', outputsize = 500) {
    try {
        // TwelveData forex symbols use format like EUR/USD or EURUSD
        const formattedSymbol = symbol.includes(':') ? symbol : symbol.replace(/(.{3})(.{3})/, '$1/$2');
        const url = `${BASE_URL}/time_series?symbol=${formattedSymbol}&interval=${interval}&outputsize=${outputsize}&apikey=${TWELVEDATA_API_KEY}`;
        console.log(`   Requesting: ${formattedSymbol}...`);
        const response = await axios.get(url, { timeout: 8000 });
        
        if (response.data.status === 'error') {
            throw new Error(response.data.message);
        }
        if (!response.data.values) {
            throw new Error('No values in response - check if symbol is valid');
        }
        const values = response.data.values;
        if (!values || values.length === 0) throw new Error('No data returned');
        const candles = values.map(v => ({
            time: new Date(v.datetime),
            open: parseFloat(v.open),
            high: parseFloat(v.high),
            low: parseFloat(v.low),
            close: parseFloat(v.close),
        })).reverse(); // oldest first
        console.log(`   ✅ Loaded ${candles.length} candles`);
        return candles;
    } catch (error) {
        console.error('❌ Error fetching data:', error.message);
        if (error.code === 'ECONNABORTED' || error.message.includes('timeout')) {
            console.error('   Connection timeout - API is slow or unreachable');
        }
        
        if (USE_DEMO_MODE) {
            console.log('   📊 Using DEMO data instead...');
            return generateDemoCandles(symbol);
        }
        
        return null;
    }
}

// ------------------------------
// ICT / SMC detection functions
// ------------------------------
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

async function analyze(symbol) {
    console.log(`\n🔍 Fetching data for ${symbol}...`);
    const candles = await fetchOHLC(symbol, '15min', 500);
    if (!candles) return;
    const currentPrice = candles[candles.length - 1].close;
    const swings = findSwingPoints(candles, 5, 5);
    const structure = detectStructure(candles, swings);
    const ob = detectOrderBlocks(candles, swings);
    const fvg = detectFVG(candles);
    const sweep = detectLiquiditySweep(candles, swings);
    const pivots = calculatePivots(candles);
    const killzone = getKillzone();
    const smt = await detectSMTDivergence(symbol, candles);
    console.log('\n' + '='.repeat(60));
    console.log(`📊 ICT/SMC ANALYSIS: ${symbol} - ${new Date().toUTCString()}`);
    console.log('='.repeat(60));
    console.log(`\n💰 CURRENT PRICE: ${currentPrice.toFixed(5)}`);
    console.log(`⏰ SESSION: ${killzone}`);
    if (structure) console.log(`\n📈 MARKET STRUCTURE: ${structure.type} - ${structure.direction}`);
    if (ob) console.log(`\n🏦 ORDER BLOCK: ${ob.type}\n   Zone: ${ob.bottom.toFixed(5)} - ${ob.top.toFixed(5)}\n   Strength: ${ob.strength}%`);
    if (fvg) console.log(`\n📉 FAIR VALUE GAP: ${fvg.type}\n   Zone: ${fvg.bottom.toFixed(5)} - ${fvg.top.toFixed(5)}`);
    if (sweep) console.log(`\n🎯 LIQUIDITY SWEEP: ${sweep.type} at ${sweep.level.toFixed(5)}`);
    if (smt) console.log(`\n🔄 SMT DIVERGENCE: ${smt.type}\n   ${smt.signal}`);
    if (pivots) console.log(`\n📍 KEY LEVELS:\n   R2: ${pivots.r2.toFixed(5)} | R1: ${pivots.r1.toFixed(5)}\n   Pivot: ${pivots.pivot.toFixed(5)}\n   S1: ${pivots.s1.toFixed(5)} | S2: ${pivots.s2.toFixed(5)}`);
    const bias = determineBias(structure, ob, fvg, sweep, currentPrice, pivots);
    console.log('\n' + '-'.repeat(60));
    console.log('🎯 DIRECTIONAL BIAS & RECOMMENDATION');
    console.log('-'.repeat(60));
    if (bias.bias === 'BULLISH') {
        console.log(`\n✅ BULLISH BIAS\n   Confidence: ${bias.confidence}%\n\n   📈 LOOK FOR BUY SETUPS:\n   - Wait for price to retrace to Fair Value Gap or Order Block\n   - Enter on rejection candle\n   - Stop Loss below recent swing low\n   - Target: Previous resistance or 1:2 Risk/Reward`);
    } else if (bias.bias === 'BEARISH') {
        console.log(`\n🔻 BEARISH BIAS\n   Confidence: ${bias.confidence}%\n\n   📉 LOOK FOR SELL SETUPS:\n   - Wait for price to retrace to Fair Value Gap or Order Block\n   - Enter on rejection candle\n   - Stop Loss above recent swing high\n   - Target: Previous support or 1:2 Risk/Reward`);
    } else {
        console.log(`\n⚠️ NEUTRAL / CONSOLIDATION\n\n   🔄 NO CLEAR BIAS:\n   - Wait for Break of Structure for direction\n   - Consider range trading between support/resistance\n   - Avoid entering until clear bias emerges`);
    }
    console.log('\n' + '='.repeat(60));
    console.log('⚠️  DISCLAIMER: This is for educational purposes only.\n   Always use proper risk management and test on demo first.');
    console.log('='.repeat(60));
}

async function main() {
    console.log('\n' + '█'.repeat(60));
    console.log('   🧠 ICT/SMC REAL-TIME MARKET ANALYZER (Node.js)');
    console.log('   Smart Money Concepts - Forex Trading Bot');
    console.log('█'.repeat(60));
    while (true) {
        try {
            const symbol = await new Promise((resolve, reject) => {
                rl.question('\n📊 Enter forex pair (e.g., EUR/USD, GBP/USD) or "quit": ', (answer) => {
                    if (rl.closed) {
                        reject(new Error('Input closed'));
                    } else {
                        resolve(answer);
                    }
                });
            });
            if (symbol.toLowerCase() === 'quit') break;
            const cleanSymbol = symbol.replace('/', '').toUpperCase();
            await analyze(cleanSymbol);
        } catch (error) {
            if (error.message.includes('Input closed') || error.code === 'ERR_USE_AFTER_CLOSE') {
                console.log('👋 Input closed. Shutting down...');
                break;
            }
            throw error;
        }
    }
    rl.close();
    console.log('👋 Shutting down...');
}

main().catch(console.error);