const Astronomy = require("astronomy-engine");

const ZODIAC = [
  "Овен", "Телец", "Близнецы", "Рак", "Лев", "Дева",
  "Весы", "Скорпион", "Стрелец", "Козерог", "Водолей", "Рыбы"
];

const FALLBACK_CITIES = {
  "москва": { lat: 55.7558, lon: 37.6173, tz: "Europe/Moscow", name: "Москва" },
  "санкт-петербург": { lat: 59.9343, lon: 30.3351, tz: "Europe/Moscow", name: "Санкт-Петербург" },
  "ташкент": { lat: 41.2995, lon: 69.2401, tz: "Asia/Tashkent", name: "Ташкент" },
  "алматы": { lat: 43.2220, lon: 76.8512, tz: "Asia/Almaty", name: "Алматы" },
  "астана": { lat: 51.1694, lon: 71.4491, tz: "Asia/Almaty", name: "Астана" },
  "минск": { lat: 53.9006, lon: 27.5590, tz: "Europe/Minsk", name: "Минск" },
  "киев": { lat: 50.4501, lon: 30.5234, tz: "Europe/Kyiv", name: "Киев" },
  "чистополь": { lat: 55.3631, lon: 50.6424, tz: "Europe/Moscow", name: "Чистополь" }
};

const DIGNITIES = {
  "Солнце":   { domicile: [4], exalt: [0], exile: [10], fall: [6] },
  "Луна":     { domicile: [3], exalt: [1], exile: [9], fall: [7] },
  "Меркурий": { domicile: [2, 5], exalt: [5], exile: [8, 11], fall: [11] },
  "Венера":   { domicile: [1, 6], exalt: [11], exile: [0, 7], fall: [5] },
  "Марс":     { domicile: [0, 7], exalt: [9], exile: [1, 6], fall: [3] },
  "Юпитер":   { domicile: [8, 11], exalt: [3], exile: [2, 5], fall: [9] },
  "Сатурн":   { domicile: [9, 10], exalt: [6], exile: [3, 4], fall: [0] },
  "Уран":     { domicile: [10], exalt: [7], exile: [4], fall: [1] },
  "Нептун":   { domicile: [11], exalt: [3], exile: [5], fall: [9] },
  "Плутон":   { domicile: [7], exalt: [0], exile: [1], fall: [6] }
};

function normDeg(d) {
  return ((d % 360) + 360) % 360;
}

function formatLon(lon) {
  const n = normDeg(lon);
  const signIndex = Math.floor(n / 30);
  const rem = n - signIndex * 30;
  const degree = Math.floor(rem);
  const minute = Math.floor((rem - degree) * 60);
  return {
    longitude: Number(n.toFixed(4)),
    sign: ZODIAC[signIndex],
    signIndex,
    degree,
    minute,
    formatted: `${ZODIAC[signIndex]} ${degree}°${String(minute).padStart(2, "0")}'`
  };
}

// Поиск координат и IANA-таймзоны любого города мира
async function resolveCity(cityInput) {
  const raw = String(cityInput || "Москва").trim();
  const key = raw.toLowerCase();
  if (FALLBACK_CITIES[key]) return FALLBACK_CITIES[key];

  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(raw)}&count=1&language=ru&format=json`;
    const r = await fetch(url);
    if (r.ok) {
      const data = await r.json();
      const hit = data?.results?.[0];
      if (hit && typeof hit.latitude === "number" && typeof hit.longitude === "number") {
        return {
          lat: hit.latitude,
          lon: hit.longitude,
          tz: hit.timezone || "Europe/Moscow",
          name: hit.name || raw
        };
      }
    }
  } catch (e) {}

  return FALLBACK_CITIES["москва"];
}

// Точный перевод локального времени рождения в UTC с учётом исторического летнего/зимнего времени
function localToUtcDate(dateStr, timeStr, timeZone) {
  const [y, m, d] = (dateStr || "1995-05-15").split("-").map(Number);
  const [hh, mm] = (timeStr || "12:00").split(":").map(Number);

  const approxUtc = new Date(Date.UTC(y, m - 1, d, hh, mm, 0));
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      hour12: false
    });
    const parts = Object.fromEntries(fmt.formatToParts(approxUtc).map(p => [p.type, p.value]));
    const asIfUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour === "24" ? 0 : parts.hour),
      Number(parts.minute),
      Number(parts.second)
    );
    const offsetMs = asIfUtc - approxUtc.getTime();
    return new Date(approxUtc.getTime() - offsetMs);
  } catch (e) {
    return new Date(approxUtc.getTime() - 3 * 3600 * 1000);
  }
}

// Расчёт куспидов домов по системе Плацидуса (Placidus)
function calcPlacidusCusps(ramcDeg, epsDeg, latDeg) {
  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;
  const ramc = normDeg(ramcDeg) * rad;
  const eps = epsDeg * rad;
  const lat = Math.max(-65, Math.min(65, latDeg)) * rad; // Защита для приполярных широт

  const tanLat = Math.tan(lat);
  const sinEps = Math.sin(eps);
  const cosEps = Math.cos(eps);
  const tanEps = Math.tan(eps);

  // 10 дом (MC) и 1 дом (ASC)
  const mc = normDeg(Math.atan2(Math.sin(ramc), Math.cos(ramc) * cosEps) * deg);
  const asc = normDeg(Math.atan2(Math.cos(ramc), -Math.sin(ramc) * cosEps - tanLat * sinEps) * deg);

  // Итерационный метод для промежуточных домов Плацидуса (11, 12, 2, 3)
  function placidusCusp(offsetHours, factor) {
    let ra = ramc + offsetHours * (Math.PI / 6);
    for (let i = 0; i < 12; i++) {
      const sinDecl = sinEps * Math.sin(Math.atan2(Math.sin(ra), Math.cos(ra) * cosEps));
      const tanDecl = sinDecl / Math.sqrt(Math.max(1e-9, 1 - sinDecl * sinDecl));
      const arg = Math.max(-0.9999, Math.min(0.9999, -tanLat * tanDecl));
      const ad = Math.asin(arg);
      ra = ramc + offsetHours * (Math.PI / 6) + factor * ad;
    }
    return normDeg(Math.atan2(Math.sin(ra), Math.cos(ra) * cosEps) * deg);
  }

  const c11 = placidusCusp(1, 1 / 3);
  const c12 = placidusCusp(2, 2 / 3);
  const c2  = placidusCusp(4, -2 / 3);
  const c3  = placidusCusp(5, -1 / 3);

  return [
    asc,                // 1 дом (ASC)
    c2,                 // 2 дом
    c3,                 // 3 дом
    normDeg(mc + 180),  // 4 дом (IC)
    normDeg(c11 + 180), // 5 дом
    normDeg(c12 + 180), // 6 дом
    normDeg(asc + 180), // 7 дом (DSC)
    normDeg(c2 + 180),  // 8 дом
    normDeg(c3 + 180),  // 9 дом
    mc,                 // 10 дом (MC)
    c11,                // 11 дом
    c12                 // 12 дом
  ];
}

// Определение номера дома по реальным неравным секторам Плацидуса
function findHouse(lon, cusps) {
  const x = normDeg(lon);
  for (let i = 0; i < 12; i++) {
    const start = cusps[i];
    const end = cusps[(i + 1) % 12];
    if (start <= end) {
      if (x >= start && x < end) return i + 1;
    } else {
      if (x >= start || x < end) return i + 1;
    }
  }
  return 1;
}

// Геоцентрическая эклиптическая долгота планеты через Astronomy Engine
function geoEclipticLon(body, time) {
  if (body === "Moon") {
    return normDeg(Astronomy.EclipticGeoMoon(time).lon);
  }
  const vec = Astronomy.GeoVector(body, time, true);
  return normDeg(Astronomy.Ecliptic(vec).elon);
}

async function calcChart(name, dateStr, timeStr, cityStr) {
  const geo = await resolveCity(cityStr);
  const utcDate = localToUtcDate(dateStr, timeStr, geo.tz);
  const astroTime = Astronomy.MakeTime(utcDate);

  // Средний наклон эклиптики и местное звёздное время (RAMC)
  const T = astroTime.ut / 36525.0;
  const epsDeg = 23.4392911 - 0.0130042 * T;
  const gmstHours = Astronomy.SiderealTime(astroTime);
  const ramcDeg = normDeg(gmstHours * 15 + geo.lon);

  const cusps = calcPlacidusCusps(ramcDeg, epsDeg, geo.lat);
  const ascLon = cusps[0];
  const mcLon = cusps[9];

  // Высокоточные положения планет
  const sunLon = geoEclipticLon("Sun", astroTime);
  const moonLon = geoEclipticLon("Moon", astroTime);
  const mercLon = geoEclipticLon("Mercury", astroTime);
  const venusLon = geoEclipticLon("Venus", astroTime);
  const marsLon = geoEclipticLon("Mars", astroTime);
  const jupLon = geoEclipticLon("Jupiter", astroTime);
  const satLon = geoEclipticLon("Saturn", astroTime);
  const uraLon = geoEclipticLon("Uranus", astroTime);
  const nepLon = geoEclipticLon("Neptune", astroTime);
  const pluLon = geoEclipticLon("Pluto", astroTime);

  // Фиктивные точки и узлы
  const lilithLon = normDeg(83.353243 + 4069.013711 * T);
  const selenaLon = normDeg(297.850 + 5142.857 * T);
  const rahuLon = normDeg(125.044555 - 1934.136185 * T);
  const ketuLon = normDeg(rahuLon + 180);
  const chironLon = normDeg(209.35 + 0.01972 * astroTime.ut);

  const rawBodies = [
    { name: "Солнце", lon: sunLon, core: true },
    { name: "Луна", lon: moonLon, core: true },
    { name: "Меркурий", lon: mercLon, core: true },
    { name: "Венера", lon: venusLon, core: true },
    { name: "Марс", lon: marsLon, core: true },
    { name: "Юпитер", lon: jupLon, core: true },
    { name: "Сатурн", lon: satLon, core: true },
    { name: "Уран", lon: uraLon, core: true },
    { name: "Нептун", lon: nepLon, core: true },
    { name: "Плутон", lon: pluLon, core: true },
    { name: "Лилит", lon: lilithLon, core: false },
    { name: "Селена", lon: selenaLon, core: false },
    { name: "Раху", lon: rahuLon, core: false },
    { name: "Кету", lon: ketuLon, core: false },
    { name: "Хирон", lon: chironLon, core: false }
  ];

  const planets = rawBodies.map(p => {
    const info = formatLon(p.lon);
    const house = findHouse(p.lon, cusps);
    return { name: p.name, core: p.core, ...info, house };
  });

  const aspectDefs = [
    { name: "Соединение", symbol: "☌", angle: 0, orb: 7, type: "conj" },
    { name: "Полуквадрат", symbol: "∠", angle: 45, orb: 2.5, type: "minor" },
    { name: "Секстиль", symbol: "⚹", angle: 60, orb: 5, type: "soft" },
    { name: "Квадрат", symbol: "□", angle: 90, orb: 6, type: "hard" },
    { name: "Трин", symbol: "△", angle: 120, orb: 6, type: "soft" },
    { name: "Полутораквадрат", symbol: "⚼", angle: 135, orb: 2.5, type: "minor" },
    { name: "Квинконс", symbol: "⚻", angle: 150, orb: 3, type: "minor" },
    { name: "Оппозиция", symbol: "☍", angle: 180, orb: 7, type: "hard" }
  ];

  const aspects = [];
  for (let i = 0; i < planets.length; i++) {
    for (let j = i + 1; j < planets.length; j++) {
      if ((planets[i].name === "Раху" && planets[j].name === "Кету") ||
          (planets[i].name === "Кету" && planets[j].name === "Раху")) continue;

      let diff = Math.abs(planets[i].longitude - planets[j].longitude);
      if (diff > 180) diff = 360 - diff;

      for (const a of aspectDefs) {
        const orbLimit = (planets[i].core && planets[j].core) ? a.orb : Math.min(a.orb, 3);
        const orb = Math.abs(diff - a.angle);
        if (orb <= orbLimit) {
          aspects.push({
            p1: planets[i].name,
            p2: planets[j].name,
            aspect: a.name,
            symbol: a.symbol,
            type: a.type,
            orb: Number(orb.toFixed(1))
          });
          break;
        }
      }
    }
  }

  const dignities = { domicile: [], exalt: [], exile: [], fall: [] };
  const elements = { fire: 0, earth: 0, air: 0, water: 0 };
  const crosses = { cardinal: 0, fixed: 0, mutable: 0 };

  planets.forEach(p => {
    const dRule = DIGNITIES[p.name];
    if (dRule) {
      if (dRule.domicile.includes(p.signIndex)) dignities.domicile.push(p.name);
      if (dRule.exalt.includes(p.signIndex)) dignities.exalt.push(p.name);
      if (dRule.exile.includes(p.signIndex)) dignities.exile.push(p.name);
      if (dRule.fall.includes(p.signIndex)) dignities.fall.push(p.name);
    }

    if (p.core) {
      const weight = (p.name === "Солнце" || p.name === "Луна") ? 2 : 1;
      const elMod = p.signIndex % 4;
      if (elMod === 0) elements.fire += weight;
      else if (elMod === 1) elements.earth += weight;
      else if (elMod === 2) elements.air += weight;
      else elements.water += weight;

      const crMod = p.signIndex % 3;
      if (crMod === 0) crosses.cardinal += weight;
      else if (crMod === 1) crosses.fixed += weight;
      else crosses.mutable += weight;
    }
  });

  [ascLon, mcLon].forEach(ptLon => {
    const sIdx = Math.floor(normDeg(ptLon) / 30);
    const elMod = sIdx % 4;
    if (elMod === 0) elements.fire += 1;
    else if (elMod === 1) elements.earth += 1;
    else if (elMod === 2) elements.air += 1;
    else elements.water += 1;

    const crMod = sIdx % 3;
    if (crMod === 0) crosses.cardinal += 1;
    else if (crMod === 1) crosses.fixed += 1;
    else crosses.mutable += 1;
  });

  return {
    name: name || "Карта",
    houseSystem: "Placidus",
    input: { date: dateStr, time: timeStr, city: geo.name, tz: geo.tz },
    ascendant: formatLon(ascLon),
    mc: formatLon(mcLon),
    cusps: cusps.map((c, idx) => ({ house: idx + 1, ...formatLon(c) })),
    planets,
    aspects,
    dignities,
    elements,
    crosses
  };
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const chart = await calcChart(body.name, body.date, body.time, body.city);
    return res.status(200).json({ chart });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
