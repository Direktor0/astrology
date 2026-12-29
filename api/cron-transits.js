// api/cron-transits.js — Ежедневная рассылка транзитов в 07:40
const DEFAULT_MODELS = [
  process.env.GEMINI_MODEL,
  "gemini-3.1-flash-lite-preview",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash"
].filter(Boolean);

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

function normalizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-6)
    .map(m => ({
      role: m?.role === "model" || m?.role === "assistant" ? "model" : "user",
      text: String(m?.text || "").trim().slice(0, 500)
    }))
    .filter(m => m.text);
}

async function generateTransitDigest({ apiKey, promptText, history = [] }) {
  for (const model of [...new Set(DEFAULT_MODELS)]) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: [
                "Ты — Oracul. Говоришь живо, ясно и по-человечески, без канцелярита и воды.",
                "Сделай короткий утренний расклад транзитов на текущий день: фокус дня, деньги/дела, отношения и главный риск.",
                "Обязательно оставляй пустую строку между абзацами. Без таблиц и ###."
              ].join(" ")
            }]
          },
          contents: [
            ...normalizeHistory(history).map(m => ({ role: m.role, parts: [{ text: m.text }] })),
            { role: "user", parts: [{ text: promptText }] }
          ],
          generationConfig: { maxOutputTokens: 900, temperature: 0.7 }
        })
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) continue;
      const text = (data?.candidates?.[0]?.content?.parts || [])
        .filter(p => !p.thought && typeof p.text === "string")
        .map(p => p.text)
        .join("")
        .trim();
      if (text) return text;
    } catch (e) {}
  }
  return null;
}

async function sendTelegramMessage(botToken, chatId, text, replyMarkup = null) {
  const payload = {
    chat_id: chatId,
    text,
    disable_web_page_preview: true
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;
  const r = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  return r.ok;
}

function getDateKeyByOffset(offsetHours) {
  const now = new Date();
  const shifted = new Date(now.getTime() + offsetHours * 3600 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  return { dateKey: `${y}-${m}-${d}`, dateRu: `${d}.${m}.${y}`, hh, mm };
}

module.exports = async (req, res) => {
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && req.headers.authorization !== `Bearer ${cronSecret}` && req.query?.secret !== cronSecret) {
    if (!req.headers["x-vercel-cron"] && req.query?.force !== "1") {
      return res.status(401).json({ error: "Unauthorized" });
    }
  }

  const botToken = process.env.TG_BOT_TOKEN;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!botToken || !geminiKey) {
    return res.status(500).json({ error: "Missing TG_BOT_TOKEN or GEMINI_API_KEY" });
  }

  const kv = getKvConfig();
  if (!kv) {
    return res.status(200).json({
      ok: false,
      reason: "KV/Redis не подключён (добавь Upstash/Vercel KV для хранения согласий на рассылку)"
    });
  }

  const subscribers = await kvGetJson("oracul_digest_subscribers", {});
  const entries = Object.entries(subscribers || {});
  let sent = 0;
  let skipped = 0;

  for (const [uid, sub] of entries) {
    if (!sub?.optedIn || !sub?.chatId) {
      skipped += 1;
      continue;
    }

    const tzOffset = typeof sub.tzOffset === "number" ? sub.tzOffset : 3;
    const { dateKey, dateRu, hh, mm } = getDateKeyByOffset(tzOffset);
    const isWindow = (hh === "07" && mm >= "35" && mm <= "45") || req.query?.force === "1";
    if (!isWindow) {
      skipped += 1;
      continue;
    }

    const sentKey = `oracul_digest_sent_${uid}_${dateKey}`;
    const alreadySent = await kvGetJson(sentKey, false);
    if (alreadySent && req.query?.force !== "1") {
      skipped += 1;
      continue;
    }

    const chart = sub.chart || null;
    const promptText = chart
      ? `Дата: ${dateRu}. Пользователь: ${chart.name || "Клиент"}, дата рождения ${chart.input?.date || "?"}, время ${chart.input?.time || "?"}, город ${chart.input?.city || "?"}. Asc: ${chart.ascendant?.formatted || "?"}. Сделай утренний расклад транзитов на сегодня.`
      : `Дата: ${dateRu}. У пользователя ещё не сохранена натальная карта. Дай короткий общий расклад транзитов на сегодня и предложи добавить карту в мини-приложении.`;

    const digestText = await generateTransitDigest({
      apiKey: geminiKey,
      promptText,
      history: sub.history || []
    });

    if (!digestText) {
      skipped += 1;
      continue;
    }

    const ok = await sendTelegramMessage(
      botToken,
      sub.chatId,
      `🌅 Транзиты на ${dateRu} (07:40)\n\n${digestText}`,
      {
        inline_keyboard: [[
          { text: "Отключить рассылку", callback_data: "digest_off" }
        ]]
      }
    );

    if (ok) {
      await kvSetJson(sentKey, true);
      sent += 1;
    }
  }

  return res.status(200).json({ ok: true, totalUsers: entries.length, sent, skipped });
};
