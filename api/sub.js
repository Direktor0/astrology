// api/sub.js — Сохранение подписки в Upstash KV + отчёт админу о прохождении модуля (CommonJS)
module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(200).json({ ok: true });

  const token = process.env.TG_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN;
  const adminId = process.env.ADMIN_CHAT_ID || process.env.TG_ADMIN_ID || process.env.ADMIN_ID;
  const kvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

  const kvCmd = async (cmd) => {
    if (!kvUrl || !kvToken) return null;
    try {
      const r = await fetch(kvUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${kvToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(cmd)
      });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  };

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});

    // 1. Отчёт в бота о прохождении модуля в «Учителе»
    if (body.action === "module_done") {
      if (token && adminId) {
        const who = body.username ? `${body.firstName || "Юзер"} (@${body.username})` : (body.firstName || "Юзер");
        const msk = new Date(Date.now() + 180 * 60000);
        const dtStr = msk.toISOString().replace("T", " ").slice(0, 16) + " МСК";
        const badgeHint = body.completedModules === 3
          ? "\nПора выдать погоняло «Подмастерье» в чате!"
          : (body.completedModules >= 5 ? "\nОткрыл секретный оффер «Хуцпа» (Мастер)!" : "");

        const text = [
          `Модуль пройден: ${body.moduleNum || ""} · ${body.moduleTitle || ""}`,
          `Кто: ${who} · ID ${body.chatId || "—"}`,
          `Масть: ${body.rank || "—"} (${body.completedModules || 0}/5 модулей · ${body.xp || 0} XP)`,
          `Время: ${dtStr}${badgeHint}`
        ].join("\n");

        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: adminId, text })
        });
      }
      return res.status(200).json({ ok: true });
    }

    // 2. Получение или сохранение подписки на утренние транзиты
    const chatId = body.chatId;
    if (!chatId) return res.status(400).json({ error: "Missing chatId" });

    const key = `sub:${chatId}`;

    if (body.action === "get") {
      const raw = await kvCmd(["GET", key]);
      let sub = null;
      if (raw?.result) {
        try {
          sub = typeof raw.result === "string" ? JSON.parse(raw.result) : raw.result;
        } catch {}
      }
      return res.status(200).json({ ok: true, sub });
    }

    const enabled = body.enabled !== false;
    const record = {
      chatId,
      enabled,
      tzOffset: typeof body.tzOffset === "number" ? body.tzOffset : 180,
      snapshot: body.snapshot || null,
      updatedAt: Date.now()
    };

    await kvCmd(["SET", key, JSON.stringify(record)]);
    if (enabled) {
      await kvCmd(["SADD", "subs:active", String(chatId)]);
    } else {
      await kvCmd(["SREM", "subs:active", String(chatId)]);
    }

    return res.status(200).json({ ok: true, sub: record });
  } catch (err) {
    console.error("api/sub error:", err);
    return res.status(500).json({ error: "Internal error" });
  }
};
