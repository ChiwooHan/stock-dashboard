/**
 * GET /api/cron/alerts
 *
 * Discovery alert engine. Call this on a schedule (every 30 min during
 * market hours) to receive Telegram alerts for high-signal stocks.
 *
 * Triggers an alert when ALL of the following are true:
 *   • Stock is NOT large-cap (excludeLargeCap=true)
 *   • At least one signal exceeds its threshold:
 *       - discoveryScore  ≥ ALERT_MIN_DISCOVERY_SCORE (default 55)
 *       - relVolume       ≥ ALERT_MIN_REL_VOLUME       (default 2.0)
 *       - newsCount       ≥ ALERT_MIN_NEWS_COUNT        (default 8)
 *       - mentionSurge    ≥ 50%
 *
 * Security: set CRON_SECRET env var.
 *   Vercel Cron: include ?secret=YOUR_SECRET in vercel.json path
 *   cron-job.org: add header  X-Cron-Secret: YOUR_SECRET
 *
 * Environment variables:
 *   TELEGRAM_BOT_TOKEN           — required
 *   TELEGRAM_CHAT_ID             — required
 *   CRON_SECRET                  — recommended (prevents unauthorized calls)
 *   ALERT_MIN_DISCOVERY_SCORE    — default 55
 *   ALERT_MIN_REL_VOLUME         — default 2.0
 *   ALERT_MIN_NEWS_COUNT         — default 8
 *   ALERT_COOLDOWN_HOURS         — default 4  (avoids repeat alerts per stock)
 */

import { NextRequest, NextResponse } from 'next/server';
import { getProvider }   from '@/lib/providers';
import { sendMessage }   from '@/lib/telegram';
import type { StockData } from '@/types';

// ── Thresholds (tunable via env vars) ─────────────────────────────────────────
const MIN_SCORE    = Number(process.env.ALERT_MIN_DISCOVERY_SCORE ?? '55');
const MIN_VOLUME   = Number(process.env.ALERT_MIN_REL_VOLUME       ?? '2.0');
const MIN_NEWS     = Number(process.env.ALERT_MIN_NEWS_COUNT        ?? '8');
const COOLDOWN_MS  = Number(process.env.ALERT_COOLDOWN_HOURS        ?? '4') * 3_600_000;

// ── In-process cooldown (resets on cold start — good enough for serverless) ──
const lastAlerted = new Map<string, number>(); // ticker → timestamp

// ── Korean market cap labels ────────────────────────────────────────────────
const CAP_KO: Record<string, string> = {
  micro: '초소형주',
  small: '소형주',
  mid:   '중형주',
  large: '대형주',
};

function isAlertWorthy(s: StockData): boolean {
  if (s.marketCapTier === 'large') return false;

  const anySignal =
    s.discoveryScore        >= MIN_SCORE   ||
    (s.relVolume ?? 0)      >= MIN_VOLUME  ||
    s.newsCount             >= MIN_NEWS    ||
    (s.socialMentionSurge ?? 0) >= 50;

  if (!anySignal) return false;

  const last = lastAlerted.get(s.ticker);
  return !last || (Date.now() - last) > COOLDOWN_MS;
}

function formatMessage(s: StockData): string {
  const cap   = CAP_KO[s.marketCapTier] ?? s.marketCapTier;
  const fire  = s.discoveryScore >= 70 ? '🔥' : '📈';
  const lines = [
    `🚨 <b>StockPulse 발굴 알림</b>`,
    ``,
    `📊 <b>${s.ticker}</b>  ${s.companyName}`,
    `발굴 점수: <b>${s.discoveryScore.toFixed(1)}</b> ${fire}   시총: ${cap}`,
    ``,
    `<b>감지 신호:</b>`,
  ];

  if ((s.relVolume ?? 0) >= MIN_VOLUME)
    lines.push(`• 거래량 <b>${(s.relVolume ?? 0).toFixed(1)}×</b> 평균 (상대 거래량 급증)`);
  if (s.newsCount >= MIN_NEWS)
    lines.push(`• 뉴스 <b>${s.newsCount}건</b> (최근 7일)`);
  if (Math.abs(s.priceChangePct) >= 3)
    lines.push(`• 가격 <b>${s.priceChangePct >= 0 ? '+' : ''}${s.priceChangePct.toFixed(2)}%</b>`);
  if ((s.socialMentionSurge ?? 0) >= 50)
    lines.push(`• 언급 급등 <b>+${s.socialMentionSurge}%</b>`);

  // Show up to 2 trending reasons if available
  const reasons = s.trendingReasons?.slice(0, 2) ?? [];
  if (reasons.length) {
    lines.push(``, `<i>${reasons.join(' · ')}</i>`);
  }

  lines.push(``, `🔗 https://finance.yahoo.com/quote/${s.ticker}`);
  return lines.join('\n');
}

export async function GET(req: NextRequest) {
  // ── Auth check ─────────────────────────────────────────────────────────────
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const provided =
      req.headers.get('x-cron-secret') ??
      req.nextUrl.searchParams.get('secret');
    if (provided !== secret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  // ── Telegram credentials check ────────────────────────────────────────────
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId   = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) {
    return NextResponse.json({
      error: 'TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID must be set in environment variables.',
    }, { status: 500 });
  }

  // ── Fetch rankings and evaluate ───────────────────────────────────────────
  const provider = getProvider();
  let stocks: StockData[];
  try {
    stocks = await provider.getRankings();
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }

  const triggered = stocks.filter(isAlertWorthy);
  const sent:    string[] = [];
  const failed:  string[] = [];

  for (const stock of triggered) {
    try {
      await sendMessage(botToken, chatId, formatMessage(stock));
      lastAlerted.set(stock.ticker, Date.now());
      sent.push(stock.ticker);
    } catch (err) {
      console.error(`[Alert] ${stock.ticker} failed:`, err);
      failed.push(stock.ticker);
    }
  }

  return NextResponse.json({
    ok:          true,
    checked:     stocks.length,
    triggered:   triggered.length,
    sent,
    failed,
    timestamp:   new Date().toISOString(),
    thresholds: {
      minDiscoveryScore: MIN_SCORE,
      minRelVolume:      MIN_VOLUME,
      minNewsCount:      MIN_NEWS,
      cooldownHours:     COOLDOWN_MS / 3_600_000,
    },
  });
}
