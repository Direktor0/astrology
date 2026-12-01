module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(200).json({ reply: "Не задан GEMINI_API_KEY в настройках Vercel (Environment Variables)." });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const rawMessage = String(body.message || "").trim();
    if (!rawMessage) {
      return res.status(200).json({ reply: "Пустой запрос." });
    }

    const message = rawMessage.slice(0, 220);
    const { chartData, mode } = body;

    // Компактная выжимка расчётов без лишних технических полей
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

    const systemPrompt = `Ты — жёсткий, конкретный астролог-аналитик. Отвечай на русском языке.

ПРАВИЛА ОТВЕТА:
1. Пиши простым, живым, чётким языком без эзотерической воды и без вступлений («Конечно», «Давайте разберём»).
2. Не используй звёздочки ** и markdown-разметку — пиши чистым текстом с абзацами или тире.
3. Дай законченный, полный разбор по сути вопроса (3–5 содержательных пунктов): назови конкретную планету/дом/аспект из данных и прямо объясни, как это проявляется в жизни, деньгах, отношениях или характере, и что с этим делать.
4. Опирайся только на эти данные:
${contextSummary}`;

    const models = ["gemini-2.5-flash", "gemini-2.0-flash"];
    let lastError = "Модель временно перегружена, попробуй ещё раз.";

    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: message }] }],
          generationConfig: {
            temperature: 0.45,
            maxOutputTokens: 800,
            thinkingConfig: { thinkingBudget: 0 }
          }
        })
      });

      const data = await response.json();
      if (response.ok) {
        const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "Нет ответа от движка.";
        return res.status(200).json({ reply });
      }
      lastError = `Ошибка API (${response.status}): ${data?.error?.message || "сбой"}`;
    }

    return res.status(200).json({ reply: lastError });
  } catch (err) {
    return res.status(200).json({ reply: "Сбой сервера: " + err.message });
  }
};
