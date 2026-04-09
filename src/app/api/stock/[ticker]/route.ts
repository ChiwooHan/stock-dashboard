import { NextRequest, NextResponse } from 'next/server';
import { getProvider } from '@/lib/providers';

export async function GET(
  _req: NextRequest,
  { params }: { params: { ticker: string } }
) {
  const stock = await getProvider().getStockDetail(params.ticker.toUpperCase());
  if (!stock) {
    return NextResponse.json({ error: 'Ticker not found' }, { status: 404 });
  }
  return NextResponse.json(stock);
}
