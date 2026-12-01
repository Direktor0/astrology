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
  "сочи": { lat: 43.5855, lon: 39.7231, tz: 3 }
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
  const T = (jd - 2451545.0) / 36525.0;

  // Солнце и Луна + основные планеты (упрощённая эфемеридная модель)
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

  // Звёздное время, ASC и MC
  const gmst = normDeg(280.46061837 + 360.98564736629 * (jd - 2451545.0));
  const lst = normDeg(gmst + geo.lon) * Math.PI / 180;
  const eps = 23.4393 * Math.PI / 180;
  const latRad = geo.lat * Math.PI / 180;

  const mcLon = normDeg(Math.atan2(Math.sin(lst), Math.cos(lst) * Math.cos(eps)) * 180 / Math.PI);
  const ascLon = normDeg(Math.atan2(Math.cos(lst), -Math.sin(lst) * Math.cos(eps) - Math.tan(latRad) * Math.sin(eps)) * 180 / Math.PI);

  const rawPlanets = [
    { name: "Солнце", lon: sunLon },
    { name: "Луна", lon: moonLon },
    { name: "Меркурий", lon: mercLon },
    { name: "Венера", lon: venusLon },
    { name: "Марс", lon: marsLon },
    { name: "Юпитер", lon: jupLon },
    { name: "Сатурн", lon: satLon },
    { name: "Уран", lon: uraLon },
    { name: "Нептун", lon: nepLon },
    { name: "Плутон", lon: pluLon }
  ];

  const planets = rawPlanets.map(p => {
    const info = formatLon(p.lon);
    const house = Math.floor(normDeg(p.lon - ascLon) / 30) + 1;
    return { name: p.name, ...info, house };
  });

  const aspectDefs = [
    { name: "Соединение", angle: 0, orb: 7 },
    { name: "Секстиль", angle: 60, orb: 5 },
    { name: "Квадрат", angle: 90, orb: 6 },
    { name: "Трин", angle: 120, orb: 6 },
    { name: "Оппозиция", angle: 180, orb: 7 }
  ];

  const aspects = [];
  for (let i = 0; i < planets.length; i++) {
    for (let j = i + 1; j < planets.length; j++) {
      let diff = Math.abs(planets[i].longitude - planets[j].longitude);
      if (diff > 180) diff = 360 - diff;
      for (const a of aspectDefs) {
        const orb = Math.abs(diff - a.angle);
        if (orb <= a.orb) {
          aspects.push({
            p1: planets[i].name,
            p2: planets[j].name,
            aspect: a.name,
            orb: Number(orb.toFixed(1))
          });
          break;
        }
      }
    }
  }

  return {
    name: name || "Карта",
    input: { date: dateStr, time: timeStr, city: cityStr },
    ascendant: formatLon(ascLon),
    mc: formatLon(mcLon),
    planets,
    aspects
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
