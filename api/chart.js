const ZODIAC = [
  "Овен", "Телец", "Близнецы", "Рак", "Лев", "Дева",
  "Весы", "Скорпион", "Стрелец", "Козерог", "Водолей", "Рыбы"
];

const CITIES = {
  "москва": { lat: 55.7558, lon: 37.6173, tz: 3 },
  "санкт-петербург": { lat: 59.9343, lon: 30.3351, tz: 3 },
  "ташкент": { lat: 41.2995, lon: 69.2401, tz: 5 },
  "алматы": { lat: 43.2220, lon: 76.8512, tz: 6 },
  "астана": { lat: 51.1694, lon: 71.4491, tz: 5 },
  "минск": { lat: 53.9006, lon: 27.5590, tz: 3 },
  "киев": { lat: 50.4501, lon: 30.5234, tz: 2 },
  "екатеринбург": { lat: 56.8389, lon: 60.6057, tz: 5 },
  "новосибирск": { lat: 55.0084, lon: 82.9357, tz: 7 },
  "казань": { lat: 55.7961, lon: 49.1064, tz: 3 },
  "краснодар": { lat: 45.0355, lon: 38.9753, tz: 3 },
  "сочи": { lat: 43.5855, lon: 39.7231, tz: 3 },
  "чистополь": { lat: 55.3631, lon: 50.6424, tz: 3 }
};

// Эссенциальные достоинства по знакам (0=Овен ... 11=Рыбы)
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
    longitude: Number(n.toFixed(2)),
    sign: ZODIAC[signIndex],
    signIndex,
    degree,
    minute,
    formatted: `${ZODIAC[signIndex]} ${degree}°${String(minute).padStart(2, "0")}'`
  };
}

function julianDay(year, month, day, hourUtc) {
  let y = year, m = month;
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + hourUtc / 24 + B - 1524.5;
}

function calcChart(name, dateStr, timeStr, cityStr) {
  const [y, m, d] = (dateStr || "1995-05-15").split("-").map(Number);
  const [hh, mm] = (timeStr || "12:00").split(":").map(Number);
  const cityKey = String(cityStr || "Москва").trim().toLowerCase();
  const geo = CITIES[cityKey] || { lat: 55.7558, lon: 37.6173, tz: 3 };

  const hourUtc = (hh + mm / 60) - geo.tz;
  const jd = julianDay(y, m, d, hourUtc);
  const daysSinceJ2000 = jd - 2451545.0;
  const T = daysSinceJ2000 / 36525.0;

  // Основные планеты
  const sunLon = normDeg(280.460 + 36000.771 * T + 1.915 * Math.sin((357.528 + 35999.050 * T) * Math.PI / 180));
  const moonLon = normDeg(218.316 + 481267.881 * T + 6.289 * Math.sin((134.963 + 477198.867 * T) * Math.PI / 180));
  const mercLon = normDeg(sunLon + 22 * Math.sin((174.795 + 149472.515 * T) * Math.PI / 180));
  const venusLon = normDeg(sunLon + 41 * Math.sin((50.416 + 58517.803 * T) * Math.PI / 180));
  const marsLon = normDeg(355.433 + 19140.299 * T + 10.691 * Math.sin((19.373 + 19139.858 * T) * Math.PI / 180));
  const jupLon = normDeg(34.351 + 3034.906 * T + 5.555 * Math.sin((20.020 + 3034.687 * T) * Math.PI / 180));
  const satLon = normDeg(50.077 + 1222.114 * T + 6.406 * Math.sin((317.020 + 1221.551 * T) * Math.PI / 180));
  const uraLon = normDeg(314.055 + 428.467 * T);
  const nepLon = normDeg(304.348 + 218.486 * T);
  const pluLon = normDeg(238.929 + 145.207 * T);

  // Фиктивные точки и Лунные узлы (средние эфемериды)
  const lilithLon = normDeg(83.353243 + 4069.013711 * T);        // Чёрная Луна (Лилит)
  const selenaLon = normDeg(297.850 + 5142.857 * T);            // Белая Луна (Селена)
  const rahuLon = normDeg(125.044555 - 1934.136185 * T);        // Северный узел (Раху)
  const ketuLon = normDeg(rahuLon + 180);                       // Южный узел (Кету)
  const chironLon = normDeg(209.35 + 0.01972 * daysSinceJ2000); // Хирон

  // Звёздное время, ASC и MC
  const gmst = normDeg(280.46061837 + 360.98564736629 * daysSinceJ2000);
  const lst = normDeg(gmst + geo.lon) * Math.PI / 180;
  const eps = 23.4393 * Math.PI / 180;
  const latRad = geo.lat * Math.PI / 180;

  const mcLon = normDeg(Math.atan2(Math.sin(lst), Math.cos(lst) * Math.cos(eps)) * 180 / Math.PI);
  const ascLon = normDeg(Math.atan2(Math.cos(lst), -Math.sin(lst) * Math.cos(eps) - Math.tan(latRad) * Math.sin(eps)) * 180 / Math.PI);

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
    const house = Math.floor(normDeg(p.lon - ascLon) / 30) + 1;
    return { name: p.name, core: p.core, ...info, house };
  });

  // Все мажорные и минорные аспекты с официальными глифами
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
      // Исключаем тривиальную оппозицию Раху-Кету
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

  // Аналитика как на Astro-Online: достоинства + стихии + кресты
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

  // Учитываем ASC и MC в стихиях и крестах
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
    input: { date: dateStr, time: timeStr, city: cityStr },
    ascendant: formatLon(ascLon),
    mc: formatLon(mcLon),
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
    const chart = calcChart(body.name, body.date, body.time, body.city);
    return res.status(200).json({ chart });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
