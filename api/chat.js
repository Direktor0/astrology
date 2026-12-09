// api/chat.js — Oracul Backend (Natal, Synastry, Arcana-22, Transits, 8th House)
// Поддерживает Gemini API (основной) + опциональный роутинг на PRO-модель (Gemini 4 / Claude)

const DEFAULT_MODELS = [
  process.env.GEMINI_MODEL,
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
  "gemini-4-hydrogen"
].filter(Boolean);

const PRO_MODELS = [
  process.env.GEMINI_PRO_MODEL,
  "gemini-4-hydrogen",
  "gemini-4-neon",
  "gemini-3.8-flash"
].filter(Boolean);

function compactNatal(ch) {
  if (!ch || !Array.isArray(ch.planets)) return "Нет данных карты.";
  const inp = ch.input || {};
  const planets = ch.planets
    .map(p => `${p.name}: ${p.formatted || p.sign} (${p.house} дом)`)
    .join("; ");
  const aspects = (ch.aspects || [])
    .slice(0, 28)
    .map(a => `${a.p1} ${a.aspect} ${a.p2}`)
    .join("; ");
  const cusps = (ch.cusps || [])
    .map((c, i) => `${i + 1}д: ${c.formatted || Math.floor(c.longitude % 30) + "°"}`)
    .join(", ");

  return [
    `Имя: ${ch.name || "Клиент"} | Дата: ${inp.date || "?"} ${inp.time || ""} | Город: ${inp.city || "?"}`,
    `Asc: ${ch.ascendant?.formatted || "?"}`,
    `Планеты: ${planets}`,
    cusps ? `Куспиды домов: ${cusps}` : "",
    aspects ? `Аспекты: ${aspects}` : ""
  ].filter(Boolean).join("\n");
}

function buildContextAndPrompt(mode, chartData) {
  const baseStyle = [
    "Ты — Oracul, жёсткий и точный астролог-аналитик и таролог-стратег.",
    "Пиши на русском языке, структурно, без эзотерической воды, общих фраз и морализаторства.",
    "Опирайся СТРОГО на переданные расчётные данные (знаки, дома, аспекты, орбисы, арканы, даты транзитов). Не выдумывай положения планет, которых нет в данных.",
    "Формат ответа: чистый текст с понятными абзацами и короткими пунктами, без громоздкого markdown (не используй таблицы и ### заголовки, максимум списки и выделение сути).",
    "Давай конкретику: причины, механизмы, риски, деньги, поведение и чёткий план действий."
  ].join(" ");

  if (mode === "synastry" && chartData?.person1 && chartData?.person2) {
    const syn = chartData.synastryMath || {};
    const topAspects = (syn.aspects || [])
      .slice(0, 24)
      .map(a => `${a.p1} (${syn.person1Name}) ${a.aspect} ${a.p2} (${syn.person2Name}), орб ${a.orb}° [${a.nature}]`)
      .join("; ");
    const overlays = (syn.overlays || [])
      .map(o => `${o.planet} (${o.owner}, ${o.sign}) → в ${o.house} доме ${o.target}`)
      .join("; ");

    const ctx = [
      "=== КАРТА 1 ===",
      compactNatal(chartData.person1),
      "=== КАРТА 2 ===",
      compactNatal(chartData.person2),
      "=== ПОСЧИТАННАЯ МАТЕМАТИКА СИНАСТРИИ ===",
      `Гармоничных/притяжения: ${syn.harmCount ?? "?"}, Конфликтных: ${syn.tenseCount ?? "?"}, Точных (до 2°): ${syn.exactCount ?? "?"}`,
      `Межкартовые аспекты: ${topAspects || "нет данных"}`,
      `Наложение домов: ${overlays || "нет данных"}`
    ].join("\n");

    const sys = `${baseStyle} Режим: СИНАСТРИЯ. Анализируй динамику власти, притяжения, секса, быта, денег и точек разрыва, ссылаясь на конкретные межкартовые аспекты, орбисы и попадания планет в дома партнёра.`;
    return { systemPrompt: sys, contextText: ctx };
  }

  if (mode === "tarot") {
    if (chartData?.arcanaMode === "compare" && chartData.pairArcana) {
      const p = chartData.pairArcana;
      const ctx = [
        `=== СРАВНЕНИЕ АРКАНОВ ПАРЫ (система 22) ===`,
        `${p.person1Name} (${p.prof1.date}): День ${p.prof1.day.label}, Месяц ${p.prof1.month.label}, Год ${p.prof1.year.label}, Общий ${p.prof1.total.label}, Год ${p.prof1.targetYear}: ${p.prof1.personalYear.label}`,
        `${p.person2Name} (${p.prof2.date}): День ${p.prof2.day.label}, Месяц ${p.prof2.month.label}, Год ${p.prof2.year.label}, Общий ${p.prof2.total.label}, Год ${p.prof2.targetYear}: ${p.prof2.personalYear.label}`,
        `ОБЩИЙ АРКАН ПАРЫ: ${p.composite.label} (${p.composite.meaning})`,
        `АРКАН УРОКА / КОНФЛИКТА ПАРЫ: ${p.lesson.label} (${p.lesson.meaning})`,
        `ОБЩИЙ ГОДОВОЙ ВЕКТОР ПАРЫ (${p.prof1.targetYear}): ${p.unionYear.label}`
      ].join("\n");

      const sys = `${baseStyle} Режим: СРАВНЕНИЕ АРКАНОВ ПАРЫ (система 22). Объясни прямо, зачем эти двое сошлись, в чём их реальная сила, где главный конфликт и как им строить отношения/деньги по их общему аркану.`;
      return { systemPrompt: sys, contextText: ctx };
    }

    const prof = chartData?.arcanaProfile;
    const parts = [];
    if (prof) {
      parts.push(
        `=== АРКАНЫ ПО ДАТЕ РОЖДЕНИЯ (система 22) ===`,
        `Имя: ${chartData.person?.name || "Клиент"} | Дата: ${prof.date}`,
        `День (ресурс): ${prof.day.label} — ${prof.day.meaning}`,
        `Месяц (талант): ${prof.month.label} — ${prof.month.meaning}`,
        `Год рождения (задача): ${prof.year.label} — ${prof.year.meaning}`,
        `ОБЩИЙ АРКАН ЛИЧНОСТИ: ${prof.total.label} — ${prof.total.meaning}`,
        `АРКАН ${prof.targetYear} ГОДА: ${prof.personalYear.label} — ${prof.personalYear.meaning}`
      );
    }
    if (chartData?.tarotCard?.name) {
      parts.push(`Вытянутый аркан дня: ${chartData.tarotCard.name} (${chartData.tarotCard.meaning || ""})`);
    }
    if (chartData?.chart) {
      parts.push("=== НАТАЛЬНАЯ КАРТА (доп. контекст) ===", compactNatal(chartData.chart));
    }

    const sys = `${baseStyle} Режим: АРКАНЫ (система 22). Давай практическую расшифровку арканов даты рождения и аркана года: что происходит в ситуации, что делать по шагам, где деньги и где теневой слив.`;
    return { systemPrompt: sys, contextText: parts.join("\n") };
  }

  if (mode === "transits" && chartData?.transitData) {
    const td = chartData.transitData;
    const tMode = chartData.transitMode || "short";
    const skyStr = (td.currentSky || [])
      .map(s => `${s.name}${s.isRetro ? "R" : ""}: ${s.formatted} (${s.house} дом)`)
      .join("; ");

    const lines = [
      `=== НАТАЛЬНАЯ КАРТА ===`,
      compactNatal(chartData.chart),
      `=== ТЕКУЩЕЕ НЕБО (${td.date || "сегодня"}) В ДОМАХ КЛИЕНТА ===`,
      skyStr
    ];

    if (tMode === "short") {
      const sh = (td.shortHits || [])
        .map(h => `${h.dateFull}: тр.${h.tPlanet}${h.isRetro ? "R" : ""} (${h.tHouse}д) ${h.aspect} нат.${h.nPlanet} (${h.nHouse}д), орб ${h.orb}°`)
        .join("\n");
      lines.push("=== ТОЧНЫЕ ТРАНЗИТЫ НА 1–3 НЕДЕЛИ ===", sh || "Нет точных аспектов, опора на дома.");
      const sys = `${baseStyle} Режим: КРАТКОСРОЧНЫЕ ТРАНЗИТЫ (1–3 недели). Разложи события по датам/неделям: как Венера, Меркурий, Марс и остальные планеты бьют по домам и планетам клиента. Чётко укажи окна для денег, переговоров, отношений и дни повышенного риска.`;
      return { systemPrompt: sys, contextText: lines.join("\n") };
    }

    if (tMode === "long") {
      const lh = (td.longHits || [])
        .map(h => `${h.monthYear} (${h.dateFull}): тр.${h.tPlanet}${h.isRetro ? "R" : ""} (${h.tHouse}д) ${h.aspect} нат.${h.nPlanet} (${h.nHouse}д)`)
        .join("\n");
      const ig = (td.ingresses || [])
        .map(x => `${x.monthYear}: ${x.planet} переходит ${x.fromHouse}→${x.toHouse} дом (${x.sign})`)
        .join("\n");
      lines.push("=== ДОЛГОСРОЧНЫЕ ТРАНЗИТЫ ГИГАНТОВ ===", lh || "Нет точных аспектов.");
      lines.push("=== ИНГРЕССИИ ПО ДОМАМ ===", ig || "Нет переходов.");
      const sys = `${baseStyle} Режим: ДОЛГОСРОЧНАЯ ПРОГНОСТИКА (месяцы и годы). Строй стратегическую дорожную карту по месяцам/годам: точки масштабирования, деньги, экзамены Сатурна, перевороты Урана и трансформации Плутона.`;
      return { systemPrompt: sys, contextText: lines.join("\n") };
    }

    const fate = td.fate || {};
    const risks = (fate.topRiskWindows || [])
      .map(r => `${r.year} г. (${r.age} лет, индекс ${r.score}): ${r.hits.join(", ")}`)
      .join("\n");
    const miles = (fate.milestones || [])
      .map(m => `${m.year} (${m.age}л, ${m.isPast ? "прошлое" : "будущее"}): ${m.title} [${m.formula}]`)
      .join("\n");

    lines.push(
      "=== АНАЛИЗ 8-ГО ДОМА И РИСКОВ ===",
      `Куспид 8-го дома: ${fate.h8Formatted || "?"} | Управитель: ${fate.h8Ruler || "?"} (${fate.h8RulerPos || "?"})`,
      `Планеты в 8-м доме: ${fate.h8Planets || "нет"} | В 12-м доме: ${fate.h12Planets || "нет"}`,
      `Натальные напряжённые связи риска: ${(fate.natalRisks || []).join("; ") || "умеренные"}`,
      "=== КРИТИЧЕСКИЕ ТРАНЗИТНЫЕ ОКНА РИСКА ===",
      risks || "Нет экстремальных синхронных пиков",
      "=== КЛЮЧЕВЫЕ СОБЫТИЯ ПРОШЛОГО И БУДУЩЕГО ===",
      miles || "Нет данных"
    );

    const sys = `${baseStyle} Режим: КЛЮЧЕВЫЕ СОБЫТИЯ ЖИЗНИ И 8-Й ДОМ. Отвечай прямо и аналитически в рамках классической астрологии (без морализаторства и пустых отказов): разбирай прошлые и будущие вехи по точным годам, а по 8-му дому и критическим транзитным окнам чётко указывай уязвимые системы организма, вероятные сценарии критических рисков/ухода и конкретные меры компенсаторики и профилактики.`;
    return { systemPrompt: sys, contextText: lines.join("\n") };
  }

  const ctx = compactNatal(chartData);
  const sys = `${baseStyle} Режим: РАЗБОР НАТАЛЬНОЙ КАРТЫ. Разбирай деньги, сливы, блог, отношения, паразитов карты (Лилит, Сатурн, Плутон, Кету) и главные рычаги роста строго по домам, знакам и аспектам.`;
  return { systemPrompt: sys, contextText: ctx };
}

async function callGemini({ apiKey, model, systemPrompt, userContent, maxTokens }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const isGemini4 = model.startsWith("gemini-4");

  const generationConfig = { maxOutputTokens: maxTokens };
  if (!isGemini4) generationConfig.temperature = 0.72;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userContent }] }],
      generationConfig
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${model}: ${data?.error?.message || `HTTP ${response.status}`}`);
  }

  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts
    .filter(p => !p.thought && typeof p.text === "string")
    .map(p => p.text)
    .join("")
    .trim();

  if (!text) throw new Error(`${model}: пустой ответ`);
  return text;
}

async function callClaude({ apiKey, model, systemPrompt, userContent, maxTokens }) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: model || "claude-sonnet-5-5",
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [{ role: "user", content: userContent }]
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Claude: ${data?.error?.message || response.status}`);
  const text = (data?.content || [])
    .filter(b => b.type === "text")
    .map(b => b.text)
    .join("")
    .trim();
  if (!text) throw new Error("Claude: пустой ответ");
  return text;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { message, mode = "charts", chartData = {}, isPro = false } = req.body || {};
  if (!message || typeof message !== "string") {
    return res.status(400).json({ error: "Пустой вопрос" });
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  const claudeKey = process.env.ANTHROPIC_API_KEY;
  if (!geminiKey && !claudeKey) {
    return res.status(500).json({ error: "На сервере не задан GEMINI_API_KEY" });
  }

  const { systemPrompt, contextText } = buildContextAndPrompt(mode, chartData);
  const userContent = `ДАННЫЕ РАСЧЁТА:\n${contextText}\n\nВОПРОС КЛИЕНТА:\n${message.slice(0, 1600)}`;
  const maxTokens = isPro ? 6144 : 4096;

  if (isPro && claudeKey) {
    try {
      const reply = await callClaude({
        apiKey: claudeKey,
        model: process.env.CLAUDE_MODEL || "claude-sonnet-5-5",
        systemPrompt,
        userContent,
        maxTokens: 3072
      });
      return res.status(200).json({ reply, model: process.env.CLAUDE_MODEL || "claude-sonnet-5-5" });
    } catch (e) {
      console.error("Claude fallback:", e.message);
    }
  }

  const modelsToTry = isPro ? [...PRO_MODELS, ...DEFAULT_MODELS] : DEFAULT_MODELS;
  const uniqueModels = [...new Set(modelsToTry)];
  const errors = [];

  for (const model of uniqueModels) {
    try {
      const reply = await callGemini({
        apiKey: geminiKey,
        model,
        systemPrompt,
        userContent,
        maxTokens
      });
      return res.status(200).json({ reply, model });
    } catch (e) {
      errors.push(e.message);
    }
  }

  return res.status(502).json({
    error: "Модели не ответили",
    reply: `Ошибка ИИ: ${errors.join(" | ").slice(0, 260)}`
  });
}
