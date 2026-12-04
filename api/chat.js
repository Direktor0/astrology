function summarizeChart(ch) {
  if (!ch || !ch.planets) return JSON.stringify(ch || {});
  const pls = ch.planets.map((p) => `${p.name}: ${p.sign} (${p.house} дом)`).join("; ");
  const asps = (ch.aspects || [])
    .slice(0, 12)
    .map((a) => `${a.p1} ${a.aspect} ${a.p2}`)
    .join("; ");
  return `Имя: ${ch.name}, ASC: ${ch.ascendant?.sign}, MC: ${ch.mc?.sign}. Планеты: ${pls}. Аспекты: ${asps || "нет"}`;
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(200).json({
        reply: "Не задан GEMINI_API_KEY в настройках Vercel (Environment Variables)."
      });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const rawMessage = String(body.message || "").trim();
    if (!rawMessage) {
      return res.status(200).json({ reply: "Задай вопрос." });
    }

    const message = rawMessage.slice(0, 260);
    const { chartData, mode } = body;

    let contextSummary = "";
    if (mode === "synastry" && chartData?.person1 && chartData?.person2) {
      contextSummary = `Карта 1: ${summarizeChart(chartData.person1)} | Карта 2: ${summarizeChart(chartData.person2)}`;
    } else if (mode === "tarot" && chartData?.tarotCard) {
      contextSummary = `Аркан: ${chartData.tarotCard.name} (${chartData.tarotCard.meaning}) | ${summarizeChart(chartData.chart)}`;
    } else {
      contextSummary = summarizeChart(chartData);
    }

    const systemPrompt = `Ты — Oracul, жёсткий и конкретный астролог-аналитик.
Отвечай строго на русском языке, тезисно, без воды, приветствий и офисной вежливости.
Не используй markdown-разметку, длинное тире и звёздочки ** — только чистый текст, абзацы и тире. 
Опирайся только на эти данные карты:
${contextSummary}`;

    const candidates = [
      { model: "gemini-3.5-flash-lite", thinkingLevel: "minimal" },
      { model: "gemini-3.8-flash", thinkingLevel: "low" },
      { model: "gemini-4-hydrogen", thinkingLevel: "low" }
    ];

    let lastError = "Модель временно перегружена, попробуй ещё раз.";

    for (const item of candidates) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${item.model}:generateContent?key=${apiKey}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: message }] }],
          generationConfig: {
            temperature: 0.75,
            topP: 0.95,
            maxOutputTokens: 1024,
            thinkingConfig: { thinkingLevel: item.thinkingLevel }
          }
        })
      });

      const data = await response.json();
      if (response.ok) {
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const reply = parts
          .filter((p) => !p.thought && p.text)
          .map((p) => p.text)
          .join("")
          .trim();

        if (reply) {
          return res.status(200).json({ reply });
        }
      }

      lastError = `Ошибка API (${response.status}): ${data?.error?.message || "сбой"}`;
    }

    return res.status(200).json({ reply: lastError });
  } catch (err) {
    return res.status(200).json({ reply: "Сбой сервера: " + err.message });
  }
};
