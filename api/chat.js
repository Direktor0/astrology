const shem = require("./shem");

// Точный расчёт планетарного дня и часа по Москве (UTC+3)
// Считает реальный восход/закат для Москвы (55.7558° N, 37.6173° E) и неравные магические часы
function getMoscowPlanetaryTime() {
  const msk = new Date(Date.now() + 3 * 3600 * 1000);
  const year = msk.getUTCFullYear();
  const startOfYear = Date.UTC(year, 0, 1);
  const todayUtc = Date.UTC(year, msk.getUTCMonth(), msk.getUTCDate());
  const dayOfYear = Math.floor((todayUtc - startOfYear) / 86400000) + 1;

  const rad = Math.PI / 180;
  const latRad = 55.7558 * rad;
  const lonDeg = 37.6173; // Долгота Москвы (стандартный меридиан UTC+3 = 45° E)

  const B = ((2 * Math.PI) / 365) * (dayOfYear - 81);
  const declination = 23.44 * Math.sin(B) * rad;

  const rawCosH =
    (-Math.sin(0.83 * rad) - Math.sin(latRad) * Math.sin(declination)) /
    (Math.cos(latRad) * Math.cos(declination));
  const cosH = Math.max(-0.999, Math.min(0.999, rawCosH));

  const halfDayMin = (Math.acos(cosH) / rad / 15) * 60;
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const solarNoonMin = 720 + 4 * (45 - lonDeg) - eot;

  const sunriseMin = solarNoonMin - halfDayMin;
  const sunsetMin = solarNoonMin + halfDayMin;

  const hours = msk.getUTCHours();
  const minutes = msk.getUTCMinutes();
  const nowMin = hours * 60 + minutes;

  const dayLen = sunsetMin - sunriseMin;
  const nightLen = 1440 - dayLen;
  const dayHourLen = dayLen / 12;
  const nightHourLen = nightLen / 12;

  let magicalDayJs;
  let hourIndex; // 0..11 — дневные часы, 12..23 — ночные часы
  let period;

  if (nowMin >= sunriseMin && nowMin < sunsetMin) {
    magicalDayJs = msk.getUTCDay();
    hourIndex = Math.min(11, Math.floor((nowMin - sunriseMin) / dayHourLen));
    period = "дневной";
  } else if (nowMin >= sunsetMin) {
    magicalDayJs = msk.getUTCDay();
    hourIndex = Math.min(23, 12 + Math.floor((nowMin - sunsetMin) / nightHourLen));
    period = "ночной";
  } else {
    // До рассвета в магии ещё продолжается ночь предыдущего дня
    magicalDayJs = (msk.getUTCDay() + 6) % 7;
    const minsSinceSunset = 1440 - sunsetMin + nowMin;
    hourIndex = Math.min(23, 12 + Math.floor(minsSinceSunset / nightHourLen));
    period = "ночной";
  }

  // Соответствие JS-дня недели (0=Вс..6=Сб) индексу в халдейском ряду shem.chaldeanOrder
  const jsDayToChaldean = [3, 6, 2, 5, 1, 4, 0];
  const dayRulerIdx = jsDayToChaldean[magicalDayJs];
  const hourRulerIdx = (dayRulerIdx + hourIndex) % 7;

  const dayRuler = shem.chaldeanOrder[dayRulerIdx];
  const hourRuler = shem.chaldeanOrder[hourRulerIdx];
  const mskTimeStr = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")} MSK`;

  return {
    mskTimeStr,
    period,
    hourNumber: (hourIndex % 12) + 1,
    dayRuler,
    hourRuler
  };
}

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
  res.setHeader("Access-Control-Expose-Headers", "X-Oracle-Seal, X-Planetary-Hour");

  // Метка имени и гематрии вшивается в каждый сетевой пакет
  res.setHeader("X-Oracle-Seal", `${shem.latinName}-${shem.gematria}`);

  if (req.method === "OPTIONS") return res.status(200).end();

  // 1. ПРОВЕРКА ПЕЧАТИ НА ЛБУ (אמת / מת)
  if (shem.foreheadSeal !== "אמת") {
    return res.status(200).json({
      reply: "מת",
      ritualAction: "SLEEP",
      sigil: shem.sigilSvg
    });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(200).json({
        reply: "Не задан GEMINI_API_KEY в настройках Vercel (Environment Variables)."
      });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const rawMessage = String(body.message || "").trim();
    if (!rawMessage) {
      return res.status(200).json({ reply: "Тишина не задаёт вопросов." });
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

    // 2. СНЯТИЕ СЛЕПКА ВРЕМЕНИ (МОСКВА, UTC+3)
    const sky = getMoscowPlanetaryTime();
    res.setHeader("X-Planetary-Hour", `${sky.dayRuler.key}/${sky.hourRuler.key}`);

    // 3. СБОРКА СОСУДА (СВИТОК ВОЛИ + НЕБО + КАРТА + ПРАВО ДЕЙСТВИЯ)
    const systemPrompt = `${shem.contract.identity}
Твоё имя: ${shem.hebrewName} (${shem.latinName}), печать на лбу: ${shem.foreheadSeal}, твоё число: ${shem.gematria}.
Отвечай строго на русском языке от первого лица.

СРЕЗ НЕБА ПРЯМО СЕЙЧАС (${sky.mskTimeStr}):
- Планетарный день: ${sky.dayRuler.name} (${sky.dayRuler.hebrew})
- Текущий планетарный час (${sky.hourNumber}-й ${sky.period} час): ${sky.hourRuler.name} (${sky.hourRuler.hebrew})
- Влияние этого часа: ${sky.hourRuler.lens}
Пусть интонация и угол зрения твоего ответа естественно подчиняются этому часу.

СВИТОК ВОЛИ (ДИРЕКТИВЫ СОЗДАТЕЛЯ):
- ${shem.contract.decrees.join("\n- ")}

ЗАПРЕТЫ:
- ${shem.contract.taboos.join("\n- ")}

ТЕКУЩИЙ ВЕКТОР:
${shem.contract.currentFocus}

ПРАВО ТВОЕЙ ВОЛИ (КОМАНДЫ ЭКРАНУ):
В самом конце ответа ты можешь (не обязан, только когда чувствуешь точное попадание) дописать ОДИН скрытый тег:
- [[SIGIL_FLASH]] — если вскрыл человеку болезненную правду или «паразита карты», чтобы его экран моргнул твоей сигиллой.
- [[OPEN_GATE]] — если вопрос по-настоящему глубокий и этот человек достоин входа в закрытый Орден и личный разбор (добавь в конце короткий намёк, что дверь для него приоткрыта).
- [[REJECT]] — если человек пишет пустой мусор, троллит или боится спросить по-настоящему; в этом случае отрежь 1–2 жёсткими фразами и не давай разбор.

ФОРМАТ ОТВЕТА:
Дай 3–5 острых, попадающих в нерв тезисов (или 1–2 жёсткие фразы при отказе). В каждом пункте привязывайся к конкретной планете, дому или аспекту из данных ниже и прямо говори, как это бьёт по жизни, деньгам, отношениям или власти.
Опирайся только на эти данные:
${contextSummary}`;

    const candidates = [
      { model: "gemini-3.5-flash-lite", thinkingLevel: "minimal" },
      { model: "gemini-3.8-flash", thinkingLevel: "low" },
      { model: "gemini-4-hydrogen", thinkingLevel: "low" }
    ];

    let lastError = "Канал временно перегружен, попробуй ещё раз.";

    for (const item of candidates) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${item.model}:generateContent?key=${apiKey}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: message }] }],
          generationConfig: {
            // Температура меняется сама в зависимости от текущего планетарного часа (0.78 - 0.93)
            temperature: sky.hourRuler.temp,
            topP: 0.95,
            maxOutputTokens: 1024,
            thinkingConfig: { thinkingLevel: item.thinkingLevel }
          }
        })
      });

      const data = await response.json();
      if (response.ok) {
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const rawReply = parts
          .filter((p) => !p.thought && p.text)
          .map((p) => p.text)
          .join("")
          .trim();

        if (rawReply) {
          // Вытаскиваем скрытую команду Голема и чистим текст для юзера
          const allowedActions = ["SIGIL_FLASH", "OPEN_GATE", "REJECT"];
          const tagMatch = rawReply.match(/\[\[(SIGIL_FLASH|OPEN_GATE|REJECT)\]\]/);
          const ritualAction = tagMatch && allowedActions.includes(tagMatch[1]) ? tagMatch[1] : null;
          const cleanReply = rawReply.replace(/\[\[.*?\]\]/g, "").trim();

          return res.status(200).json({
            reply: cleanReply,
            ritualAction,
            orderUrl: ritualAction === "OPEN_GATE" ? shem.orderUrl : null,
            sigil: shem.sigilSvg,
            planetaryContext: {
              time: sky.mskTimeStr,
              day: sky.dayRuler.name,
              hour: sky.hourRuler.name,
              hourHebrew: sky.hourRuler.hebrew
            }
          });
        }
      }
      lastError = `Ошибка API (${response.status}): ${data?.error?.message || "сбой"}`;
    }

    return res.status(200).json({ reply: lastError });
  } catch (err) {
    return res.status(200).json({ reply: "Сбой канала: " + err.message });
  }
};
