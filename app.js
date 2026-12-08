const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }

const tgUser = tg?.initDataUnsafe?.user;
const scope = tgUser?.id ? `tg_${tgUser.id}` : "web_guest";
document.getElementById("tgUid").textContent = tgUser?.id || "guest";

const KEY_CHARTS = `astro_v11_charts_${scope}`;
const KEY_ACTIVE = `astro_v11_active_${scope}`;

const PARASITE_META = [
  { name: "Лилит",  role: "Чёрная дыра и навязчивый слив ресурса" },
  { name: "Сатурн", role: "Главный внутренний тормоз и страх" },
  { name: "Плутон", role: "Точка жёсткого контроля и кризисов" },
  { name: "Кету",   role: "Старые грабли и болото прошлого опыта" }
];

const ARCANA = [
  { name: "0. Шут", meaning: "Обнуление, старт с чистого листа, шаг в неизвестность." },
  { name: "I. Маг", meaning: "Концентрация воли, инструменты в руках, прямое действие." },
  { name: "II. Жрица", meaning: "Скрытая информация, интуиция, наблюдение без спешки." },
  { name: "III. Императрица", meaning: "Рост, материальная база, телесность и накопление." },
  { name: "IV. Император", meaning: "Структура, границы, порядок, ответственность и контроль." },
  { name: "V. Иерофант", meaning: "Правила, система, обучение и проверка принципов." },
  { name: "VI. Влюблённые", meaning: "Выбор ценности, союз и внутренняя развилка." },
  { name: "VII. Колесница", meaning: "Прорыв, движение, удержание поводьев в разных потоках." },
  { name: "VIII. Сила", meaning: "Спокойная выдержка и мягкое управление импульсом." },
  { name: "IX. Отшельник", meaning: "Автономия, пауза, поиск собственной опоры." },
  { name: "X. Колесо Фортуны", meaning: "Поворот цикла, смена обстоятельств и шансов." },
  { name: "XI. Справедливость", meaning: "Баланс причин и следствий, честный расчёт." },
  { name: "XII. Повешенный", meaning: "Стоп-кран, смена угла зрения через паузу." },
  { name: "XIII. Смерть", meaning: "Завершение старого этапа и неизбежная трансформация." },
  { name: "XIV. Умеренность", meaning: "Мера, настройка ритма, совмещение крайностей." },
  { name: "XV. Дьявол", meaning: "Зависимость, искушение, материальная хватка и тень." },
  { name: "XVI. Башня", meaning: "Резкий слом устаревших конструкций и иллюзий." },
  { name: "XVII. Звезда", meaning: "Ясный ориентир, восстановление и долгий горизонт." },
  { name: "XVIII. Луна", meaning: "Неопределённость, страхи, подсознательные сигналы." },
  { name: "XIX. Солнце", meaning: "Ясность, признание, энергия и прямой результат." },
  { name: "XX. Суд", meaning: "Итог периода, пробуждение и переход на новый уровень." },
  { name: "XXI. Мир", meaning: "Завершение цикла, целостность и открытые границы." }
];

const CHIPS = {
  charts: ["Где мои деньги и куда я их сливаю?", "План проявления в блоге", "Разбери паразитов в моей карте"],
  synastry: ["В чём главная точка конфликта?", "Совместимость в быту и деньгах", "Перспектива пары"],
  tarot: ["Как этот аркан работает сегодня?", "Главный совет аркана по ситуации", "Скрытый риск этого аркана"]
};

let savedCharts = [];
try {
  savedCharts = JSON.parse(localStorage.getItem(KEY_CHARTS) || "[]");
  if (!Array.isArray(savedCharts)) savedCharts = [];
} catch (e) {
  savedCharts = [];
}

let state = {
  mode: "charts",
  charts: savedCharts,
  activeId: localStorage.getItem(KEY_ACTIVE) || "",
  dailyMsk: null,
  syn1: "",
  syn2: "",
  tarot: ARCANA[0]
};

if (!state.charts.length) state.mode = "current";

function persist() {
  localStorage.setItem(KEY_CHARTS, JSON.stringify(state.charts));
  localStorage.setItem(KEY_ACTIVE, state.activeId);
}

function isShowingCurrent() {
  return state.mode === "current" || !state.charts.length;
}

function currentChart() {
  if (isShowingCurrent()) return state.dailyMsk;
  return state.charts.find(c => c.id === state.activeId) || state.charts[0] || state.dailyMsk;
}

const wheelBox = document.getElementById("wheelBox");
const qInput = document.getElementById("qInput");
const aspectGrid = document.getElementById("aspectGrid");
const toggleAspBtn = document.getElementById("toggleAspBtn");
const planetsTable = document.getElementById("planetsTable");
const togglePlBtn = document.getElementById("togglePlBtn");
const feed = document.getElementById("feed");

const dayBtn = document.getElementById("dayBtn");
const nightBtn = document.getElementById("nightBtn");
function applyTheme(mode, shouldRender = true) {
  document.body.classList.toggle("light", mode === "day");
  dayBtn.classList.toggle("active", mode === "day");
  nightBtn.classList.toggle("active", mode === "night");
  localStorage.setItem("astro_v11_theme", mode);
  if (shouldRender) {
    const ch = currentChart();
    if (ch) renderChartAndSheet(ch);
  }
}
dayBtn.onclick = () => applyTheme("day");
nightBtn.onclick = () => applyTheme("night");
if (localStorage.getItem("astro_v11_theme") === "day") applyTheme("day", false);

const drawer = document.getElementById("drawer");
const backdrop = document.getElementById("backdrop");

function openDrawerTab(tabName) {
  drawer.classList.add("open");
  backdrop.classList.add("open");
  document.querySelectorAll(".menu-tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tabName));
  ["charts", "synastry", "tarot", "guide"].forEach(id => {
    const el = document.getElementById("pane-" + id);
    el.style.display = id === tabName ? (id === "guide" ? "flex" : "block") : "none";
  });
}

document.getElementById("menuOpen").onclick = () => { drawer.classList.add("open"); backdrop.classList.add("open"); };
function hideMenu() { drawer.classList.remove("open"); backdrop.classList.remove("open"); }
document.getElementById("menuClose").onclick = hideMenu;
backdrop.onclick = hideMenu;
document.querySelectorAll(".menu-tab").forEach(btn => { btn.onclick = () => openDrawerTab(btn.dataset.tab); });
document.getElementById("guideToCreateBtn").onclick = () => { openDrawerTab("charts"); setTimeout(() => document.getElementById("fName").focus(), 160); };

document.getElementById("openCurrentSkyBtn").onclick = async () => {
  state.mode = "current";
  if (!state.dailyMsk) await loadDailyChart();
  renderLists();
  refreshUI();
  hideMenu();
};

document.querySelectorAll(".topic-btn").forEach(btn => {
  btn.onclick = () => {
    const q = btn.dataset.q;
    if (q) sendChat(q);
  };
});

toggleAspBtn.onclick = () => {
  const isExp = aspectGrid.classList.toggle("expanded");
  toggleAspBtn.textContent = isExp ? "Свернуть аспекты" : `Показать все аспекты (${aspectGrid.children.length})`;
};

togglePlBtn.onclick = () => {
  const isExp = planetsTable.classList.toggle("expanded");
  togglePlBtn.textContent = isExp ? "Свернуть (оставить Солнце и Луну)" : `Показать все планеты и точки (${planetsTable.rows.length})`;
};

document.getElementById("askAllParasitesBtn").onclick = () => {
  sendChat("Проведи жёсткий аудит всех паразитов в моей карте (Лилит, Сатурн, Плутон, Кету и напряжённые квадраты): где мои главные дыры, утечки ресурса и самосаботаж, и как их закрыть?");
};

function pickPlanet(p) {
  document.getElementById("selectedReadout").textContent = `${p.name} · ${p.formatted} (${p.house} дом)`;
  qInput.value = `Что означает ${p.name} в знаке ${p.sign} (${p.house} дом) и как это работает в жизни?`.slice(0, 220);
  qInput.focus();
}

function pickAspect(a) {
  document.getElementById("selectedReadout").textContent = `${a.p1} — ${a.aspect} — ${a.p2}`;
  qInput.value = `Что даёт аспект «${a.aspect}» между ${a.p1} и ${a.p2} в натальной карте?`.slice(0, 220);
  qInput.focus();
}

async function apiChart(body) {
  const r = await fetch("/api/chart", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const text = await r.text();
  let data = {};
  try { data = JSON.parse(text); } catch (e) { throw new Error(`Ответ сервера (${r.status}): ${text.slice(0, 120)}`); }
  if (!r.ok || data.error) throw new Error(data.error || `Ошибка сервера ${r.status}`);
  if (!data.chart) throw new Error("Сервер не вернул данные карты");
  return data.chart;
}

async function createAndSaveChart(name, date, time, city, btnEl, defaultText) {
  btnEl.disabled = true;
  btnEl.textContent = "Считаю...";
  try {
    const ch = await apiChart({ name, date, time, city });
    ch.id = "ch_" + Date.now();
    state.charts.unshift(ch);
    state.activeId = ch.id;
    state.mode = "charts";
    persist();
    renderLists();
    refreshUI();
    hideMenu();
  } catch (e) {
    alert(e.message);
  } finally {
    btnEl.disabled = false;
    btnEl.textContent = defaultText;
  }
}

document.getElementById("homeCreateBtn").onclick = () => {
  const name = document.getElementById("hName").value.trim() || (tgUser?.first_name || "Моя карта");
  const date = document.getElementById("hDate").value || "1995-05-15";
  const time = document.getElementById("hTime").value || "12:00";
  const city = document.getElementById("hCity").value.trim() || "Москва";
  createAndSaveChart(name, date, time, city, document.getElementById("homeCreateBtn"), "Сделать свою натальную карту");
};

document.getElementById("saveChartBtn").onclick = () => {
  const name = document.getElementById("fName").value.trim() || (tgUser?.first_name || "Новая карта");
  const date = document.getElementById("fDate").value || "1995-05-15";
  const time = document.getElementById("fTime").value || "12:00";
  const city = document.getElementById("fCity").value.trim() || "Москва";
  createAndSaveChart(name, date, time, city, document.getElementById("saveChartBtn"), "Рассчитать и сохранить");
};

function getSunSignGlyph(chart) {
  const sun = (chart.planets || []).find(p => p.name === "Солнце");
  if (sun && typeof sun.signIndex === "number") return ZODIAC_GLYPHS[sun.signIndex];
  return "☉\uFE0E";
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, m => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));
}

function renderLists() {
  const box = document.getElementById("savedContainer");
  const s1 = document.getElementById("sCard1"), s2 = document.getElementById("sCard2"), tc = document.getElementById("tCard");
  box.innerHTML = "";
  [s1, s2, tc].forEach(s => { s.innerHTML = ""; });

  document.getElementById("openCurrentSkyBtn").classList.toggle("active", state.mode === "current");

  if (!state.charts.length) {
    box.innerHTML = `<div style="font-size:12px;color:var(--muted);padding:6px 0;">Пока нет сохранённых карт. Добавь свою или карту близких ниже.</div>`;
  }

  state.charts.forEach((c, i) => {
    const active = state.mode !== "current" && c.id === state.activeId;
    const sunGlyph = getSunSignGlyph(c);
    const row = document.createElement("div");
    row.className = "saved-row" + (active ? " active" : "");
    row.innerHTML = `
      <div class="saved-left">
        <div class="sun-sign-badge">${sunGlyph}</div>
        <div style="min-width:0;">
          <div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(c.name)}</div>
          <div style="font-size:11px;color:var(--muted);">${esc(c.input.date)} · ${esc(c.input.city)}</div>
        </div>
      </div>
      <button class="mini-act" data-rm="${c.id}" title="Удалить">✕</button>`;

    row.onclick = (ev) => {
      if (ev.target.closest("[data-rm]")) return;
      state.activeId = c.id;
      state.mode = "charts";
      persist();
      renderLists();
      refreshUI();
      hideMenu();
    };

    row.querySelector("[data-rm]").onclick = (ev) => {
      ev.stopPropagation();
      state.charts = state.charts.filter(x => x.id !== c.id);
      if (state.activeId === c.id) state.activeId = state.charts[0]?.id || "";
      if (!state.charts.length) state.mode = "current";
      persist();
      renderLists();
      refreshUI();
    };

    box.appendChild(row);

    [s1, s2, tc].forEach(sel => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = `${c.name} (${c.input.date})`;
      if (sel === s2 && i === 1) opt.selected = true;
      sel.appendChild(opt);
    });
  });
}

document.getElementById("runSynastryBtn").onclick = () => {
  if (!state.charts.length) { openDrawerTab("charts"); return; }
  state.syn1 = document.getElementById("sCard1").value;
  state.syn2 = document.getElementById("sCard2").value;
  state.mode = "synastry";
  refreshUI(); hideMenu();
};

document.getElementById("openTarotModeBtn").onclick = () => {
  if (!state.charts.length) { openDrawerTab("charts"); return; }
  if (document.getElementById("tCard").value) state.activeId = document.getElementById("tCard").value;
  state.mode = "tarot";
  persist(); refreshUI(); hideMenu();
};

document.getElementById("drawTarotBtn").onclick = () => {
  const pick = ARCANA[Math.floor(Math.random() * ARCANA.length)];
  state.tarot = pick;
  document.getElementById("tarotName").textContent = pick.name;
  document.getElementById("tarotDesc").textContent = pick.meaning;
  qInput.value = `Что означает аркан «${pick.name}» для моей текущей ситуации и действий?`.slice(0, 220);
  qInput.focus();
};

function refreshUI() {
  const ch = currentChart();
  const showingCurrent = isShowingCurrent();
  const hasPersonal = state.charts.length > 0;

  document.getElementById("currentBrief").classList.toggle("show", showingCurrent);
  document.getElementById("homeFormCard").classList.toggle("show", !hasPersonal);

  document.getElementById("astroSheet").classList.toggle("show", !showingCurrent);
  document.getElementById("topicsSection").classList.toggle("show", !showingCurrent);
  document.getElementById("chatDock").classList.toggle("show", !showingCurrent);
  document.getElementById("chatControls").classList.toggle("show", !showingCurrent);
  document.getElementById("tarotCardBox").classList.toggle("show", !showingCurrent && state.mode === "tarot");

  const title = document.getElementById("topTitle"), sub = document.getElementById("topSub");
  if (showingCurrent) {
    title.textContent = "Oracul";
    sub.textContent = ch ? `Текущее · ${ch.input.date.split("-").reverse().join(".")}` : "Загрузка...";
  } else if (state.mode === "synastry") {
    title.textContent = "Синастрия";
    const a = state.charts.find(x => x.id === state.syn1) || ch;
    const b = state.charts.find(x => x.id === state.syn2) || state.charts[1] || ch;
    sub.textContent = a && b ? `${a.name} + ${b.name}` : "Выбери две карты";
  } else if (state.mode === "tarot") {
    title.textContent = "Аркан Таро";
    sub.textContent = `${state.tarot.name}${ch ? " · " + ch.name : ""}`;
  } else {
    title.textContent = "Oracul";
    sub.textContent = ch ? `${ch.name} · ${ch.input.date.split("-").reverse().join(".")}` : "Ожидание расчёта";
  }

  if (ch) {
    document.getElementById("wName").textContent = showingCurrent
      ? `Текущее · Москва (${ch.input.date.split("-").reverse().join(".")})`
      : `${ch.name} · ${ch.input.city}`;
    document.getElementById("wMeta").textContent = `Плацидус · Asc ${ch.ascendant.formatted}`;
    renderChartAndSheet(ch);
  }

  const chipRow = document.getElementById("chips");
  chipRow.innerHTML = "";
  (CHIPS[state.mode] || CHIPS.charts).forEach(txt => {
    const btn = document.createElement("button");
    btn.className = "chip";
    btn.textContent = txt;
    btn.onclick = () => sendChat(txt);
    chipRow.appendChild(btn);
  });
}

function addUserBubble(txt) {
  const d = document.createElement("div");
  d.className = "msg-user";
  d.textContent = txt;
  feed.appendChild(d);
  feed.scrollTop = feed.scrollHeight;
}

function addAiBubble(txt, ctx) {
  const r = document.createElement("div");
  r.className = "msg-ai-row";
  r.innerHTML = `
    <div class="msg-avatar"><img src="/free-icon-wizard-2332801.png" alt="Oracul" /></div>
    <div class="msg-ai">
      ${esc(txt)}
      <div class="msg-ctx">Контекст: ${esc(ctx)}</div>
    </div>`;
  feed.appendChild(r);
  feed.scrollTop = feed.scrollHeight;
}

document.getElementById("clearBtn").onclick = () => feed.querySelectorAll(".msg-user, .msg-ai-row").forEach(n => n.remove());

async function sendChat(forcedText) {
  if (isShowingCurrent()) return;

  const text = (forcedText || qInput.value).trim();
  if (!text) return;
  if (!forcedText) qInput.value = "";

  const ch = currentChart();
  if (!ch) return;

  addUserBubble(text);

  let payloadChart = ch;
  let ctxText = `${ch.name} · ${ch.input.date.split("-").reverse().join(".")} (${ch.input.city})`;

  if (state.mode === "synastry") {
    const a = state.charts.find(x => x.id === state.syn1) || ch;
    const b = state.charts.find(x => x.id === state.syn2) || state.charts[1] || ch;
    payloadChart = { person1: a, person2: b };
    ctxText = `Синастрия: ${a.name} + ${b.name}`;
  } else if (state.mode === "tarot") {
    payloadChart = { chart: ch, tarotCard: state.tarot };
    ctxText = `Аркан Таро (${state.tarot.name}) · ${ch.name}`;
  }

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, mode: state.mode, chartData: payloadChart })
    });
    const data = await res.json();
    addAiBubble(data.reply || "Нет ответа.", ctxText);
  } catch (e) {
    addAiBubble("Нет связи с сервером.", ctxText);
  }
}

document.getElementById("sendBtn").onclick = () => sendChat();
qInput.addEventListener("keydown", e => { if (e.key === "Enter") sendChat(); });

async function loadDailyChart() {
  const now = new Date();
  const msk = new Date(now.getTime() + (now.getTimezoneOffset() + 180) * 60000);
  const y = msk.getFullYear(), m = String(msk.getMonth() + 1).padStart(2, "0"), d = String(msk.getDate()).padStart(2, "0");
  const hh = String(msk.getHours()).padStart(2, "0"), mm = String(msk.getMinutes()).padStart(2, "0");
  try {
    state.dailyMsk = await apiChart({ name: "Текущее", date: `${y}-${m}-${d}`, time: `${hh}:${mm}`, city: "Москва" });
  } catch (e) {
    document.getElementById("topSub").textContent = e.message;
  }
}

(async function boot() {
  renderLists();
  refreshUI();
  if (!state.charts.length) {
    await loadDailyChart();
    renderLists();
    refreshUI();
  }
})();

