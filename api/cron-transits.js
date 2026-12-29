export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const token = process.env.TG_BOT_TOKEN;
  const kvUrl = process.env.KV_REST_API_URL;
  const kvToken = process.env.KV_REST_API_TOKEN;
  if (!token || !kvUrl || !kvToken) {
    return res.status(500).json({ error: "Missing TG_BOT_TOKEN or KV env vars" });
  }

  const kvCmd = async (cmd) => {
    const r = await fetch(`${kvUrl}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kvToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(cmd)
    });
    return r.ok ? r.json() : null;
  };

  const membersRes = await kvCmd(["SMEMBERS", "subs:active"]);
  const ids = Array.isArray(membersRes?.result) ? membersRes.result : [];
  let sent = 0;

  for (const id of ids) {
    const raw = await kvCmd(["GET", `sub:${id}`]);
    if (!raw?.result) continue;
    const sub = JSON.parse(raw.result);
    if (!sub.enabled || !sub.chatId) continue;

    const tzOffset = typeof sub.tzOffset === "number" ? sub.tzOffset : 180; // по умолчанию МСК (+3ч)
    const local = new Date(Date.now() + tzOffset * 60000);
    const hh = local.getUTCHours();
    const mm = local.getUTCMinutes();
    const dayKey = local.toISOString().slice(0, 10);

    if (hh !== 7 || mm !== 40) continue;

    const sentKey = `sent:${id}:${dayKey}`;
    const already = await kvCmd(["GET", sentKey]);
    if (already?.result) continue;

    const snap = sub.snapshot;
    const header = snap?.name
      ? `Утренний транзит · ${snap.name} (${snap.date || ""}, ${snap.city || ""})`
      : "Утренний транзит · Общий срез неба (Москва)";

    const text = `${header}\n07:40 — сверка данных. Открой Oracul.AI, чтобы сменить карту или разобрать аспекты.`;

    const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: sub.chatId,
        text,
        reply_markup: {
          inline_keyboard: [
            [
              { text: "Сменить карту", url: "https://t.me/Orakul_Astro_AI" },
              { text: "Отписаться", callback_data: "sub_off" }
            ]
          ]
        }
      })
    });

    if (tgRes.ok) {
      await kvCmd(["SET", sentKey, "1", "EX", 172800]);
      sent += 1;
    }
  }

  return res.status(200).json({ ok: true, sent });
}
