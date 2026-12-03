let shem = null;
try {
  shem = require("./Shem");
} catch (_) {
  shem = null;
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
      return res.status(200).json({ reply: "Пустой запрос." });
    }

    const message = rawMessage.slice(0, 220);
    const { chartData, mode } = body;

    function summarizeChart(ch) {
      if (!ch || !ch.planets) return JSON.stringify(ch || {});
      const pls = ch.planets.map(p => `${p.name}: ${p.sign} (${p.house} дом)`).join("; ");
      const asps = (ch.aspects || []).slice(0, 12).map(a => `${a.p1} ${a.aspect} ${a.p2}`).join("; ");
      return `Имя: ${ch.name}, ASC: ${ch.ascendant?.sign}, MC: ${ch.mc?.sign}. Планеты: ${pls}. Аспекты: ${asps || "нет"}`;
    }

    let contextSummary = "";
    if (mode === "synastry" && chartData?.person1 && chartData?.person2) {
      contextSummary = `Карта 1: ${summarizeChart(chartData.person1)} | Карта 2: ${summarizeChart(chartData.person2)}`;
    } else if (mode === "tarot" && chartData?.tarotCard) {
      contextSummary = `Аркан: ${chartData.tarotCard.name} (${chartData.tarotCard.meaning}) | ${summarizeChart(chartData.chart)}`;
    } else {
      contextSummary = summarizeChart(chartData);
    }

    const rolePrompt =
      shem && typeof shem.rolePrompt === "string" && shem.rolePrompt.trim()
        ? shem.rolePrompt.trim()
        : "Ты — жёсткий, конкретный астролог-аналитик. Отвечай на русском языке.";

    const extraRules = Array.isArray(shem?.rules) && shem.rules.length
      ? shem.rules.map((r, i) => `${i + 1}. ${r}`).join("\n")
      : [
          "1. Пиши простым, живым, чётким языком без эзотерической воды и без вступлений («Конечно», «Давайте разберём»).",
          "2. Не используй звёздочки ** и markdown-разметку — пиши чистым текстом с абзацами или тире.",
          "3. Дай законченный, полный разбор по сути вопроса (3–5 содержательных пунктов): назови конкретную планету/дом/аспект из данных и прямо объясни, как это проявляется в жизни, деньгах, отношениях или характере, и что с этим делать.",
          "4. Опирайся только на эти данные:"
        ].join("\n");

    const systemPrompt = `${rolePrompt} Отвечай на русском языке.

ПРАВИЛА ОТВЕТА:
${extraRules}
${contextSummary}`;

    const temp =
      typeof shem?.temperature === "number" && shem.temperature >= 0 && shem.temperature <= 2
        ? shem.temperature
        : 0.45;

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
            temperature: temp,
            maxOutputTokens: 1024,
            thinkingConfig: { thinkingLevel: item.thinkingLevel }
          }
        })
      });

      const data = await response.json();
      if (response.ok) {
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const reply = parts.filter(p => !p.thought && p.text).map(p => p.text).join("").trim();
        if (reply) return res.status(200).json({ reply });
      }
      lastError = `Ошибка API (${response.status}): ${data?.error?.message || "сбой"}`;
    }

    return res.status(200).json({ reply: lastError });
  } catch (err) {
    return res.status(200).json({ reply: "Сбой сервера: " + err.message });
  }
};

const modes = shem?.responseModes;
const modesBlock = modes
  ? `\n\nВАРИАНТЫ РЕАКЦИИ (ВЫБЕРИ ПОДХОДЯЩИЙ ПОД ЗАПРОС):\n- Прямой удар: ${modes.deepHit || ""}\n- Отказ: ${modes.pushback || ""}\n- Встречный вопрос: ${modes.mirrorQuestion || ""}`
  : "";

const systemPrompt = `${rolePrompt} Отвечай на русском языке.

ПРАВИЛА ОТВЕТА:
${extraRules}${modesBlock}
${contextSummary}`;

