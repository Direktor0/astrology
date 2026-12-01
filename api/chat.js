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

    const systemPrompt = `Ты — жёсткий аналитический движок по натальной астрологии и Таро.

СТРОГИЕ ПРАВИЛА ОТВЕТА:
1. НИКАКОЙ ВОДЫ И КЛИШЕ. Запрещены вступления («Конечно», «Давайте разберём», «Отличный вопрос») и эзотерический туман.
2. Сразу с первой строчки выдавай суть. Формат: [Планета/Аспект/Аркан] → [Что это технически даёт в психике, деньгах, отношениях или действиях].
3. Максимум 3–5 коротких, рубленых предложений или 3 буллита.
4. Опирайся исключительно на переданные расчёты:
Режим: ${mode || "charts"}
Данные: ${JSON.stringify(chartData)}`;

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
          generationConfig: { temperature: 0.35, maxOutputTokens: 320 }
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
