export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(200).json({ ok: true });

  const token = process.env.TG_BOT_TOKEN;
  const kvUrl = process.env.KV_REST_API_URL;
  const kvToken = process.env.KV_REST_API_TOKEN;

  const kvCmd = async (cmd) => {
    if (!kvUrl || !kvToken) return null;
    const r = await fetch(kvUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kvToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(cmd)
    });
    return r.ok ? r.json() : null;
  };

  const tgCall = async (method, payload) => {
    if (!token) return;
    await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
  };

  const parseSub = (raw) => {
    if (!raw?.result) return {};
    try {
      return typeof raw.result === "string" ? JSON.parse(raw.result) : raw.result;
    } catch {
      return {};
    }
  };

  const update = req.body || {};

  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = cq.message?.chat?.id;
    const data = cq.data || "";
    const key = `sub:${chatId}`;

    if (data === "sub_off") {
      const cur = parseSub(await kvCmd(["GET", key]));
      cur.chatId = chatId;
      cur.enabled = false;
      cur.updatedAt = Date.now();
      await kvCmd(["SET", key, JSON.stringify(cur)]);
      await kvCmd(["SREM", "subs:active", String(chatId)]);
      await tgCall("answerCallbackQuery", { callback_query_id: cq.id, text: "Рассылка отключена" });
      await tgCall("sendMessage", {
        chat_id: chatId,
        text: "Рассылка отключена. Включить обратно можно в @Orakul_Astro_AI или кнопкой ниже.",
        reply_markup: {
          inline_keyboard: [[{ text: "Вернуть рассылку", callback_data: "sub_on" }]]
        }
      });
    } else if (data === "sub_on") {
      const cur = parseSub(await kvCmd(["GET", key]));
      cur.chatId = chatId;
      cur.tzOffset = typeof cur.tzOffset === "number" ? cur.tzOffset : 180;
      cur.enabled = true;
      cur.updatedAt = Date.now();
      await kvCmd(["SET", key, JSON.stringify(cur)]);
      await kvCmd(["SADD", "subs:active", String(chatId)]);
      await tgCall("answerCallbackQuery", { callback_query_id: cq.id, text: "Рассылка включена" });
      await tgCall("sendMessage", { chat_id: chatId, text: "Рассылка снова активна." });
    }
    return res.status(200).json({ ok: true });
  }

  const msg = update.message;
  if (!msg?.chat?.id) return res.status(200).json({ ok: true });

  const chatId = msg.chat.id;
  const text = (msg.text || "").trim();

  if (text.startsWith("/start")) {
    const key = `sub:${chatId}`;
    const prev = parseSub(await kvCmd(["GET", key]));
    const record = {
      chatId,
      enabled: prev.enabled ?? true,
      tzOffset: typeof prev.tzOffset === "number" ? prev.tzOffset : 180,
      snapshot: prev.snapshot || null,
      updatedAt: Date.now()
    };
    await kvCmd(["SET", key, JSON.stringify(record)]);
    await kvCmd(["SADD", "subs:active", String(chatId)]);

    await tgCall("sendMessage", {
      chat_id: chatId,
      text: "Контур привязан. Выбери натальную карту в мини-аппе — утренний транзит придёт в 07:40 по твоему времени (если не задано — по Москве).",
      reply_markup: {
        inline_keyboard: [[{ text: "Открыть Oracul.AI", url: "https://t.me/Orakul_Astro_AI" }]]
      }
    });
  }

  return res.status(200).json({ ok: true });
}
