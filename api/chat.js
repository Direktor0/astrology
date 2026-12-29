// api/chat.js — Oracul Backend (Natal + Elements/Dignities, Synastry, Arcana-22, Transits, 8th House)
// Автоматический PRO для участников Канала Ордена (Telegram initData + getChatMember).
// Запросы НЕ режутся никому (без дневных лимитов).

const crypto = require("crypto");

const DEFAULT_MODELS = [
  process.env.GEMINI_MODEL,
  "gemini-3.1-flash-lite-preview",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash"
].filter(Boolean);

const PRO_MODELS = [
  process.env.GEMINI_PRO_MODEL,
  "gemini-2.5-pro",
  "gemini-2.5-flash",
  "gemini-4-hydrogen",
  "gemini-3.8-flash"
].filter(Boolean);

// Кэш статуса подписки на Канал Ордена на 5 минут (чтобы не дёргать Telegram API на каждый клик)
const PRO_CACHE = new Map();
const PRO_CACHE_TTL_MS = 5 * 60 * 1000;

function verifyTelegramInitData(initData, botToken) {
  if (!initData || !botToken) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get("hash");
    if (!hash) return null;
    params.delete("hash");

    const dataCheckString = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join("\n");

    const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
    const expectedHash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

    const aBuf = Buffer.from(expectedHash, "hex");
    const bBuf = Buffer.from(hash, "hex");
    if (aBuf.length !== bBuf.length || !crypto.timingSafeEqual(aBuf, bBuf)) return null;

    const userRaw = params.get("user");
    if (!userRaw) return null;
    return JSON.parse(userRaw);
  } catch (e) {
    return null;
  }
}

async function resolveProStatus(initData, fallbackFlag = false) {
  const botToken = process.env.TG_BOT_TOKEN;
  const channelId = process.env.ORDEN_CHANNEL_ID;
  const manualProIds = String(process.env.PRO_USER_IDS || "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);

  if (!initData || !botToken) {
    return { isPro: Boolean(fallbackFlag), userId: null };
  }

  const tgUser = verifyTelegramInitData(initData, botToken);
  if (!tgUser?.id) return { isPro: false, userId: null };

  const uid = String(tgUser.id);
  if (manualProIds.includes(uid)) {
    return { isPro: true, userId: uid };
  }

  if (!channelId) {
    return { isPro: false, userId: uid };
  }

  const cached = PRO_CACHE.get(uid);
  if (cached && Date.now() - cached.ts < PRO_CACHE_TTL_MS) {
    return { isPro: cached.isPro, userId: uid };
  }

  try {
    const url = `https://api.telegram.org/bot${botToken}/getChatMember?chat_id=${encodeURIComponent(channelId)}&user_id=${encodeURIComponent(uid)}`;
    const r = await fetch(url);
    const data = await r.json().catch(() => ({}));
    const status = data?.result?.status || "";
    const isPro = ["member", "administrator", "creator"].includes(status);
    PRO_CACHE.set(uid, { isPro, ts: Date.now() });
    return { isPro, userId: uid };
  } catch (e) {
    return { isPro: false, userId: uid };
  }
}

function compactNatal(ch) {
  if (!ch || !Array.isArray(ch.planets)) return "Нет данных карты.";
  const inp = ch.input || {};
  const planets = ch.planets
    .map(p => `${p.name}: ${p.formatted || p.sign} (${p.house} дом)`)
    .join("; ");
  const aspects = (ch.aspects || [])
    .slice(0, 28)
    .map(a => `${a.p1} ${a.aspect} ${a.p2}${a.orb != null ? ` (${a.orb}°)` : ""}`)
    .join("; ");
  const cusps = (ch.cusps || [])
    .map((c, i) => `${i + 1}д: ${c.formatted || Math.floor(c.longitude % 30) + "°"}`)
    .join(", ");

  const el = ch.elements
    ? `Стихии (из 17): Огонь ${ch.elements.fire}, Земля ${ch.elements.earth}, Воздух ${ch.elements.air}, Вода ${ch.elements.water}`
    : "";
  const cr = ch.crosses
    ? `Кресты (из 17): Кард ${ch.crosses.cardinal}, Фикс ${ch.crosses.fixed}, Мутаб ${ch.crosses.mutable}`
    : "";
  let digStr = "";
  if (ch.dignities) {
    const d = ch.dignities;
    const parts = [];
    if (d.domicile?.length) parts.push(`Обитель: ${d.domicile.join(", ")}`);
    if (d.exalt?.length) parts.push(`Экзальтация: ${d.exalt.join(", ")}`);
    if (d.exile?.length) parts.push(`Изгнание: ${d.exile.join(", ")}`);
    if (d.fall?.length) parts.push(`Падение: ${d.fall.join(", ")}`);
    if (parts.length) digStr = `Достоинства: ${parts.join(" | ")}`;
  }

  return [
    `Имя: ${ch.name || "Клиент"} | Дата: ${inp.date || "?"} ${inp.time || ""} | Город: ${inp.city || "?"}`,
    `Asc: ${ch.ascendant?.formatted || "?"} | MC: ${ch.mc?.formatted || ch.cusps?.[9]?.formatted || "?"}`,
    `Планеты: ${planets}`,
    el,
    cr,
    digStr,
    cusps ? `Куспиды домов: ${cusps}` : "",
    aspects ? `Аспекты: ${aspects}` : ""
  ].filter(Boolean).join("\n");
}

function buildContextAndPrompt(mode, chartData) {
  const baseStyle = [
    "Ты — Oracul. Говоришь живо, ясно и по-человечески, без канцелярита, шаблонных нейросетевых вступлений, воды и морализаторства.",
    "Читатель уже понимает, что астрология и арканы работают — НЕ трать текст на доказательства и лекции по теории астрологии.",
    "Твоя главная задача — понятно объяснить человеку, КАК именно это работает в его реальной жизни.",
    "Подстраивай глубину под вопрос: если вопрос простой — отвечай коротко и тезисно; если нужно объяснить механизм — разбирай глубоко и приводи 1–2 конкретных жизненных примера.",
    "Опирайся СТРОГО на переданные расчётные данные. Не выдумывай планеты, аспекты и даты, которых нет в данных.",
    "ФОРМАТ: обязательно оставляй пустую строку между абзацами, чтобы текст легко читался с телефона. Пиши короткими абзацами (2–4 предложения), для мобильного экрана Telegram Mini App используй короткие строки, списки и компактные таблицы (до 2–3 колонок), без сырых ### и без незакрытых **; при глубоком разборе добавляй один блок <details><summary>Логика, контрсценарий и что проверить</summary>...</details>."
  ].join(" ");

  // 0. РЕКТИФИКАЦИЯ (ОПРЕДЕЛЕНИЕ ПРИМЕРНОГО ВРЕМЕНИ РОЖДЕНИЯ)
  if (mode === "rectify") {
    const ctx = "Режим ректификации: клиент не знает точное время рождения и описывает дату/город рождения и главные события жизни (кризисы, переезды, операции, брак/развод, карьерные взлёты и падения).";
    const sys = [
      baseStyle,
      "Режим: РЕКТИФИКАЦИЯ ВРЕМЕНИ РОЖДЕНИЯ.",
      "Твоя задача — по дате рождения, городу и перечисленным событиям (кризисы, переезды, травмы, брак, карьера) прикинуть примерное время рождения (конкретный час или узкое окно 1–2 часа, например: «примерно 14:30» или «около 14:00–15:30»).",
      "ВАЖНО: НЕ расписывай свои расчёты, дирекции, градусы и астрологическую кухню. Просто дай примерное время рождения в первой строке и максимум 2–3 коротких предложения по сути, почему события ложатся именно туда (если данных совсем мало — коротко скажи, каких 1–2 событий не хватает)."
    ].join(" ");
    return { systemPrompt: sys, contextText: ctx };
  }

  // 1. СИНАСТРИЯ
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

  // 2. АРКАНЫ (СИСТЕМА 2 АРКАНОВ: ОСНОВНОЙ = КАК РЕАЛИЗУЕТСЯ, ДЕНЬ = ЧЕРЕЗ ЧТО)
  if (mode === "tarot") {
    if (chartData?.arcanaMode === "compare" && chartData.pairArcana) {
      const p = chartData.pairArcana;
      const ctx = [
        `=== СРАВНЕНИЕ АРКАНОВ ПАРЫ ===`,
        `${p.person1Name || "Партнёр 1"} (${p.prof1?.date || "?"}): Основной (как реализуется) ${p.prof1?.total?.label || "?"}, По дню (через что) ${p.prof1?.day?.label || "?"}`,
        `${p.person2Name || "Партнёр 2"} (${p.prof2?.date || "?"}): Основной (как реализуется) ${p.prof2?.total?.label || "?"}, По дню (через что) ${p.prof2?.day?.label || "?"}`,
        `ГЛАВНЫЙ ОБЩИЙ АРКАН ПАРЫ: ${p.composite?.label || "?"} (${p.composite?.meaning || ""})`,
        `АРКАН УРОКА / КОНФЛИКТА ПАРЫ: ${p.lesson?.label || "?"} (${p.lesson?.meaning || ""})`
      ].join("\n");

      const sys = `${baseStyle} Режим: СРАВНЕНИЕ АРКАНОВ ПАРЫ. Объясни просто и на примерах, зачем эти двое сошлись, в чём их сила, где конфликт и как им строить отношения или дела.`;
      return { systemPrompt: sys, contextText: ctx };
    }

    const prof = chartData?.arcanaProfile;
    const parts = [];
    if (prof) {
      parts.push(
        `=== АРКАНЫ ПО ДАТЕ РОЖДЕНИЯ (2 АРКАНА) ===`,
        `Имя: ${chartData.person?.name || "Клиент"} | Дата: ${prof.date || "?"}`,
        `ОСНОВНОЙ АРКАН (как человек себя реализует): ${prof.total?.label || "?"} — ${prof.total?.meaning || ""}`,
        `АРКАН ПО ДНЮ (через что человек это делает): ${prof.day?.label || "?"} — ${prof.day?.meaning || ""}`
      );
    }
    if (chartData?.chart) {
      parts.push("=== НАТАЛЬНАЯ КАРТА (доп. контекст) ===", compactNatal(chartData.chart));
    }

    const sys = `${baseStyle} Режим: АРКАНЫ (связка из 2 арканов). Основной аркан показывает КАК человек себя реализует, а аркан дня — ЧЕРЕЗ ЧТО он это делает. Объясняй связку живо и с примерами из жизни.`;
    return { systemPrompt: sys, contextText: parts.join("\n") };
  }

  // 3. ТРАНЗИТЫ (1-3 НЕДЕЛИ, МЕСЯЦЫ/ГОДЫ, СОБЫТИЯ И 8-Й ДОМ)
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

  // 4. ОБЫЧНАЯ НАТАЛЬНАЯ КАРТА (по умолчанию)
  const ctx = compactNatal(chartData);
  const sys = `${baseStyle} Режим: РАЗБОР НАТАЛЬНОЙ КАРТЫ. Разбирай деньги, сливы, блог, отношения, стихии, достоинства планет, паразитов карты (Лилит, Сатурн, Плутон, Южный узел) и главные рычаги роста строго по домам, знакам и аспектам.`;
  return { systemPrompt: sys, contextText: ctx };
}

async function callGemini({ apiKey, model, systemPrompt, userContent, maxTokens }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const isGemini4 = model.startsWith("gemini-4");

  const generationConfig = { maxOutputTokens: maxTokens };
  if (!isGemini4) generationConfig.temperature = 0.72;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userContent }] }],
        generationConfig
      })
    });
  } finally {
    clearTimeout(timer);
  }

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


// ================= ЖИВАЯ СТАТИСТИКА В ТГ + ИТОГ В КОНЦЕ ПЯТНИЦЫ =================
const ADMIN_CHAT_IDS = [
  ...String(process.env.ADMIN_TG_ID || "")
    .split(/[,\s]+/)
    .map(s => s.trim())
    .filter(Boolean),
  "1244809999"
].filter((v, i, arr) => arr.indexOf(v) === i);
const LIVE_STATS = {
  seenUsers: new Map(), // userId -> { id, username, firstName, lastName, lastSeen, lastMode, reqCount }
  totalPings: 0,
  totalChats: 0,
  weekUsers: new Set(),
  weekPings: 0,
  weekChats: 0,
  weekModes: {},
  lastWeeklySentKey: ""
};

function extractUserInfo(initData) {
  const botToken = process.env.TG_BOT_TOKEN;
  if (!initData) return null;
  const verified = botToken ? verifyTelegramInitData(initData, botToken) : null;
  if (verified?.id) return verified;
  try {
    const params = new URLSearchParams(initData);
    const userRaw = params.get("user");
    if (!userRaw) return null;
    const u = JSON.parse(userRaw);
    return u?.id ? u : null;
  } catch (e) {
    return null;
  }
}

function getMoscowNowParts() {
  const now = new Date();
  const msk = new Date(now.getTime() + (now.getTimezoneOffset() + 180) * 60000);
  const wdMap = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const y = msk.getFullYear();
  const m = String(msk.getMonth() + 1).padStart(2, "0");
  const d = String(msk.getDate()).padStart(2, "0");
  const hh = String(msk.getHours()).padStart(2, "0");
  const mm = String(msk.getMinutes()).padStart(2, "0");
  return {
    msk,
    weekday: wdMap[msk.getDay()],
    dateIso: `${y}-${m}-${d}`,
    timeHM: `${hh}:${mm}`,
    fullStr: `${d}.${m}.${y} ${hh}:${mm} МСК`
  };
}

function resetWeeklyCounters() {
  LIVE_STATS.weekUsers.clear();
  LIVE_STATS.weekPings = 0;
  LIVE_STATS.weekChats = 0;
  LIVE_STATS.weekModes = {};
}

async function sendTelegramAdminMessage(text) {
  const botToken = process.env.TG_BOT_TOKEN;
  if (!botToken || !ADMIN_CHAT_IDS.length) return;
  await Promise.all(ADMIN_CHAT_IDS.map(async (chatId) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          chat_id: chatId,
          text,
          disable_web_page_preview: true
        })
      });
    } catch (e) {
    } finally {
      clearTimeout(timer);
    }
  }));
}

async function maybeSendFridayWeeklyDigest() {
  const mskInfo = getMoscowNowParts();
  // Конец пятницы по МСК: пятница после 22:00 МСК (или если вызван cron/запрос в пятницу вечером)
  const isEndOfFriday = mskInfo.weekday === "Fri" && mskInfo.timeHM >= "22:00";
  const weekKey = `${mskInfo.dateIso}`;
  if (!isEndOfFriday || LIVE_STATS.lastWeeklySentKey === weekKey) return;

  LIVE_STATS.lastWeeklySentKey = weekKey;
  const modesSummary = Object.entries(LIVE_STATS.weekModes)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}: ${v}`)
    .join(", ") || "нет данных";

  const topUsers = [...LIVE_STATS.seenUsers.values()]
    .sort((a, b) => b.reqCount - a.reqCount)
    .slice(0, 8)
    .map(u => `• ${u.firstName || "Без имени"}${u.username ? ` (@${u.username})` : ""} [${u.id}] — ${u.reqCount} запр.`)
    .join("\n") || "нет данных";

  const digest = [
    `📊 ИТОГ ЗА НЕДЕЛЮ (ПЯТНИЦА · ${mskInfo.fullStr})`,
    `Уникальных юзеров за неделю: ${LIVE_STATS.weekUsers.size}`,
    `Заходов в приложение: ${LIVE_STATS.weekPings}`,
    `Сообщений в чат: ${LIVE_STATS.weekChats}`,
    `По режимам: ${modesSummary}`,
    `Активные юзеры:\n${topUsers}`
  ].join("\n");

  await sendTelegramAdminMessage(digest);
  resetWeeklyCounters();
}

async function recordUserEvent(eventType, initData, mode, messagePreview = "") {
  const mskInfo = getMoscowNowParts();
  const u = extractUserInfo(initData);
  const uid = u?.id ? String(u.id) : "web_guest";
  const isNewUser = !LIVE_STATS.seenUsers.has(uid);

  const prev = LIVE_STATS.seenUsers.get(uid) || {
    id: uid,
    username: u?.username || "",
    firstName: u?.first_name || "",
    lastName: u?.last_name || "",
    reqCount: 0
  };

  if (u?.username) prev.username = u.username;
  if (u?.first_name) prev.firstName = u.first_name;
  if (u?.last_name) prev.lastName = u.last_name;
  prev.lastSeen = mskInfo.fullStr;
  prev.lastMode = mode || prev.lastMode || "charts";
  if (eventType === "chat") prev.reqCount += 1;

  LIVE_STATS.seenUsers.set(uid, prev);
  LIVE_STATS.weekUsers.add(uid);
  if (mode) {
    LIVE_STATS.weekModes[mode] = (LIVE_STATS.weekModes[mode] || 0) + 1;
  }

  if (eventType === "ping") {
    LIVE_STATS.totalPings += 1;
    LIVE_STATS.weekPings += 1;
  } else if (eventType === "chat") {
    LIVE_STATS.totalChats += 1;
    LIVE_STATS.weekChats += 1;
  }

  const whoLabel = u?.id
    ? `${prev.firstName || "Юзер"}${prev.username ? ` (@${prev.username})` : ""} · ID ${prev.id}`
    : "Гость вне Telegram (браузер)";

  if (isNewUser) {
    await sendTelegramAdminMessage(
      `🆕 Новый пользователь в Oracul\nКто: ${whoLabel}\nРежим: ${mode || "current"}\nВремя: ${mskInfo.fullStr}`
    );
  } else if (eventType === "chat") {
    const cleanQ = String(messagePreview || "").replace(/\s+/g, " ").trim().slice(0, 120);
    await sendTelegramAdminMessage(
      `💬 Запрос в Oracul (${mode || "charts"})\nКто: ${whoLabel}\nВсего запросов юзера: ${prev.reqCount}\nВопрос: ${cleanQ || "—"}\nВремя: ${mskInfo.fullStr}`
    );
  }

  await maybeSendFridayWeeklyDigest();
}


function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ""), token } : null;
}

function normalizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-8)
    .map(m => ({
      role: m?.role === "model" || m?.role === "assistant" ? "model" : "user",
      text: String(m?.text || "").trim().slice(0, 700)
    }))
    .filter(m => m.text);
}

async function syncDigestSubscriber({ initData, digestOptIn, chartData, history, tzOffset }) {
  const kv = getKvConfig();
  if (!kv) return;
  const tgUser = extractUserInfo(initData);
  if (!tgUser?.id) return;
  const uid = String(tgUser.id);
  try {
    const r = await fetch(`${kv.url}/get/${encodeURIComponent("oracul_digest_subscribers")}`, {
      headers: { Authorization: `Bearer ${kv.token}` }
    });
    const raw = await r.json().catch(() => ({}));
    const subs = raw?.result ? (typeof raw.result === "string" ? JSON.parse(raw.result) : raw.result) : {};
    const prev = subs[uid] || { chatId: uid, optedIn: false, tzOffset: 3 };
    prev.chatId = uid;
    if (typeof digestOptIn === "boolean") prev.optedIn = digestOptIn;
    if (typeof tzOffset === "number" && !Number.isNaN(tzOffset)) prev.tzOffset = tzOffset;
    if (chartData && Array.isArray(chartData.planets)) {
      prev.chart = {
        name: chartData.name,
        input: chartData.input,
        ascendant: chartData.ascendant
      };
    }
    if (Array.isArray(history) && history.length) prev.history = normalizeHistory(history);
    subs[uid] = prev;
    await fetch(`${kv.url}/set/${encodeURIComponent("oracul_digest_subscribers")}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${kv.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(subs)
    });
  } catch (e) {}
}


function buildResponseMeta(mode, chartData, replyText) {
  const txt = String(replyText || "");

  const branchChips =
    mode === "tarot"
      ? ["Разобрать тень", "Что делать в деньгах", "Контрсценарий"]
      : mode === "transits"
      ? ["Что делать в деньгах", "Главный риск окна", "Контрсценарий"]
      : mode === "synastry"
      ? ["Точка конфликта", "Деньги и быт", "Контрсценарий"]
      : ["Разобрать тень", "Что делать в деньгах", "Главный рычаг"];

  let kpis = [];
  let visual = null;

  if (mode === "tarot" && chartData?.arcanaProfile) {
    const p = chartData.arcanaProfile;
    kpis = [
      { label: "Основной", value: p.total?.label || "—", tone: "good" },
      { label: "По дню", value: p.day?.label || "—" }
    ];
    visual = {
      type: "arcana_pair",
      mainArc: p.total?.label || "—",
      dayArc: p.day?.label || "—"
    };
    return { kpis, visual, branchChips };
  }

  if (mode === "transits" && chartData?.transitMode === "fate") {
    const topRisk = chartData?.transitData?.fate?.topRiskWindows?.[0];
    const score = Number(topRisk?.score ?? 6.8);
    kpis = [
      { label: "8-й дом", value: chartData?.transitData?.fate?.h8Sign || "—", tone: "danger" },
      { label: "Пик риска", value: topRisk ? `${topRisk.year} г.` : "—", tone: "danger" }
    ];
    visual = {
      type: "risk_meter",
      title: "Нагрузка по 8-му дому",
      score
    };
    return { kpis, visual, branchChips };
  }

  if (mode === "transits") {
    const hits = chartData?.transitData?.shortHits || chartData?.transitData?.longHits || [];
    const tenseCount = hits.filter(h => h.nature === "tense").length;
    const harmCount = hits.filter(h => h.nature === "harm" || h.nature === "fusion").length;
    const peaks = (hits.length ? hits.slice(0, 6) : [
      { nature: "harm" }, { nature: "fusion" }, { nature: "tense" },
      { nature: "harm" }, { nature: "tense" }, { nature: "harm" }
    ]).map(h => (h.nature === "tense" ? 8.5 : h.nature === "fusion" ? 6.5 : 4.2));

    kpis = [
      { label: "Окна роста", value: String(harmCount), tone: "good" },
      { label: "Напряжение", value: String(tenseCount), tone: tenseCount ? "danger" : "good" }
    ];
    visual = {
      type: "transit_pulse",
      title: chartData?.transitMode === "long" ? "Волна года" : "Волна недель",
      peaks
    };
    return { kpis, visual, branchChips };
  }

  if (mode === "synastry" && chartData?.synastryMath) {
    const s = chartData.synastryMath;
    const firstAsp = s.aspects?.[0];
    const angleMap = { conj: 0, sext: 60, sq: 90, trine: 120, opp: 180 };
    const angle = firstAsp ? (angleMap[firstAsp.code] ?? 90) : 60;
    kpis = [
      { label: "Гармония", value: String(s.harmCount ?? 0), tone: "good" },
      { label: "Конфликт", value: String(s.tenseCount ?? 0), tone: "danger" }
    ];
    visual = {
      type: "aspect_arc",
      title: firstAsp ? `${firstAsp.p1} · ${firstAsp.aspect} · ${firstAsp.p2}` : "Динамика пары",
      angle,
      p1: s.person1Name || "А",
      p2: s.person2Name || "Б"
    };
    return { kpis, visual, branchChips };
  }

  if (/дом|куспид|деньг|карьер|статус/i.test(txt)) {
    const bars = [
      { label: "1д", val: 7 },
      { label: "2д", val: 9 },
      { label: "8д", val: 6 },
      { label: "10д", val: 8 }
    ];
    kpis = [{ label: "Фокус", value: "Дома и ресурс" }];
    visual = { type: "house_bars", title: "Плотность ключевых домов", bars };
    return { kpis, visual, branchChips };
  }

  if (/квадрат|оппозиц|крити|риск|слив/i.test(txt)) {
    const angle = /оппозиц/i.test(txt) ? 180 : /трин/i.test(txt) ? 120 : /секстил/i.test(txt) ? 60 : 90;
    kpis = [{ label: "Угол", value: `${angle}°`, tone: angle === 90 || angle === 180 ? "danger" : "good" }];
    visual = { type: "aspect_arc", title: "Угол аспекта", angle, p1: "Точка А", p2: "Точка Б" };
    return { kpis, visual, branchChips };
  }

  const hash = [...txt].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 997, 7);
  const pick = hash % 3;
  if (pick === 0) {
    visual = { type: "transit_pulse", title: "Профиль нагрузки", peaks: [4, 7, 5, 8, 6, 7] };
  } else if (pick === 1) {
    visual = {
      type: "house_bars",
      title: "Баланс сфер",
      bars: [
        { label: "Я", val: 8 },
        { label: "Кэш", val: 6 },
        { label: "Связи", val: 7 },
        { label: "Тень", val: 5 }
      ]
    };
  } else {
    visual = { type: "risk_meter", title: "Индекс давления", score: 4.5 + (hash % 40) / 10 };
  }

  return { kpis, visual, branchChips };
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST" && req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const { action, message, mode = "charts", chartData = {}, initData = "", isPro: clientPro = false, digestOptIn, tzOffset } = body;

  // Поддержка cron / ручного запуска пятничного недельного отчёта
  if (req.method === "GET" || action === "weekly_digest") {
    await maybeSendFridayWeeklyDigest();
    if (action === "weekly_digest") {
      return res.status(200).json({ ok: true, weekUsers: LIVE_STATS.weekUsers.size, weekChats: LIVE_STATS.weekChats });
    }
  }

  // Проверка статуса PRO через Канал Ордена (запросы никому не ограничиваются)
  const proState = await resolveProStatus(initData, clientPro);
  const isPro = proState.isPro;

  if (typeof digestOptIn === "boolean" || (chartData && Array.isArray(chartData.planets))) {
    await syncDigestSubscriber({ initData, digestOptIn, chartData, history: [], tzOffset });
  }

  if (action === "ping") {
    await recordUserEvent("ping", initData, mode, "");
    return res.status(200).json({ ok: true, isPro, userId: proState.userId });
  }

  if (action === "status") {
    return res.status(200).json({ isPro, userId: proState.userId });
  }

  if (!message || typeof message !== "string") {
    return res.status(400).json({ error: "Пустой вопрос" });
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  const claudeKey = process.env.ANTHROPIC_API_KEY;
  if (!geminiKey && !claudeKey) {
    return res.status(500).json({ error: "На сервере не задан GEMINI_API_KEY" });
  }

  await recordUserEvent("chat", initData, mode, message);
  const { systemPrompt, contextText } = buildContextAndPrompt(mode, chartData);
  const userContent = `ДАННЫЕ РАСЧЁТА:\n${contextText}\n\nВОПРОС КЛИЕНТА:\n${message.slice(0, 1800)}`;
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
      const meta = buildResponseMeta(mode, chartData, reply); return res.status(200).json({ reply, model: process.env.CLAUDE_MODEL || "claude-sonnet-5-5", isPro, ...meta });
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
      const meta = buildResponseMeta(mode, chartData, reply); return res.status(200).json({ reply, model, isPro, ...meta });
    } catch (e) {
      errors.push(e.message);
    }
  }

  return res.status(502).json({
    error: "Модели не ответили",
    reply: `Ошибка ИИ: ${errors.join(" | ").slice(0, 260)}`,
    isPro
  });
}
