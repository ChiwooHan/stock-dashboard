/**
 * Telegram Bot API helper.
 *
 * Setup:
 *   1. Message @BotFather on Telegram → /newbot → copy the token
 *   2. Message your new bot, then visit /api/telegram/verify to get your Chat ID
 *   3. Add to .env.local (local) and Vercel dashboard (production):
 *        TELEGRAM_BOT_TOKEN=your_bot_token
 *        TELEGRAM_CHAT_ID=your_chat_id
 */

const TELEGRAM_BASE = 'https://api.telegram.org';

export async function sendMessage(
  botToken: string,
  chatId: string,
  text: string,
): Promise<void> {
  const url = `${TELEGRAM_BASE}/bot${botToken}/sendMessage`;
  const res = await fetch(url, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id:                  chatId,
      text,
      parse_mode:               'HTML',
      disable_web_page_preview: true,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Telegram sendMessage failed (${res.status}): ${body}`);
  }
}

/** Returns the chat_id of the most recent message sent to the bot. */
export async function getLatestChatId(botToken: string): Promise<string | null> {
  const url = `${TELEGRAM_BASE}/bot${botToken}/getUpdates?limit=1&offset=-1`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json() as {
    ok: boolean;
    result: { message?: { chat: { id: number } } }[];
  };
  const msg = data.result?.[0]?.message;
  return msg ? String(msg.chat.id) : null;
}
