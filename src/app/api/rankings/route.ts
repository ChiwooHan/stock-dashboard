import { NextRequest, NextResponse } from 'next/server';
import { getProvider } from '@/lib/providers';
import type { Filters, SortOption, StockData, AppMode } from '@/types';

function applySort(stocks: StockData[], sort: SortOption): StockData[] {
  const s = [...stocks];
  switch (sort) {
    case 'trafficScore':   return s.sort((a, b) => b.trafficScore        - a.trafficScore);
    case 'discoveryScore': return s.sort((a, b) => b.discoveryScore      - a.discoveryScore);
    case 'mentionSurge':   return s.sort((a, b) => b.socialMentionSurge  - a.socialMentionSurge);
    case 'volumeSpike':    return s.sort((a, b) => b.relVolume            - a.relVolume);
    case 'newsSurge':      return s.sort((a, b) => b.newsCount            - a.newsCount);
    case 'priceMove':      return s.sort((a, b) => Math.abs(b.priceChangePct) - Math.abs(a.priceChangePct));
    default:               return s;
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;

  const mode         = (searchParams.get('mode') ?? 'popular') as AppMode;
  const sort         = (searchParams.get('sort') ?? (mode === 'discovery' ? 'discoveryScore' : 'trafficScore')) as SortOption;
  const q            = (searchParams.get('q')    ?? '').toLowerCase();
  const excludeLarge  = searchParams.get('excludeLarge')  === 'true';
  const signalsOnly   = searchParams.get('signalsOnly')   === 'true';
  const filters: Filters = {
    marketCapTier:   (searchParams.get('cap')       ?? 'all') as Filters['marketCapTier'],
    sector:           searchParams.get('sector')     ?? 'all',
    sentiment:       (searchParams.get('sentiment') ?? 'all') as Filters['sentiment'],
    country:          'US',
    excludeLargeCap:  excludeLarge,
    signalsOnly,
  };

  const provider = getProvider();
  let stocks = await provider.getRankings(filters);

  if (q) {
    stocks = stocks.filter(s =>
      s.ticker.toLowerCase().includes(q) ||
      s.companyName.toLowerCase().includes(q)
    );
  }

  if (excludeLarge) {
    stocks = stocks.filter(s => s.marketCapTier !== 'large');
  }
  if (signalsOnly) {
    stocks = stocks.filter(s =>
      s.signals.length > 0 ||
      s.discoveryScore  >= 50  ||
      (s.relVolume ?? 0) >= 1.5 ||
      s.newsCount        >= 5
    );
  }

  stocks = applySort(stocks, sort).map((s, i) => ({ ...s, rank: i + 1 }));

  return NextResponse.json({
    stocks,
    lastUpdated: new Date().toISOString(),
    totalCount:  stocks.length,
  });
}
