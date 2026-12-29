// api/tg-webhook.js — Webhook Telegram-бота: согласие на утреннюю рассылку в 07:40
function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

async function kvGetJson(key, fallback = null) {
  const kv = getKvConfig();
  if (!kv) return fallback;
  try {
    const r = await fetch(`${kv.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${kv.token}` }
    });
    const data = await r.json().catch(() => ({}));
    if (!data?.result) return fallback;
    return typeof data.result === "string" ? JSON.parse(data.result) : data.result;
  } catch (e) {
    return fallback;
  }
}

async function kvSetJson(key, val) {
  const kv = getKvConfig();
  if (!kv) return false;
  try {
    const r = await fetch(`${kv.url}/set/${encodeURIComponent(key)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kv.token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(val)
    });
    return r.ok;
  } catch (e) {
    return false;
  }
}

async function tgCall(botToken, method, body) {
  await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  }).catch(() => {});
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).json({ ok: true });

  const botToken = process.env.TG_BOT_TOKEN;
  if (!botToken) return res.status(200).json({ ok: true });

  const update = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const subs = (await kvGetJson("oracul_digest_subscribers", {})) || {};

  if (update.message?.text) {
    const chatId = String(update.message.chat.id);
    const uid = String(update.message.from?.id || chatId);
    const text = String(update.message.text).trim();

    if (text === "/start" || text === "/digest") {
      const prev = subs[uid] || { chatId, optedIn: false, tzOffset: 3 };
      prev.chatId = chatId;
      subs[uid] = prev;
      await kvSetJson("oracul_digest_subscribers", subs);

      await tgCall(botToken, "sendMessage", {
        chat_id: chatId,
        text: "Хочешь получать расклад транзитов на текущий день каждый день в 07:40?",
        reply_markup: {
          inline_keyboard: [[
            { text: "✅ Да, присылать в 07:40", callback_data: "digest_on" },
            { text: "❌ Не нужно", callback_data: "digest_off" }
          ]]
        }
      });
    } else if (text === "/stop_digest") {
      if (subs[uid]) {
        subs[uid].optedIn = false;
        await kvSetJson("oracul_digest_subscribers", subs);
      }
      await tgCall(botToken, "sendMessage", { chat_id: chatId, text: "Рассылка в 07:40 отключена." });
    }
  }

  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = String(cq.message?.chat?.id || "");
    const uid = String(cq.from?.id || chatId);
    const data = cq.data || "";

    if (data === "digest_on" || data === "digest_off") {
      const enabled = data === "digest_on";
      const prev = subs[uid] || { chatId, optedIn: false, tzOffset: 3 };
      prev.chatId = chatId;
      prev.optedIn = enabled;
      subs[uid] = prev;
      await kvSetJson("oracul_digest_subscribers", subs);

      await tgCall(botToken, "answerCallbackQuery", {
        callback_query_id: cq.id,
        text: enabled ? "Рассылка в 07:40 включена" : "Рассылка отключена"
      });
      await tgCall(botToken, "sendMessage", {
        chat_id: chatId,
        text: enabled
          ? "Готово. Каждый день в 07:40 буду присылать расклад транзитов на текущий день. Отключить можно в любой момент: /stop_digest"
          : "Ок, рассылку отключил. Включить снова можно через /digest."
      });
    }
  }

  return res.status(200).json({ ok: true });
};
