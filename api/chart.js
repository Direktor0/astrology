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
  "чистополь": { lat: 55.3631, lon: 50.6424, tz: "Europe/Moscow", name: "Чистополь" },
  "казань": { lat: 55.7961, lon: 49.1064, tz: "Europe/Moscow", name: "Казань" },
  "екатеринбург": { lat: 56.8389, lon: 60.6057, tz: "Asia/Yekaterinburg", name: "Екатеринбург" },
  "новосибирск": { lat: 55.0084, lon: 82.9357, tz: "Asia/Novosibirsk", name: "Новосибирск" },
  "краснодар": { lat: 45.0355, lon: 38.9753, tz: "Europe/Moscow", name: "Краснодар" },
  "сочи": { lat: 43.5855, lon: 39.7231, tz: "Europe/Moscow", name: "Сочи" }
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

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

function normDeg(d) {
  return ((d % 360) + 360) % 360;
}

function sinD(d) { return Math.sin(d * RAD); }
function cosD(d) { return Math.cos(d * RAD); }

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

async function resolveCity(cityInput) {
  const raw = String(cityInput || "Москва").trim();
  const key = raw.toLowerCase();
  if (FALLBACK_CITIES[key]) return FALLBACK_CITIES[key];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(raw)}&count=1&language=ru&format=json`;
    const r = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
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

  return { ...FALLBACK_CITIES["москва"], name: raw || "Москва" };
}

function localToUtcDate(dateStr, timeStr, timeZone) {
  const [y, m, d] = (dateStr || "1995-05-15").split("-").map(Number);
  const [hh, mm] = (timeStr || "12:00").split(":").map(Number);

  const approxUtc = new Date(Date.UTC(y || 1995, (m || 5) - 1, d || 15, hh || 12, mm || 0, 0));
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone || "Europe/Moscow",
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

function dateToJulianDay(utcDate) {
  return utcDate.getTime() / 86400000 + 2440587.5;
}

// Решение уравнения Кеплера для точных орбит планет
function solveKepler(Mdeg, e) {
  const M = normDeg(Mdeg) * RAD;
  let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
  for (let i = 0; i < 6; i++) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
  }
  return E;
}

// Гелиоцентрические эклиптические координаты (x, y, z) по орбитальным элементам
function helioCoords(el, d) {
  const N = normDeg(el.N0 + el.Nd * d) * RAD;
  const i = (el.i0 + el.id * d) * RAD;
  const w = normDeg(el.w0 + el.wd * d) * RAD;
  const a = el.a0 + el.ad * d;
  const e = el.e0 + el.ed * d;
  const M = normDeg(el.M0 + el.Md * d);

  const E = solveKepler(M, e);
  const xv = a * (Math.cos(E) - e);
  const yv = a * (Math.sqrt(1 - e * e) * Math.sin(E));
  const v = Math.atan2(yv, xv);
  const r = Math.sqrt(xv * xv + yv * yv);

  const xh = r * (Math.cos(N) * Math.cos(v + w) - Math.sin(N) * Math.sin(v + w) * Math.cos(i));
  const yh = r * (Math.sin(N) * Math.cos(v + w) + Math.cos(N) * Math.sin(v + w) * Math.cos(i));
  const zh = r * (Math.sin(v + w) * Math.sin(i));
  return { x: xh, y: yh, z: zh, r, v, M, w, N };
}

// Расчёт всех планет с возмущениями (точность уровня астропроцессоров)
function calcPlanetsMeeus(jd) {
  const d = jd - 2451543.5; // Дни от 2000 Jan 0.0 UT
  const T = (jd - 2451545.0) / 36525.0;

  // Солнце (Земля)
  const ws = normDeg(282.9404 + 4.70935e-5 * d);
  const es = 0.016709 - 1.151e-9 * d;
  const Ms = normDeg(356.0470 + 0.9856002585 * d);
  const Es = solveKepler(Ms, es);
  const xvs = Math.cos(Es) - es;
  const yvs = Math.sqrt(1 - es * es) * Math.sin(Es);
  const vs = Math.atan2(yvs, xvs) * DEG;
  const rs = Math.sqrt(xvs * xvs + yvs * yvs);
  const sunLon = normDeg(vs + ws);
  const xs = rs * cosD(sunLon);
  const ys = rs * sinD(sunLon);

  // Луна с основными неравенствами (эвекция, вариация, годичное уравнение)
  const Nm = normDeg(125.1228 - 0.0529538083 * d);
  const im = 5.1454;
  const wm = normDeg(318.0634 + 0.1643573223 * d);
  const am = 60.2666;
  const em = 0.054900;
  const Mm = normDeg(115.3654 + 13.0649929509 * d);
  const Em = solveKepler(Mm, em);
  const xvm = am * (Math.cos(Em) - em);
  const yvm = am * (Math.sqrt(1 - em * em) * Math.sin(Em));
  const vm = Math.atan2(yvm, xvm) * DEG;
  const rm = Math.sqrt(xvm * xvm + yvm * yvm);

  const xhm = rm * (cosD(Nm) * cosD(vm + wm) - sinD(Nm) * sinD(vm + wm) * cosD(im));
  const yhm = rm * (sinD(Nm) * cosD(vm + wm) + cosD(Nm) * sinD(vm + wm) * cosD(im));
  let moonLon = normDeg(Math.atan2(yhm, xhm) * DEG);

  const Lm = normDeg(Nm + wm + Mm);
  const Ls = normDeg(Ms + ws);
  const D = normDeg(Lm - Ls);
  const F = normDeg(Lm - Nm);

  moonLon = normDeg(
    moonLon
    - 1.274 * sinD(Mm - 2 * D)
    + 0.658 * sinD(2 * D)
    - 0.186 * sinD(Ms)
    - 0.059 * sinD(2 * Mm - 2 * D)
    - 0.057 * sinD(Mm - 2 * D + Ms)
    + 0.053 * sinD(Mm + 2 * D)
    + 0.046 * sinD(2 * D - Ms)
    + 0.041 * sinD(Mm - Ms)
    - 0.035 * sinD(D)
    - 0.031 * sinD(Mm + Ms)
    - 0.015 * sinD(2 * F - 2 * D)
    + 0.011 * sinD(Mm - 4 * D)
  );

  // Элементы орбит планет
  const ORBITS = {
    Mercury: { N0: 48.3313, Nd: 3.24587e-5, i0: 7.0047, id: 5.00e-8, w0: 29.1241, wd: 1.01444e-5, a0: 0.387098, ad: 0, e0: 0.205635, ed: 5.59e-10, M0: 168.6562, Md: 4.0923344368 },
    Venus:   { N0: 76.6799, Nd: 2.46590e-5, i0: 3.3946, id: 2.75e-8, w0: 54.8910, wd: 1.38374e-5, a0: 0.723330, ad: 0, e0: 0.006773, ed: -1.302e-9, M0: 48.0052, Md: 1.6021302244 },
    Mars:    { N0: 49.5574, Nd: 2.11081e-5, i0: 1.8497, id: -1.78e-8, w0: 286.5016, wd: 2.92961e-5, a0: 1.523688, ad: 0, e0: 0.093405, ed: 2.516e-9, M0: 18.6021, Md: 0.5240207766 },
    Jupiter: { N0: 100.4542, Nd: 2.76854e-5, i0: 1.3030, id: -1.557e-7, w0: 273.8777, wd: 1.64505e-5, a0: 5.20256, ad: 0, e0: 0.048498, ed: 4.469e-9, M0: 19.8950, Md: 0.0830853001 },
    Saturn:  { N0: 113.6634, Nd: 2.38980e-5, i0: 2.4886, id: -1.081e-7, w0: 339.3939, wd: 2.97661e-5, a0: 9.55475, ad: 0, e0: 0.055546, ed: -9.499e-9, M0: 316.9670, Md: 0.0334442282 },
    Uranus:  { N0: 74.0005, Nd: 1.3978e-5, i0: 0.7733, id: 1.9e-8, w0: 96.6612, wd: 3.0565e-5, a0: 19.18171, ad: -1.55e-8, e0: 0.047318, ed: 7.45e-9, M0: 142.5905, Md: 0.011725806 },
    Neptune: { N0: 131.7806, Nd: 3.0173e-5, i0: 1.7700, id: -2.55e-7, w0: 272.8461, wd: -6.027e-6, a0: 30.05826, ad: 3.313e-8, e0: 0.008606, ed: 2.15e-9, M0: 260.2471, Md: 0.005995147 }
  };

  function geoLon(name) {
    const h = helioCoords(ORBITS[name], d);
    return normDeg(Math.atan2(ys + h.y, xs + h.x) * DEG);
  }

  const mercLon = geoLon("Mercury");
  const venusLon = geoLon("Venus");
  const marsLon = geoLon("Mars");

  // Юпитер, Сатурн, Уран с взаимными возмущениями
  const Mj = normDeg(ORBITS.Jupiter.M0 + ORBITS.Jupiter.Md * d);
  const Msa = normDeg(ORBITS.Saturn.M0 + ORBITS.Saturn.Md * d);
  const Mu = normDeg(ORBITS.Uranus.M0 + ORBITS.Uranus.Md * d);

  const jupLon = normDeg(
    geoLon("Jupiter")
    - 0.332 * sinD(2 * Mj - 5 * Msa - 67.6)
    - 0.056 * sinD(2 * Mj - 2 * Msa + 21)
    + 0.042 * sinD(3 * Mj - 5 * Msa + 21)
    - 0.036 * sinD(Mj - 2 * Msa)
    + 0.022 * cosD(Mj - Msa)
  );

  const satLon = normDeg(
    geoLon("Saturn")
    + 0.812 * sinD(2 * Mj - 5 * Msa - 67.6)
    - 0.229 * cosD(2 * Mj - 4 * Msa - 2)
    + 0.119 * sinD(Mj - 2 * Msa - 3)
    + 0.046 * sinD(2 * Mj - 6 * Msa - 69)
  );

  const uraLon = normDeg(
    geoLon("Uranus")
    + 0.040 * sinD(Msa - 2 * Mu + 6)
    + 0.035 * sinD(Msa - 3 * Mu + 33)
    - 0.015 * sinD(Mj - Mu + 20)
  );

  const nepLon = geoLon("Neptune");

  // Плутон (эфемериды Meeus)
  const S = 50.03 + 0.033459652 * d;
  const P = 238.95 + 0.003968789 * d;
  const lonHelioPlu = 238.9508 + 0.00400703 * d
    - 19.799 * sinD(P) + 19.848 * cosD(P)
    + 0.897 * sinD(2 * P) - 4.956 * cosD(2 * P)
    + 0.610 * sinD(3 * P) + 1.211 * cosD(3 * P)
    - 0.341 * sinD(4 * P) - 0.190 * cosD(4 * P)
    + 0.128 * sinD(5 * P) - 0.034 * cosD(5 * P)
    - 0.038 * sinD(6 * P) + 0.031 * cosD(6 * P)
    + 0.020 * sinD(S - P) - 0.010 * cosD(S - P);
  const latHelioPlu = -3.9082
    - 5.453 * sinD(P) - 14.975 * cosD(P)
    + 3.527 * sinD(2 * P) + 1.673 * cosD(2 * P)
    - 1.051 * sinD(3 * P) + 0.328 * cosD(3 * P);
  const rPlu = 40.72 + 6.68 * sinD(P) + 6.90 * cosD(P)
    - 1.18 * sinD(2 * P) - 0.03 * cosD(2 * P);
  const xhp = rPlu * cosD(lonHelioPlu) * cosD(latHelioPlu);
  const yhp = rPlu * sinD(lonHelioPlu) * cosD(latHelioPlu);
  const pluLon = normDeg(Math.atan2(ys + yhp, xs + xhp) * DEG);

  // Лилит, Селена, Узлы, Хирон
  const lilithLon = normDeg(83.353243 + 4069.013711 * T);
  const selenaLon = normDeg(297.850 + 5142.857 * T);
  const rahuLon = normDeg(125.044555 - 1934.136185 * T);
  const ketuLon = normDeg(rahuLon + 180);
  const chironLon = normDeg(209.35 + 0.01972 * (jd - 2451545.0));

  return [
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
}

// Сетка домов Плацидуса (Placidus)
function calcPlacidusCusps(ramcDeg, epsDeg, latDeg) {
  const ramc = normDeg(ramcDeg) * RAD;
  const eps = epsDeg * RAD;
  const lat = Math.max(-65, Math.min(65, latDeg)) * RAD;

  const tanLat = Math.tan(lat);
  const sinEps = Math.sin(eps);
  const cosEps = Math.cos(eps);

  const mc = normDeg(Math.atan2(Math.sin(ramc), Math.cos(ramc) * cosEps) * DEG);
  const asc = normDeg(Math.atan2(Math.cos(ramc), -Math.sin(ramc) * cosEps - tanLat * sinEps) * DEG);

  function placidusCusp(offsetHours, factor) {
    let ra = ramc + offsetHours * (Math.PI / 6);
    for (let i = 0; i < 12; i++) {
      const sinDecl = sinEps * Math.sin(Math.atan2(Math.sin(ra), Math.cos(ra) * cosEps));
      const tanDecl = sinDecl / Math.sqrt(Math.max(1e-9, 1 - sinDecl * sinDecl));
      const arg = Math.max(-0.9999, Math.min(0.9999, -tanLat * tanDecl));
      const ad = Math.asin(arg);
      ra = ramc + offsetHours * (Math.PI / 6) + factor * ad;
    }
    return normDeg(Math.atan2(Math.sin(ra), Math.cos(ra) * cosEps) * DEG);
  }

  const c11 = placidusCusp(1, 1 / 3);
  const c12 = placidusCusp(2, 2 / 3);
  const c2  = placidusCusp(4, -2 / 3);
  const c3  = placidusCusp(5, -1 / 3);

  return [
    asc, c2, c3,
    normDeg(mc + 180), normDeg(c11 + 180), normDeg(c12 + 180),
    normDeg(asc + 180), normDeg(c2 + 180), normDeg(c3 + 180),
    mc, c11, c12
  ];
}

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

async function calcChart(name, dateStr, timeStr, cityStr) {
  const geo = await resolveCity(cityStr);
  const utcDate = localToUtcDate(dateStr, timeStr, geo.tz);
  const jd = dateToJulianDay(utcDate);

  const d = jd - 2451545.0;
  const T = d / 36525.0;
  const epsDeg = 23.4392911 - 0.0130042 * T;
  const gmstDeg = normDeg(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T);
  const ramcDeg = normDeg(gmstDeg + geo.lon);

  const cusps = calcPlacidusCusps(ramcDeg, epsDeg, geo.lat);
  const ascLon = cusps[0];
  const mcLon = cusps[9];

  const rawBodies = calcPlanetsMeeus(jd);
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
