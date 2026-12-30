// api/cron-transits.js — Ежедневный транзит быстрых планет (CommonJS)
const SIGN_NAMES_RU = [
  "Овен", "Телец", "Близнецы", "Рак", "Лев", "Дева",
  "Весы", "Скорпион", "Стрелец", "Козерог", "Водолей", "Рыбы"
];

function norm360(x) { return ((x % 360) + 360) % 360; }
function d2r(d) { return (d * Math.PI) / 180; }
function r2d(r) { return (r * 180) / Math.PI; }

function formatLonRU(lon) {
  const l = norm360(lon);
  const sIdx = Math.floor(l / 30);
  const deg = Math.floor(l % 30);
  return `${deg}° ${SIGN_NAMES_RU[sIdx]}`;
}

function calcFastPlanets(dateObj) {
  const jd = dateObj.getTime() / 86400000 + 2440587.5;
  const d = jd - 2451543.5;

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
  const F = norm360(Lm - N_m);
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
    ["Марс",     49.5574 + 2.11081e-5 * d, 1.8497 - 1.78e-8 * d, 286.5016 + 2.92961e-5 * d, 1.523688, 0.093405 + 2.516e-9 * d, 18.6021 + 0.5240207766 * d]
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

  return out;
}

async function generateTransitText(geminiKey, skyStr, snap, dayKey) {
  if (!geminiKey) return null;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";
  const who = snap?.name
    ? `для человека: ${snap.name}, дата рождения ${snap.date || "не указана"}, город ${snap.city || "не указан"}`
    : "общий срез дня (без личной карты)";

  const prompt = [
    `Ты — Oracul.AI, жёсткий и конкретный астролог без воды и эзотерических штампов.`,
    `Дата сегодня: ${dayKey}. Положение быстрых планет: ${skyStr}.`,
    `Сделай короткий утренний разбор транзита быстрых планет на день ${who}.`,
    `Формат строго 4 коротких пункта, до 700 символов суммарно, без markdown-заголовков:`,
    `1. Общий фон дня (Луна + Солнце).`,
    `2. Деньги и сделки (Меркурий + Венера).`,
    `3. Риски и конфликты (Марс).`,
    `4. Одно конкретное действие на сегодня.`
  ].join("\n");

  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }]
        })
      }
    );
    if (!r.ok) return null;
    const data = await r.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
  } catch {
    return null;
  }
}

module.exports = async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const token = process.env.TG_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN;
  const kvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  const geminiKey = process.env.GEMINI_API_KEY || "";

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

  const fast = calcFastPlanets(now);
  const skyStr = `Солнце ${fast["Солнце"]}, Луна ${fast["Луна"]}, Меркурий ${fast["Меркурий"]}, Венера ${fast["Венера"]}, Марс ${fast["Марс"]}`;

  // Общий текст кэшируем один раз на всех, у кого нет личной карты
  let generalText = null;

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
    const already = await kvCmd(["GET", sentKey]);
    if (already?.result) continue;

    const snap = sub.snapshot;
    const header = snap?.name
      ? `Утренний транзит · ${snap.name} (${snap.date || ""}, ${snap.city || ""})`
      : "Утренний транзит · Общий срез неба (Москва)";

    let bodyText = null;
    if (snap?.date) {
      bodyText = await generateTransitText(geminiKey, skyStr, snap, dayKey);
    } else {
      if (generalText === null) {
        generalText = (await generateTransitText(geminiKey, skyStr, null, dayKey)) || "";
      }
      bodyText = generalText;
    }

    const fallback = `Быстрые планеты на ${dayKey}:\n• Солнце: ${fast["Солнце"]}\n• Луна: ${fast["Луна"]}\n• Меркурий: ${fast["Меркурий"]}\n• Венера: ${fast["Венера"]}\n• Марс: ${fast["Марс"]}`;
    const text = `${header}\n\n${bodyText || fallback}`;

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

  return res.status(200).json({ ok: true, sent, sky: fast });
};
