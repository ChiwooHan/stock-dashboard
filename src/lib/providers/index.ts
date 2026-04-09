import type { StockProvider } from './types';
import { MockProvider } from './mock';
import { FinnhubProvider } from './finnhub';

// ---------------------------------------------------------------------------
// Active provider — controlled by NEXT_PUBLIC_DATA_MODE environment variable.
//
// NEXT_PUBLIC_DATA_MODE=mock  → MockProvider (default, no API keys needed)
// NEXT_PUBLIC_DATA_MODE=live  → FinnhubProvider (requires FINNHUB_API_KEY)
//
// .env.local:
//   NEXT_PUBLIC_DATA_MODE=live
//   FINNHUB_API_KEY=your_key_here
//
// We store the singleton on globalThis so it is shared across ALL Next.js
// route-handler bundles in the same Node.js process. Without this, each
// route gets its own module context and its own cold cache, causing 2×
// the API calls and 429 rate-limit errors on the free Finnhub tier.
// ---------------------------------------------------------------------------

declare global {
  // eslint-disable-next-line no-var
  var __stockProvider: StockProvider | undefined;
}

export function getProvider(): StockProvider {
  if (!globalThis.__stockProvider) {
    const mode = process.env.NEXT_PUBLIC_DATA_MODE ?? 'mock';
    if (mode === 'live') {
      const key = process.env.FINNHUB_API_KEY;
      if (!key) throw new Error('[StockPulse] NEXT_PUBLIC_DATA_MODE=live requires FINNHUB_API_KEY in .env.local');
      globalThis.__stockProvider = new FinnhubProvider(key);
    } else {
      globalThis.__stockProvider = new MockProvider();
    }
  }
  return globalThis.__stockProvider;
}
