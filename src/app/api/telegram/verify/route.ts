/**
 * GET /api/telegram/verify
 *
 * Helper endpoint to confirm your Telegram bot is connected and retrieve
 * your Chat ID automatically.
 *
 * Steps:
 *   1. Send any message to your bot on Telegram (e.g. "hello")
 *   2. Open this URL in your browser
 *   3. Copy the chat_id shown — that's your TELEGRAM_CHAT_ID
 */

import { NextResponse } from 'next/server';
import { getLatestChatId } from '@/lib/telegram';

export async function GET() {
  const token = process.env.TELEGRAM_BOT_TOKEN;

  if (!token) {
    return NextResponse.json({
      ok:    false,
      error: 'TELEGRAM_BOT_TOKEN environment variable is not set.',
      hint:  'Add it to your Vercel project settings under Environment Variables.',
    }, { status: 500 });
  }

  const chatId = await getLatestChatId(token);

  if (!chatId) {
    return NextResponse.json({
      ok:    false,
      error: 'No messages found.',
      hint:  'Send any message to your Telegram bot first, then reload this page.',
    }, { status: 404 });
  }

  return NextResponse.json({
    ok:      true,
    chat_id: chatId,
    message: `Your TELEGRAM_CHAT_ID is: ${chatId}. Copy this into your Vercel environment variables.`,
  });
}
