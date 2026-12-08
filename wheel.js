const ZODIAC_GLYPHS = ["♈\uFE0E","♉\uFE0E","♊\uFE0E","♋\uFE0E","♌\uFE0E","♍\uFE0E","♎\uFE0E","♏\uFE0E","♐\uFE0E","♑\uFE0E","♒\uFE0E","♓\uFE0E"];
const ROMAN_HOUSES = ["Asc", "II", "III", "IC", "V", "VI", "Dsc", "VIII", "IX", "MC", "XI", "XII"];

const SIGN_TONE = {
  "Овен": "резкий старт и импульсивные решения",
  "Телец": "фокус на деньгах, теле и упрямом сохранении своего",
  "Близнецы": "суета, переписки и постоянное переключение внимания",
  "Рак": "повышенная чувствительность, защита границ и тема дома",
  "Лев": "желание внимания, амбиции и проверка эго",
  "Дева": "придирки к деталям, порядок и прагматичный расчёт",
  "Весы": "сомнения, поиск баланса и зависимость от чужой реакции",
  "Скорпион": "напряжение, скрытые мотивы и желание всё контролировать",
  "Стрелец": "тяга к масштабу, прямолинейность и нетерпимость к рамкам",
  "Козерог": "холодный расчёт, давление обязательств и рабочий тонус",
  "Водолей": "резкие повороты, желание свободы и нестандартные ходы",
  "Рыбы": "размытые границы, усталость и сильная интуиция"
};

const BODY_PATHS = {
  "Солнце":   `<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>`,
  "Луна":     `<path d="M14.5 4.5a7.8 7.8 0 1 1 0 15 6.2 6.2 0 0 0 0-15z"/>`,
  "Меркурий": `<circle cx="12" cy="11" r="4.2"/><path d="M8.5 5a4 4 0 0 0 7 0"/><line x1="12" y1="15.2" x2="12" y2="21"/><line x1="9" y1="18.2" x2="15" y2="18.2"/>`,
  "Венера":   `<circle cx="12" cy="9" r="5"/><line x1="12" y1="14" x2="12" y2="21"/><line x1="8.5" y1="17.8" x2="15.5" y2="17.8"/>`,
  "Марс":     `<circle cx="10" cy="14" r="5"/><line x1="13.6" y1="10.4" x2="19.5" y2="4.5"/><polyline points="14.5 4.5 19.5 4.5 19.5 9.5"/>`,
  "Юпитер":   `<path d="M7 7.5c0-2 1.8-3.2 3.5-3.2 2 0 3.3 1.4 3.3 3.4 0 2.5-3.3 4.3-6.8 6.3h11"/><line x1="15.5" y1="9.5" x2="15.5" y2="20"/>`,
  "Сатурн":   `<line x1="8.5" y1="4" x2="8.5" y2="19"/><line x1="6" y1="7.5" x2="11.5" y2="7.5"/><path d="M8.5 12c1.5-1.8 4.8-2 5.8.2.8 1.8-.8 3.6-1.3 5-.4 1.2.4 2.3 1.8 2.3 1.1 0 2-.7 2.4-1.6"/>`,
  "Уран":     `<circle cx="12" cy="17.5" r="3"/><line x1="12" y1="14.5" x2="12" y2="5"/><line x1="7.5" y1="6.5" x2="7.5" y2="13.5"/><line x1="16.5" y1="6.5" x2="16.5" y2="13.5"/><line x1="7.5" y1="10" x2="16.5" y2="10"/>`,
  "Нептун":   `<path d="M6.5 6.5v4.5a5.5 5.5 0 0 0 11 0V6.5"/><line x1="12" y1="4.5" x2="12" y2="20.5"/><line x1="8.5" y1="17" x2="15.5" y2="17"/>`,
  "Плутон":   `<circle cx="12" cy="7" r="3.5"/><path d="M6.5 8.5a5.5 5.5 0 0 0 11 0"/><line x1="12" y1="14" x2="12" y2="21.5"/><line x1="8.5" y1="18" x2="15.5" y2="18"/>`,
  "Лилит":    `<path d="M14.5 4.5a6.5 6.5 0 1 0 0 11 5.2 5.2 0 0 1 0-11z" fill="currentColor"/><line x1="12" y1="15.5" x2="12" y2="21.5"/><line x1="9" y1="18.8" x2="15" y2="18.8"/>`,
  "Селена":   `<path d="M10 4.5a6.5 6.5 0 1 1 0 11 5.2 5.2 0 0 0 0-11z"/><line x1="12" y1="15.5" x2="12" y2="21.5"/><line x1="9" y1="18.8" x2="15" y2="18.8"/>`,
  "Раху":     `<circle cx="7" cy="17.5" r="2.3"/><circle cx="17" cy="17.5" r="2.3"/><path d="M8.5 15.6A6 6 0 1 1 15.5 15.6"/>`,
  "Кету":     `<circle cx="7" cy="6.5" r="2.3"/><circle cx="17" cy="6.5" r="2.3"/><path d="M8.5 8.4A6 6 0 1 0 15.5 8.4"/>`,
  "Хирон":    `<circle cx="12" cy="17" r="3.5"/><line x1="12" y1="13.5" x2="12" y2="4.5"/><polyline points="16.5 5.5 12 9.5 16.5 13"/>`
};

function getBodyIconHtml(name, size = 14) {
  const p = BODY_PATHS[name] || `<circle cx="12" cy="12" r="5"/>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;display:inline-block;vertical-align:middle;">${p}</svg>`;
}

function getBodySvgGroup(name, x, y, color) {
  const p = BODY_PATHS[name] || `<circle cx="12" cy="12" r="5"/>`;
  return `<g transform="translate(${(x - 8).toFixed(1)}, ${(y - 8).toFixed(1)}) scale(0.66)" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="color:${color};">${p}</g>`;
}

function getAspectIconHtml(code, size = 13) {
  const isDay = document.body.classList.contains("light");
  const inkStroke = isDay ? "#1a1d26" : "#e6e9f2";
  if (code === "conj") return `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><polygon points="12 4 20 12 12 20 4 12" fill="#2563eb"/></svg>`;
  if (code === "sq")   return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${inkStroke}" stroke-width="2.2"><rect x="6" y="6" width="12" height="12"/></svg>`;
  if (code === "trine")return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.2" stroke-linejoin="round"><polygon points="12 5 20 19 4 19"/></svg>`;
  if (code === "opp")  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${inkStroke}" stroke-width="2.3" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
  if (code === "sext") return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="4" x2="12" y2="20"/><line x1="5.1" y1="8" x2="18.9" y2="16"/><line x1="18.9" y1="8" x2="5.1" y2="16"/></svg>`;
  if (code === "quinc")return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2.1" stroke-linecap="round"><line x1="5" y1="9" x2="19" y2="9"/><polyline points="7 16 12 9 17 16"/></svg>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2.1" stroke-linecap="round"><polyline points="17 6 7 18 19 18"/></svg>`;
}

function getWheelAspectBadgeSvg(code, mx, my, bgFill, inkColor) {
  if (code === "sq") return `<rect x="${(mx - 3.2).toFixed(1)}" y="${(my - 3.2).toFixed(1)}" width="6.4" height="6.4" fill="${bgFill}" stroke="${inkColor}" stroke-width="1.2"/>`;
  if (code === "trine") return `<polygon points="${mx.toFixed(1)},${(my - 4).toFixed(1)} ${(mx + 3.6).toFixed(1)},${(my + 2.8).toFixed(1)} ${(mx - 3.6).toFixed(1)},${(my + 2.8).toFixed(1)}" fill="${bgFill}" stroke="#ef4444" stroke-width="1.2"/>`;
  if (code === "sext") return `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="3.6" fill="${bgFill}"/><g stroke="#ef4444" stroke-width="1.1"><line x1="${mx.toFixed(1)}" y1="${(my - 3).toFixed(1)}" x2="${mx.toFixed(1)}" y2="${(my + 3).toFixed(1)}"/><line x1="${(mx - 2.6).toFixed(1)}" y1="${(my - 1.5).toFixed(1)}" x2="${(mx + 2.6).toFixed(1)}" y2="${(my + 1.5).toFixed(1)}"/><line x1="${(mx + 2.6).toFixed(1)}" y1="${(my - 1.5).toFixed(1)}" x2="${(mx - 2.6).toFixed(1)}" y2="${(my + 1.5).toFixed(1)}"/></g>`;
  return "";
}

function lonToDeg(lon, asc) { return 180 - (((lon - asc) % 360 + 360) % 360); }
function pt(cx, cy, r, deg) { const rad = (deg * Math.PI) / 180; return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }; }
function sectorPath(cx, cy, rOut, rIn, a1, a2) {
  const p1 = pt(cx, cy, rOut, a1), p2 = pt(cx, cy, rOut, a2), p3 = pt(cx, cy, rIn, a2), p4 = pt(cx, cy, rIn, a1);
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${rOut} ${rOut} 0 0 0 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)} A ${rIn} ${rIn} 0 0 1 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)} Z`;
}

function renderChartAndSheet(chart) {
  const isDay = document.body.classList.contains("light");

  const cBg       = isDay ? "#ffffff" : "#0e1016";
  const cZodFill  = isDay ? "#d5e4f5" : "#182436";
  const cRimFill  = isDay ? "#f8fafc" : "#131722";
  const cLine     = isDay ? "#7d8899" : "#3a4559";
  const cInk      = isDay ? "#14171f" : "#eef2fa";
  const cAxisRed  = "#ef4444";
  const cHouseGrn = isDay ? "#15803d" : "#22c55e";
  const cConjBlue = "#2563eb";

  const cx = 220, cy = 220;
  const rOuterRim = 176, rZodOut = 172, rZodIn = 148, rPl = 123, rAsp = 98, rHouseOut = 191;
  const asc = chart.ascendant.longitude;

  let out = `<svg viewBox="0 0 440 440" xmlns="http://www.w3.org/2000/svg">`;
  out += `<circle cx="${cx}" cy="${cy}" r="${rOuterRim}" fill="${cRimFill}" stroke="${cLine}" stroke-width="1"/>`;

  for (let i = 0; i < 12; i++) {
    const a1 = lonToDeg(i * 30, asc), a2 = lonToDeg((i + 1) * 30, asc);
    out += `<path d="${sectorPath(cx, cy, rZodOut, rZodIn, a1, a2)}" fill="${cZodFill}" stroke="${cLine}" stroke-width="1"/>`;
    const mid = pt(cx, cy, (rZodOut + rZodIn) / 2, lonToDeg(i * 30 + 15, asc));
    out += `<text x="${mid.x.toFixed(1)}" y="${mid.y.toFixed(1)}" fill="${cInk}" font-family="serif" font-size="14.5" font-weight="600" text-anchor="middle" dominant-baseline="central">${ZODIAC_GLYPHS[i]}</text>`;
  }

  out += `<circle cx="${cx}" cy="${cy}" r="${rZodIn}" fill="${cBg}" stroke="${cLine}" stroke-width="1"/>`;
  out += `<circle cx="${cx}" cy="${cy}" r="${rAsp}" fill="${cBg}" stroke="${cLine}" stroke-width="1"/>`;

  const cuspsList = (chart.cusps && chart.cusps.length === 12)
    ? chart.cusps
    : Array.from({ length: 12 }, (_, h) => ({ longitude: (asc + h * 30) % 360, degree: Math.floor(((asc + h * 30) % 360) % 30) }));

  for (let h = 0; h < 12; h++) {
    const cuspObj = cuspsList[h];
    const cusp = cuspObj.longitude;
    const degInSign = typeof cuspObj.degree === "number" ? cuspObj.degree : Math.floor(cusp % 30);
    const ang = lonToDeg(cusp, asc);
    const isMainAxis = h === 0 || h === 3 || h === 6 || h === 9;
    const lineColor = isMainAxis ? cAxisRed : cHouseGrn;

    const pIn = pt(cx, cy, rAsp, ang);
    const pOut = pt(cx, cy, rHouseOut, ang);
    out += `<line x1="${pIn.x.toFixed(1)}" y1="${pIn.y.toFixed(1)}" x2="${pOut.x.toFixed(1)}" y2="${pOut.y.toFixed(1)}" stroke="${lineColor}" stroke-width="${isMainAxis ? 1.35 : 1.05}"/>`;

    const lblPos = pt(cx, cy, rHouseOut + 14, ang);
    out += `<text x="${lblPos.x.toFixed(1)}" y="${(lblPos.y - 4.5).toFixed(1)}" fill="${cInk}" font-size="8.5" font-weight="700" text-anchor="middle">${ROMAN_HOUSES[h]}</text>`;
    out += `<text x="${lblPos.x.toFixed(1)}" y="${(lblPos.y + 5.5).toFixed(1)}" fill="${cInk}" font-size="8" font-weight="600" text-anchor="middle">${degInSign}</text>`;
  }

  const pMap = {};
  chart.planets.forEach(p => { pMap[p.name] = p; });

  (chart.aspects || []).forEach((a, idx) => {
    const p1 = pMap[a.p1], p2 = pMap[a.p2];
    if (!p1 || !p2) return;
    const a1 = pt(cx, cy, rAsp - 1, lonToDeg(p1.longitude, asc));
    const a2 = pt(cx, cy, rAsp - 1, lonToDeg(p2.longitude, asc));

    if (a.code === "conj") {
      const mx = (a1.x + a2.x) / 2;
      const my = (a1.y + a2.y) / 2;
      out += `<polygon class="svg-asp" data-aidx="${idx}" points="${mx.toFixed(1)},${(my - 4.5).toFixed(1)} ${(mx + 4.5).toFixed(1)},${my.toFixed(1)} ${mx.toFixed(1)},${(my + 4.5).toFixed(1)} ${(mx - 4.5).toFixed(1)},${my.toFixed(1)}" fill="${cConjBlue}" style="cursor:pointer;"/>`;
      return;
    }

    let stroke = cInk, dash = "", width = 1.05;
    if (a.code === "trine" || a.code === "sext") stroke = cAxisRed;
    else if (a.code === "quinc" || a.code === "semi") { stroke = cHouseGrn; dash = "2,2"; width = 0.95; }

    out += `<line class="svg-asp" data-aidx="${idx}" x1="${a1.x.toFixed(1)}" y1="${a1.y.toFixed(1)}" x2="${a2.x.toFixed(1)}" y2="${a2.y.toFixed(1)}" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}" opacity="0.88" style="cursor:pointer;"/>`;

    const mx = (a1.x + a2.x) / 2;
    const my = (a1.y + a2.y) / 2;
    out += getWheelAspectBadgeSvg(a.code, mx, my, cBg, cInk);
  });

  const sorted = [...chart.planets].sort((a, b) => a.longitude - b.longitude);
  const angles = sorted.map(p => lonToDeg(p.longitude, asc));
  for (let pass = 0; pass < 7; pass++) {
    for (let i = 0; i < sorted.length; i++) {
      const nxt = (i + 1) % sorted.length;
      let diff = angles[i] - angles[nxt];
      if (diff < -180) diff += 360;
      if (diff > 180) diff -= 360;
      if (Math.abs(diff) < 11) { angles[i] += 3.3; angles[nxt] -= 3.3; }
    }
  }

  sorted.forEach((p, idx) => {
    const realA = lonToDeg(p.longitude, asc);
    const dispA = angles[idx];
    const t1 = pt(cx, cy, rAsp, realA);
    const t2 = pt(cx, cy, rAsp + 5, realA);
    out += `<line x1="${t1.x.toFixed(1)}" y1="${t1.y.toFixed(1)}" x2="${t2.x.toFixed(1)}" y2="${t2.y.toFixed(1)}" stroke="${cInk}" stroke-width="1.2"/>`;

    const pos = pt(cx, cy, rPl, dispA);
    const degVal = typeof p.degree === "number" ? p.degree : Math.floor(p.longitude % 30);

    out += `<g class="svg-pl" data-pname="${p.name}" style="cursor:pointer;">`;
    out += `<circle cx="${pos.x.toFixed(1)}" cy="${pos.y.toFixed(1)}" r="11" fill="transparent"/>`;
    out += getBodySvgGroup(p.name, pos.x, pos.y, cInk);
    out += `<text x="${(pos.x + 8.5).toFixed(1)}" y="${(pos.y - 4.5).toFixed(1)}" fill="${cInk}" font-size="7.5" font-weight="700" text-anchor="start">${degVal}</text>`;
    out += `</g>`;
  });

  out += `</svg>`;
  wheelBox.innerHTML = out;

  if (isShowingCurrent()) {
    const sun = chart.planets.find(p => p.name === "Солнце");
    const moon = chart.planets.find(p => p.name === "Луна");
    const sunTone = SIGN_TONE[sun?.sign] || "рабочий фон дня";
    const moonTone = SIGN_TONE[moon?.sign] || "эмоциональный фон";
    document.getElementById("briefText").textContent =
      `Это реальный срез неба прямо сейчас. Солнце идёт по знаку ${sun?.sign || "—"} (${sunTone}), а Луна в знаке ${moon?.sign || "—"} задаёт ${moonTone}. Поэтому сегодня события и настроение складываются именно в таком ритме — но чтобы увидеть, как это бьёт лично по тебе, нужна твоя натальная карта.`;
    return;
  }

  aspectGrid.classList.remove("expanded");
  aspectGrid.innerHTML = "";
  const aspects = chart.aspects || [];
  aspects.forEach((a, idx) => {
    const cell = document.createElement("button");
    cell.className = "asp-cell" + (idx >= 6 ? " hidden-asp" : "");
    cell.innerHTML = `${getBodyIconHtml(a.p1, 14)}${getAspectIconHtml(a.code, 13)}${getBodyIconHtml(a.p2, 14)}`;
    cell.title = `${a.p1} — ${a.aspect} — ${a.p2}`;
    cell.onclick = () => pickAspect(a);
    aspectGrid.appendChild(cell);
  });

  if (aspects.length > 6) {
    toggleAspBtn.style.display = "block";
    toggleAspBtn.textContent = `Показать все аспекты (${aspects.length})`;
  } else {
    toggleAspBtn.style.display = "none";
  }

  planetsTable.classList.remove("expanded");
  planetsTable.innerHTML = chart.planets.map(p => {
    const isLuminar = p.name === "Солнце" || p.name === "Луна";
    return `
      <tr class="${isLuminar ? "" : "hidden-pl"}" data-pname="${esc(p.name)}">
        <td class="td-name">${getBodyIconHtml(p.name, 14)} <span>${esc(p.name)}</span></td>
        <td class="td-pos">${esc(p.formatted)}</td>
        <td class="td-house">${p.house} дом</td>
      </tr>
    `;
  }).join("");

  if (chart.planets.length > 2) {
    togglePlBtn.style.display = "block";
    togglePlBtn.textContent = `Показать все планеты и точки (${chart.planets.length})`;
  } else {
    togglePlBtn.style.display = "none";
  }

  const parasiteWrap = document.getElementById("parasiteList");
  parasiteWrap.innerHTML = "";
  PARASITE_META.forEach(pm => {
    const body = chart.planets.find(x => x.name === pm.name);
    if (!body) return;
    const row = document.createElement("div");
    row.className = "parasite-row";
    row.innerHTML = `
      <div class="parasite-left">
        <span style="color:var(--danger);">${getBodyIconHtml(body.name, 15)}</span>
        <div>
          <div class="parasite-name">${esc(body.name)} · ${esc(body.formatted)}</div>
          <div class="parasite-sub">${esc(pm.role)}</div>
        </div>
      </div>
      <span class="parasite-tag">${body.house} дом →</span>
    `;
    row.onclick = () => {
      const q = `Разбери паразита моей карты: ${body.name} в знаке ${body.sign} (${body.house} дом). Где я из-за этого сливаю энергию, деньги или попадаю в ловушки, и как это обезвредить?`;
      sendChat(q);
    };
    parasiteWrap.appendChild(row);
  });

  wheelBox.querySelectorAll(".svg-pl").forEach(g => {
    g.onclick = () => { const p = chart.planets.find(x => x.name === g.dataset.pname); if (p) pickPlanet(p); };
  });
  planetsTable.querySelectorAll("tr").forEach(tr => {
    tr.onclick = () => { const p = chart.planets.find(x => x.name === tr.dataset.pname); if (p) pickPlanet(p); };
  });
  wheelBox.querySelectorAll(".svg-asp").forEach(ln => {
    ln.onclick = () => { const a = aspects[Number(ln.dataset.aidx)]; if (a) pickAspect(a); };
  });
}

