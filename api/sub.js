export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const kvUrl = process.env.KV_REST_API_URL;
  const kvToken = process.env.KV_REST_API_TOKEN;
  if (!kvUrl || !kvToken) {
    return res.status(500).json({ error: "Missing KV_REST_API_URL or KV_REST_API_TOKEN" });
  }

  const kvCmd = async (cmd) => {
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

  const body = req.body || {};
  const chatId = Number(body.chatId || body.userId);
  if (!chatId) {
    return res.status(400).json({ error: "Missing chatId" });
  }

  const key = `sub:${chatId}`;
  const raw = await kvCmd(["GET", key]);
  let prev = {};
  if (raw?.result) {
    try {
      prev = typeof raw.result === "string" ? JSON.parse(raw.result) : raw.result;
    } catch {
      prev = {};
    }
  }

  if (body.action === "get") {
    return res.status(200).json({
      ok: true,
      subscription: {
        chatId,
        enabled: Boolean(prev.enabled),
        tzOffset: typeof prev.tzOffset === "number" ? prev.tzOffset : 180,
        snapshot: prev.snapshot || null
      }
    });
  }

  const enabled = typeof body.enabled === "boolean" ? body.enabled : (prev.enabled ?? true);
  const tzOffset = typeof body.tzOffset === "number" ? body.tzOffset : (prev.tzOffset ?? 180);
  const snapshot = body.snapshot !== undefined ? body.snapshot : (prev.snapshot || null);

  const record = {
    chatId,
    enabled,
    tzOffset,
    snapshot,
    updatedAt: Date.now()
  };

  await kvCmd(["SET", key, JSON.stringify(record)]);
  if (enabled) {
    await kvCmd(["SADD", "subs:active", String(chatId)]);
  } else {
    await kvCmd(["SREM", "subs:active", String(chatId)]);
  }

  return res.status(200).json({ ok: true, subscription: record });
}
