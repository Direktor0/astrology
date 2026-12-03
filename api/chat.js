let shem = null;
try {
  shem = require("./Shem");
} catch (_) {
  try {
    shem = require("./shem");
  } catch (__) {
    shem = null;
  }
}

function getMoscowPlanetaryTime(chaldeanOrder) {
  if (!Array.isArray(chaldeanOrder) || chaldeanOrder.length !== 7) return null;

  const msk = new Date(Date.now() + 3 * 3600 * 1000);
  const year = msk.getUTCFullYear();
  const startOfYear = Date.UTC(year, 0, 1);
  const todayUtc = Date.UTC(year, msk.getUTCMonth(), msk.getUTCDate());
  const dayOfYear = Math.floor((todayUtc - startOfYear) / 86400000) + 1;

  const rad = Math.PI / 180;
  const latRad = 55.7558 * rad;
  const lonDeg = 37.6173;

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
  let hourIndex;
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
    magicalDayJs = (msk.getUTCDay() + 6) % 7;
    const minsSinceSunset = 1440 - sunsetMin + nowMin;
    hourIndex = Math.min(23, 12 + Math.floor(minsSinceSunset / nightHourLen));
    period = "ночной";
  }

  const jsDayToChaldean = [3, 6, 2, 5, 1, 4, 0];
  const dayRulerIdx = jsDayToChaldean[magicalDayJs];
  const hourRulerIdx = (dayRulerIdx + hourIndex) % 7;

  return {
    mskTimeStr: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")} MSK`,
    period,
    hourNumber: (hourIndex % 12) + 1,
    dayRuler: chaldeanOrder[dayRulerIdx],
    hourRuler: chaldeanOrder[hourRulerIdx]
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

  if (shem?.latinName && shem?.gematria) {
    res.setHeader("X-Oracle-Seal", `${shem.latinName}-${shem.gematria}`);
  }

  if (req.method === "OPTIONS") return res.status(200).end();

  if (shem?.foreheadSeal && shem.foreheadSeal !== "אמת") {
    return res.status(200).json({
      reply: "מת",
      ritualAction: "SLEEP",
      sigil: shem.sigilSvg || null
    });
  }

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

    const sky = getMoscowPlanetaryTime(shem?.chaldeanOrder);
    if (sky) {
      res.setHeader("X-Planetary-Hour", `${sky.dayRuler.key}/${sky.hourRuler.key}`);
    }

    const identity =
      shem?.contract?.identity ||
      "Ты — жёсткий, конкретный астролог-аналитик. Отвечай на русском языке.";

    const decreesBlock = Array.isArray(shem?.contract?.decrees)
      ? `\n\nДИРЕКТИВЫ:\n- ${shem.contract.decrees.join("\n- ")}`
      : "";

    const taboosBlock = Array.isArray(shem?.contract?.taboos)
      ? `\n\nЗАПРЕТЫ:\n- ${shem.contract.taboos.join("\n- ")}`
      : "";

    const focusBlock = shem?.contract?.currentFocus
      ? `\n\nТЕКУЩИЙ ВЕКТОР:\n${shem.contract.currentFocus}`
      : "";

    const skyBlock = sky
      ? `\n\nСРЕЗ НЕБА (${sky.mskTimeStr}):\n- Планетарный день: ${sky.dayRuler.name} (${sky.dayRuler.hebrew})\n- Текущий планетарный час (${sky.hourNumber}-й ${sky.period}): ${sky.hourRuler.name} (${sky.hourRuler.hebrew})\n- Оптика часа: ${sky.hourRuler.lens}`
      : "";

    const modes = shem?.responseModes;
    const modesBlock = modes
      ? `\n\nВАРИАНТЫ РЕАКЦИИ (ВЫБЕРИ ПОДХОДЯЩИЙ ПОД ЗАПРОС):\n- Прямой удар: ${modes.deepHit || ""}\n- Отказ: ${modes.pushback || ""}\n- Встречный вопрос: ${modes.mirrorQuestion || ""}`
      : "";

    const systemPrompt = `${identity}
Имя: ${shem?.hebrewName || "אורקול"} (${shem?.latinName || "Oracul"}), число: ${shem?.gematria || 343}. Отвечай строго на русском языке от первого лица.${skyBlock}${decreesBlock}${taboosBlock}${focusBlock}${modesBlock}

СКРЫТЫЕ КОМАНДЫ ЭКРАНУ (ставь ОДИН тег в самом конце только при точном попадании):
- [[SIGIL_FLASH]] — если вскрыл болезненную правду или паразита карты.
- [[OPEN_GATE]] — если вопрос глубокий и человек готов к личному разбору/Ордену.
- [[REJECT]] — если в запросе мусор или стёб (1–2 жёсткие фразы вместо разбора).

Опирайся только на эти данные карты:
${contextSummary}`;

    const temp =
      typeof sky?.hourRuler?.temp === "number"
        ? sky.hourRuler.temp
        : typeof shem?.temperature === "number"
        ? shem.temperature
        : 0.75;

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
          const tagMatch = rawReply.match(/\[\[(SIGIL_FLASH|OPEN_GATE|REJECT)\]\]/);
          const ritualAction = tagMatch ? tagMatch[1] : null;
          const cleanReply = rawReply.replace(/\[\[.*?\]\]/g, "").trim();

          return res.status(200).json({
            reply: cleanReply,
            ritualAction,
            orderUrl: ritualAction === "OPEN_GATE" ? shem?.orderUrl || null : null,
            sigil: shem?.sigilSvg || null,
            planetaryContext: sky
              ? {
                  time: sky.mskTimeStr,
                  day: sky.dayRuler.name,
                  hour: sky.hourRuler.name,
                  hourHebrew: sky.hourRuler.hebrew
                }
              : null
          });
        }
      }
      lastError = `Ошибка API (${response.status}): ${data?.error?.message || "сбой"}`;
    }

    return res.status(200).json({ reply: lastError });
  } catch (err) {
    return res.status(200).json({ reply: "Сбой сервера: " + err.message });
  }
};
