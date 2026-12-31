// api/cron-transits.js — Ежедневный транзит с реальными аспектами к наталу (CommonJS + сильная модель Gemini)
const SIGN_NAMES_RU = [
  "Овен", "Телец", "Близнецы", "Рак", "Лев", "Дева",
  "Весы", "Скорпион", "Стрелец", "Козерог", "Водолей", "Рыбы"
];

const SIGN_HINTS = {
  "Овен": "резкий старт и импульс",
  "Телец": "деньги, база и упрямство",
  "Близнецы": "переписки, сделки и суета",
  "Рак": "эмоции, тыл и защита границ",
  "Лев": "амбиции, сцена и эго",
  "Дева": "детали, порядок и расчёт",
  "Весы": "переговоры, выбор и баланс",
  "Скорпион": "напряжение, контроль и скрытые мотивы",
  "Стрелец": "масштаб, прямота и экспансия",
  "Козерог": "холодный расчёт, дисциплина и статус",
  "Водолей": "резкие повороты и нестандартные ходы",
  "Рыбы": "интуиция, туман и размытые границы"
};

const ASPECT_DEFS = [
  { name: "соединение", angle: 0,   orb: 3.5 },
  { name: "оппозиция",  angle: 180, orb: 3.0 },
  { name: "квадратура", angle: 90,  orb: 3.0 },
  { name: "трин",       angle: 120, orb: 3.0 },
  { name: "секстиль",   angle: 60,  orb: 2.5 }
];

function norm360(x) { return ((x % 360) + 360) % 360; }
function d2r(d) { return (d * Math.PI) / 180; }
function r2d(r) { return (r * 180) / Math.PI; }

function angleDiff(a, b) {
  const d = Math.abs(norm360(a) - norm360(b));
  return d > 180 ? 360 - d : d;
}

function formatLonRU(lon) {
  const l = norm360(lon);
  const sIdx = Math.floor(l / 30);
  const deg = Math.floor(l % 30);
  return { lon: l, deg, sign: SIGN_NAMES_RU[sIdx], text: `${deg}° ${SIGN_NAMES_RU[sIdx]}` };
}

function calcAllPlanets(dateObj) {
  const jd = dateObj.getTime() / 86400000 + 2440587.5;
  const d = jd - 2451543.5;
  const T = (jd - 2451545.0) / 36525.0;

  // Sun
  const w_s = norm360(282.9404 + 4.70935e-5 * d);
  const e_s = 0.016709 - 1.151e-9 * d;
  const M_s = norm360(356.0470 + 0.9856002585 * d);
  const E_s = M_s + r2d(e_s * Math.sin(d2r(M_s)) * (1 + e_s * Math.cos(d2r(M_s))));
  const xv_s = Math.cos(d2r(E_s)) - e_s;
  const yv_s = Math.sqrt(1 - e_s * e_s) * Math.sin(d2r(E_s));
  const v_s = r2d(Math.atan2(yv_s, xv_s));
  const r_s = Math.hypot(xv_s, yv_s);
  const lonSun = norm360(v_s + w_s);
  const xs = r_s * Math.cos(d2r(lonSun));
  const ys = r_s * Math.sin(d2r(lonSun));

  // Moon
  const N_m = norm360(125.1228 - 0.0529538083 * d);
  const i_m = 5.1454;
  const w_m = norm360(318.0634 + 0.1643573223 * d);
  const a_m = 60.2666;
  const e_m = 0.054900;
  const M_m = norm360(115.3654 + 13.0649929509 * d);
  let E_m = M_m + r2d(e_m * Math.sin(d2r(M_m)) * (1 + e_m * Math.cos(d2r(M_m))));
  for (let k = 0; k < 3; k++) {
    E_m = E_m - (E_m - r2d(e_m * Math.sin(d2r(E_m))) - M_m) / (1 - e_m * Math.cos(d2r(E_m)));
  }
  const xv_m = a_m * (Math.cos(d2r(E_m)) - e_m);
  const yv_m = a_m * Math.sqrt(1 - e_m * e_m) * Math.sin(d2r(E_m));
  const v_m = r2d(Math.atan2(yv_m, xv_m));
  const r_m = Math.hypot(xv_m, yv_m);
  const xh_m = r_m * (Math.cos(d2r(N_m)) * Math.cos(d2r(v_m + w_m)) - Math.sin(d2r(N_m)) * Math.sin(d2r(v_m + w_m)) * Math.cos(d2r(i_m)));
  const yh_m = r_m * (Math.sin(d2r(N_m)) * Math.cos(d2r(v_m + w_m)) + Math.cos(d2r(N_m)) * Math.sin(d2r(v_m + w_m)) * Math.cos(d2r(i_m)));
  let lonMoon = norm360(r2d(Math.atan2(yh_m, xh_m)));
  const Ls = norm360(M_s + w_s);
  const Lm = norm360(N_m + w_m + M_m);
  const D = norm360(Lm - Ls);
  lonMoon = norm360(
    lonMoon
    - 1.274 * Math.sin(d2r(M_m - 2 * D))
    + 0.658 * Math.sin(d2r(2 * D))
    - 0.186 * Math.sin(d2r(M_s))
    - 0.059 * Math.sin(d2r(2 * M_m - 2 * D))
    + 0.053 * Math.sin(d2r(M_m + 2 * D))
    + 0.046 * Math.sin(d2r(2 * D - M_s))
    - 0.035 * Math.sin(d2r(D))
  );

  const elems = [
    ["Меркурий", 48.3313 + 3.24587e-5 * d, 7.0047 + 5.00e-8 * d, 29.1241 + 1.01444e-5 * d, 0.387098, 0.205635 + 5.59e-10 * d, 168.6562 + 4.0923344368 * d],
    ["Венера",   76.6799 + 2.46590e-5 * d, 3.3946 + 2.75e-8 * d, 54.8910 + 1.38374e-5 * d, 0.723330, 0.006773 - 1.302e-9 * d, 48.0052 + 1.6021302244 * d],
    ["Марс",     49.5574 + 2.11081e-5 * d, 1.8497 - 1.78e-8 * d, 286.5016 + 2.92961e-5 * d, 1.523688, 0.093405 + 2.516e-9 * d, 18.6021 + 0.5240207766 * d],
    ["Юпитер",   100.4542 + 2.76854e-5 * d, 1.3030 - 1.557e-7 * d, 273.8777 + 1.64505e-5 * d, 5.20256, 0.048498 + 4.469e-9 * d, 19.8950 + 0.0830853001 * d],
    ["Сатурн",   113.6634 + 2.38980e-5 * d, 2.4886 - 1.081e-7 * d, 339.3939 + 2.97661e-5 * d, 9.55475, 0.055546 - 9.499e-9 * d, 316.9670 + 0.0334442282 * d],
    ["Уран",     74.0005 + 1.3978e-5 * d, 0.7733 + 1.9e-8 * d, 96.6612 + 3.0565e-5 * d, 19.18171 - 1.55e-8 * d, 0.047318 + 7.45e-9 * d, 142.5905 + 0.011725806 * d],
    ["Нептун",   131.7806 + 3.0173e-5 * d, 1.7700 - 2.55e-7 * d, 272.8461 - 6.027e-6 * d, 30.05826 + 3.313e-8 * d, 0.008606 + 2.15e-9 * d, 260.2471 + 0.005995147 * d]
  ];

  const out = {
    "Солнце": formatLonRU(lonSun),
    "Луна": formatLonRU(lonMoon)
  };

  for (const [name, Nraw, inc, wraw, a, e, Mraw] of elems) {
    const N = norm360(Nraw), w = norm360(wraw), M = norm360(Mraw);
    let E = M + r2d(e * Math.sin(d2r(M)) * (1 + e * Math.cos(d2r(M))));
    for (let k = 0; k < 4; k++) {
      E = E - (E - r2d(e * Math.sin(d2r(E))) - M) / (1 - e * Math.cos(d2r(E)));
    }
    const xv = a * (Math.cos(d2r(E)) - e);
    const yv = a * Math.sqrt(1 - e * e) * Math.sin(d2r(E));
    const v = r2d(Math.atan2(yv, xv));
    const r = Math.hypot(xv, yv);
    const xh = r * (Math.cos(d2r(N)) * Math.cos(d2r(v + w)) - Math.sin(d2r(N)) * Math.sin(d2r(v + w)) * Math.cos(d2r(inc)));
    const yh = r * (Math.sin(d2r(N)) * Math.cos(d2r(v + w)) + Math.cos(d2r(N)) * Math.sin(d2r(v + w)) * Math.cos(d2r(inc)));
    const zh = r * (Math.sin(d2r(v + w)) * Math.sin(d2r(inc)));
    const lonecl = r2d(Math.atan2(yh, xh));
    const latecl = r2d(Math.atan2(zh, Math.hypot(xh, yh)));
    const xg = r * Math.cos(d2r(lonecl)) * Math.cos(d2r(latecl)) + xs;
    const yg = r * Math.sin(d2r(lonecl)) * Math.cos(d2r(latecl)) + ys;
    out[name] = formatLonRU(r2d(Math.atan2(yg, xg)));
  }

  // Pluto
  const S = 50.03 + 0.033459652 * d;
  const P = 238.95 + 0.003968789 * d;
  const lonecl_p = 238.9508 + 0.00400703 * d
    - 19.799 * Math.sin(d2r(P)) + 19.848 * Math.cos(d2r(P))
    + 0.897 * Math.sin(d2r(2 * P)) - 4.956 * Math.cos(d2r(2 * P))
    + 0.610 * Math.sin(d2r(3 * P)) + 1.211 * Math.cos(d2r(3 * P))
    + 1.39697 * T;
  const latecl_p = -3.9082 - 5.453 * Math.sin(d2r(P)) - 14.975 * Math.cos(d2r(P));
  const r_p = 40.72 + 6.68 * Math.sin(d2r(P)) + 6.90 * Math.cos(d2r(P));
  const xp = r_p * Math.cos(d2r(lonecl_p)) * Math.cos(d2r(latecl_p)) + xs;
  const yp = r_p * Math.sin(d2r(lonecl_p)) * Math.cos(d2r(latecl_p)) + ys;
  out["Плутон"] = formatLonRU(r2d(Math.atan2(yp, xp)));

  return out;
}

function findTransitAspects(todaySky, natalSky) {
  const hits = [];
  const tNames = Object.keys(todaySky);
  const nNames = ["Солнце", "Луна", "Меркурий", "Венера", "Марс", "Юпитер", "Сатурн"];

  if (natalSky) {
    // Транзиты к натальной карте
    for (const tp of tNames) {
      for (const np of nNames) {
        if (!natalSky[np]) continue;
        const diff = angleDiff(todaySky[tp].lon, natalSky[np].lon);
        for (const asp of ASPECT_DEFS) {
          const orb = Math.abs(diff - asp.angle);
          if (orb <= asp.orb) {
            hits.push({
              label: `транзитный ${tp} (${todaySky[tp].sign}) — ${asp.name} — натальный ${np} (${natalSky[np].sign})`,
              orb: Number(orb.toFixed(2))
            });
            break;
          }
        }
      }
    }
  } else {
    // Мунданные аспекты между планетами на небе сегодня (если нет натальной карты)
    for (let i = 0; i < tNames.length; i++) {
      for (let j = i + 1; j < tNames.length; j++) {
        const p1 = tNames[i], p2 = tNames[j];
        const diff = angleDiff(todaySky[p1].lon, todaySky[p2].lon);
        for (const asp of ASPECT_DEFS) {
          const orb = Math.abs(diff - asp.angle);
          if (orb <= asp.orb) {
            hits.push({
              label: `${p1} (${todaySky[p1].sign}) — ${asp.name} — ${p2} (${todaySky[p2].sign})`,
              orb: Number(orb.toFixed(2))
            });
            break;
          }
        }
      }
    }
  }

  hits.sort((a, b) => a.orb - b.orb);
  return hits.slice(0, 3);
}

async function generateTransitText(geminiKey, skyStr, aspectsList, snap, dayKey) {
  if (!geminiKey) return { text: null, error: "Missing GEMINI_API_KEY" };

  // Сильные модели в приоритете
  const models = [
    process.env.GEMINI_CRON_MODEL,
    "gemini-2.5-pro",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite"
  ].filter(Boolean);

  const who = snap?.name
    ? `для человека: ${snap.name}, дата рождения ${snap.date || "не указана"}, город ${snap.city || "не указан"}`
    : "общий срез дня (без личной карты)";

  const aspStr = aspectsList.length
    ? aspectsList.map((a, i) => `${i + 1}) ${a.label} (орб ${a.orb}°)`).join("\n")
    : "сегодня без жёстких точных аспектов, работает чистый фон знаков";

  const prompt = [
    `Ты — Oracul.AI, жёсткий, проницательный и конкретный астролог без воды, клише и эзотерической слащавости.`,
    `Дата сегодня: ${dayKey}.`,
    `Положение планет: ${skyStr}.`,
    `Точные транзитные аспекты на сегодня:\n${aspStr}`,
    `Сделай утренний разбор «Транзит на день» ${who}.`,
    `Пиши живым, плотным, понятным языком, без markdown-звёздочек (**) и лишних вступлений.`,
    `Строго соблюдай структуру из 4 пунктов (до 950 символов суммарно):`,
    `Транзит на день`,
    `1. Солнце и Луна — базовый фон дня, энергия и настроение.`,
    `2. Венера, Меркурий и Марс — деньги, сделки, переписки, отношения и импульс.`,
    `3. Главные аспекты дня — разбери 2–3 указанных выше точных аспекта (назови аспект и по сути объясни, как он ударит в жизни сегодня).`,
    `4. Итог и вайб дня — что это всё даёт вкупе и чего сегодня категорически НЕ делать.`
  ].join("\n");

  let lastErr = "unknown";
  for (const model of models) {
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.72, maxOutputTokens: 600 }
          })
        }
      );
      if (!r.ok) {
        lastErr = `${model}: HTTP ${r.status}`;
        continue;
      }
      const data = await r.json();
      const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (txt) return { text: txt, model, error: null };
      lastErr = `${model}: empty candidates`;
    } catch (e) {
      lastErr = `${model}: ${e.message}`;
    }
  }
  return { text: null, error: lastErr };
}

function buildSmartFallback(sky, aspectsList) {
  const aspTxt = aspectsList.length
    ? aspectsList.map(a => `• ${a.label}`).join("\n")
    : "• Без резких точных ударов, ровный фон.";
  return [
    `Транзит на день`,
    `1. Солнце и Луна: Солнце в ${sky["Солнце"].sign} (${SIGN_HINTS[sky["Солнце"].sign]}), Луна в ${sky["Луна"].sign} (${SIGN_HINTS[sky["Луна"].sign]}).`,
    `2. Венера, Меркурий, Марс: Меркурий в ${sky["Меркурий"].sign}, Венера в ${sky["Венера"].sign}, Марс в ${sky["Марс"].sign}.`,
    `3. Главные аспекты:\n${aspTxt}`,
    `4. Итог: держи холодный расчёт и не принимай решений на эмоциях.`
  ].join("\n\n");
}

module.exports = async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  const force = req.query?.force === "1";

  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const token = process.env.TG_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN;
  const kvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";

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

  const now = new Date();
  const mskNow = new Date(now.getTime() + 180 * 60000);
  const dayKey = mskNow.toISOString().slice(0, 10);

  const todaySky = calcAllPlanets(now);
  const skyStr = ["Солнце", "Луна", "Меркурий", "Венера", "Марс", "Юпитер", "Сатурн", "Плутон"]
    .map(p => `${p} ${todaySky[p].text}`)
    .join(", ");

  let generalRes = null;
  let lastGeminiErr = null;
  let usedModel = null;

  const membersRes = await kvCmd(["SMEMBERS", "subs:active"]);
  const ids = Array.isArray(membersRes?.result) ? membersRes.result : [];
  let sent = 0;

  for (const id of ids) {
    const raw = await kvCmd(["GET", `sub:${id}`]);
    if (!raw?.result) continue;
    let sub;
    try {
      sub = typeof raw.result === "string" ? JSON.parse(raw.result) : raw.result;
    } catch {
      continue;
    }
    if (!sub?.enabled || !sub?.chatId) continue;

    const sentKey = `sent:${id}:${dayKey}`;
    if (!force) {
      const already = await kvCmd(["GET", sentKey]);
      if (already?.result) continue;
    }

    const snap = sub.snapshot;
    const header = snap?.name
      ? `Утренний транзит · ${snap.name} (${snap.date || ""}, ${snap.city || ""})`
      : "Утренний транзит · Общий срез неба (Москва)";

    let natalSky = null;
    if (snap?.date) {
      const p = String(snap.date).split("-");
      if (p.length === 3) {
        const bDate = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0));
        if (!isNaN(bDate.getTime())) natalSky = calcAllPlanets(bDate);
      }
    }

    const aspectsList = findTransitAspects(todaySky, natalSky);

    let bodyText = null;
    if (snap?.date) {
      const g = await generateTransitText(geminiKey, skyStr, aspectsList, snap, dayKey);
      bodyText = g.text;
      if (g.model) usedModel = g.model;
      if (g.error) lastGeminiErr = g.error;
    } else {
      if (generalRes === null) {
        generalRes = await generateTransitText(geminiKey, skyStr, aspectsList, null, dayKey);
        if (generalRes.model) usedModel = generalRes.model;
        if (generalRes.error) lastGeminiErr = generalRes.error;
      }
      bodyText = generalRes.text;
    }

    const text = `${header}\n\n${bodyText || buildSmartFallback(todaySky, aspectsList)}`;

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

  return res.status(200).json({
    ok: true,
    sent,
    force,
    geminiOk: Boolean(usedModel),
    model: usedModel,
    geminiError: lastGeminiErr
  });
};
