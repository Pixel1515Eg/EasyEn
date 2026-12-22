  const TOPICS = Object.keys(WORDS);
  const ALL = [];   // общий список слов: {en, ru, topic}
  TOPICS.forEach((t) => WORDS[t].split("; ").forEach((p) => { const [en, ru] = p.split("|"); ALL.push({ en, ru, topic: t }); }));

  // Свои слова, которые пользователь добавил сам (хранятся в браузере)
  // Всё, что читаем из localStorage, считаем недоверенным: проверяем форму, тип и длину
  const MAX_CUSTOM = 5000;
  let custom = [];
  try {
    const raw = JSON.parse(localStorage.getItem("el:custom") || "[]");
    if (Array.isArray(raw)) {
      custom = raw
        .filter((w) => Array.isArray(w) && typeof w[0] === "string" && typeof w[1] === "string" && w[0].trim() && w[1].trim())
        .map((w) => [w[0].trim().slice(0, 60), w[1].trim().slice(0, 120)])
        .slice(0, MAX_CUSTOM);
    }
  } catch (e) {}
  if (custom.length) {
    TOPICS.push("Мои слова");
    custom.forEach((w) => ALL.push({ en: w[0], ru: w[1], topic: "Мои слова" }));
  }

  /* ---------- 8б. Группы тем грамматики (числа — номера уроков в списке LESSONS, начиная с 0) ---------- */
  const GROUPS = [
  {
    name: "Основы предложения",
    items: [
      0, 7, 17, 44, 43, 62,
      78, 79, 80, 81, 82, 96, 97, 108
    ]
  },
  {
    name: "Времена",
    items: [
      2, 3, 50, 4, 51, 20, 5, 52, 11, 33, 12, 21, 22, 36, 34, 35,
      64, 65, 66, 67
    ]
  },
  {
    name: "Страдательный залог",
    items: [
      14, 37, 38,
      71, 86
    ]
  },
  {
    name: "Условные предложения и wish",
    items: [
      13, 24, 48, 29,
      90, 91, 92, 93, 94, 95
    ]
  },
  {
    name: "Модальные глаголы",
    items: [
      9, 25, 60, 61,
      74, 75, 76, 77
    ]
  },
  {
    name: "Косвенная речь и придаточные",
    items: [
      23, 19, 41, 47,
      68, 69, 70, 83, 84
    ]
  },
  {
    name: "Существительные, артикли, местоимения",
    items: [
      1, 32, 6, 15, 55, 45, 18, 27, 42,
      98, 99, 100, 101
    ]
  },
  {
    name: "Прилагательные и наречия",
    items: [
      8, 53, 26, 28, 40, 49,
      102, 103, 104, 105, 106, 107
    ]
  },
  {
    name: "Формы глагола",
    items: [
      16, 39, 59,
      72, 73, 85, 87, 88, 89
    ]
  },
  {
    name: "Предлоги",
    items: [
      10, 31, 54, 58
    ]
  },
  {
    name: "Слова и сочетания",
    items: [
      30, 46, 56, 57, 63
    ]
  }
];

  /* ---------- 10. Мелкие помощники ---------- */
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Сохранение прогресса в браузере (если браузер не разрешает, всё просто работает без сохранения)
  let known = new Set(), best = Object.create(null);   // Object.create(null): у объекта нет прототипа
  let quizzesDone = 0;
try {
  const s = JSON.parse(localStorage.getItem("el:stats") || "{}");
  if (s && Number.isInteger(s.quizzesDone) && s.quizzesDone >= 0) quizzesDone = s.quizzesDone;
} catch (e) {}

function saveStats() {
  try { localStorage.setItem("el:stats", JSON.stringify({ quizzesDone })); } catch (e) {}
  syncProgressToSupabase();
}
  try {
    const k = JSON.parse(localStorage.getItem("el:known") || "[]");
    if (Array.isArray(k)) known = new Set(k.filter((x) => typeof x === "string" && x.length <= 60).slice(0, 10000));
    const b = JSON.parse(localStorage.getItem("el:best") || "{}");
    if (b && typeof b === "object") {
      Object.keys(b).forEach((key) => { if (Number.isInteger(b[key]) && b[key] >= 0 && b[key] <= 10) best[key] = b[key]; });
    }
  } catch (e) {}

  // «Для повторения»: слова, которые пользователь сам отметил (берём только существующие слова)
  const REVIEW = "Для повторения";
  const VIEWED = "Просмотренные";
  const validWords = new Set(ALL.map((w) => w.en));
  let review = new Set();
  try {
    const r = JSON.parse(localStorage.getItem("el:review") || "[]");
    if (Array.isArray(r)) review = new Set(r.filter((x) => typeof x === "string" && validWords.has(x)).slice(0, 10000));
  } catch (e) {}

  let learned = new Set();
try {
  const l = JSON.parse(localStorage.getItem("el:learned") || "[]");
  if (Array.isArray(l)) learned = new Set(l.filter((x) => typeof x === "string" && validWords.has(x)).slice(0, 10000));
} catch (e) {}

  // Прогресс для достижения с огоньком. Все данные остаются в браузере.
  const FLAME_KEY = "el:flame";
  let viewedWords = new Set();
  let readLessons = new Set();
  let passedGrammar = new Set();
  let passedWordsQuiz = false;

  try {
    const flame = JSON.parse(localStorage.getItem(FLAME_KEY) || "{}");
    if (flame && typeof flame === "object") {
      if (Array.isArray(flame.viewedWords)) viewedWords = new Set(flame.viewedWords.filter((x) => typeof x === "string" && x.length <= 60).slice(0, 30000));
      if (Array.isArray(flame.readLessons)) readLessons = new Set(flame.readLessons.filter((x) => Number.isInteger(x) && x >= 0 && x < LESSONS.length));
      if (Array.isArray(flame.passedGrammar)) passedGrammar = new Set(flame.passedGrammar.filter((x) => Number.isInteger(x) && x >= 0 && x < LESSONS.length));
      passedWordsQuiz = flame.passedWordsQuiz === true;
    }
  } catch (e) {}

 

  /* ---------- Огонёк учёбы: серия дней (условия сбрасываются раз в сутки) ---------- */
  const STREAK_KEY = "el:streak";
  const DAILY_KEY = "el:daily";

  function todayStr() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function yesterdayStr() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  // Серия дней
  let streak = { count: 0, last: "" };
  try {
    const s = JSON.parse(localStorage.getItem(STREAK_KEY) || "{}");
    if (s && Number.isInteger(s.count) && s.count >= 0 && typeof s.last === "string") {
      streak = { count: s.count, last: s.last };
    }
  } catch (e) {}

  function saveStreak() {
    try { localStorage.setItem(STREAK_KEY, JSON.stringify(streak)); } catch (e) {}
  }

  // Дневные счётчики: сбрасываются при смене даты
  let daily = { date: "", viewed: [], learned: [], grammar: [], quiz: false };

  try {
    const d = JSON.parse(localStorage.getItem(DAILY_KEY) || "{}");
    if (d && typeof d === "object") {
      daily = {
        date: typeof d.date === "string" ? d.date : "",
        viewed: Array.isArray(d.viewed) ? d.viewed.filter((x) => typeof x === "string").slice(0, 30000) : [],
        learned: Array.isArray(d.learned) ? d.learned.filter((x) => typeof x === "string").slice(0, 30000) : [],
        grammar: Array.isArray(d.grammar) ? d.grammar.filter((x) => Number.isInteger(x)).slice(0, 1000) : [],
        quiz: d.quiz === true
      };
    }
  } catch (e) {}

  function saveDaily() {
    try { localStorage.setItem(DAILY_KEY, JSON.stringify(daily)); } catch (e) {}
  }

  function resetDailyIfNeeded() {
    const today = todayStr();
    if (daily.date !== today) {
      daily = { date: today, viewed: [], learned: [], grammar: [], quiz: false };
      saveDaily();
    }
  }

  function dailyConditionsMet() {
    resetDailyIfNeeded();
    return daily.viewed.length >= 20 &&
           daily.learned.length >= 10 &&
           daily.grammar.length >= 2 &&
           daily.quiz === true;
  }

  // Совместимость: старое имя функции
  function flameConditionsMet() {
    return dailyConditionsMet();
  }

  function updateStreak() {
    resetDailyIfNeeded();
    const today = todayStr();
    const met = dailyConditionsMet();

    if (met && streak.last !== today) {
      if (streak.last === yesterdayStr()) streak.count = Math.max(0, streak.count) + 1;
      else streak.count = 1;
      streak.last = today;
      saveStreak();
    }

    if (!met && streak.last !== today && streak.last !== yesterdayStr()) {
      if (streak.count !== 0 || streak.last !== "") {
        streak = { count: 0, last: "" };
        saveStreak();
      }
    }
  }

  // Кнопка-огонёк
  const flameBox = document.createElement("button");
  flameBox.type = "button";
  flameBox.className = "flame-progress";
  flameBox.setAttribute("aria-label", "Огонёк учёбы: условия и серия дней");
  flameBox.innerHTML = '<span class="flame-icon" aria-hidden="true">🔥</span><span class="flame-count"></span>';

  // Модальное окно с условиями
  const flameModal = document.createElement("div");
  flameModal.className = "flame-modal";
  flameModal.hidden = true;
  flameModal.innerHTML =
    '<div class="flame-modal-backdrop"></div>' +
    '<div class="flame-modal-card" role="dialog" aria-modal="true" aria-labelledby="flameModalTitle">' +
      '<button type="button" class="flame-modal-close" aria-label="Закрыть">✕</button>' +
      '<h2 class="flame-modal-title" id="flameModalTitle">Огонёк учёбы</h2>' +
      '<p class="flame-modal-lead">Занимайся каждый день. День засчитывается, когда выполнены все условия. Пропустил день — серия сбрасывается. Условия нужно выполнить заново каждый день.</p>' +
      '<ul class="flame-modal-list">' +
        '<li data-cond="words">Посмотреть перевод 20 слов</li>' +
        '<li data-cond="learned">Выучить 10 слов через повторение</li>' +
        '<li data-cond="grammar">Пройти 2 темы грамматики</li>' +
        '<li data-cond="quiz">Сдать тест по словам (≥8 из 10)</li>' +
      '</ul>' +
      '<div class="flame-modal-streak"></div>' +
    '</div>';

  document.body.appendChild(flameModal);

  const headerWrap = document.querySelector("header.top .wrap");
  if (headerWrap) headerWrap.insertBefore(flameBox, headerWrap.querySelector("nav"));

  function updateFlame() {
    updateStreak();

    const active = streak.count > 0;
    flameBox.classList.toggle("is-lit", active);

    const icon = flameBox.querySelector(".flame-icon");
    const num = flameBox.querySelector(".flame-count");
    if (icon) icon.textContent = "🔥";
    if (num) num.textContent = active ? String(streak.count) : "";

    const modalStreak = flameModal.querySelector(".flame-modal-streak");
    if (modalStreak) {
      modalStreak.textContent = active
        ? "Текущая серия: " + streak.count + " " + (streak.count === 1 ? "день" : (streak.count < 5 ? "дня" : "дней"))
        : "Серия пока не начата — выполни условия сегодня.";
    }

    resetDailyIfNeeded();
    const cond = {
      words: daily.viewed.length >= 20,
      learned: daily.learned.length >= 10,
      grammar: daily.grammar.length >= 2,
      quiz: daily.quiz
    };

    flameModal.querySelectorAll(".flame-modal-list li").forEach((li) => {
      const key = li.dataset.cond;
      const ok = !!cond[key];
      li.classList.toggle("ok", ok);
      li.setAttribute("data-state", ok ? "ok" : "todo");
    });

    renderGoalsAndAch();
  }

  function openFlameModal() {
    flameModal.hidden = false;
    document.body.classList.add("modal-open");
    const closeBtn = flameModal.querySelector(".flame-modal-close");
    if (closeBtn) closeBtn.focus();
  }

  function closeFlameModal() {
    flameModal.hidden = true;
    document.body.classList.remove("modal-open");
  }

  flameBox.addEventListener("click", openFlameModal);

  flameModal.addEventListener("click", (e) => {
    if (e.target.closest(".flame-modal-close") || e.target.classList.contains("flame-modal-backdrop")) {
      closeFlameModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !flameModal.hidden) closeFlameModal();
  });

  function saveFlame() {
    try {
      localStorage.setItem(FLAME_KEY, JSON.stringify({
        viewedWords: [...viewedWords],
        readLessons: [...readLessons],
        passedGrammar: [...passedGrammar],
        passedWordsQuiz
      }));
    } catch (e) {}
    updateFlame();
    syncProgressToSupabase();
  }

  function save() {
    try {
      localStorage.setItem("el:known", JSON.stringify([...known]));
      localStorage.setItem("el:best", JSON.stringify(best));
      localStorage.setItem("el:review", JSON.stringify([...review]));
      localStorage.setItem("el:learned", JSON.stringify([...learned]));
    } catch (e) {}
    updateFlame();
    syncProgressToSupabase();
  }

  function speak(text) {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text).replace(/^to /, "").slice(0, 100));
    u.lang = "en-US"; u.rate = 0.9;
    speechSynthesis.speak(u);
  }

  /* ---------- 11. Переключение разделов по адресу #words, #grammar, #practice ---------- */
  const VIEWS = ["words", "grammar", "practice", "goals"];
  function route() {
    const name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "words";
    VIEWS.forEach((v) => { $(v).hidden = v !== name; });

    document.querySelectorAll("nav a").forEach((a) => {
      if (a.dataset.tab === name) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });

    window.scrollTo(0, 0);
  }

  window.addEventListener("hashchange", route);

  /* ---------- 12. Раздел «Слова» (пачки по 20, счётчик по всей теме) ---------- */
  const WORD_BATCH = 20;

  let wTopic = "Все";
  let wPool = [];         // все индексы темы
  let wOrder = [];        // текущая загруженная пачка (до 20)
  let wLoadedBefore = 0;  // сколько слов было загружено до текущей пачки
  let wPos = 0;           // позиция внутри текущей пачки
  let wBusy = false;
  let wLoadedAll = false;

  const wordsOf = (t) => ALL.map((_, i) => i).filter((i) =>
    t === "Все" ||
    (t === REVIEW ? review.has(ALL[i].en) :
     t === VIEWED ? viewedWords.has(ALL[i].en) :
     ALL[i].topic === t)
  );

  const scene = $("wScene"), wCard = $("wCard");

  function wGlobalNum() {
    return wLoadedBefore + wPos + 1;
  }

  function wLoadBatch() {
    if (wLoadedAll) return false;
    const start = wLoadedBefore + wOrder.length;
    const batch = wPool.slice(start, start + WORD_BATCH);
    if (!batch.length) { wLoadedAll = true; return false; }
    wOrder = wOrder.concat(batch);
    if (wLoadedBefore + wOrder.length >= wPool.length) wLoadedAll = true;
    return true;
  }

  // Кеш количества выученных в теме, чтобы не гонять 10к на каждый рендер
  let wKnownCount = 0;
  function recalcKnownCount() {
    wKnownCount = 0;
    for (let i = 0; i < wPool.length; i++) {
      if (known.has(ALL[wPool[i]].en)) wKnownCount++;
    }
  }

  function wRender() {
    if (!wOrder.length) return;
    const w = ALL[wOrder[wPos]];

    // Возвращаем карточку лицевой стороной мгновенно, без анимации
    wCard.style.transition = "none";
    wCard.classList.remove("flipped");
    void wCard.offsetWidth;
    wCard.style.transition = "";

    $("wTag").textContent = w.topic;
    $("wEn").textContent = w.en;
    $("wRu").textContent = w.ru;
    $("wReview").textContent = review.has(w.en) ? "Убрать из повторения" : "В повторение";
    $("wInfo").textContent = "";

    const total = wPool.length;
    const k = wKnownCount;

    $("wPos").textContent = "Слово " + wGlobalNum() + " из " + total;
    $("wKnown").textContent = "Знаю: " + k + " из " + total;
    $("wBar").style.width = (total ? (k / total * 100) : 0) + "%";
  }

  function wGo(step) {
    if (!wOrder.length) return;

    // Вперёд: дошли до конца пачки — грузим следующую
    if (step > 0 && wPos === wOrder.length - 1) {
      if (!wLoadedAll) {
        wLoadedBefore += wOrder.length;
        wOrder = [];
        wLoadBatch();
        wPos = 0;
      } else {
        wPos = 0; // всё загружено — по кругу
      }
    } else if (step < 0 && wPos === 0) {
      // Назад с начала пачки: грузим предыдущую пачку
      if (wLoadedBefore > 0) {
        wLoadedBefore = Math.max(0, wLoadedBefore - WORD_BATCH);
        wOrder = wPool.slice(wLoadedBefore, wLoadedBefore + WORD_BATCH);
        wPos = wOrder.length - 1;
      } else {
        wPos = wOrder.length - 1;
      }
    } else {
      wPos += step;
      // Если пачка ещё не добита и в ней меньше 20 — можно не трогать
    }

    if (!reduceMotion()) {
      scene.classList.remove("slide");
      void scene.offsetWidth;
      scene.classList.add("slide");
      setTimeout(() => scene.classList.remove("slide"), 350);
    }

    wRender();
  }

  function wTopicSet(t) {
    const pool = wordsOf(t);

    if (!pool.length) {
      $("wInfo").textContent = "В теме «" + t + "» пока нет слов. Нажимай «В повторение» на карточках.";
      $("wSelect").value = wTopic;
      return;
    }

    wTopic = t;
    wPool = pool;
    wOrder = [];
    wLoadedBefore = 0;
    wPos = 0;
    wLoadedAll = false;

    wLoadBatch(); // первая пачка — 20
    recalcKnownCount();

    $("wSelect").value = t;
    refreshViewed();
    wRender();
  }

  ["Все", REVIEW, VIEWED].concat(TOPICS).forEach((t) => {
    const o = document.createElement("option");
    o.value = t;
    o.textContent = t + " (" + wordsOf(t).length + ")";
    $("wSelect").appendChild(o);
  });

  function refreshReview() {
    const o = [...$("wSelect").options].find((x) => x.value === REVIEW);
    if (o) o.textContent = REVIEW + " (" + review.size + ")";
  }

  function refreshViewed() {
    const o = [...$("wSelect").options].find((x) => x.value === VIEWED);
    if (o) o.textContent = VIEWED + " (" + wordsOf(VIEWED).length + ")";
  }

  $("wSelect").addEventListener("change", () => wTopicSet($("wSelect").value));

  wCard.addEventListener("click", () => {
    wCard.classList.toggle("flipped");

    if (wCard.classList.contains("flipped")) {
      const en = ALL[wOrder[wPos]].en;
      if (!viewedWords.has(en)) {
        viewedWords.add(en);
        resetDailyIfNeeded();
        if (!daily.viewed.includes(en)) {
          daily.viewed.push(en);
          saveDaily();
        }
        saveFlame();
        refreshViewed();
      }
    }
  });

  $("wPrev").addEventListener("click", () => wGo(-1));
  $("wNext").addEventListener("click", () => { if (!wBusy) wGo(1); });
  $("wSpeak").addEventListener("click", () => speak(ALL[wOrder[wPos]].en));

  $("wAgain").addEventListener("click", () => {
    const en = ALL[wOrder[wPos]].en;

    known.delete(en);
    learned.delete(en);

    if (!review.has(en)) {
      review.add(en);
      refreshReview();
    }

    save();
    wGo(1);
  });

   $("wShuffle").addEventListener("click", () => {
    if (!wPool.length) return;

    // Берём случайные 20 слов из всей темы, если слов в теме больше 20
    if (wPool.length > WORD_BATCH) {
      wOrder = shuffle(wPool).slice(0, WORD_BATCH);
      wLoadedBefore = 0; // при случайном выборе глобальный номер будет 1..20
      wLoadedAll = false;
    } else {
      wOrder = shuffle(wOrder);
      wLoadedBefore = 0;
      wPos = 0;
    }

    wPos = 0;
    wRender();
  });

  $("wReview").addEventListener("click", () => {
    const en = ALL[wOrder[wPos]].en;
    learned.delete(en);

    if (review.has(en)) {
      review.delete(en);
      save();
      refreshReview();

      if (wTopic === REVIEW) {
        wOrder.splice(wPos, 1);
        wPool = wPool.filter((i) => ALL[i].en !== en);
        recalcKnownCount();

        if (!wOrder.length) {
          if (!wLoadedAll) {
            wLoadedBefore = Math.max(0, wLoadedBefore - WORD_BATCH);
            wOrder = [];
            wLoadBatch();
          }
          if (!wOrder.length) {
            wTopicSet("Все");
            $("wInfo").textContent = "В «Для повторения» больше нет слов.";
            return;
          }
        }

        wPos = wPos % wOrder.length;
        wRender();
      }

      $("wInfo").textContent = "Убрано из «Для повторения»: " + en;
    } else {
      review.add(en);
      save();
      refreshReview();
      $("wInfo").textContent = "Добавлено в «Для повторения»: " + en;
    }

    $("wReview").textContent =
      review.has(ALL[wOrder[wPos]].en) ? "Убрать из повторения" : "В повторение";
  });

  $("wKnow").addEventListener("click", () => {
    if (wBusy) return;
    wBusy = true;

    const en = ALL[wOrder[wPos]].en;

    if (wTopic === REVIEW && review.has(en)) {
      learned.add(en);
      resetDailyIfNeeded();
      if (!daily.learned.includes(en)) {
        daily.learned.push(en);
        saveDaily();
      }
      review.delete(en);
      refreshReview();
    }

    if (!known.has(en)) {
      known.add(en);
      wKnownCount++;
    }
    save();

    if (!reduceMotion()) scene.classList.add("celebrate");

    setTimeout(() => {
      scene.classList.remove("celebrate");

      if (wTopic === REVIEW) {
        wOrder = wOrder.filter((i) => ALL[i].en !== en);
        wPool = wPool.filter((i) => ALL[i].en !== en);
        recalcKnownCount();

        if (!wOrder.length) {
          if (!wLoadedAll) {
            wLoadedBefore = Math.max(0, wLoadedBefore - WORD_BATCH);
            wOrder = [];
            wLoadBatch();
          }
          if (!wOrder.length) {
            wTopicSet("Все");
            wBusy = false;
            return;
          }
        }

        wPos = wPos % wOrder.length;
        wRender();
      } else {
        wGo(1);
      }

      wBusy = false;
    }, reduceMotion() ? 0 : 450);
  });

  document.addEventListener("keydown", (e) => {
    if ($("words").hidden || e.target.tagName === "SELECT") return;
    if (e.key === "ArrowRight") wGo(1);
    if (e.key === "ArrowLeft") wGo(-1);
  });

  /* ---------- 12б. Свои слова ---------- */
  $("cInfo").textContent = custom.length ? "Сейчас добавлено своих слов: " + custom.length : "";

  $("cAdd").addEventListener("click", () => {
    const added = [];

    $("cText").value.split("\n").slice(0, 3000).forEach((line) => {
      const parts = line.split(/\s+[-–—]\s+|\||\t/)
        .map((x) => x.replace(/[\u0000-\u001f\u007f]/g, "").trim());

      if (parts.length >= 2 && parts[0] && parts[1]) {
        added.push([parts[0].slice(0, 60), parts.slice(1).join(" - ").slice(0, 120)]);
      }
    });

    if (custom.length + added.length > MAX_CUSTOM) {
      $("cInfo").textContent = "Слишком много слов: можно хранить не больше " + MAX_CUSTOM + ".";
      return;
    }

    if (!added.length) {
      $("cInfo").textContent = "Не нашёл ни одной пары. Пиши так: apple - яблоко";
      return;
    }

    try {
      localStorage.setItem("el:custom", JSON.stringify(custom.concat(added)));
    } catch (e) {
      $("cInfo").textContent = "Браузер не даёт сохранить слова.";
      return;
    }

    location.reload();
  });

  $("cClear").addEventListener("click", () => {
    try { localStorage.removeItem("el:custom"); } catch (e) {}
    location.reload();
  });
    /* ---------- 13. Раздел «Грамматика» ---------- */
  // Один урок: раскрывающийся блок (номер в названии не пишем: у каждой группы свой порядок).
  const lessonHtml = (i) => {
    const l = LESSONS[i];

    return (
      '<details id="lesson' + i + '"><summary>' + esc(l.t) + '</summary><div class="lesson">' +
      "<p>" + esc(l.intro) + "</p><ul>" +
      l.rules.map((r) => "<li>" + esc(r) + "</li>").join("") +
      "</ul>" +
      '<div class="ex">' +
      l.ex.map((e) => "<div><b>" + esc(e[0]) + "</b><span>" + esc(e[1]) + "</span></div>").join("") +
      "</div>" +
      '<div class="tip"><b>Частая ошибка.</b> ' + esc(l.tip) + "</div>" +
      '<button class="btn main" data-lesson="' + i + '">Потренировать эту тему</button></div></details>'
    );
  };

  // Показывает все группы или одну выбранную.
  function renderGrammar(group) {
    $("gList").innerHTML = GROUPS.filter((g) => group === "Все" || g.name === group).map((g) =>
      '<h2 class="gh">' + esc(g.name) + " <span>" + g.items.length + "</span></h2>" +
      g.items.map(lessonHtml).join("")
    ).join("");
  }

  ["Все"].concat(GROUPS.map((g) => g.name)).forEach((name) => {
    const b = document.createElement("button");
    b.className = "chip";
    b.textContent = name;

    b.addEventListener("click", () => {
      [...$("gChips").children].forEach((c) => c.setAttribute("aria-pressed", c === b));
      renderGrammar(name);
    });

    $("gChips").appendChild(b);
  });

  $("gChips").firstChild.setAttribute("aria-pressed", "true");
  renderGrammar("Все");

  $("gList").addEventListener("click", (e) => {
    // Считаем тему прочитанной, когда пользователь раскрывает её.
    const summary = e.target.closest("summary");

    if (summary) {
      const details = summary.closest("details[id^='lesson']");
      const match = details && details.id.match(/^lesson(\d+)$/);

      if (match) {
        readLessons.add(Number(match[1]));
        saveFlame();
      }
    }

    const b = e.target.closest("[data-lesson]");
    if (!b) return;

    setMode("grammar");
    $("pTopic").value = b.dataset.lesson;
    location.hash = "#practice";
  });

  /* ---------- 14. Раздел «Задания» ---------- */
  let mode = "grammar", run = null;

  function setMode(m) {
    mode = m;
    run = null;

    $("mGrammar").setAttribute("aria-pressed", m === "grammar");
    $("mWords").setAttribute("aria-pressed", m === "words");

    const opts = m === "grammar"
      ? ['<option value="all">Все темы</option>'].concat(GROUPS.map((g, gi) =>
          '<optgroup label="' + esc(g.name) + '"><option value="g' + gi + '">Вся группа: ' +
          esc(g.name) + "</option>" +
          g.items.map((i) => '<option value="' + i + '">' + esc(LESSONS[i].t) + "</option>").join("") +
          "</optgroup>"
        ))
      : [
          '<option value="all">Все темы</option>',
          '<option value="' + esc(REVIEW) + '">' + esc(REVIEW) + " (" + review.size + ")</option>"
        ].concat(TOPICS.map((t) =>
          '<option value="' + esc(t) + '">' + esc(t) + "</option>"
        ));

    $("pTopic").innerHTML = opts.join("");
    $("pSetup").hidden = false;
    $("pQuiz").hidden = true;
    showBest();
  }

  function bestKey() {
    return mode + ":" + $("pTopic").value;
  }

  function showBest() {
    const b = best[bestKey()];
    $("pBest").textContent = b === undefined ? "" : "Твой лучший результат в этой теме: " + b + " из 10";
  }

  $("pTopic").addEventListener("change", showBest);
  $("mGrammar").addEventListener("click", () => setMode("grammar"));
  $("mWords").addEventListener("click", () => setMode("words"));

    function buildGrammar(topic) {
    let pool;

    if (topic === "all") {
      pool = GQ;
    } else if (/^g\d+$/.test(topic)) {
      const g = GROUPS[Number(topic.slice(1))];
      const set = new Set(g ? g.items : []);
      pool = GQ.filter((q) => set.has(q[0]));
    } else {
      pool = GQ.filter((q) => q[0] === Number(topic));
    }

    // Если для конкретной темы вопросов нет — берём все вопросы,
    // чтобы раунд запускался и не падал с ошибкой.
    if (!pool || !pool.length) {
      pool = GQ;
    }

    const limit = topic === "all" || /^g\d+$/.test(topic) ? 10 : 3;

    return shuffle(pool).slice(0, limit).map((q) => ({
      text: q[1],
      grammar: true,
      expl: q[4],
      lesson: q[0],
      opts: shuffle(q[2].map((t, i) => ({ t, ok: i === q[3] })))
    }));
  }

  function buildWords(topic) {
    const pool = ALL.filter((w) =>
      topic === "all" || (topic === REVIEW ? review.has(w.en) : w.topic === topic)
    );

    const base = pool.length >= 4 ? pool : ALL;

    return shuffle(pool).slice(0, 10).map((w) => {
      const toRu = Math.random() < 0.5;
      const wrong = shuffle(base.filter((x) => x.en !== w.en)).slice(0, 3);

      return {
        text: toRu ? "Как переводится «" + w.en + "»?" : "Как по-английски «" + w.ru + "»?",
        speakWord: w.en,
        en: w.en,
        expl: w.en + " — " + w.ru,
        opts: shuffle(
          [{ t: toRu ? w.ru : w.en, ok: true }].concat(
            wrong.map((x) => ({ t: toRu ? x.ru : x.en, ok: false }))
          )
        )
      };
    });
  }

  $("pStart").addEventListener("click", () => {
    const topic = $("pTopic").value;
    const qs = mode === "grammar" ? buildGrammar(topic) : buildWords(topic);

    if (!qs.length) {
      $("pBest").textContent = topic === REVIEW
        ? "В «Для повторения» пока нет слов. Нажимай «В повторение» на карточках."
        : "В этой теме пока нет вопросов.";
      return;
    }

    run = { qs, i: 0, score: 0, wrong: [], key: bestKey() };
    $("pSetup").hidden = true;
    $("pQuiz").hidden = false;
    ask();
  });

  function ask() {
    const q = run.qs[run.i];
    const prompt = esc(q.text).replace("___", '<span class="blank">_____</span>');

    $("pQuiz").innerHTML =
      '<div class="qmeta"><span>Вопрос ' + (run.i + 1) + " из " + run.qs.length +
      "</span><span>Верно: " + run.score + "</span></div>" +
      '<div class="prompt">' + prompt + "</div>" +
      '<div class="opts">' +
      q.opts.map((o, k) => '<button class="opt" data-k="' + k + '">' + esc(o.t) + "</button>").join("") +
      "</div>" +
      '<div id="pFb" hidden></div>';

    $("pQuiz").querySelectorAll(".opt").forEach((b) =>
      b.addEventListener("click", () => answer(Number(b.dataset.k)))
    );
  }

  function answer(k) {
    const q = run.qs[run.i];
    const good = q.opts[k].ok;

    document.querySelectorAll(".opt").forEach((b, j) => {
      b.disabled = true;
      if (q.opts[j].ok) b.classList.add("ok");
      else if (j === k) b.classList.add("bad");
    });

    if (good) run.score++;
    else run.wrong.push(q);

    const last = run.i === run.qs.length - 1;
    const fb = $("pFb");

    fb.hidden = false;
    fb.className = "fb " + (good ? "ok" : "bad");
    fb.innerHTML =
      "<b>" + (good ? "Верно!" : "Неверно.") + "</b> " + esc(q.expl) +
      '<div class="controls">' +
      (q.speakWord ? '<button class="btn" id="pSay">Озвучить</button>' : "") +
      '<button class="btn main" id="pNext">' + (last ? "Результат" : "Дальше") + "</button></div>";

    if (q.speakWord) $("pSay").addEventListener("click", () => speak(q.speakWord));

    $("pNext").addEventListener("click", () => {
      run.i++;
      if (run.i < run.qs.length) ask();
      else finish();
    });

    $("pNext").focus();
  }

  function finish() {
    quizzesDone++;
    saveStats();
    const n = run.qs.length;
    const s = run.score;

    // Грамматика: засчитываем только 3 правильных ответа в одной прочитанной теме.
    if (mode === "grammar" && n === 3 && s === 3) {
      const lessonId = Number(run.key.slice("grammar:".length));
      const sameLesson = Number.isInteger(lessonId) &&
        run.qs.every((q) => q.lesson === lessonId);

            if (sameLesson && readLessons.has(lessonId)) {
        passedGrammar.add(lessonId);
        resetDailyIfNeeded();
        if (!daily.grammar.includes(lessonId)) {
          daily.grammar.push(lessonId);
          saveDaily();
        }
        saveFlame();
      }
    }

    // Слова: один раунд из 10 вопросов, минимум 8 правильных.
        if (mode === "words" && n === 10 && s >= 8) {
      passedWordsQuiz = true;
      resetDailyIfNeeded();
      daily.quiz = true;
      saveDaily();
      saveFlame();
    }

    if (best[run.key] === undefined || s > best[run.key]) {
      best[run.key] = s;
      save();
    }

    const msg = s >= 9
      ? "Отлично!"
      : s >= 7
        ? "Хорошо!"
        : s >= 5
          ? "Неплохо, но стоит повторить тему."
          : "Пока тяжело. Загляни в раздел " +
            (mode === "grammar" ? "«Грамматика»" : "«Слова»") +
            " и попробуй ещё раз.";

    const mistakes = run.wrong.length
      ? '<p><b>Над чем поработать:</b></p><ul class="review">' +
        run.wrong.map((q) => {
          const right = q.opts.find((o) => o.ok).t;
          return "<li>" +
            esc(q.text).replace("___", "<b>" + esc(right) + "</b>") +
            (q.grammar ? "" : " <b>" + esc(right) + "</b>") +
            "<br><span class=\"hint\">" + esc(q.expl) + "</span></li>";
        }).join("") +
        "</ul>"
      : "";

    $("pQuiz").innerHTML =
      '<div class="hint">Раунд завершён</div>' +
      '<div class="score">' + s + " из " + n + "</div>" +
      "<p>" + msg + "</p>" + mistakes +
      '<div class="controls">' +
      '<button class="btn main" id="pAgain">Ещё раз</button>' +
      '<button class="btn" id="pOther">Другая тема</button>' +
      (mode === "words" && run.wrong.length
        ? '<button class="btn" id="pToReview">Добавить ошибки в «Для повторения»</button>'
        : "") +
      '</div><div class="hint" id="pInfo"></div>';

    $("pAgain").addEventListener("click", () => $("pStart").click());
    $("pOther").addEventListener("click", () => setMode(mode));

    if ($("pToReview")) {
      $("pToReview").addEventListener("click", () => {
        run.wrong.forEach((q) => {
          if (q.en) review.add(q.en);
        });

        save();
        refreshReview();
        $("pToReview").disabled = true;
        $("pInfo").textContent = "Добавлено слов в «Для повторения»: " + run.wrong.length;
      });
    }
  }


     /* ---------- Кастомные цели пользователя ---------- */
  const CUSTOM_GOALS_KEY = "el:customGoals";
  const MAX_CUSTOM_GOALS = 20;

  const GOAL_TYPES = {
    learned: { label: "Выученные слова", cur: () => learned.size, defMax: 10 },
    viewed:  { label: "Просмотренные слова", cur: () => viewedWords.size, defMax: 20 },
    grammar: { label: "Темы грамматики", cur: () => passedGrammar.size, defMax: 2 },
    quiz:    { label: "Раунды заданий", cur: () => quizzesDone, defMax: 10 },
    streak:  { label: "Дней подряд", cur: () => streak.count, defMax: 7 },
    review:  { label: "Слов в повторении", cur: () => review.size, defMax: 10 }
  };

  let customGoals = [];
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_GOALS_KEY) || "[]");
    if (Array.isArray(raw)) {
      customGoals = raw
        .filter((g) => g && typeof g === "object" &&
          typeof g.id === "string" && g.id.length <= 40 &&
          typeof g.title === "string" && g.title.trim() &&
          typeof g.type === "string" && GOAL_TYPES[g.type] &&
          Number.isInteger(g.max) && g.max > 0 && g.max <= 100000)
        .map((g) => ({
          id: g.id,
          title: g.title.trim().slice(0, 60),
          type: g.type,
          max: g.max,
          start: Number.isInteger(g.start) && g.start >= 0 ? g.start : 0
        }))
        .slice(0, MAX_CUSTOM_GOALS);
    }
  } catch (e) {}

  function saveCustomGoals() {
    try { localStorage.setItem(CUSTOM_GOALS_KEY, JSON.stringify(customGoals)); } catch (e) {}
    syncProgressToSupabase();
  }

  // Одна кнопка «+ цель» рядом с огоньком
  const goalsBar = document.createElement("div");
  goalsBar.id = "customGoalsBar";
  goalsBar.className = "custom-goals-bar";
  goalsBar.setAttribute("aria-label", "Мои цели");

  const addGoalBtn = document.createElement("button");
  addGoalBtn.type = "button";
  addGoalBtn.className = "custom-goal-add";
  addGoalBtn.setAttribute("aria-label", "Открыть мои цели");
  addGoalBtn.textContent = "+ цель";
  goalsBar.appendChild(addGoalBtn);

  const flameParent = flameBox.parentNode;
  if (flameParent) {
    const navEl = flameParent.querySelector("nav");
    if (navEl) flameParent.insertBefore(goalsBar, navEl);
    else flameParent.appendChild(goalsBar);
  } else {
    document.body.appendChild(goalsBar);
  }

  // Модалка «Твои цели»: список + форма добавления
  const cgModal = document.createElement("div");
  cgModal.className = "cg-modal";
  cgModal.hidden = true;
  cgModal.innerHTML =
    '<div class="cg-modal-backdrop"></div>' +
    '<div class="cg-modal-card" role="dialog" aria-modal="true" aria-labelledby="cgModalTitle">' +
      '<button type="button" class="flame-modal-close" aria-label="Закрыть">✕</button>' +
      '<h2 class="cg-modal-title" id="cgModalTitle">Твои цели</h2>' +
      '<div id="cgList" class="cg-list"></div>' +
      '<div class="cg-divider"></div>' +
      '<h3 class="cg-subtitle">Новая цель</h3>' +
      '<div class="cg-field">' +
        '<label for="cgTitle">Название</label>' +
        '<input id="cgTitle" type="text" maxlength="60" placeholder="Например: выучить 50 слов">' +
      '</div>' +
      '<div class="cg-field">' +
        '<label for="cgType">Что считаем</label>' +
        '<select id="cgType">' +
          Object.keys(GOAL_TYPES).map((k) =>
            '<option value="' + k + '">' + esc(GOAL_TYPES[k].label) + "</option>"
          ).join("") +
        '</select>' +
      '</div>' +
      '<div class="cg-field">' +
        '<label for="cgMax">Целевое число</label>' +
        '<input id="cgMax" type="number" min="1" max="100000" value="10">' +
      '</div>' +
      '<div class="cg-error" id="cgError"></div>' +
      '<div class="cg-actions">' +
        '<button type="button" class="btn" id="cgCancel">Закрыть</button>' +
        '<button type="button" class="btn main" id="cgSave">Добавить цель</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(cgModal);

  function openGoalsModal() {
    $("cgTitle").value = "";
    $("cgType").value = "learned";
    $("cgMax").value = GOAL_TYPES.learned.defMax;
    $("cgError").textContent = "";
    renderCustomGoalsList();
    cgModal.hidden = false;
    document.body.classList.add("modal-open");
    $("cgTitle").focus();
  }

  function closeGoalsModal() {
    cgModal.hidden = true;
    document.body.classList.remove("modal-open");
  }

  addGoalBtn.addEventListener("click", openGoalsModal);

  cgModal.addEventListener("click", (e) => {
    if (e.target.closest(".flame-modal-close") ||
        e.target.classList.contains("cg-modal-backdrop")) {
      closeGoalsModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !cgModal.hidden) closeGoalsModal();
  });

  $("cgType").addEventListener("change", () => {
    const t = GOAL_TYPES[$("cgType").value];
    if (t) $("cgMax").value = t.defMax;
  });

  $("cgCancel").addEventListener("click", closeGoalsModal);

  $("cgSave").addEventListener("click", () => {
    const title = $("cgTitle").value.trim().slice(0, 60);
    const type = $("cgType").value;
    const max = parseInt($("cgMax").value, 10);

    if (!title) { $("cgError").textContent = "Введи название."; return; }
    if (!GOAL_TYPES[type]) { $("cgError").textContent = "Неизвестный тип."; return; }
    if (!Number.isInteger(max) || max < 1 || max > 100000) {
      $("cgError").textContent = "Число должно быть от 1 до 100000.";
      return;
    }
    if (customGoals.length >= MAX_CUSTOM_GOALS) {
      $("cgError").textContent = "Достигнут лимит целей (" + MAX_CUSTOM_GOALS + ").";
      return;
    }

        customGoals.push({
      id: "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title,
      type,
      max,
      start: GOAL_TYPES[type].cur()
    });
    saveCustomGoals();
    $("cgTitle").value = "";
    $("cgError").textContent = "";
    renderCustomGoalsList();
    renderCustomGoals();
  });

    // Список целей внутри модалки
  function renderCustomGoalsList() {
    const box = $("cgList");
    if (!box) return;

    if (!customGoals.length) {
      box.innerHTML = '<p class="cg-empty">Пока нет целей. Добавь первую ниже.</p>';
      return;
    }

    box.innerHTML = customGoals.map((g) => {
      const t = GOAL_TYPES[g.type];
      const total = t ? t.cur() : 0;
      const cur = Math.max(0, total - (g.start || 0));
      const capped = Math.min(cur, g.max);
      const pct = g.max ? Math.round((capped / g.max) * 100) : 0;
      const done = cur >= g.max;

      return (
        '<div class="cg-item' + (done ? " done" : "") + '">' +
          '<div class="cg-item-head">' +
            '<span class="cg-item-title">' + esc(g.title) + "</span>" +
            '<button type="button" class="cg-del" data-id="' + esc(g.id) + '" aria-label="Удалить цель">✕</button>' +
          "</div>" +
          '<div class="cg-item-bar"><div style="width:' + pct + '%"></div></div>' +
          '<div class="cg-item-num">' + capped + " из " + g.max + (done ? " · выполнено" : "") + "</div>" +
        "</div>"
      );
    }).join("");

    box.querySelectorAll(".cg-del").forEach((btn) => {
      btn.addEventListener("click", () => {
        customGoals = customGoals.filter((x) => x.id !== btn.dataset.id);
        saveCustomGoals();
        renderCustomGoalsList();
        renderCustomGoals();
      });
    });
  }

     function renderCustomGoals() {
    let hasActive = false;
    let allDone = false;

    if (customGoals.length > 0) {
      allDone = true;
      for (const g of customGoals) {
        const t = GOAL_TYPES[g.type];
        if (!t) continue;
        const cur = Math.max(0, t.cur() - (g.start || 0));
        if (cur >= g.max) {
          // цель выполнена
        } else {
          hasActive = true;
          allDone = false;
        }
      }
    }

    addGoalBtn.classList.toggle("has-active", hasActive);
    addGoalBtn.classList.toggle("all-done", !hasActive && allDone);

    if (!cgModal.hidden) renderCustomGoalsList();
  }

    // Обёртка updateFlame: пересчитываем кнопку «+ цель» при каждом обновлении прогресса
  const _origUpdateFlame = updateFlame;
  updateFlame = function () {
    _origUpdateFlame();
    renderCustomGoals();
  };

  renderCustomGoals();

  /* ---------- Цели и достижения ---------- */
/* ---------- Цели (пул из 36, показываем 6 невыполненных) ---------- */
const GOALS_WORDS = [
  { id: "w10",   title: "Выучить 10 слов",              cur: () => learned.size, max: 10 },
  { id: "w20",   title: "Выучить 20 слов",              cur: () => learned.size, max: 20 },
  { id: "w30",   title: "Выучить 30 слов",              cur: () => learned.size, max: 30 },
  { id: "w40",   title: "Выучить 40 слов",              cur: () => learned.size, max: 40 },
  { id: "w50",   title: "Выучить 50 слов",              cur: () => learned.size, max: 50 },
  { id: "w75",   title: "Выучить 75 слов",              cur: () => learned.size, max: 75 },
  { id: "w100",  title: "Выучить 100 слов",             cur: () => learned.size, max: 100 },
  { id: "w150",  title: "Выучить 150 слов",             cur: () => learned.size, max: 150 },
  { id: "w200",  title: "Выучить 200 слов",             cur: () => learned.size, max: 200 },
  { id: "w300",  title: "Выучить 300 слов",             cur: () => learned.size, max: 300 },
  { id: "w400",  title: "Выучить 400 слов",             cur: () => learned.size, max: 400 },
  { id: "w500",  title: "Выучить 500 слов",             cur: () => learned.size, max: 500 }
];

const GOALS_GRAMMAR = [
  { id: "g1",    title: "Пройти 1 тему грамматики",     cur: () => passedGrammar.size, max: 1 },
  { id: "g2",    title: "Пройти 2 темы грамматики",     cur: () => passedGrammar.size, max: 2 },
  { id: "g3",    title: "Пройти 3 темы грамматики",     cur: () => passedGrammar.size, max: 3 },
  { id: "g4",    title: "Пройти 4 темы грамматики",     cur: () => passedGrammar.size, max: 4 },
  { id: "g5",    title: "Пройти 5 тем грамматики",      cur: () => passedGrammar.size, max: 5 },
  { id: "g7",    title: "Пройти 7 тем грамматики",      cur: () => passedGrammar.size, max: 7 },
  { id: "g10",   title: "Пройти 10 тем грамматики",     cur: () => passedGrammar.size, max: 10 },
  { id: "g15",   title: "Пройти 15 тем грамматики",     cur: () => passedGrammar.size, max: 15 },
  { id: "g20",   title: "Пройти 20 тем грамматики",     cur: () => passedGrammar.size, max: 20 },
  { id: "g30",   title: "Пройти 30 тем грамматики",     cur: () => passedGrammar.size, max: 30 },
  { id: "g40",   title: "Пройти 40 тем грамматики",     cur: () => passedGrammar.size, max: 40 },
  { id: "g50",   title: "Пройти 50 тем грамматики",     cur: () => passedGrammar.size, max: 50 }
];

const GOALS_QUIZ = [
  { id: "q1",    title: "Выполнить 1 раунд заданий",    cur: () => quizzesDone, max: 1 },
  { id: "q3",    title: "Выполнить 3 раунда заданий",   cur: () => quizzesDone, max: 3 },
  { id: "q5",    title: "Выполнить 5 раундов заданий",  cur: () => quizzesDone, max: 5 },
  { id: "q10",   title: "Выполнить 10 раундов заданий", cur: () => quizzesDone, max: 10 },
  { id: "q15",   title: "Выполнить 15 раундов заданий", cur: () => quizzesDone, max: 15 },
  { id: "q20",   title: "Выполнить 20 раундов заданий", cur: () => quizzesDone, max: 20 },
  { id: "q30",   title: "Выполнить 30 раундов заданий", cur: () => quizzesDone, max: 30 },
  { id: "q40",   title: "Выполнить 40 раундов заданий", cur: () => quizzesDone, max: 40 },
  { id: "q50",   title: "Выполнить 50 раундов заданий", cur: () => quizzesDone, max: 50 },
  { id: "q75",   title: "Выполнить 75 раундов заданий", cur: () => quizzesDone, max: 75 },
  { id: "q100",  title: "Выполнить 100 раундов заданий", cur: () => quizzesDone, max: 100 },
  { id: "q150",  title: "Выполнить 150 раундов заданий", cur: () => quizzesDone, max: 150 }
]

const ACHIEVEMENTS = [
  // --- Слова (learned) ---
  { id: "first_word",   medal: "🥉", title: "Первое слово",           desc: "Выучить хотя бы одно слово",                         ok: () => learned.size >= 1 },
  { id: "words5",       medal: "🥉", title: "Пятёрка",                desc: "Выучить 5 слов",                                      ok: () => learned.size >= 5 },
  { id: "words10",      medal: "🥈", title: "Десятка",                desc: "Выучить 10 слов",                                     ok: () => learned.size >= 10 },
  { id: "words25",      medal: "🥈", title: "Четвертак",              desc: "Выучить 25 слов",                                     ok: () => learned.size >= 25 },
  { id: "words50",      medal: "🥇", title: "Полсотни",               desc: "Выучить 50 слов",                                     ok: () => learned.size >= 50 },
  { id: "words75",      medal: "🥇", title: "Три четверти сотни",     desc: "Выучить 75 слов",                                     ok: () => learned.size >= 75 },
  { id: "words100",     medal: "🏆", title: "Сотня",                  desc: "Выучить 100 слов",                                    ok: () => learned.size >= 100 },
  { id: "words150",     medal: "🏆", title: "Полторы сотни",          desc: "Выучить 150 слов",                                    ok: () => learned.size >= 150 },
  { id: "words200",     medal: "👑", title: "Две сотни",              desc: "Выучить 200 слов",                                    ok: () => learned.size >= 200 },
  { id: "words300",     medal: "👑", title: "Три сотни",              desc: "Выучить 300 слов",                                    ok: () => learned.size >= 300 },
  { id: "words500",     medal: "💎", title: "Полтысячи",              desc: "Выучить 500 слов",                                    ok: () => learned.size >= 500 },

  // --- Просмотренные слова (viewedWords) ---
  { id: "viewed10",     medal: "👀", title: "Первые взгляды",         desc: "Посмотреть перевод 10 слов",                          ok: () => viewedWords.size >= 10 },
  { id: "viewed50",     medal: "👀", title: "Любознательный",         desc: "Посмотреть перевод 50 слов",                          ok: () => viewedWords.size >= 50 },
  { id: "viewed100",    medal: "🔎", title: "Сотня просмотров",       desc: "Посмотреть перевод 100 слов",                         ok: () => viewedWords.size >= 100 },
  { id: "viewed250",    medal: "🔎", title: "Четверть тысячи",        desc: "Посмотреть перевод 250 слов",                         ok: () => viewedWords.size >= 250 },

  // --- Повторение (review) ---
  { id: "review5",      medal: "🔁", title: "Взялся за повторение",   desc: "Добавить 5 слов в «Для повторения»",                  ok: () => review.size >= 5 },
  { id: "review10",     medal: "🔁", title: "Повторение — мать учения",desc: "Держать 10 слов в повторении",                        ok: () => review.size >= 10 },
  { id: "review25",     medal: "🔁", title: "Работа в разгаре",       desc: "Держать 25 слов в повторении",                        ok: () => review.size >= 25 },

  // --- Грамматика (passedGrammar) ---
  { id: "grammar1",     medal: "📘", title: "Первая тема",            desc: "Пройти 1 тему грамматики",                            ok: () => passedGrammar.size >= 1 },
  { id: "grammar3",     medal: "📘", title: "Три темы",               desc: "Пройти 3 темы грамматики",                            ok: () => passedGrammar.size >= 3 },
  { id: "grammar5",     medal: "📚", title: "Пять тем",               desc: "Пройти 5 тем грамматики",                             ok: () => passedGrammar.size >= 5 },
  { id: "grammar10",    medal: "🎓", title: "Десять тем",             desc: "Пройти 10 тем грамматики",                            ok: () => passedGrammar.size >= 10 },
  { id: "grammar20",    medal: "🎓", title: "Двадцать тем",           desc: "Пройти 20 тем грамматики",                            ok: () => passedGrammar.size >= 20 },
  { id: "grammar30",    medal: "🎓", title: "Тридцать тем",           desc: "Пройти 30 тем грамматики",                            ok: () => passedGrammar.size >= 30 },

  // --- Раунды заданий (quizzesDone) ---
  { id: "quiz1",        medal: "🧩", title: "Первый раунд",           desc: "Выполнить 1 раунд заданий",                           ok: () => quizzesDone >= 1 },
  { id: "quiz3",        medal: "🧩", title: "Три раунда",             desc: "Выполнить 3 раунда заданий",                          ok: () => quizzesDone >= 3 },
  { id: "quiz5",        medal: "🧩", title: "Пять раундов",           desc: "Выполнить 5 раундов заданий",                         ok: () => quizzesDone >= 5 },
  { id: "quiz10",       medal: "🎯", title: "Десять раундов",         desc: "Выполнить 10 раундов заданий",                        ok: () => quizzesDone >= 10 },
  { id: "quiz25",       medal: "🎯", title: "Двадцать пять раундов",  desc: "Выполнить 25 раундов заданий",                        ok: () => quizzesDone >= 25 },
  { id: "quiz50",       medal: "🎯", title: "Пятьдесят раундов",      desc: "Выполнить 50 раундов заданий",                        ok: () => quizzesDone >= 50 },

  // --- Тесты (best) ---
  { id: "words_quiz",   medal: "✅", title: "Тест по словам сдан",    desc: "Раунд из 10 вопросов, минимум 8 верных",             ok: () => passedWordsQuiz },
  { id: "best8",        medal: "✅", title: "Восемь из десяти",       desc: "Лучший результат 8/10 в любом задании",              ok: () => Object.values(best).some((v) => v >= 8) },
  { id: "best9",        medal: "🌟", title: "Почти идеально",         desc: "Лучший результат 9/10 в любом задании",              ok: () => Object.values(best).some((v) => v >= 9) },
  { id: "perfect10",    medal: "💯", title: "Идеальный раунд",        desc: "10 из 10 в любом задании",                            ok: () => Object.values(best).some((v) => v === 10) },
  { id: "perfect5",     medal: "💯", title: "Пять идеальных раундов", desc: "Пять заданий с результатом 10/10",                    ok: () => Object.values(best).filter((v) => v === 10).length >= 5 },

  // --- Группы грамматики ---
  { id: "group_times",  medal: "⏳", title: "Группа «Времена»",        desc: "Пройти все темы группы «Времена»",                    ok: () => groupDone("Времена") },
  { id: "group_modal",  medal: "🗝️", title: "Модальные глаголы",      desc: "Пройти все темы группы «Модальные глаголы»",          ok: () => groupDone("Модальные глаголы") },
  { id: "group_cond",   medal: "🌿", title: "Условные предложения",   desc: "Пройти все темы группы «Условные предложения и wish»",ok: () => groupDone("Условные предложения и wish") },

  // --- Особые ---
  { id: "flame",        medal: "🔥", title: "Огонёк горит",           desc: "Выполнить условие огонька учёбы",                     ok: () => flameActive() },
  { id: "custom5",      medal: "✏️", title: "Свои слова",             desc: "Добавить 5 своих слов",                               ok: () => custom.length >= 5 },
  { id: "custom25",     medal: "✏️", title: "Свой словарь",           desc: "Добавить 25 своих слов",                              ok: () => custom.length >= 25 }
];

function groupDone(name) {
  const g = GROUPS.find((x) => x.name === name);
  return g ? g.items.every((i) => passedGrammar.has(i)) : false;
}

function flameActive() {
  return viewedWords.size >= 20 && learned.size >= 10 && passedGrammar.size >= 2 && passedWordsQuiz;
}

let achievements = Object.create(null);
try {
  const a = JSON.parse(localStorage.getItem("el:achievements") || "{}");
  if (a && typeof a === "object") {
    Object.keys(a).forEach((k) => {
      if (typeof a[k] === "number" && a[k] > 0 && a[k] < 1e15) achievements[k] = a[k];
    });
  }
} catch (e) {}

function saveAchievements() {
  try { localStorage.setItem("el:achievements", JSON.stringify(achievements)); } catch (e) {}
  syncProgressToSupabase();
}

function goalCard(g) {
  const cur = Math.min(g.cur(), g.max);
  const pct = g.max ? Math.round((cur / g.max) * 100) : 0;

  const card = document.createElement("div");
  card.className = "goal";

  const title = document.createElement("div");
  title.className = "goal-title";
  title.textContent = g.title;

  const bar = document.createElement("div");
  bar.className = "goal-bar";

  const fill = document.createElement("div");
  fill.style.width = pct + "%";

  bar.appendChild(fill);

  const num = document.createElement("div");
  num.className = "goal-num";
  num.textContent = cur + " из " + g.max;

  card.appendChild(title);
  card.appendChild(bar);
  card.appendChild(num);

  return card;
}

function goalColumn(list) {
  const col = document.createElement("div");
  col.className = "goal-col";

  const active = list.filter((g) => g.cur() < g.max).slice(0, 2);

  active.forEach((g) => col.appendChild(goalCard(g)));

  return col;
}

function renderGoals() {
  const box = $("goalList");
  if (!box) return;

  box.innerHTML = "";

  const totalActive =
    GOALS_WORDS.filter((g) => g.cur() < g.max).length +
    GOALS_GRAMMAR.filter((g) => g.cur() < g.max).length +
    GOALS_QUIZ.filter((g) => g.cur() < g.max).length;

  if (!totalActive) {
    const p = document.createElement("p");
    p.className = "lead";
    p.textContent = "Все цели выполнены! Отличная работа.";
    box.appendChild(p);
    return;
  }

  box.appendChild(goalColumn(GOALS_WORDS));
  box.appendChild(goalColumn(GOALS_GRAMMAR));
  box.appendChild(goalColumn(GOALS_QUIZ));
}

function renderAchievements() {
  const box = $("achList");
  if (!box) return;

  let changed = false;
  ACHIEVEMENTS.forEach((a) => {
    if (!achievements[a.id] && a.ok()) {
      achievements[a.id] = Date.now();
      changed = true;
    }
  });
  if (changed) saveAchievements();

  box.innerHTML = ACHIEVEMENTS.map((a) => {
    const got = !!achievements[a.id];
    const date = got ? new Date(achievements[a.id]).toLocaleDateString("ru-RU") : "";
    return '<div class="ach' + (got ? " got" : "") + '">' +
      '<span class="ach-medal" aria-hidden="true">' + a.medal + "</span>" +
      '<div><div class="ach-title">' + esc(a.title) + "</div>" +
      '<div class="ach-desc">' + esc(a.desc) + "</div>" +
      (got ? '<div class="ach-date">Получено ' + esc(date) + "</div>" : "") +
      "</div></div>";
  }).join("");
}

function renderGoalsAndAch() {
  renderGoals();
  renderAchievements();
}

/* ---------- Переключатель темы ---------- */
const THEME_KEY = "el:theme";

function applyTheme(theme) {
  if (theme === "light" || theme === "dark") {
    document.documentElement.setAttribute("data-theme", theme);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }

  const btn = $("themeToggle");
  if (btn) {
    const dark = theme === "dark" ||
      (theme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    btn.textContent = dark ? "☀️" : "🌙";
    btn.setAttribute("aria-label", dark ? "Включить светлую тему" : "Включить тёмную тему");
  }
}

function currentTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
  applyTheme(next);
}

$("themeToggle").addEventListener("click", toggleTheme);

// Применяем сохранённую тему при загрузке
applyTheme(localStorage.getItem(THEME_KEY) || "");

  /* ---------- 15. Запуск ---------- */
  wTopicSet("Все");
  setMode("grammar");
  updateFlame();
  route();

/* ---------- Геймпад-помощник ---------- */
const padPet = document.createElement("div");
padPet.className = "pad-pet";
padPet.innerHTML =
  '<div class="pad-bubble" id="padBubble" aria-live="polite"></div>' +
  '<button type="button" class="pad-body" id="padBody" aria-label="Открыть игру «Собери слово»">' +
    '<img class="pad-img" src="game/gamepad.png" alt="" aria-hidden="true">' +
  '</button>';
document.body.appendChild(padPet);

const padBubble = padPet.querySelector("#padBubble");
const padBody = padPet.querySelector("#padBody");

let padHideTimer = null;

function padSay(text) {
  if (!padBubble) return;
  padBubble.textContent = text;
  padBubble.classList.add("show");
  if (padHideTimer) clearTimeout(padHideTimer);
  padHideTimer = setTimeout(() => padBubble.classList.remove("show"), 2600);
}

// Обёртки для совместимости с игрой
function catSay(text) { padSay(text); }
function catReact() {}

   /* ---------- Игра «Собери слово» (из «Для повторения») ---------- */
  const STARS_KEY = "el:stars";

  const REWARDED_WORDS_KEY = "el:rewardedWordGame";
  let rewardedWordGame = new Set();
  try {
    const rw = JSON.parse(localStorage.getItem(REWARDED_WORDS_KEY) || "[]");
    if (Array.isArray(rw)) rewardedWordGame = new Set(rw.filter((x) => typeof x === "string").slice(0, 10000));
  } catch (e) {}

  function saveRewardedWordGame() {
    try { localStorage.setItem(REWARDED_WORDS_KEY, JSON.stringify([...rewardedWordGame])); } catch (e) {}
  }


  let stars = 0;
  try {
    const s = parseInt(localStorage.getItem(STARS_KEY) || "0", 10);
    if (Number.isInteger(s) && s >= 0 && s < 1e9) stars = s;
  } catch (e) {}

  function saveStars() {
    try { localStorage.setItem(STARS_KEY, String(stars)); } catch (e) {}
    syncProgressToSupabase();
  }

  function updateGlobalStars() {
    const el = document.getElementById("globalStars");
    if (el) el.textContent = "⭐ " + stars;
  }

  const memModal = document.createElement("div");
  memModal.className = "cat-game-modal";
  memModal.hidden = true;
  memModal.innerHTML =
    '<div class="cat-game-backdrop"></div>' +
    '<div class="cat-game-card" role="dialog" aria-modal="true" aria-labelledby="memTitle">' +
      '<div class="cat-game-head">' +
        '<h2 class="cat-game-title" id="memTitle">Собери слово</h2>' +
        '<button type="button" class="flame-modal-close" aria-label="Закрыть">✕</button>' +
      '</div>' +
      '<div class="cat-game-meta">' +
        '<span id="memNote">Слово из повторения</span>' +
        '<span class="cat-game-stars" id="memStars">⭐ 0</span>' +
      '</div>' +
      '<div class="cat-game-task">' +
        '<div class="cat-game-ru" id="memRu">—</div>' +
        '<div class="cat-game-hintline" id="memHintline"></div>' +
      '</div>' +
      '<div class="cat-game-hintbox" id="memHintBox"></div>' +
      '<div class="cat-game-slots" id="memSlots"></div>' +
      '<div class="cat-game-tiles" id="memTiles"></div>' +
      '<div class="cat-game-fb" id="memFb"></div>' +
      '<div class="cat-game-actions">' +
        '<button type="button" class="cat-bulb-btn" id="memBulb">💡 <span id="memBulbCount">3</span></button>' +
        '<button type="button" class="btn" id="memReset">Сброс</button>' +
        '<button type="button" class="btn main" id="memNext">Следующее слово</button>' +
      '</div>' +
      '<p class="cat-game-note">* Слова берутся из раздела «Для повторения» и не исчезают из него после сборки.</p>' +
    '</div>';
  document.body.appendChild(memModal);

  const memRu = memModal.querySelector("#memRu");
  const memHintline = memModal.querySelector("#memHintline");
  const memHintBox = memModal.querySelector("#memHintBox");
  const memSlots = memModal.querySelector("#memSlots");
  const memTiles = memModal.querySelector("#memTiles");
  const memFb = memModal.querySelector("#memFb");
  const memStarsEl = memModal.querySelector("#memStars");
  const memBulb = memModal.querySelector("#memBulb");
  const memBulbCount = memModal.querySelector("#memBulbCount");
  const memReset = memModal.querySelector("#memReset");
  const memNext = memModal.querySelector("#memNext");

  let memWord = null;
  let memAnswer = [];
  let memSlotsState = [];    // { ch, fixed, tileIdx }
  let memTilesState = [];    // { ch, used }
  let memHintsLeft = 3;
  let memHintsUsed = 0;
  let memSolved = false;
  let memFailedOnce = false;

  let memPool = [];
  let memRepeatMode = false;

  function updateStarsUI() {
    if (memStarsEl) memStarsEl.textContent = "⭐ " + stars;
    updateGlobalStars();
  }

  function memPickWord() {
    if (!memPool.length) return null;
    const idx = Math.floor(Math.random() * memPool.length);
    const en = memPool.splice(idx, 1)[0];
    const w = ALL.find((x) => x.en === en);
    return w || null;
  }

  function memShuffleLetters(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    if (a.join("") === arr.join("") && a.length > 1) {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
    }
    return a;
  }

  function memRenderSlots() {
    memSlots.innerHTML = memSlotsState.map((s, i) => {
      const cls = "mem-slot" + (s.fixed ? " fixed" : (s.ch ? " filled" : ""));
      return '<div class="' + cls + '" data-slot="' + i + '">' + esc(s.ch || "") + '</div>';
    }).join("");
  }

  function memRenderTiles() {
    memTiles.innerHTML = memTilesState.map((t, i) =>
      '<button type="button" class="mem-tile" data-tile="' + i + '"' + (t.used ? " disabled" : "") + '>' + esc(t.ch) + '</button>'
    ).join("");
  }

  function memUpdateSlotsClick() {
    memSlots.querySelectorAll(".mem-slot").forEach((el) => {
      el.addEventListener("click", () => {
        if (memSolved) return;
        const i = Number(el.dataset.slot);
        const s = memSlotsState[i];
        if (!s.ch || s.fixed) return;

        s.ch = "";
        if (s.tileIdx >= 0 && memTilesState[s.tileIdx]) {
          memTilesState[s.tileIdx].used = false;
          s.tileIdx = -1;
        }

        memRenderSlots();
        memRenderTiles();
        memUpdateSlotsClick();
        memUpdateTilesClick();
        memFb.textContent = "";
        memFb.className = "cat-game-fb";
      });
    });
  }

  function memUpdateTilesClick() {
    memTiles.querySelectorAll(".mem-tile").forEach((el) => {
      el.addEventListener("click", () => {
        if (memSolved) return;
        const i = Number(el.dataset.tile);
        const t = memTilesState[i];
        if (t.used) return;

        const slotIdx = memSlotsState.findIndex((s) => !s.ch && !s.fixed);
        if (slotIdx === -1) return;

        memSlotsState[slotIdx].ch = t.ch;
        memSlotsState[slotIdx].tileIdx = i;
        t.used = true;

        memRenderSlots();
        memRenderTiles();
        memUpdateSlotsClick();
        memUpdateTilesClick();
        memFb.textContent = "";
        memFb.className = "cat-game-fb";
        memCheckSolved();
      });
    });
  }

  function memCheckSolved() {
    if (memSlotsState.some((s) => !s.ch)) return;

    const attempt = memSlotsState.map((s) => s.ch).join("");
    if (attempt === memAnswer.join("")) {
            memSolved = true;

      if (memRepeatMode || rewardedWordGame.has(memWord.en)) {
        memFb.className = "cat-game-fb ok";
        memFb.textContent = "Верно! (без звёзд — уже учитывалось)";
      } else {
        let reward = 10;
        if (memHintsUsed === 1) reward = 7;
        else if (memHintsUsed === 2) reward = 5;
        else if (memHintsUsed >= 3) reward = 3;
        if (memFailedOnce) reward = Math.max(0, reward - 5);

        stars += reward;
        saveStars();
        updateStarsUI();

        rewardedWordGame.add(memWord.en);
        saveRewardedWordGame();

        memFb.className = "cat-game-fb ok";
        memFb.textContent = "Верно! +" + reward + " ⭐";
        catSay("Собрал слово! +" + reward + " ⭐");
      }

      memSlots.querySelectorAll(".mem-slot").forEach((el) => el.classList.add("ok"));
      catReact("happy");
      catSay("Собрал слово! +" + reward + " ⭐");
    } else {
      memFailedOnce = true;
      memFb.className = "cat-game-fb bad";
      memFb.textContent = "Неверно. Попробуй ещё.";
      catReact("sad");
      memSlots.querySelectorAll(".mem-slot").forEach((el) => el.classList.add("bad"));

      setTimeout(() => {
        memSlotsState.forEach((s) => {
          if (!s.fixed) {
            s.ch = "";
            if (s.tileIdx >= 0 && memTilesState[s.tileIdx]) {
              memTilesState[s.tileIdx].used = false;
            }
            s.tileIdx = -1;
          }
        });
        memRenderSlots();
        memRenderTiles();
        memUpdateSlotsClick();
        memUpdateTilesClick();
        memFb.textContent = "";
        memFb.className = "cat-game-fb";
      }, 800);
    }
  }

  function memStartRound() {
    memFb.textContent = "";
    memFb.className = "cat-game-fb";
    memHintBox.classList.remove("show");
    memHintBox.textContent = "";

    if (!memPool.length) {
      if (!review.size) {
        memWord = null;
        memRu.textContent = "В «Для повторения» пока нет слов";
        memHintline.textContent = "Добавь слова на карточках, чтобы сыграть.";
        memSlots.innerHTML = "";
        memTiles.innerHTML = "";
        memBulb.disabled = true;
        memReset.disabled = true;
        memNext.disabled = true;
        return;
      }

      memWord = null;
      memRu.textContent = "Ты собрал все слова!";
      memHintline.textContent = "Хочешь повторить?";
      memSlots.innerHTML = "";
      memTiles.innerHTML = "";
      memBulb.disabled = true;
      memReset.disabled = true;
      memNext.disabled = false;
      memNext.textContent = "Повторить";
      memFb.className = "cat-game-fb ok";
      memFb.innerHTML = 'Все слова из «Для повторения» собраны!<br><span style="font-size:0.8em;color:var(--muted);">* За повторную сборку звёзды не начисляются.</span>';
      catReact("happy");
      return;
    }

    memWord = memPickWord();
    if (!memWord) {
      memRu.textContent = "В «Для повторения» пока нет слов";
      memHintline.textContent = "Добавь слова на карточках, чтобы сыграть.";
      memSlots.innerHTML = "";
      memTiles.innerHTML = "";
      memBulb.disabled = true;
      memReset.disabled = true;
      memNext.disabled = true;
      return;
    }

    memBulb.disabled = false;
    memReset.disabled = false;
    memNext.disabled = false;
    memNext.textContent = "Следующее слово";

    memSolved = false;
    memFailedOnce = false;
    memHintsUsed = 0;
    memHintsLeft = 3;

    memRu.textContent = memWord.ru;
    memHintline.textContent = "Собери слово по буквам";

    memAnswer = memWord.en.replace(/^to\s+/i, "").replace(/\s+/g, "").split("");
    memSlotsState = memAnswer.map(() => ({ ch: "", fixed: false, tileIdx: -1 }));
    memTilesState = memShuffleLetters(memAnswer).map((ch) => ({ ch, used: false }));

    memBulbCount.textContent = String(memHintsLeft);
    memBulb.disabled = false;

    memRenderSlots();
    memRenderTiles();
    memUpdateSlotsClick();
    memUpdateTilesClick();
    updateStarsUI();
  }

  function memOpen() {
    memModal.hidden = false;
    document.body.classList.add("modal-open");
    memPool = [...review];
    memRepeatMode = false;
    memStartRound();
  }

  function memClose() {
    memModal.hidden = true;
    document.body.classList.remove("modal-open");
  }

  // Подсказки
  memBulb.addEventListener("click", () => {
    if (!memWord || memSolved || memHintsLeft <= 0) return;

    const closed = [];
    memSlotsState.forEach((s, i) => {
      if (!s.fixed) closed.push(i);
    });
    if (!closed.length) {
      memBulb.disabled = true;
      return;
    }

    const pos = closed[Math.floor(Math.random() * closed.length)];
    const ch = memAnswer[pos];

    // Если в слоте уже стоит буква — освобождаем её плитку
    if (memSlotsState[pos].ch) {
      const s = memSlotsState[pos];
      if (s.tileIdx >= 0 && memTilesState[s.tileIdx]) {
        memTilesState[s.tileIdx].used = false;
      }
      s.ch = "";
      s.tileIdx = -1;
    }

    // Ищем свободную плитку с нужной буквой
    let tileIdx = memTilesState.findIndex((t) => !t.used && t.ch === ch);
    if (tileIdx === -1) {
      // Если свободной нет — освобождаем незафиксированный слот с такой же буквой
      for (let j = 0; j < memSlotsState.length; j++) {
        const s2 = memSlotsState[j];
        if (!s2.fixed && s2.ch === ch) {
          if (s2.tileIdx >= 0 && memTilesState[s2.tileIdx]) {
            memTilesState[s2.tileIdx].used = false;
          }
          s2.ch = "";
          s2.tileIdx = -1;
          tileIdx = memTilesState.findIndex((t) => !t.used && t.ch === ch);
          break;
        }
      }
    }

    memSlotsState[pos].ch = ch;
    memSlotsState[pos].fixed = true;
    if (tileIdx >= 0) {
      memTilesState[tileIdx].used = true;
      memSlotsState[pos].tileIdx = tileIdx;
    }

    memHintsUsed++;
    memHintsLeft--;
    memBulbCount.textContent = String(memHintsLeft);
    if (memHintsLeft <= 0) memBulb.disabled = true;

    memHintBox.textContent = "Подсказка: буква №" + (pos + 1) + " — «" + ch.toUpperCase() + "».";
    memHintBox.classList.add("show");

    memRenderSlots();
    memRenderTiles();
    memUpdateSlotsClick();
    memUpdateTilesClick();

    catSay("Подсказка!");
  });

  memReset.addEventListener("click", () => {
    if (!memWord || memSolved) return;

    memSlotsState.forEach((s) => {
      if (!s.fixed) {
        s.ch = "";
        if (s.tileIdx >= 0 && memTilesState[s.tileIdx]) {
          memTilesState[s.tileIdx].used = false;
        }
        s.tileIdx = -1;
      }
    });

    memRenderSlots();
    memRenderTiles();
    memUpdateSlotsClick();
    memUpdateTilesClick();
    memFb.textContent = "";
    memFb.className = "cat-game-fb";
  });

    memNext.addEventListener("click", () => {
    if (memNext.textContent === "Повторить") {
      memNext.textContent = "Следующее слово";
      memPool = [...review];
      memRepeatMode = true;
      memStartRound();
      return;
    }

    if (memWord && !memSolved && !memRepeatMode && !rewardedWordGame.has(memWord.en)) {
      stars = Math.max(0, stars - 5);
      saveStars();
      updateStarsUI();

      rewardedWordGame.add(memWord.en);
      saveRewardedWordGame();

      catSay("В следующий раз получится!");
    }

    memStartRound();
  });

  padBody.addEventListener("click", (e) => {
    e.stopPropagation();
    memOpen();
  });

  memModal.querySelector(".flame-modal-close").addEventListener("click", memClose);
  memModal.querySelector(".cat-game-backdrop").addEventListener("click", memClose);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !memModal.hidden) memClose();
  });

  // Показ звёзд в шапке сайта
  const starsChip = document.createElement("span");
  starsChip.className = "flame-count";
  starsChip.id = "globalStars";
  starsChip.style.cursor = "default";
  starsChip.textContent = "⭐ " + stars;
  if (flameParent) {
    const navEl = flameParent.querySelector("nav");
    if (navEl) flameParent.insertBefore(starsChip, navEl);
    else flameParent.appendChild(starsChip);
  }


    /* ---------- Начисление звёзд за задания, цели и достижения ---------- */
  const REWARDED_RUNS_KEY = "el:rewardedRuns";
  const REWARDED_GOALS_KEY = "el:rewardedGoals";
  const REWARDED_ACH_KEY = "el:rewardedAch";

  let rewardedRuns = new Set();
  let rewardedGoals = new Set();
  let rewardedAch = new Set();

  try {
    const rr = JSON.parse(localStorage.getItem(REWARDED_RUNS_KEY) || "[]");
    if (Array.isArray(rr)) rewardedRuns = new Set(rr.filter((x) => typeof x === "string").slice(0, 5000));

    const rg = JSON.parse(localStorage.getItem(REWARDED_GOALS_KEY) || "[]");
    if (Array.isArray(rg)) rewardedGoals = new Set(rg.filter((x) => typeof x === "string").slice(0, 1000));

    const ra = JSON.parse(localStorage.getItem(REWARDED_ACH_KEY) || "[]");
    if (Array.isArray(ra)) rewardedAch = new Set(ra.filter((x) => typeof x === "string").slice(0, 1000));
  } catch (e) {}

  function saveRewardedSets() {
    try {
      localStorage.setItem(REWARDED_RUNS_KEY, JSON.stringify([...rewardedRuns]));
      localStorage.setItem(REWARDED_GOALS_KEY, JSON.stringify([...rewardedGoals]));
      localStorage.setItem(REWARDED_ACH_KEY, JSON.stringify([...rewardedAch]));
    } catch (e) {}
  }

  function addStars(n) {
    if (!Number.isFinite(n) || n <= 0) return;
    stars += n;
    saveStars();
    updateStarsUI();
    if (typeof padSay === "function") padSay("+" + n + " ⭐");
  }

  // Проверка целей и достижений (начисляем один раз)
  function checkGoalsAndAchRewards() {
    let total = 0;

    // Обычные цели (пулы GOALS_WORDS / GOALS_GRAMMAR / GOALS_QUIZ)
    const allGoals = GOALS_WORDS.concat(GOALS_GRAMMAR, GOALS_QUIZ);
    allGoals.forEach((g) => {
      if (!rewardedGoals.has(g.id) && g.cur() >= g.max) {
        rewardedGoals.add(g.id);
        total += 2;
      }
    });

    // Достижения
    ACHIEVEMENTS.forEach((a) => {
      if (!rewardedAch.has(a.id) && a.ok()) {
        rewardedAch.add(a.id);
        total += 3;
      }
    });

    if (total > 0) {
      saveRewardedSets();
      addStars(total);
      if (typeof padSay === "function") padSay("Цели и достижения: +" + total + " ⭐");
    }
  }

  // Перехватываем updateFlame, чтобы цели/ачивки проверялись при каждом обновлении прогресса
  const _origUpdateFlameWithStars = updateFlame;
  updateFlame = function () {
    _origUpdateFlameWithStars();
    checkGoalsAndAchRewards();
  };

  // Начисление звёзд за завершённый раунд заданий (только за первый успешный раз)
  function awardQuizStars() {
    if (!run) return;

    const n = run.qs.length;
    const s = run.score;
    let earned = 0;
    let runKey = "";

    if (mode === "words") {
      if (s === 10) earned = 10;
      else if (s >= 8) earned = 5;
      else if (s >= 5) earned = 2;

      runKey = "words:" + $("pTopic").value;
    } else if (mode === "grammar") {
      const topicVal = $("pTopic").value;
      const isSingle = !(topicVal === "all" || /^g\d+$/.test(topicVal));

      if (isSingle) {
        const lessonId = Number(run.key.slice("grammar:".length));
        runKey = "grammar:" + lessonId;
        if (s === 3 && !passedGrammar.has(lessonId)) earned = 3;
      } else {
        runKey = "grammar:" + topicVal;
        if (s === 10) earned = 8;
        else if (s >= 8) earned = 4;
        else if (s >= 5) earned = 2;
      }
    }

    if (earned > 0 && runKey) {
      if (rewardedRuns.has(runKey)) {
        earned = 0;
      } else {
        rewardedRuns.add(runKey);
        saveRewardedSets();
      }
    }

    if (earned > 0) {
      addStars(earned);

      const fb = $("pQuiz");
      if (fb) {
        const bonus = document.createElement("div");
        bonus.className = "hint";
        bonus.style.marginTop = "10px";
        bonus.style.color = "var(--accent-2)";
        bonus.textContent = "⭐ Награда за раунд: +" + earned + " звёзд";
        fb.appendChild(bonus);
      }

      const info = $("pInfo");
      if (info) info.textContent = "Начислено: +" + earned + " ⭐";
    } else if (runKey && rewardedRuns.has(runKey) && s >= 5) {
      const fb = $("pQuiz");
      if (fb) {
        const bonus = document.createElement("div");
        bonus.className = "hint";
        bonus.style.marginTop = "10px";
        bonus.style.color = "var(--muted)";
        bonus.textContent = "За этот раунд звёзды уже начислялись ранее.";
        fb.appendChild(bonus);
      }
    }
  }

  // Вызываем awardQuizStars() в конце finish() через обёртку
  const _origFinish = finish;
  finish = function () {
    _origFinish();
    awardQuizStars();
  };

  // Первичная проверка целей и достижений при загрузке
  setTimeout(checkGoalsAndAchRewards, 300);






/* =====================================
   АВТОРИЗАЦИЯ SUPABASE
===================================== */

let currentUser = null;

async function initAuth() {
  if (!window.supabase) {
    console.error('Ошибка: клиент Supabase не создан.');
    return;
  }
  const { data: { session } } = await window.supabase.auth.getSession();
  currentUser = session?.user || null;
  updateAuthButton();

  window.supabase.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;
    updateAuthButton();
    if (currentUser) loadProgressFromSupabase();
  });

  if (currentUser) await loadProgressFromSupabase();
}

function updateAuthButton() {
  const btn = document.getElementById('authBtn');
  if (!btn) return;
  btn.textContent = currentUser
    ? '👤 ' + (currentUser.user_metadata?.name || currentUser.email)
    : 'Войти';
}

async function signUp(email, password, name) {
  const { data, error } = await window.supabase.auth.signUp({
    email,
    password,
    options: { data: { name } }
  });
  if (error) throw error;
  return data.user;
}

async function signIn(email, password) {
  const { data, error } = await window.supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

async function signOut() {
  await window.supabase.auth.signOut();
  currentUser = null;
  updateAuthButton();
}

function openAuthModal(mode = 'login') {
  let overlay = document.getElementById('authOverlay');
  if (overlay) overlay.remove();

  overlay = document.createElement('div');
  overlay.id = 'authOverlay';
  overlay.style.cssText = `
    position:fixed; inset:0; background:rgba(0,0,0,.6); z-index:99999;
    display:flex; align-items:center; justify-content:center; padding:16px;
  `;

  overlay.innerHTML = `
    <div style="background:#1b2233; color:#fff; border-radius:20px; padding:24px; width:100%; max-width:360px; box-shadow:0 20px 60px #0008;">
      <h2 style="margin:0 0 16px; font-size:20px;">${mode === 'login' ? 'Вход' : 'Регистрация'}</h2>
      ${mode === 'register' ? '<input id="authName" placeholder="Имя" style="width:100%; padding:12px; border-radius:12px; border:1px solid #ffffff22; background:#0f172a; color:#fff; margin-bottom:10px; box-sizing:border-box;">' : ''}
      <input id="authEmail" type="email" placeholder="Email" style="width:100%; padding:12px; border-radius:12px; border:1px solid #ffffff22; background:#0f172a; color:#fff; margin-bottom:10px; box-sizing:border-box;">
      <input id="authPassword" type="password" placeholder="Пароль (минимум 6 символов)" style="width:100%; padding:12px; border-radius:12px; border:1px solid #ffffff22; background:#0f172a; color:#fff; margin-bottom:10px; box-sizing:border-box;">
      <div id="authError" style="color:#ff7b7b; font-size:14px; margin-bottom:10px; display:none;"></div>
      <button id="authSubmit" style="width:100%; padding:12px; border-radius:12px; border:0; background:#ffd56a; color:#222; font-weight:700; font-size:16px; cursor:pointer; margin-bottom:10px;">
        ${mode === 'login' ? 'Войти' : 'Создать аккаунт'}
      </button>
      <button id="authToggle" style="width:100%; padding:10px; border-radius:12px; border:1px solid #ffffff22; background:transparent; color:#fff; font-size:14px; cursor:pointer; margin-bottom:6px;">
        ${mode === 'login' ? 'Нет аккаунта? Регистрация' : 'Уже есть аккаунт? Войти'}
      </button>
      <button id="authCancel" style="width:100%; padding:10px; border-radius:12px; border:0; background:transparent; color:#aaa; font-size:14px; cursor:pointer;">
        Отмена
      </button>
    </div>
  `;

  document.body.appendChild(overlay);

  overlay.querySelector('#authCancel').onclick = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
  overlay.querySelector('#authToggle').onclick = () => {
    overlay.remove();
    openAuthModal(mode === 'login' ? 'register' : 'login');
  };
  overlay.querySelector('#authSubmit').onclick = async () => {
    const email = overlay.querySelector('#authEmail').value.trim();
    const password = overlay.querySelector('#authPassword').value;
    const name = overlay.querySelector('#authName')?.value.trim();
    const err = overlay.querySelector('#authError');
    err.style.display = 'none';
    try {
      if (mode === 'login') await signIn(email, password);
      else await signUp(email, password, name);
      overlay.remove();
    } catch (e) {
      err.style.display = 'block';
      err.textContent =
        e.message?.includes('Invalid login') ? 'Неверный email или пароль'
        : e.message?.includes('already registered') ? 'Такой email уже занят'
        : e.message?.includes('Password') ? 'Пароль слишком короткий (минимум 6 символов)'
        : 'Ошибка: ' + e.message;
    }
  };
}

initAuth();

document.getElementById('authBtn')?.addEventListener('click', () => {
  if (currentUser) {
    if (confirm('Выйти из аккаунта?')) signOut();
  } else {
    openAuthModal('login');
  }
});

document.getElementById('menuToggle')?.addEventListener('click', () => {
  document.getElementById('navlinks')?.classList.toggle('open');
});

// Синхронизация звёзд в мобильное меню
setInterval(() => {
  const desktopStars = document.getElementById('globalStars');
  const mobileStars = document.getElementById('mobileStars');
  if (desktopStars && mobileStars) {
    mobileStars.textContent = desktopStars.textContent;
  }
}, 1000);


/* =====================================
   СИНХРОНИЗАЦИЯ ПРОГРЕССА С SUPABASE
===================================== */

// Собираем весь прогресс в один объект
function collectProgress() {
  return {
    known: [...known],
    best: { ...best },
    review: [...review],
    learned: [...learned],
    viewedWords: [...viewedWords],
    readLessons: [...readLessons],
    passedGrammar: [...passedGrammar],
    passedWordsQuiz: passedWordsQuiz,
    quizzesDone: quizzesDone,
    streak: streak,
    daily: daily,
    stars: stars,
    custom: custom,
    customGoals: customGoals,
    achievements: achievements,
    rewardedWordGame: [...rewardedWordGame],
    rewardedRuns: [...rewardedRuns],
    rewardedGoals: [...rewardedGoals],
    rewardedAch: [...rewardedAch],
    theme: localStorage.getItem("el:theme") || ""
  };
}

// Применяем загруженный с сервера прогресс
function applyProgress(data) {
  if (!data || typeof data !== 'object') return;

  const safeArr = (v) => Array.isArray(v) ? v : [];
  const safeSet = (v) => new Set(safeArr(v));

  if (Array.isArray(data.known)) known = new Set(data.known);
  if (data.best && typeof data.best === 'object') {
    best = Object.create(null);
    Object.keys(data.best).forEach(k => {
      if (Number.isInteger(data.best[k]) && data.best[k] >= 0 && data.best[k] <= 10) best[k] = data.best[k];
    });
  }
  if (Array.isArray(data.review)) review = new Set(data.review);
  if (Array.isArray(data.learned)) learned = new Set(data.learned);
  if (Array.isArray(data.viewedWords)) viewedWords = new Set(data.viewedWords);
  if (Array.isArray(data.readLessons)) readLessons = new Set(data.readLessons);
  if (Array.isArray(data.passedGrammar)) passedGrammar = new Set(data.passedGrammar);
  if (typeof data.passedWordsQuiz === 'boolean') passedWordsQuiz = data.passedWordsQuiz;
  if (Number.isInteger(data.quizzesDone)) quizzesDone = data.quizzesDone;
  if (data.streak && typeof data.streak === 'object') {
    streak = { count: data.streak.count || 0, last: data.streak.last || "" };
  }
  if (data.daily && typeof data.daily === 'object') {
    daily = {
      date: data.daily.date || "",
      viewed: safeArr(data.daily.viewed),
      learned: safeArr(data.daily.learned),
      grammar: safeArr(data.daily.grammar),
      quiz: !!data.daily.quiz
    };
  }
  if (Number.isInteger(data.stars)) stars = data.stars;
  if (Array.isArray(data.custom)) custom = data.custom;
  if (Array.isArray(data.customGoals)) customGoals = data.customGoals;
  if (data.achievements && typeof data.achievements === 'object') {
    achievements = Object.create(null);
    Object.keys(data.achievements).forEach(k => {
      if (typeof data.achievements[k] === 'number') achievements[k] = data.achievements[k];
    });
  }
  if (Array.isArray(data.rewardedWordGame)) rewardedWordGame = new Set(data.rewardedWordGame);
  if (Array.isArray(data.rewardedRuns)) rewardedRuns = new Set(data.rewardedRuns);
  if (Array.isArray(data.rewardedGoals)) rewardedGoals = new Set(data.rewardedGoals);
  if (Array.isArray(data.rewardedAch)) rewardedAch = new Set(data.rewardedAch);
  if (data.theme === 'dark' || data.theme === 'light') applyTheme(data.theme);
}

// Отправка на сервер (с дебаунсом, чтобы не спамить при каждом клике)
let syncTimer = null;
function syncProgressToSupabase() {
  if (!currentUser) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    syncTimer = null;
    if (!currentUser) return;
    try {
      const { error } = await window.supabase
        .from('user_state')
        .upsert({
          user_id: currentUser.id,
          data: collectProgress(),
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id' });
      if (error) console.warn('[sync] error:', error.message);
    } catch (e) {
      console.warn('[sync] exception:', e);
    }
  }, 1500); // отправляем через 1.5 сек после последнего изменения
}
  const TOPICS = Object.keys(WORDS);
  const ALL = [];   // общий список слов: {en, ru, topic}
  TOPICS.forEach((t) => WORDS[t].split("; ").forEach((p) => { const [en, ru] = p.split("|"); ALL.push({ en, ru, topic: t }); }));

  // Свои слова, которые пользователь добавил сам (хранятся в браузере)
  // Всё, что читаем из localStorage, считаем недоверенным: проверяем форму, тип и длину
  const MAX_CUSTOM = 5000;
  let custom = [];
  try {
    const raw = JSON.parse(localStorage.getItem("el:custom") || "[]");
    if (Array.isArray(raw)) {
      custom = raw
        .filter((w) => Array.isArray(w) && typeof w[0] === "string" && typeof w[1] === "string" && w[0].trim() && w[1].trim())
        .map((w) => [w[0].trim().slice(0, 60), w[1].trim().slice(0, 120)])
        .slice(0, MAX_CUSTOM);
    }
  } catch (e) {}
  if (custom.length) {
    TOPICS.push("Мои слова");
    custom.forEach((w) => ALL.push({ en: w[0], ru: w[1], topic: "Мои слова" }));
  }

  /* ---------- 8б. Группы тем грамматики (числа — номера уроков в списке LESSONS, начиная с 0) ---------- */
  const GROUPS = [
  {
    name: "Основы предложения",
    items: [
      0, 7, 17, 44, 43, 62,
      78, 79, 80, 81, 82, 96, 97, 108
    ]
  },
  {
    name: "Времена",
    items: [
      2, 3, 50, 4, 51, 20, 5, 52, 11, 33, 12, 21, 22, 36, 34, 35,
      64, 65, 66, 67
    ]
  },
  {
    name: "Страдательный залог",
    items: [
      14, 37, 38,
      71, 86
    ]
  },
  {
    name: "Условные предложения и wish",
    items: [
      13, 24, 48, 29,
      90, 91, 92, 93, 94, 95
    ]
  },
  {
    name: "Модальные глаголы",
    items: [
      9, 25, 60, 61,
      74, 75, 76, 77
    ]
  },
  {
    name: "Косвенная речь и придаточные",
    items: [
      23, 19, 41, 47,
      68, 69, 70, 83, 84
    ]
  },
  {
    name: "Существительные, артикли, местоимения",
    items: [
      1, 32, 6, 15, 55, 45, 18, 27, 42,
      98, 99, 100, 101
    ]
  },
  {
    name: "Прилагательные и наречия",
    items: [
      8, 53, 26, 28, 40, 49,
      102, 103, 104, 105, 106, 107
    ]
  },
  {
    name: "Формы глагола",
    items: [
      16, 39, 59,
      72, 73, 85, 87, 88, 89
    ]
  },
  {
    name: "Предлоги",
    items: [
      10, 31, 54, 58
    ]
  },
  {
    name: "Слова и сочетания",
    items: [
      30, 46, 56, 57, 63
    ]
  }
];

  /* ---------- 10. Мелкие помощники ---------- */
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Сохранение прогресса в браузере (если браузер не разрешает, всё просто работает без сохранения)
  let known = new Set(), best = Object.create(null);   // Object.create(null): у объекта нет прототипа
  let quizzesDone = 0;
try {
  const s = JSON.parse(localStorage.getItem("el:stats") || "{}");
  if (s && Number.isInteger(s.quizzesDone) && s.quizzesDone >= 0) quizzesDone = s.quizzesDone;
} catch (e) {}

function saveStats() {
  try { localStorage.setItem("el:stats", JSON.stringify({ quizzesDone })); } catch (e) {}
  syncProgressToSupabase();
}
  try {
    const k = JSON.parse(localStorage.getItem("el:known") || "[]");
    if (Array.isArray(k)) known = new Set(k.filter((x) => typeof x === "string" && x.length <= 60).slice(0, 10000));
    const b = JSON.parse(localStorage.getItem("el:best") || "{}");
    if (b && typeof b === "object") {
      Object.keys(b).forEach((key) => { if (Number.isInteger(b[key]) && b[key] >= 0 && b[key] <= 10) best[key] = b[key]; });
    }
  } catch (e) {}

  // «Для повторения»: слова, которые пользователь сам отметил (берём только существующие слова)
  const REVIEW = "Для повторения";
  const VIEWED = "Просмотренные";
  const validWords = new Set(ALL.map((w) => w.en));
  let review = new Set();
  try {
    const r = JSON.parse(localStorage.getItem("el:review") || "[]");
    if (Array.isArray(r)) review = new Set(r.filter((x) => typeof x === "string" && validWords.has(x)).slice(0, 10000));
  } catch (e) {}

  let learned = new Set();
try {
  const l = JSON.parse(localStorage.getItem("el:learned") || "[]");
  if (Array.isArray(l)) learned = new Set(l.filter((x) => typeof x === "string" && validWords.has(x)).slice(0, 10000));
} catch (e) {}

  // Прогресс для достижения с огоньком. Все данные остаются в браузере.
  const FLAME_KEY = "el:flame";
  let viewedWords = new Set();
  let readLessons = new Set();
  let passedGrammar = new Set();
  let passedWordsQuiz = false;

  try {
    const flame = JSON.parse(localStorage.getItem(FLAME_KEY) || "{}");
    if (flame && typeof flame === "object") {
      if (Array.isArray(flame.viewedWords)) viewedWords = new Set(flame.viewedWords.filter((x) => typeof x === "string" && x.length <= 60).slice(0, 30000));
      if (Array.isArray(flame.readLessons)) readLessons = new Set(flame.readLessons.filter((x) => Number.isInteger(x) && x >= 0 && x < LESSONS.length));
      if (Array.isArray(flame.passedGrammar)) passedGrammar = new Set(flame.passedGrammar.filter((x) => Number.isInteger(x) && x >= 0 && x < LESSONS.length));
      passedWordsQuiz = flame.passedWordsQuiz === true;
    }
  } catch (e) {}

 

  /* ---------- Огонёк учёбы: серия дней (условия сбрасываются раз в сутки) ---------- */
  const STREAK_KEY = "el:streak";
  const DAILY_KEY = "el:daily";

  function todayStr() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function yesterdayStr() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  // Серия дней
  let streak = { count: 0, last: "" };
  try {
    const s = JSON.parse(localStorage.getItem(STREAK_KEY) || "{}");
    if (s && Number.isInteger(s.count) && s.count >= 0 && typeof s.last === "string") {
      streak = { count: s.count, last: s.last };
    }
  } catch (e) {}

  function saveStreak() {
    try { localStorage.setItem(STREAK_KEY, JSON.stringify(streak)); } catch (e) {}
  }

  // Дневные счётчики: сбрасываются при смене даты
  let daily = { date: "", viewed: [], learned: [], grammar: [], quiz: false };

  try {
    const d = JSON.parse(localStorage.getItem(DAILY_KEY) || "{}");
    if (d && typeof d === "object") {
      daily = {
        date: typeof d.date === "string" ? d.date : "",
        viewed: Array.isArray(d.viewed) ? d.viewed.filter((x) => typeof x === "string").slice(0, 30000) : [],
        learned: Array.isArray(d.learned) ? d.learned.filter((x) => typeof x === "string").slice(0, 30000) : [],
        grammar: Array.isArray(d.grammar) ? d.grammar.filter((x) => Number.isInteger(x)).slice(0, 1000) : [],
        quiz: d.quiz === true
      };
    }
  } catch (e) {}

  function saveDaily() {
    try { localStorage.setItem(DAILY_KEY, JSON.stringify(daily)); } catch (e) {}
  }

  function resetDailyIfNeeded() {
    const today = todayStr();
    if (daily.date !== today) {
      daily = { date: today, viewed: [], learned: [], grammar: [], quiz: false };
      saveDaily();
    }
  }

  function dailyConditionsMet() {
    resetDailyIfNeeded();
    return daily.viewed.length >= 20 &&
           daily.learned.length >= 10 &&
           daily.grammar.length >= 2 &&
           daily.quiz === true;
  }

  // Совместимость: старое имя функции
  function flameConditionsMet() {
    return dailyConditionsMet();
  }

  function updateStreak() {
    resetDailyIfNeeded();
    const today = todayStr();
    const met = dailyConditionsMet();

    if (met && streak.last !== today) {
      if (streak.last === yesterdayStr()) streak.count = Math.max(0, streak.count) + 1;
      else streak.count = 1;
      streak.last = today;
      saveStreak();
    }

    if (!met && streak.last !== today && streak.last !== yesterdayStr()) {
      if (streak.count !== 0 || streak.last !== "") {
        streak = { count: 0, last: "" };
        saveStreak();
      }
    }
  }

  // Кнопка-огонёк
  const flameBox = document.createElement("button");
  flameBox.type = "button";
  flameBox.className = "flame-progress";
  flameBox.setAttribute("aria-label", "Огонёк учёбы: условия и серия дней");
  flameBox.innerHTML = '<span class="flame-icon" aria-hidden="true">🔥</span><span class="flame-count"></span>';

  // Модальное окно с условиями
  const flameModal = document.createElement("div");
  flameModal.className = "flame-modal";
  flameModal.hidden = true;
  flameModal.innerHTML =
    '<div class="flame-modal-backdrop"></div>' +
    '<div class="flame-modal-card" role="dialog" aria-modal="true" aria-labelledby="flameModalTitle">' +
      '<button type="button" class="flame-modal-close" aria-label="Закрыть">✕</button>' +
      '<h2 class="flame-modal-title" id="flameModalTitle">Огонёк учёбы</h2>' +
      '<p class="flame-modal-lead">Занимайся каждый день. День засчитывается, когда выполнены все условия. Пропустил день — серия сбрасывается. Условия нужно выполнить заново каждый день.</p>' +
      '<ul class="flame-modal-list">' +
        '<li data-cond="words">Посмотреть перевод 20 слов</li>' +
        '<li data-cond="learned">Выучить 10 слов через повторение</li>' +
        '<li data-cond="grammar">Пройти 2 темы грамматики</li>' +
        '<li data-cond="quiz">Сдать тест по словам (≥8 из 10)</li>' +
      '</ul>' +
      '<div class="flame-modal-streak"></div>' +
    '</div>';

  document.body.appendChild(flameModal);

  const headerWrap = document.querySelector("header.top .wrap");
  if (headerWrap) headerWrap.insertBefore(flameBox, headerWrap.querySelector("nav"));

  function updateFlame() {
    updateStreak();

    const active = streak.count > 0;
    flameBox.classList.toggle("is-lit", active);

    const icon = flameBox.querySelector(".flame-icon");
    const num = flameBox.querySelector(".flame-count");
    if (icon) icon.textContent = "🔥";
    if (num) num.textContent = active ? String(streak.count) : "";

    const modalStreak = flameModal.querySelector(".flame-modal-streak");
    if (modalStreak) {
      modalStreak.textContent = active
        ? "Текущая серия: " + streak.count + " " + (streak.count === 1 ? "день" : (streak.count < 5 ? "дня" : "дней"))
        : "Серия пока не начата — выполни условия сегодня.";
    }

    resetDailyIfNeeded();
    const cond = {
      words: daily.viewed.length >= 20,
      learned: daily.learned.length >= 10,
      grammar: daily.grammar.length >= 2,
      quiz: daily.quiz
    };

    flameModal.querySelectorAll(".flame-modal-list li").forEach((li) => {
      const key = li.dataset.cond;
      const ok = !!cond[key];
      li.classList.toggle("ok", ok);
      li.setAttribute("data-state", ok ? "ok" : "todo");
    });

    renderGoalsAndAch();
  }

  function openFlameModal() {
    flameModal.hidden = false;
    document.body.classList.add("modal-open");
    const closeBtn = flameModal.querySelector(".flame-modal-close");
    if (closeBtn) closeBtn.focus();
  }

  function closeFlameModal() {
    flameModal.hidden = true;
    document.body.classList.remove("modal-open");
  }

  flameBox.addEventListener("click", openFlameModal);

  flameModal.addEventListener("click", (e) => {
    if (e.target.closest(".flame-modal-close") || e.target.classList.contains("flame-modal-backdrop")) {
      closeFlameModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !flameModal.hidden) closeFlameModal();
  });

  function saveFlame() {
    try {
      localStorage.setItem(FLAME_KEY, JSON.stringify({
        viewedWords: [...viewedWords],
        readLessons: [...readLessons],
        passedGrammar: [...passedGrammar],
        passedWordsQuiz
      }));
    } catch (e) {}
    updateFlame();
    syncProgressToSupabase();
  }

  function save() {
    try {
      localStorage.setItem("el:known", JSON.stringify([...known]));
      localStorage.setItem("el:best", JSON.stringify(best));
      localStorage.setItem("el:review", JSON.stringify([...review]));
      localStorage.setItem("el:learned", JSON.stringify([...learned]));
    } catch (e) {}
    updateFlame();
    syncProgressToSupabase();
  }

  function speak(text) {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text).replace(/^to /, "").slice(0, 100));
    u.lang = "en-US"; u.rate = 0.9;
    speechSynthesis.speak(u);
  }

  /* ---------- 11. Переключение разделов по адресу #words, #grammar, #practice ---------- */
  const VIEWS = ["words", "grammar", "practice", "goals"];
  function route() {
    const name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "words";
    VIEWS.forEach((v) => { $(v).hidden = v !== name; });

    document.querySelectorAll("nav a").forEach((a) => {
      if (a.dataset.tab === name) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });

    window.scrollTo(0, 0);
  }

  window.addEventListener("hashchange", route);

  /* ---------- 12. Раздел «Слова» (пачки по 20, счётчик по всей теме) ---------- */
  const WORD_BATCH = 20;

  let wTopic = "Все";
  let wPool = [];         // все индексы темы
  let wOrder = [];        // текущая загруженная пачка (до 20)
  let wLoadedBefore = 0;  // сколько слов было загружено до текущей пачки
  let wPos = 0;           // позиция внутри текущей пачки
  let wBusy = false;
  let wLoadedAll = false;

  const wordsOf = (t) => ALL.map((_, i) => i).filter((i) =>
    t === "Все" ||
    (t === REVIEW ? review.has(ALL[i].en) :
     t === VIEWED ? viewedWords.has(ALL[i].en) :
     ALL[i].topic === t)
  );

  const scene = $("wScene"), wCard = $("wCard");

  function wGlobalNum() {
    return wLoadedBefore + wPos + 1;
  }

  function wLoadBatch() {
    if (wLoadedAll) return false;
    const start = wLoadedBefore + wOrder.length;
    const batch = wPool.slice(start, start + WORD_BATCH);
    if (!batch.length) { wLoadedAll = true; return false; }
    wOrder = wOrder.concat(batch);
    if (wLoadedBefore + wOrder.length >= wPool.length) wLoadedAll = true;
    return true;
  }

  // Кеш количества выученных в теме, чтобы не гонять 10к на каждый рендер
  let wKnownCount = 0;
  function recalcKnownCount() {
    wKnownCount = 0;
    for (let i = 0; i < wPool.length; i++) {
      if (known.has(ALL[wPool[i]].en)) wKnownCount++;
    }
  }

  function wRender() {
    if (!wOrder.length) return;
    const w = ALL[wOrder[wPos]];

    // Возвращаем карточку лицевой стороной мгновенно, без анимации
    wCard.style.transition = "none";
    wCard.classList.remove("flipped");
    void wCard.offsetWidth;
    wCard.style.transition = "";

    $("wTag").textContent = w.topic;
    $("wEn").textContent = w.en;
    $("wRu").textContent = w.ru;
    $("wReview").textContent = review.has(w.en) ? "Убрать из повторения" : "В повторение";
    $("wInfo").textContent = "";

    const total = wPool.length;
    const k = wKnownCount;

    $("wPos").textContent = "Слово " + wGlobalNum() + " из " + total;
    $("wKnown").textContent = "Знаю: " + k + " из " + total;
    $("wBar").style.width = (total ? (k / total * 100) : 0) + "%";
  }

  function wGo(step) {
    if (!wOrder.length) return;

    // Вперёд: дошли до конца пачки — грузим следующую
    if (step > 0 && wPos === wOrder.length - 1) {
      if (!wLoadedAll) {
        wLoadedBefore += wOrder.length;
        wOrder = [];
        wLoadBatch();
        wPos = 0;
      } else {
        wPos = 0; // всё загружено — по кругу
      }
    } else if (step < 0 && wPos === 0) {
      // Назад с начала пачки: грузим предыдущую пачку
      if (wLoadedBefore > 0) {
        wLoadedBefore = Math.max(0, wLoadedBefore - WORD_BATCH);
        wOrder = wPool.slice(wLoadedBefore, wLoadedBefore + WORD_BATCH);
        wPos = wOrder.length - 1;
      } else {
        wPos = wOrder.length - 1;
      }
    } else {
      wPos += step;
      // Если пачка ещё не добита и в ней меньше 20 — можно не трогать
    }

    if (!reduceMotion()) {
      scene.classList.remove("slide");
      void scene.offsetWidth;
      scene.classList.add("slide");
      setTimeout(() => scene.classList.remove("slide"), 350);
    }

    wRender();
  }

  function wTopicSet(t) {
    const pool = wordsOf(t);

    if (!pool.length) {
      $("wInfo").textContent = "В теме «" + t + "» пока нет слов. Нажимай «В повторение» на карточках.";
      $("wSelect").value = wTopic;
      return;
    }

    wTopic = t;
    wPool = pool;
    wOrder = [];
    wLoadedBefore = 0;
    wPos = 0;
    wLoadedAll = false;

    wLoadBatch(); // первая пачка — 20
    recalcKnownCount();

    $("wSelect").value = t;
    refreshViewed();
    wRender();
  }

  ["Все", REVIEW, VIEWED].concat(TOPICS).forEach((t) => {
    const o = document.createElement("option");
    o.value = t;
    o.textContent = t + " (" + wordsOf(t).length + ")";
    $("wSelect").appendChild(o);
  });

  function refreshReview() {
    const o = [...$("wSelect").options].find((x) => x.value === REVIEW);
    if (o) o.textContent = REVIEW + " (" + review.size + ")";
  }

  function refreshViewed() {
    const o = [...$("wSelect").options].find((x) => x.value === VIEWED);
    if (o) o.textContent = VIEWED + " (" + wordsOf(VIEWED).length + ")";
  }

  $("wSelect").addEventListener("change", () => wTopicSet($("wSelect").value));

  wCard.addEventListener("click", () => {
    wCard.classList.toggle("flipped");

    if (wCard.classList.contains("flipped")) {
      const en = ALL[wOrder[wPos]].en;
      if (!viewedWords.has(en)) {
        viewedWords.add(en);
        resetDailyIfNeeded();
        if (!daily.viewed.includes(en)) {
          daily.viewed.push(en);
          saveDaily();
        }
        saveFlame();
        refreshViewed();
      }
    }
  });

  $("wPrev").addEventListener("click", () => wGo(-1));
  $("wNext").addEventListener("click", () => { if (!wBusy) wGo(1); });
  $("wSpeak").addEventListener("click", () => speak(ALL[wOrder[wPos]].en));

  $("wAgain").addEventListener("click", () => {
    const en = ALL[wOrder[wPos]].en;

    known.delete(en);
    learned.delete(en);

    if (!review.has(en)) {
      review.add(en);
      refreshReview();
    }

    save();
    wGo(1);
  });

   $("wShuffle").addEventListener("click", () => {
    if (!wPool.length) return;

    // Берём случайные 20 слов из всей темы, если слов в теме больше 20
    if (wPool.length > WORD_BATCH) {
      wOrder = shuffle(wPool).slice(0, WORD_BATCH);
      wLoadedBefore = 0; // при случайном выборе глобальный номер будет 1..20
      wLoadedAll = false;
    } else {
      wOrder = shuffle(wOrder);
      wLoadedBefore = 0;
      wPos = 0;
    }

    wPos = 0;
    wRender();
  });

  $("wReview").addEventListener("click", () => {
    const en = ALL[wOrder[wPos]].en;
    learned.delete(en);

    if (review.has(en)) {
      review.delete(en);
      save();
      refreshReview();

      if (wTopic === REVIEW) {
        wOrder.splice(wPos, 1);
        wPool = wPool.filter((i) => ALL[i].en !== en);
        recalcKnownCount();

        if (!wOrder.length) {
          if (!wLoadedAll) {
            wLoadedBefore = Math.max(0, wLoadedBefore - WORD_BATCH);
            wOrder = [];
            wLoadBatch();
          }
          if (!wOrder.length) {
            wTopicSet("Все");
            $("wInfo").textContent = "В «Для повторения» больше нет слов.";
            return;
          }
        }

        wPos = wPos % wOrder.length;
        wRender();
      }

      $("wInfo").textContent = "Убрано из «Для повторения»: " + en;
    } else {
      review.add(en);
      save();
      refreshReview();
      $("wInfo").textContent = "Добавлено в «Для повторения»: " + en;
    }

    $("wReview").textContent =
      review.has(ALL[wOrder[wPos]].en) ? "Убрать из повторения" : "В повторение";
  });

  $("wKnow").addEventListener("click", () => {
    if (wBusy) return;
    wBusy = true;

    const en = ALL[wOrder[wPos]].en;

    if (wTopic === REVIEW && review.has(en)) {
      learned.add(en);
      resetDailyIfNeeded();
      if (!daily.learned.includes(en)) {
        daily.learned.push(en);
        saveDaily();
      }
      review.delete(en);
      refreshReview();
    }

    if (!known.has(en)) {
      known.add(en);
      wKnownCount++;
    }
    save();

    if (!reduceMotion()) scene.classList.add("celebrate");

    setTimeout(() => {
      scene.classList.remove("celebrate");

      if (wTopic === REVIEW) {
        wOrder = wOrder.filter((i) => ALL[i].en !== en);
        wPool = wPool.filter((i) => ALL[i].en !== en);
        recalcKnownCount();

        if (!wOrder.length) {
          if (!wLoadedAll) {
            wLoadedBefore = Math.max(0, wLoadedBefore - WORD_BATCH);
            wOrder = [];
            wLoadBatch();
          }
          if (!wOrder.length) {
            wTopicSet("Все");
            wBusy = false;
            return;
          }
        }

        wPos = wPos % wOrder.length;
        wRender();
      } else {
        wGo(1);
      }

      wBusy = false;
    }, reduceMotion() ? 0 : 450);
  });

  document.addEventListener("keydown", (e) => {
    if ($("words").hidden || e.target.tagName === "SELECT") return;
    if (e.key === "ArrowRight") wGo(1);
    if (e.key === "ArrowLeft") wGo(-1);
  });

  /* ---------- 12б. Свои слова ---------- */
  $("cInfo").textContent = custom.length ? "Сейчас добавлено своих слов: " + custom.length : "";

  $("cAdd").addEventListener("click", () => {
    const added = [];

    $("cText").value.split("\n").slice(0, 3000).forEach((line) => {
      const parts = line.split(/\s+[-–—]\s+|\||\t/)
        .map((x) => x.replace(/[\u0000-\u001f\u007f]/g, "").trim());

      if (parts.length >= 2 && parts[0] && parts[1]) {
        added.push([parts[0].slice(0, 60), parts.slice(1).join(" - ").slice(0, 120)]);
      }
    });

    if (custom.length + added.length > MAX_CUSTOM) {
      $("cInfo").textContent = "Слишком много слов: можно хранить не больше " + MAX_CUSTOM + ".";
      return;
    }

    if (!added.length) {
      $("cInfo").textContent = "Не нашёл ни одной пары. Пиши так: apple - яблоко";
      return;
    }

    try {
      localStorage.setItem("el:custom", JSON.stringify(custom.concat(added)));
    } catch (e) {
      $("cInfo").textContent = "Браузер не даёт сохранить слова.";
      return;
    }

    location.reload();
  });

  $("cClear").addEventListener("click", () => {
    try { localStorage.removeItem("el:custom"); } catch (e) {}
    location.reload();
  });
    /* ---------- 13. Раздел «Грамматика» ---------- */
  // Один урок: раскрывающийся блок (номер в названии не пишем: у каждой группы свой порядок).
  const lessonHtml = (i) => {
    const l = LESSONS[i];

    return (
      '<details id="lesson' + i + '"><summary>' + esc(l.t) + '</summary><div class="lesson">' +
      "<p>" + esc(l.intro) + "</p><ul>" +
      l.rules.map((r) => "<li>" + esc(r) + "</li>").join("") +
      "</ul>" +
      '<div class="ex">' +
      l.ex.map((e) => "<div><b>" + esc(e[0]) + "</b><span>" + esc(e[1]) + "</span></div>").join("") +
      "</div>" +
      '<div class="tip"><b>Частая ошибка.</b> ' + esc(l.tip) + "</div>" +
      '<button class="btn main" data-lesson="' + i + '">Потренировать эту тему</button></div></details>'
    );
  };

  // Показывает все группы или одну выбранную.
  function renderGrammar(group) {
    $("gList").innerHTML = GROUPS.filter((g) => group === "Все" || g.name === group).map((g) =>
      '<h2 class="gh">' + esc(g.name) + " <span>" + g.items.length + "</span></h2>" +
      g.items.map(lessonHtml).join("")
    ).join("");
  }

  ["Все"].concat(GROUPS.map((g) => g.name)).forEach((name) => {
    const b = document.createElement("button");
    b.className = "chip";
    b.textContent = name;

    b.addEventListener("click", () => {
      [...$("gChips").children].forEach((c) => c.setAttribute("aria-pressed", c === b));
      renderGrammar(name);
    });

    $("gChips").appendChild(b);
  });

  $("gChips").firstChild.setAttribute("aria-pressed", "true");
  renderGrammar("Все");

  $("gList").addEventListener("click", (e) => {
    // Считаем тему прочитанной, когда пользователь раскрывает её.
    const summary = e.target.closest("summary");

    if (summary) {
      const details = summary.closest("details[id^='lesson']");
      const match = details && details.id.match(/^lesson(\d+)$/);

      if (match) {
        readLessons.add(Number(match[1]));
        saveFlame();
      }
    }

    const b = e.target.closest("[data-lesson]");
    if (!b) return;

    setMode("grammar");
    $("pTopic").value = b.dataset.lesson;
    location.hash = "#practice";
  });

  /* ---------- 14. Раздел «Задания» ---------- */
  let mode = "grammar", run = null;

  function setMode(m) {
    mode = m;
    run = null;

    $("mGrammar").setAttribute("aria-pressed", m === "grammar");
    $("mWords").setAttribute("aria-pressed", m === "words");

    const opts = m === "grammar"
      ? ['<option value="all">Все темы</option>'].concat(GROUPS.map((g, gi) =>
          '<optgroup label="' + esc(g.name) + '"><option value="g' + gi + '">Вся группа: ' +
          esc(g.name) + "</option>" +
          g.items.map((i) => '<option value="' + i + '">' + esc(LESSONS[i].t) + "</option>").join("") +
          "</optgroup>"
        ))
      : [
          '<option value="all">Все темы</option>',
          '<option value="' + esc(REVIEW) + '">' + esc(REVIEW) + " (" + review.size + ")</option>"
        ].concat(TOPICS.map((t) =>
          '<option value="' + esc(t) + '">' + esc(t) + "</option>"
        ));

    $("pTopic").innerHTML = opts.join("");
    $("pSetup").hidden = false;
    $("pQuiz").hidden = true;
    showBest();
  }

  function bestKey() {
    return mode + ":" + $("pTopic").value;
  }

  function showBest() {
    const b = best[bestKey()];
    $("pBest").textContent = b === undefined ? "" : "Твой лучший результат в этой теме: " + b + " из 10";
  }

  $("pTopic").addEventListener("change", showBest);
  $("mGrammar").addEventListener("click", () => setMode("grammar"));
  $("mWords").addEventListener("click", () => setMode("words"));

    function buildGrammar(topic) {
    let pool;

    if (topic === "all") {
      pool = GQ;
    } else if (/^g\d+$/.test(topic)) {
      const g = GROUPS[Number(topic.slice(1))];
      const set = new Set(g ? g.items : []);
      pool = GQ.filter((q) => set.has(q[0]));
    } else {
      pool = GQ.filter((q) => q[0] === Number(topic));
    }

    // Если для конкретной темы вопросов нет — берём все вопросы,
    // чтобы раунд запускался и не падал с ошибкой.
    if (!pool || !pool.length) {
      pool = GQ;
    }

    const limit = topic === "all" || /^g\d+$/.test(topic) ? 10 : 3;

    return shuffle(pool).slice(0, limit).map((q) => ({
      text: q[1],
      grammar: true,
      expl: q[4],
      lesson: q[0],
      opts: shuffle(q[2].map((t, i) => ({ t, ok: i === q[3] })))
    }));
  }

  function buildWords(topic) {
    const pool = ALL.filter((w) =>
      topic === "all" || (topic === REVIEW ? review.has(w.en) : w.topic === topic)
    );

    const base = pool.length >= 4 ? pool : ALL;

    return shuffle(pool).slice(0, 10).map((w) => {
      const toRu = Math.random() < 0.5;
      const wrong = shuffle(base.filter((x) => x.en !== w.en)).slice(0, 3);

      return {
        text: toRu ? "Как переводится «" + w.en + "»?" : "Как по-английски «" + w.ru + "»?",
        speakWord: w.en,
        en: w.en,
        expl: w.en + " — " + w.ru,
        opts: shuffle(
          [{ t: toRu ? w.ru : w.en, ok: true }].concat(
            wrong.map((x) => ({ t: toRu ? x.ru : x.en, ok: false }))
          )
        )
      };
    });
  }

  $("pStart").addEventListener("click", () => {
    const topic = $("pTopic").value;
    const qs = mode === "grammar" ? buildGrammar(topic) : buildWords(topic);

    if (!qs.length) {
      $("pBest").textContent = topic === REVIEW
        ? "В «Для повторения» пока нет слов. Нажимай «В повторение» на карточках."
        : "В этой теме пока нет вопросов.";
      return;
    }

    run = { qs, i: 0, score: 0, wrong: [], key: bestKey() };
    $("pSetup").hidden = true;
    $("pQuiz").hidden = false;
    ask();
  });

  function ask() {
    const q = run.qs[run.i];
    const prompt = esc(q.text).replace("___", '<span class="blank">_____</span>');

    $("pQuiz").innerHTML =
      '<div class="qmeta"><span>Вопрос ' + (run.i + 1) + " из " + run.qs.length +
      "</span><span>Верно: " + run.score + "</span></div>" +
      '<div class="prompt">' + prompt + "</div>" +
      '<div class="opts">' +
      q.opts.map((o, k) => '<button class="opt" data-k="' + k + '">' + esc(o.t) + "</button>").join("") +
      "</div>" +
      '<div id="pFb" hidden></div>';

    $("pQuiz").querySelectorAll(".opt").forEach((b) =>
      b.addEventListener("click", () => answer(Number(b.dataset.k)))
    );
  }

  function answer(k) {
    const q = run.qs[run.i];
    const good = q.opts[k].ok;

    document.querySelectorAll(".opt").forEach((b, j) => {
      b.disabled = true;
      if (q.opts[j].ok) b.classList.add("ok");
      else if (j === k) b.classList.add("bad");
    });

    if (good) run.score++;
    else run.wrong.push(q);

    const last = run.i === run.qs.length - 1;
    const fb = $("pFb");

    fb.hidden = false;
    fb.className = "fb " + (good ? "ok" : "bad");
    fb.innerHTML =
      "<b>" + (good ? "Верно!" : "Неверно.") + "</b> " + esc(q.expl) +
      '<div class="controls">' +
      (q.speakWord ? '<button class="btn" id="pSay">Озвучить</button>' : "") +
      '<button class="btn main" id="pNext">' + (last ? "Результат" : "Дальше") + "</button></div>";

    if (q.speakWord) $("pSay").addEventListener("click", () => speak(q.speakWord));

    $("pNext").addEventListener("click", () => {
      run.i++;
      if (run.i < run.qs.length) ask();
      else finish();
    });

    $("pNext").focus();
  }

  function finish() {
    quizzesDone++;
    saveStats();
    const n = run.qs.length;
    const s = run.score;

    // Грамматика: засчитываем только 3 правильных ответа в одной прочитанной теме.
    if (mode === "grammar" && n === 3 && s === 3) {
      const lessonId = Number(run.key.slice("grammar:".length));
      const sameLesson = Number.isInteger(lessonId) &&
        run.qs.every((q) => q.lesson === lessonId);

            if (sameLesson && readLessons.has(lessonId)) {
        passedGrammar.add(lessonId);
        resetDailyIfNeeded();
        if (!daily.grammar.includes(lessonId)) {
          daily.grammar.push(lessonId);
          saveDaily();
        }
        saveFlame();
      }
    }

    // Слова: один раунд из 10 вопросов, минимум 8 правильных.
        if (mode === "words" && n === 10 && s >= 8) {
      passedWordsQuiz = true;
      resetDailyIfNeeded();
      daily.quiz = true;
      saveDaily();
      saveFlame();
    }

    if (best[run.key] === undefined || s > best[run.key]) {
      best[run.key] = s;
      save();
    }

    const msg = s >= 9
      ? "Отлично!"
      : s >= 7
        ? "Хорошо!"
        : s >= 5
          ? "Неплохо, но стоит повторить тему."
          : "Пока тяжело. Загляни в раздел " +
            (mode === "grammar" ? "«Грамматика»" : "«Слова»") +
            " и попробуй ещё раз.";

    const mistakes = run.wrong.length
      ? '<p><b>Над чем поработать:</b></p><ul class="review">' +
        run.wrong.map((q) => {
          const right = q.opts.find((o) => o.ok).t;
          return "<li>" +
            esc(q.text).replace("___", "<b>" + esc(right) + "</b>") +
            (q.grammar ? "" : " <b>" + esc(right) + "</b>") +
            "<br><span class=\"hint\">" + esc(q.expl) + "</span></li>";
        }).join("") +
        "</ul>"
      : "";

    $("pQuiz").innerHTML =
      '<div class="hint">Раунд завершён</div>' +
      '<div class="score">' + s + " из " + n + "</div>" +
      "<p>" + msg + "</p>" + mistakes +
      '<div class="controls">' +
      '<button class="btn main" id="pAgain">Ещё раз</button>' +
      '<button class="btn" id="pOther">Другая тема</button>' +
      (mode === "words" && run.wrong.length
        ? '<button class="btn" id="pToReview">Добавить ошибки в «Для повторения»</button>'
        : "") +
      '</div><div class="hint" id="pInfo"></div>';

    $("pAgain").addEventListener("click", () => $("pStart").click());
    $("pOther").addEventListener("click", () => setMode(mode));

    if ($("pToReview")) {
      $("pToReview").addEventListener("click", () => {
        run.wrong.forEach((q) => {
          if (q.en) review.add(q.en);
        });

        save();
        refreshReview();
        $("pToReview").disabled = true;
        $("pInfo").textContent = "Добавлено слов в «Для повторения»: " + run.wrong.length;
      });
    }
  }


     /* ---------- Кастомные цели пользователя ---------- */
  const CUSTOM_GOALS_KEY = "el:customGoals";
  const MAX_CUSTOM_GOALS = 20;

  const GOAL_TYPES = {
    learned: { label: "Выученные слова", cur: () => learned.size, defMax: 10 },
    viewed:  { label: "Просмотренные слова", cur: () => viewedWords.size, defMax: 20 },
    grammar: { label: "Темы грамматики", cur: () => passedGrammar.size, defMax: 2 },
    quiz:    { label: "Раунды заданий", cur: () => quizzesDone, defMax: 10 },
    streak:  { label: "Дней подряд", cur: () => streak.count, defMax: 7 },
    review:  { label: "Слов в повторении", cur: () => review.size, defMax: 10 }
  };

  let customGoals = [];
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_GOALS_KEY) || "[]");
    if (Array.isArray(raw)) {
      customGoals = raw
        .filter((g) => g && typeof g === "object" &&
          typeof g.id === "string" && g.id.length <= 40 &&
          typeof g.title === "string" && g.title.trim() &&
          typeof g.type === "string" && GOAL_TYPES[g.type] &&
          Number.isInteger(g.max) && g.max > 0 && g.max <= 100000)
        .map((g) => ({
          id: g.id,
          title: g.title.trim().slice(0, 60),
          type: g.type,
          max: g.max,
          start: Number.isInteger(g.start) && g.start >= 0 ? g.start : 0
        }))
        .slice(0, MAX_CUSTOM_GOALS);
    }
  } catch (e) {}

  function saveCustomGoals() {
    try { localStorage.setItem(CUSTOM_GOALS_KEY, JSON.stringify(customGoals)); } catch (e) {}
    syncProgressToSupabase();
  }

  // Одна кнопка «+ цель» рядом с огоньком
  const goalsBar = document.createElement("div");
  goalsBar.id = "customGoalsBar";
  goalsBar.className = "custom-goals-bar";
  goalsBar.setAttribute("aria-label", "Мои цели");

  const addGoalBtn = document.createElement("button");
  addGoalBtn.type = "button";
  addGoalBtn.className = "custom-goal-add";
  addGoalBtn.setAttribute("aria-label", "Открыть мои цели");
  addGoalBtn.textContent = "+ цель";
  goalsBar.appendChild(addGoalBtn);

  const flameParent = flameBox.parentNode;
  if (flameParent) {
    const navEl = flameParent.querySelector("nav");
    if (navEl) flameParent.insertBefore(goalsBar, navEl);
    else flameParent.appendChild(goalsBar);
  } else {
    document.body.appendChild(goalsBar);
  }

  // Модалка «Твои цели»: список + форма добавления
  const cgModal = document.createElement("div");
  cgModal.className = "cg-modal";
  cgModal.hidden = true;
  cgModal.innerHTML =
    '<div class="cg-modal-backdrop"></div>' +
    '<div class="cg-modal-card" role="dialog" aria-modal="true" aria-labelledby="cgModalTitle">' +
      '<button type="button" class="flame-modal-close" aria-label="Закрыть">✕</button>' +
      '<h2 class="cg-modal-title" id="cgModalTitle">Твои цели</h2>' +
      '<div id="cgList" class="cg-list"></div>' +
      '<div class="cg-divider"></div>' +
      '<h3 class="cg-subtitle">Новая цель</h3>' +
      '<div class="cg-field">' +
        '<label for="cgTitle">Название</label>' +
        '<input id="cgTitle" type="text" maxlength="60" placeholder="Например: выучить 50 слов">' +
      '</div>' +
      '<div class="cg-field">' +
        '<label for="cgType">Что считаем</label>' +
        '<select id="cgType">' +
          Object.keys(GOAL_TYPES).map((k) =>
            '<option value="' + k + '">' + esc(GOAL_TYPES[k].label) + "</option>"
          ).join("") +
        '</select>' +
      '</div>' +
      '<div class="cg-field">' +
        '<label for="cgMax">Целевое число</label>' +
        '<input id="cgMax" type="number" min="1" max="100000" value="10">' +
      '</div>' +
      '<div class="cg-error" id="cgError"></div>' +
      '<div class="cg-actions">' +
        '<button type="button" class="btn" id="cgCancel">Закрыть</button>' +
        '<button type="button" class="btn main" id="cgSave">Добавить цель</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(cgModal);

  function openGoalsModal() {
    $("cgTitle").value = "";
    $("cgType").value = "learned";
    $("cgMax").value = GOAL_TYPES.learned.defMax;
    $("cgError").textContent = "";
    renderCustomGoalsList();
    cgModal.hidden = false;
    document.body.classList.add("modal-open");
    $("cgTitle").focus();
  }

  function closeGoalsModal() {
    cgModal.hidden = true;
    document.body.classList.remove("modal-open");
  }

  addGoalBtn.addEventListener("click", openGoalsModal);

  cgModal.addEventListener("click", (e) => {
    if (e.target.closest(".flame-modal-close") ||
        e.target.classList.contains("cg-modal-backdrop")) {
      closeGoalsModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !cgModal.hidden) closeGoalsModal();
  });

  $("cgType").addEventListener("change", () => {
    const t = GOAL_TYPES[$("cgType").value];
    if (t) $("cgMax").value = t.defMax;
  });

  $("cgCancel").addEventListener("click", closeGoalsModal);

  $("cgSave").addEventListener("click", () => {
    const title = $("cgTitle").value.trim().slice(0, 60);
    const type = $("cgType").value;
    const max = parseInt($("cgMax").value, 10);

    if (!title) { $("cgError").textContent = "Введи название."; return; }
    if (!GOAL_TYPES[type]) { $("cgError").textContent = "Неизвестный тип."; return; }
    if (!Number.isInteger(max) || max < 1 || max > 100000) {
      $("cgError").textContent = "Число должно быть от 1 до 100000.";
      return;
    }
    if (customGoals.length >= MAX_CUSTOM_GOALS) {
      $("cgError").textContent = "Достигнут лимит целей (" + MAX_CUSTOM_GOALS + ").";
      return;
    }

        customGoals.push({
      id: "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title,
      type,
      max,
      start: GOAL_TYPES[type].cur()
    });
    saveCustomGoals();
    $("cgTitle").value = "";
    $("cgError").textContent = "";
    renderCustomGoalsList();
    renderCustomGoals();
  });

    // Список целей внутри модалки
  function renderCustomGoalsList() {
    const box = $("cgList");
    if (!box) return;

    if (!customGoals.length) {
      box.innerHTML = '<p class="cg-empty">Пока нет целей. Добавь первую ниже.</p>';
      return;
    }

    box.innerHTML = customGoals.map((g) => {
      const t = GOAL_TYPES[g.type];
      const total = t ? t.cur() : 0;
      const cur = Math.max(0, total - (g.start || 0));
      const capped = Math.min(cur, g.max);
      const pct = g.max ? Math.round((capped / g.max) * 100) : 0;
      const done = cur >= g.max;

      return (
        '<div class="cg-item' + (done ? " done" : "") + '">' +
          '<div class="cg-item-head">' +
            '<span class="cg-item-title">' + esc(g.title) + "</span>" +
            '<button type="button" class="cg-del" data-id="' + esc(g.id) + '" aria-label="Удалить цель">✕</button>' +
          "</div>" +
          '<div class="cg-item-bar"><div style="width:' + pct + '%"></div></div>' +
          '<div class="cg-item-num">' + capped + " из " + g.max + (done ? " · выполнено" : "") + "</div>" +
        "</div>"
      );
    }).join("");

    box.querySelectorAll(".cg-del").forEach((btn) => {
      btn.addEventListener("click", () => {
        customGoals = customGoals.filter((x) => x.id !== btn.dataset.id);
        saveCustomGoals();
        renderCustomGoalsList();
        renderCustomGoals();
      });
    });
  }

     function renderCustomGoals() {
    let hasActive = false;
    let allDone = false;

    if (customGoals.length > 0) {
      allDone = true;
      for (const g of customGoals) {
        const t = GOAL_TYPES[g.type];
        if (!t) continue;
        const cur = Math.max(0, t.cur() - (g.start || 0));
        if (cur >= g.max) {
          // цель выполнена
        } else {
          hasActive = true;
          allDone = false;
        }
      }
    }

    addGoalBtn.classList.toggle("has-active", hasActive);
    addGoalBtn.classList.toggle("all-done", !hasActive && allDone);

    if (!cgModal.hidden) renderCustomGoalsList();
  }

    // Обёртка updateFlame: пересчитываем кнопку «+ цель» при каждом обновлении прогресса
  const _origUpdateFlame = updateFlame;
  updateFlame = function () {
    _origUpdateFlame();
    renderCustomGoals();
  };

  renderCustomGoals();

  /* ---------- Цели и достижения ---------- */
/* ---------- Цели (пул из 36, показываем 6 невыполненных) ---------- */
const GOALS_WORDS = [
  { id: "w10",   title: "Выучить 10 слов",              cur: () => learned.size, max: 10 },
  { id: "w20",   title: "Выучить 20 слов",              cur: () => learned.size, max: 20 },
  { id: "w30",   title: "Выучить 30 слов",              cur: () => learned.size, max: 30 },
  { id: "w40",   title: "Выучить 40 слов",              cur: () => learned.size, max: 40 },
  { id: "w50",   title: "Выучить 50 слов",              cur: () => learned.size, max: 50 },
  { id: "w75",   title: "Выучить 75 слов",              cur: () => learned.size, max: 75 },
  { id: "w100",  title: "Выучить 100 слов",             cur: () => learned.size, max: 100 },
  { id: "w150",  title: "Выучить 150 слов",             cur: () => learned.size, max: 150 },
  { id: "w200",  title: "Выучить 200 слов",             cur: () => learned.size, max: 200 },
  { id: "w300",  title: "Выучить 300 слов",             cur: () => learned.size, max: 300 },
  { id: "w400",  title: "Выучить 400 слов",             cur: () => learned.size, max: 400 },
  { id: "w500",  title: "Выучить 500 слов",             cur: () => learned.size, max: 500 }
];

const GOALS_GRAMMAR = [
  { id: "g1",    title: "Пройти 1 тему грамматики",     cur: () => passedGrammar.size, max: 1 },
  { id: "g2",    title: "Пройти 2 темы грамматики",     cur: () => passedGrammar.size, max: 2 },
  { id: "g3",    title: "Пройти 3 темы грамматики",     cur: () => passedGrammar.size, max: 3 },
  { id: "g4",    title: "Пройти 4 темы грамматики",     cur: () => passedGrammar.size, max: 4 },
  { id: "g5",    title: "Пройти 5 тем грамматики",      cur: () => passedGrammar.size, max: 5 },
  { id: "g7",    title: "Пройти 7 тем грамматики",      cur: () => passedGrammar.size, max: 7 },
  { id: "g10",   title: "Пройти 10 тем грамматики",     cur: () => passedGrammar.size, max: 10 },
  { id: "g15",   title: "Пройти 15 тем грамматики",     cur: () => passedGrammar.size, max: 15 },
  { id: "g20",   title: "Пройти 20 тем грамматики",     cur: () => passedGrammar.size, max: 20 },
  { id: "g30",   title: "Пройти 30 тем грамматики",     cur: () => passedGrammar.size, max: 30 },
  { id: "g40",   title: "Пройти 40 тем грамматики",     cur: () => passedGrammar.size, max: 40 },
  { id: "g50",   title: "Пройти 50 тем грамматики",     cur: () => passedGrammar.size, max: 50 }
];

const GOALS_QUIZ = [
  { id: "q1",    title: "Выполнить 1 раунд заданий",    cur: () => quizzesDone, max: 1 },
  { id: "q3",    title: "Выполнить 3 раунда заданий",   cur: () => quizzesDone, max: 3 },
  { id: "q5",    title: "Выполнить 5 раундов заданий",  cur: () => quizzesDone, max: 5 },
  { id: "q10",   title: "Выполнить 10 раундов заданий", cur: () => quizzesDone, max: 10 },
  { id: "q15",   title: "Выполнить 15 раундов заданий", cur: () => quizzesDone, max: 15 },
  { id: "q20",   title: "Выполнить 20 раундов заданий", cur: () => quizzesDone, max: 20 },
  { id: "q30",   title: "Выполнить 30 раундов заданий", cur: () => quizzesDone, max: 30 },
  { id: "q40",   title: "Выполнить 40 раундов заданий", cur: () => quizzesDone, max: 40 },
  { id: "q50",   title: "Выполнить 50 раундов заданий", cur: () => quizzesDone, max: 50 },
  { id: "q75",   title: "Выполнить 75 раундов заданий", cur: () => quizzesDone, max: 75 },
  { id: "q100",  title: "Выполнить 100 раундов заданий", cur: () => quizzesDone, max: 100 },
  { id: "q150",  title: "Выполнить 150 раундов заданий", cur: () => quizzesDone, max: 150 }
]

const ACHIEVEMENTS = [
  // --- Слова (learned) ---
  { id: "first_word",   medal: "🥉", title: "Первое слово",           desc: "Выучить хотя бы одно слово",                         ok: () => learned.size >= 1 },
  { id: "words5",       medal: "🥉", title: "Пятёрка",                desc: "Выучить 5 слов",                                      ok: () => learned.size >= 5 },
  { id: "words10",      medal: "🥈", title: "Десятка",                desc: "Выучить 10 слов",                                     ok: () => learned.size >= 10 },
  { id: "words25",      medal: "🥈", title: "Четвертак",              desc: "Выучить 25 слов",                                     ok: () => learned.size >= 25 },
  { id: "words50",      medal: "🥇", title: "Полсотни",               desc: "Выучить 50 слов",                                     ok: () => learned.size >= 50 },
  { id: "words75",      medal: "🥇", title: "Три четверти сотни",     desc: "Выучить 75 слов",                                     ok: () => learned.size >= 75 },
  { id: "words100",     medal: "🏆", title: "Сотня",                  desc: "Выучить 100 слов",                                    ok: () => learned.size >= 100 },
  { id: "words150",     medal: "🏆", title: "Полторы сотни",          desc: "Выучить 150 слов",                                    ok: () => learned.size >= 150 },
  { id: "words200",     medal: "👑", title: "Две сотни",              desc: "Выучить 200 слов",                                    ok: () => learned.size >= 200 },
  { id: "words300",     medal: "👑", title: "Три сотни",              desc: "Выучить 300 слов",                                    ok: () => learned.size >= 300 },
  { id: "words500",     medal: "💎", title: "Полтысячи",              desc: "Выучить 500 слов",                                    ok: () => learned.size >= 500 },

  // --- Просмотренные слова (viewedWords) ---
  { id: "viewed10",     medal: "👀", title: "Первые взгляды",         desc: "Посмотреть перевод 10 слов",                          ok: () => viewedWords.size >= 10 },
  { id: "viewed50",     medal: "👀", title: "Любознательный",         desc: "Посмотреть перевод 50 слов",                          ok: () => viewedWords.size >= 50 },
  { id: "viewed100",    medal: "🔎", title: "Сотня просмотров",       desc: "Посмотреть перевод 100 слов",                         ok: () => viewedWords.size >= 100 },
  { id: "viewed250",    medal: "🔎", title: "Четверть тысячи",        desc: "Посмотреть перевод 250 слов",                         ok: () => viewedWords.size >= 250 },

  // --- Повторение (review) ---
  { id: "review5",      medal: "🔁", title: "Взялся за повторение",   desc: "Добавить 5 слов в «Для повторения»",                  ok: () => review.size >= 5 },
  { id: "review10",     medal: "🔁", title: "Повторение — мать учения",desc: "Держать 10 слов в повторении",                        ok: () => review.size >= 10 },
  { id: "review25",     medal: "🔁", title: "Работа в разгаре",       desc: "Держать 25 слов в повторении",                        ok: () => review.size >= 25 },

  // --- Грамматика (passedGrammar) ---
  { id: "grammar1",     medal: "📘", title: "Первая тема",            desc: "Пройти 1 тему грамматики",                            ok: () => passedGrammar.size >= 1 },
  { id: "grammar3",     medal: "📘", title: "Три темы",               desc: "Пройти 3 темы грамматики",                            ok: () => passedGrammar.size >= 3 },
  { id: "grammar5",     medal: "📚", title: "Пять тем",               desc: "Пройти 5 тем грамматики",                             ok: () => passedGrammar.size >= 5 },
  { id: "grammar10",    medal: "🎓", title: "Десять тем",             desc: "Пройти 10 тем грамматики",                            ok: () => passedGrammar.size >= 10 },
  { id: "grammar20",    medal: "🎓", title: "Двадцать тем",           desc: "Пройти 20 тем грамматики",                            ok: () => passedGrammar.size >= 20 },
  { id: "grammar30",    medal: "🎓", title: "Тридцать тем",           desc: "Пройти 30 тем грамматики",                            ok: () => passedGrammar.size >= 30 },

  // --- Раунды заданий (quizzesDone) ---
  { id: "quiz1",        medal: "🧩", title: "Первый раунд",           desc: "Выполнить 1 раунд заданий",                           ok: () => quizzesDone >= 1 },
  { id: "quiz3",        medal: "🧩", title: "Три раунда",             desc: "Выполнить 3 раунда заданий",                          ok: () => quizzesDone >= 3 },
  { id: "quiz5",        medal: "🧩", title: "Пять раундов",           desc: "Выполнить 5 раундов заданий",                         ok: () => quizzesDone >= 5 },
  { id: "quiz10",       medal: "🎯", title: "Десять раундов",         desc: "Выполнить 10 раундов заданий",                        ok: () => quizzesDone >= 10 },
  { id: "quiz25",       medal: "🎯", title: "Двадцать пять раундов",  desc: "Выполнить 25 раундов заданий",                        ok: () => quizzesDone >= 25 },
  { id: "quiz50",       medal: "🎯", title: "Пятьдесят раундов",      desc: "Выполнить 50 раундов заданий",                        ok: () => quizzesDone >= 50 },

  // --- Тесты (best) ---
  { id: "words_quiz",   medal: "✅", title: "Тест по словам сдан",    desc: "Раунд из 10 вопросов, минимум 8 верных",             ok: () => passedWordsQuiz },
  { id: "best8",        medal: "✅", title: "Восемь из десяти",       desc: "Лучший результат 8/10 в любом задании",              ok: () => Object.values(best).some((v) => v >= 8) },
  { id: "best9",        medal: "🌟", title: "Почти идеально",         desc: "Лучший результат 9/10 в любом задании",              ok: () => Object.values(best).some((v) => v >= 9) },
  { id: "perfect10",    medal: "💯", title: "Идеальный раунд",        desc: "10 из 10 в любом задании",                            ok: () => Object.values(best).some((v) => v === 10) },
  { id: "perfect5",     medal: "💯", title: "Пять идеальных раундов", desc: "Пять заданий с результатом 10/10",                    ok: () => Object.values(best).filter((v) => v === 10).length >= 5 },

  // --- Группы грамматики ---
  { id: "group_times",  medal: "⏳", title: "Группа «Времена»",        desc: "Пройти все темы группы «Времена»",                    ok: () => groupDone("Времена") },
  { id: "group_modal",  medal: "🗝️", title: "Модальные глаголы",      desc: "Пройти все темы группы «Модальные глаголы»",          ok: () => groupDone("Модальные глаголы") },
  { id: "group_cond",   medal: "🌿", title: "Условные предложения",   desc: "Пройти все темы группы «Условные предложения и wish»",ok: () => groupDone("Условные предложения и wish") },

  // --- Особые ---
  { id: "flame",        medal: "🔥", title: "Огонёк горит",           desc: "Выполнить условие огонька учёбы",                     ok: () => flameActive() },
  { id: "custom5",      medal: "✏️", title: "Свои слова",             desc: "Добавить 5 своих слов",                               ok: () => custom.length >= 5 },
  { id: "custom25",     medal: "✏️", title: "Свой словарь",           desc: "Добавить 25 своих слов",                              ok: () => custom.length >= 25 }
];

function groupDone(name) {
  const g = GROUPS.find((x) => x.name === name);
  return g ? g.items.every((i) => passedGrammar.has(i)) : false;
}

function flameActive() {
  return viewedWords.size >= 20 && learned.size >= 10 && passedGrammar.size >= 2 && passedWordsQuiz;
}

let achievements = Object.create(null);
try {
  const a = JSON.parse(localStorage.getItem("el:achievements") || "{}");
  if (a && typeof a === "object") {
    Object.keys(a).forEach((k) => {
      if (typeof a[k] === "number" && a[k] > 0 && a[k] < 1e15) achievements[k] = a[k];
    });
  }
} catch (e) {}

function saveAchievements() {
  try { localStorage.setItem("el:achievements", JSON.stringify(achievements)); } catch (e) {}
  syncProgressToSupabase();
}

function goalCard(g) {
  const cur = Math.min(g.cur(), g.max);
  const pct = g.max ? Math.round((cur / g.max) * 100) : 0;

  const card = document.createElement("div");
  card.className = "goal";

  const title = document.createElement("div");
  title.className = "goal-title";
  title.textContent = g.title;

  const bar = document.createElement("div");
  bar.className = "goal-bar";

  const fill = document.createElement("div");
  fill.style.width = pct + "%";

  bar.appendChild(fill);

  const num = document.createElement("div");
  num.className = "goal-num";
  num.textContent = cur + " из " + g.max;

  card.appendChild(title);
  card.appendChild(bar);
  card.appendChild(num);

  return card;
}

function goalColumn(list) {
  const col = document.createElement("div");
  col.className = "goal-col";

  const active = list.filter((g) => g.cur() < g.max).slice(0, 2);

  active.forEach((g) => col.appendChild(goalCard(g)));

  return col;
}

function renderGoals() {
  const box = $("goalList");
  if (!box) return;

  box.innerHTML = "";

  const totalActive =
    GOALS_WORDS.filter((g) => g.cur() < g.max).length +
    GOALS_GRAMMAR.filter((g) => g.cur() < g.max).length +
    GOALS_QUIZ.filter((g) => g.cur() < g.max).length;

  if (!totalActive) {
    const p = document.createElement("p");
    p.className = "lead";
    p.textContent = "Все цели выполнены! Отличная работа.";
    box.appendChild(p);
    return;
  }

  box.appendChild(goalColumn(GOALS_WORDS));
  box.appendChild(goalColumn(GOALS_GRAMMAR));
  box.appendChild(goalColumn(GOALS_QUIZ));
}

function renderAchievements() {
  const box = $("achList");
  if (!box) return;

  let changed = false;
  ACHIEVEMENTS.forEach((a) => {
    if (!achievements[a.id] && a.ok()) {
      achievements[a.id] = Date.now();
      changed = true;
    }
  });
  if (changed) saveAchievements();

  box.innerHTML = ACHIEVEMENTS.map((a) => {
    const got = !!achievements[a.id];
    const date = got ? new Date(achievements[a.id]).toLocaleDateString("ru-RU") : "";
    return '<div class="ach' + (got ? " got" : "") + '">' +
      '<span class="ach-medal" aria-hidden="true">' + a.medal + "</span>" +
      '<div><div class="ach-title">' + esc(a.title) + "</div>" +
      '<div class="ach-desc">' + esc(a.desc) + "</div>" +
      (got ? '<div class="ach-date">Получено ' + esc(date) + "</div>" : "") +
      "</div></div>";
  }).join("");
}

function renderGoalsAndAch() {
  renderGoals();
  renderAchievements();
}

/* ---------- Переключатель темы ---------- */
const THEME_KEY = "el:theme";

function applyTheme(theme) {
  if (theme === "light" || theme === "dark") {
    document.documentElement.setAttribute("data-theme", theme);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }

  const btn = $("themeToggle");
  if (btn) {
    const dark = theme === "dark" ||
      (theme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    btn.textContent = dark ? "☀️" : "🌙";
    btn.setAttribute("aria-label", dark ? "Включить светлую тему" : "Включить тёмную тему");
  }
}

function currentTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
  applyTheme(next);
}

$("themeToggle").addEventListener("click", toggleTheme);

// Применяем сохранённую тему при загрузке
applyTheme(localStorage.getItem(THEME_KEY) || "");

  /* ---------- 15. Запуск ---------- */
  wTopicSet("Все");
  setMode("grammar");
  updateFlame();
  route();

/* ---------- Геймпад-помощник ---------- */
const padPet = document.createElement("div");
padPet.className = "pad-pet";
padPet.innerHTML =
  '<div class="pad-bubble" id="padBubble" aria-live="polite"></div>' +
  '<button type="button" class="pad-body" id="padBody" aria-label="Открыть игру «Собери слово»">' +
    '<img class="pad-img" src="game/gamepad.png" alt="" aria-hidden="true">' +
  '</button>';
document.body.appendChild(padPet);

const padBubble = padPet.querySelector("#padBubble");
const padBody = padPet.querySelector("#padBody");

let padHideTimer = null;

function padSay(text) {
  if (!padBubble) return;
  padBubble.textContent = text;
  padBubble.classList.add("show");
  if (padHideTimer) clearTimeout(padHideTimer);
  padHideTimer = setTimeout(() => padBubble.classList.remove("show"), 2600);
}

// Обёртки для совместимости с игрой
function catSay(text) { padSay(text); }
function catReact() {}

   /* ---------- Игра «Собери слово» (из «Для повторения») ---------- */
  const STARS_KEY = "el:stars";

  const REWARDED_WORDS_KEY = "el:rewardedWordGame";
  let rewardedWordGame = new Set();
  try {
    const rw = JSON.parse(localStorage.getItem(REWARDED_WORDS_KEY) || "[]");
    if (Array.isArray(rw)) rewardedWordGame = new Set(rw.filter((x) => typeof x === "string").slice(0, 10000));
  } catch (e) {}

  function saveRewardedWordGame() {
    try { localStorage.setItem(REWARDED_WORDS_KEY, JSON.stringify([...rewardedWordGame])); } catch (e) {}
  }


  let stars = 0;
  try {
    const s = parseInt(localStorage.getItem(STARS_KEY) || "0", 10);
    if (Number.isInteger(s) && s >= 0 && s < 1e9) stars = s;
  } catch (e) {}

  function saveStars() {
    try { localStorage.setItem(STARS_KEY, String(stars)); } catch (e) {}
    syncProgressToSupabase();
  }

  function updateGlobalStars() {
    const el = document.getElementById("globalStars");
    if (el) el.textContent = "⭐ " + stars;
  }

  const memModal = document.createElement("div");
  memModal.className = "cat-game-modal";
  memModal.hidden = true;
  memModal.innerHTML =
    '<div class="cat-game-backdrop"></div>' +
    '<div class="cat-game-card" role="dialog" aria-modal="true" aria-labelledby="memTitle">' +
      '<div class="cat-game-head">' +
        '<h2 class="cat-game-title" id="memTitle">Собери слово</h2>' +
        '<button type="button" class="flame-modal-close" aria-label="Закрыть">✕</button>' +
      '</div>' +
      '<div class="cat-game-meta">' +
        '<span id="memNote">Слово из повторения</span>' +
        '<span class="cat-game-stars" id="memStars">⭐ 0</span>' +
      '</div>' +
      '<div class="cat-game-task">' +
        '<div class="cat-game-ru" id="memRu">—</div>' +
        '<div class="cat-game-hintline" id="memHintline"></div>' +
      '</div>' +
      '<div class="cat-game-hintbox" id="memHintBox"></div>' +
      '<div class="cat-game-slots" id="memSlots"></div>' +
      '<div class="cat-game-tiles" id="memTiles"></div>' +
      '<div class="cat-game-fb" id="memFb"></div>' +
      '<div class="cat-game-actions">' +
        '<button type="button" class="cat-bulb-btn" id="memBulb">💡 <span id="memBulbCount">3</span></button>' +
        '<button type="button" class="btn" id="memReset">Сброс</button>' +
        '<button type="button" class="btn main" id="memNext">Следующее слово</button>' +
      '</div>' +
      '<p class="cat-game-note">* Слова берутся из раздела «Для повторения» и не исчезают из него после сборки.</p>' +
    '</div>';
  document.body.appendChild(memModal);

  const memRu = memModal.querySelector("#memRu");
  const memHintline = memModal.querySelector("#memHintline");
  const memHintBox = memModal.querySelector("#memHintBox");
  const memSlots = memModal.querySelector("#memSlots");
  const memTiles = memModal.querySelector("#memTiles");
  const memFb = memModal.querySelector("#memFb");
  const memStarsEl = memModal.querySelector("#memStars");
  const memBulb = memModal.querySelector("#memBulb");
  const memBulbCount = memModal.querySelector("#memBulbCount");
  const memReset = memModal.querySelector("#memReset");
  const memNext = memModal.querySelector("#memNext");

  let memWord = null;
  let memAnswer = [];
  let memSlotsState = [];    // { ch, fixed, tileIdx }
  let memTilesState = [];    // { ch, used }
  let memHintsLeft = 3;
  let memHintsUsed = 0;
  let memSolved = false;
  let memFailedOnce = false;

  let memPool = [];
  let memRepeatMode = false;

  function updateStarsUI() {
    if (memStarsEl) memStarsEl.textContent = "⭐ " + stars;
    updateGlobalStars();
  }

  function memPickWord() {
    if (!memPool.length) return null;
    const idx = Math.floor(Math.random() * memPool.length);
    const en = memPool.splice(idx, 1)[0];
    const w = ALL.find((x) => x.en === en);
    return w || null;
  }

  function memShuffleLetters(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    if (a.join("") === arr.join("") && a.length > 1) {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
    }
    return a;
  }

  function memRenderSlots() {
    memSlots.innerHTML = memSlotsState.map((s, i) => {
      const cls = "mem-slot" + (s.fixed ? " fixed" : (s.ch ? " filled" : ""));
      return '<div class="' + cls + '" data-slot="' + i + '">' + esc(s.ch || "") + '</div>';
    }).join("");
  }

  function memRenderTiles() {
    memTiles.innerHTML = memTilesState.map((t, i) =>
      '<button type="button" class="mem-tile" data-tile="' + i + '"' + (t.used ? " disabled" : "") + '>' + esc(t.ch) + '</button>'
    ).join("");
  }

  function memUpdateSlotsClick() {
    memSlots.querySelectorAll(".mem-slot").forEach((el) => {
      el.addEventListener("click", () => {
        if (memSolved) return;
        const i = Number(el.dataset.slot);
        const s = memSlotsState[i];
        if (!s.ch || s.fixed) return;

        s.ch = "";
        if (s.tileIdx >= 0 && memTilesState[s.tileIdx]) {
          memTilesState[s.tileIdx].used = false;
          s.tileIdx = -1;
        }

        memRenderSlots();
        memRenderTiles();
        memUpdateSlotsClick();
        memUpdateTilesClick();
        memFb.textContent = "";
        memFb.className = "cat-game-fb";
      });
    });
  }

  function memUpdateTilesClick() {
    memTiles.querySelectorAll(".mem-tile").forEach((el) => {
      el.addEventListener("click", () => {
        if (memSolved) return;
        const i = Number(el.dataset.tile);
        const t = memTilesState[i];
        if (t.used) return;

        const slotIdx = memSlotsState.findIndex((s) => !s.ch && !s.fixed);
        if (slotIdx === -1) return;

        memSlotsState[slotIdx].ch = t.ch;
        memSlotsState[slotIdx].tileIdx = i;
        t.used = true;

        memRenderSlots();
        memRenderTiles();
        memUpdateSlotsClick();
        memUpdateTilesClick();
        memFb.textContent = "";
        memFb.className = "cat-game-fb";
        memCheckSolved();
      });
    });
  }

  function memCheckSolved() {
    if (memSlotsState.some((s) => !s.ch)) return;

    const attempt = memSlotsState.map((s) => s.ch).join("");
    if (attempt === memAnswer.join("")) {
            memSolved = true;

      if (memRepeatMode || rewardedWordGame.has(memWord.en)) {
        memFb.className = "cat-game-fb ok";
        memFb.textContent = "Верно! (без звёзд — уже учитывалось)";
      } else {
        let reward = 10;
        if (memHintsUsed === 1) reward = 7;
        else if (memHintsUsed === 2) reward = 5;
        else if (memHintsUsed >= 3) reward = 3;
        if (memFailedOnce) reward = Math.max(0, reward - 5);

        stars += reward;
        saveStars();
        updateStarsUI();

        rewardedWordGame.add(memWord.en);
        saveRewardedWordGame();

        memFb.className = "cat-game-fb ok";
        memFb.textContent = "Верно! +" + reward + " ⭐";
        catSay("Собрал слово! +" + reward + " ⭐");
      }

      memSlots.querySelectorAll(".mem-slot").forEach((el) => el.classList.add("ok"));
      catReact("happy");
      catSay("Собрал слово! +" + reward + " ⭐");
    } else {
      memFailedOnce = true;
      memFb.className = "cat-game-fb bad";
      memFb.textContent = "Неверно. Попробуй ещё.";
      catReact("sad");
      memSlots.querySelectorAll(".mem-slot").forEach((el) => el.classList.add("bad"));

      setTimeout(() => {
        memSlotsState.forEach((s) => {
          if (!s.fixed) {
            s.ch = "";
            if (s.tileIdx >= 0 && memTilesState[s.tileIdx]) {
              memTilesState[s.tileIdx].used = false;
            }
            s.tileIdx = -1;
          }
        });
        memRenderSlots();
        memRenderTiles();
        memUpdateSlotsClick();
        memUpdateTilesClick();
        memFb.textContent = "";
        memFb.className = "cat-game-fb";
      }, 800);
    }
  }

  function memStartRound() {
    memFb.textContent = "";
    memFb.className = "cat-game-fb";
    memHintBox.classList.remove("show");
    memHintBox.textContent = "";

    if (!memPool.length) {
      if (!review.size) {
        memWord = null;
        memRu.textContent = "В «Для повторения» пока нет слов";
        memHintline.textContent = "Добавь слова на карточках, чтобы сыграть.";
        memSlots.innerHTML = "";
        memTiles.innerHTML = "";
        memBulb.disabled = true;
        memReset.disabled = true;
        memNext.disabled = true;
        return;
      }

      memWord = null;
      memRu.textContent = "Ты собрал все слова!";
      memHintline.textContent = "Хочешь повторить?";
      memSlots.innerHTML = "";
      memTiles.innerHTML = "";
      memBulb.disabled = true;
      memReset.disabled = true;
      memNext.disabled = false;
      memNext.textContent = "Повторить";
      memFb.className = "cat-game-fb ok";
      memFb.innerHTML = 'Все слова из «Для повторения» собраны!<br><span style="font-size:0.8em;color:var(--muted);">* За повторную сборку звёзды не начисляются.</span>';
      catReact("happy");
      return;
    }

    memWord = memPickWord();
    if (!memWord) {
      memRu.textContent = "В «Для повторения» пока нет слов";
      memHintline.textContent = "Добавь слова на карточках, чтобы сыграть.";
      memSlots.innerHTML = "";
      memTiles.innerHTML = "";
      memBulb.disabled = true;
      memReset.disabled = true;
      memNext.disabled = true;
      return;
    }

    memBulb.disabled = false;
    memReset.disabled = false;
    memNext.disabled = false;
    memNext.textContent = "Следующее слово";

    memSolved = false;
    memFailedOnce = false;
    memHintsUsed = 0;
    memHintsLeft = 3;

    memRu.textContent = memWord.ru;
    memHintline.textContent = "Собери слово по буквам";

    memAnswer = memWord.en.replace(/^to\s+/i, "").replace(/\s+/g, "").split("");
    memSlotsState = memAnswer.map(() => ({ ch: "", fixed: false, tileIdx: -1 }));
    memTilesState = memShuffleLetters(memAnswer).map((ch) => ({ ch, used: false }));

    memBulbCount.textContent = String(memHintsLeft);
    memBulb.disabled = false;

    memRenderSlots();
    memRenderTiles();
    memUpdateSlotsClick();
    memUpdateTilesClick();
    updateStarsUI();
  }

  function memOpen() {
    memModal.hidden = false;
    document.body.classList.add("modal-open");
    memPool = [...review];
    memRepeatMode = false;
    memStartRound();
  }

  function memClose() {
    memModal.hidden = true;
    document.body.classList.remove("modal-open");
  }

  // Подсказки
  memBulb.addEventListener("click", () => {
    if (!memWord || memSolved || memHintsLeft <= 0) return;

    const closed = [];
    memSlotsState.forEach((s, i) => {
      if (!s.fixed) closed.push(i);
    });
    if (!closed.length) {
      memBulb.disabled = true;
      return;
    }

    const pos = closed[Math.floor(Math.random() * closed.length)];
    const ch = memAnswer[pos];

    // Если в слоте уже стоит буква — освобождаем её плитку
    if (memSlotsState[pos].ch) {
      const s = memSlotsState[pos];
      if (s.tileIdx >= 0 && memTilesState[s.tileIdx]) {
        memTilesState[s.tileIdx].used = false;
      }
      s.ch = "";
      s.tileIdx = -1;
    }

    // Ищем свободную плитку с нужной буквой
    let tileIdx = memTilesState.findIndex((t) => !t.used && t.ch === ch);
    if (tileIdx === -1) {
      // Если свободной нет — освобождаем незафиксированный слот с такой же буквой
      for (let j = 0; j < memSlotsState.length; j++) {
        const s2 = memSlotsState[j];
        if (!s2.fixed && s2.ch === ch) {
          if (s2.tileIdx >= 0 && memTilesState[s2.tileIdx]) {
            memTilesState[s2.tileIdx].used = false;
          }
          s2.ch = "";
          s2.tileIdx = -1;
          tileIdx = memTilesState.findIndex((t) => !t.used && t.ch === ch);
          break;
        }
      }
    }

    memSlotsState[pos].ch = ch;
    memSlotsState[pos].fixed = true;
    if (tileIdx >= 0) {
      memTilesState[tileIdx].used = true;
      memSlotsState[pos].tileIdx = tileIdx;
    }

    memHintsUsed++;
    memHintsLeft--;
    memBulbCount.textContent = String(memHintsLeft);
    if (memHintsLeft <= 0) memBulb.disabled = true;

    memHintBox.textContent = "Подсказка: буква №" + (pos + 1) + " — «" + ch.toUpperCase() + "».";
    memHintBox.classList.add("show");

    memRenderSlots();
    memRenderTiles();
    memUpdateSlotsClick();
    memUpdateTilesClick();

    catSay("Подсказка!");
  });

  memReset.addEventListener("click", () => {
    if (!memWord || memSolved) return;

    memSlotsState.forEach((s) => {
      if (!s.fixed) {
        s.ch = "";
        if (s.tileIdx >= 0 && memTilesState[s.tileIdx]) {
          memTilesState[s.tileIdx].used = false;
        }
        s.tileIdx = -1;
      }
    });

    memRenderSlots();
    memRenderTiles();
    memUpdateSlotsClick();
    memUpdateTilesClick();
    memFb.textContent = "";
    memFb.className = "cat-game-fb";
  });

    memNext.addEventListener("click", () => {
    if (memNext.textContent === "Повторить") {
      memNext.textContent = "Следующее слово";
      memPool = [...review];
      memRepeatMode = true;
      memStartRound();
      return;
    }

    if (memWord && !memSolved && !memRepeatMode && !rewardedWordGame.has(memWord.en)) {
      stars = Math.max(0, stars - 5);
      saveStars();
      updateStarsUI();

      rewardedWordGame.add(memWord.en);
      saveRewardedWordGame();

      catSay("В следующий раз получится!");
    }

    memStartRound();
  });

  padBody.addEventListener("click", (e) => {
    e.stopPropagation();
    memOpen();
  });

  memModal.querySelector(".flame-modal-close").addEventListener("click", memClose);
  memModal.querySelector(".cat-game-backdrop").addEventListener("click", memClose);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !memModal.hidden) memClose();
  });

  // Показ звёзд в шапке сайта
  const starsChip = document.createElement("span");
  starsChip.className = "flame-count";
  starsChip.id = "globalStars";
  starsChip.style.cursor = "default";
  starsChip.textContent = "⭐ " + stars;
  if (flameParent) {
    const navEl = flameParent.querySelector("nav");
    if (navEl) flameParent.insertBefore(starsChip, navEl);
    else flameParent.appendChild(starsChip);
  }


    /* ---------- Начисление звёзд за задания, цели и достижения ---------- */
  const REWARDED_RUNS_KEY = "el:rewardedRuns";
  const REWARDED_GOALS_KEY = "el:rewardedGoals";
  const REWARDED_ACH_KEY = "el:rewardedAch";

  let rewardedRuns = new Set();
  let rewardedGoals = new Set();
  let rewardedAch = new Set();

  try {
    const rr = JSON.parse(localStorage.getItem(REWARDED_RUNS_KEY) || "[]");
    if (Array.isArray(rr)) rewardedRuns = new Set(rr.filter((x) => typeof x === "string").slice(0, 5000));

    const rg = JSON.parse(localStorage.getItem(REWARDED_GOALS_KEY) || "[]");
    if (Array.isArray(rg)) rewardedGoals = new Set(rg.filter((x) => typeof x === "string").slice(0, 1000));

    const ra = JSON.parse(localStorage.getItem(REWARDED_ACH_KEY) || "[]");
    if (Array.isArray(ra)) rewardedAch = new Set(ra.filter((x) => typeof x === "string").slice(0, 1000));
  } catch (e) {}

  function saveRewardedSets() {
    try {
      localStorage.setItem(REWARDED_RUNS_KEY, JSON.stringify([...rewardedRuns]));
      localStorage.setItem(REWARDED_GOALS_KEY, JSON.stringify([...rewardedGoals]));
      localStorage.setItem(REWARDED_ACH_KEY, JSON.stringify([...rewardedAch]));
    } catch (e) {}
  }

  function addStars(n) {
    if (!Number.isFinite(n) || n <= 0) return;
    stars += n;
    saveStars();
    updateStarsUI();
    if (typeof padSay === "function") padSay("+" + n + " ⭐");
  }

  // Проверка целей и достижений (начисляем один раз)
  function checkGoalsAndAchRewards() {
    let total = 0;

    // Обычные цели (пулы GOALS_WORDS / GOALS_GRAMMAR / GOALS_QUIZ)
    const allGoals = GOALS_WORDS.concat(GOALS_GRAMMAR, GOALS_QUIZ);
    allGoals.forEach((g) => {
      if (!rewardedGoals.has(g.id) && g.cur() >= g.max) {
        rewardedGoals.add(g.id);
        total += 2;
      }
    });

    // Достижения
    ACHIEVEMENTS.forEach((a) => {
      if (!rewardedAch.has(a.id) && a.ok()) {
        rewardedAch.add(a.id);
        total += 3;
      }
    });

    if (total > 0) {
      saveRewardedSets();
      addStars(total);
      if (typeof padSay === "function") padSay("Цели и достижения: +" + total + " ⭐");
    }
  }

  // Перехватываем updateFlame, чтобы цели/ачивки проверялись при каждом обновлении прогресса
  const _origUpdateFlameWithStars = updateFlame;
  updateFlame = function () {
    _origUpdateFlameWithStars();
    checkGoalsAndAchRewards();
  };

  // Начисление звёзд за завершённый раунд заданий (только за первый успешный раз)
  function awardQuizStars() {
    if (!run) return;

    const n = run.qs.length;
    const s = run.score;
    let earned = 0;
    let runKey = "";

    if (mode === "words") {
      if (s === 10) earned = 10;
      else if (s >= 8) earned = 5;
      else if (s >= 5) earned = 2;

      runKey = "words:" + $("pTopic").value;
    } else if (mode === "grammar") {
      const topicVal = $("pTopic").value;
      const isSingle = !(topicVal === "all" || /^g\d+$/.test(topicVal));

      if (isSingle) {
        const lessonId = Number(run.key.slice("grammar:".length));
        runKey = "grammar:" + lessonId;
        if (s === 3 && !passedGrammar.has(lessonId)) earned = 3;
      } else {
        runKey = "grammar:" + topicVal;
        if (s === 10) earned = 8;
        else if (s >= 8) earned = 4;
        else if (s >= 5) earned = 2;
      }
    }

    if (earned > 0 && runKey) {
      if (rewardedRuns.has(runKey)) {
        earned = 0;
      } else {
        rewardedRuns.add(runKey);
        saveRewardedSets();
      }
    }

    if (earned > 0) {
      addStars(earned);

      const fb = $("pQuiz");
      if (fb) {
        const bonus = document.createElement("div");
        bonus.className = "hint";
        bonus.style.marginTop = "10px";
        bonus.style.color = "var(--accent-2)";
        bonus.textContent = "⭐ Награда за раунд: +" + earned + " звёзд";
        fb.appendChild(bonus);
      }

      const info = $("pInfo");
      if (info) info.textContent = "Начислено: +" + earned + " ⭐";
    } else if (runKey && rewardedRuns.has(runKey) && s >= 5) {
      const fb = $("pQuiz");
      if (fb) {
        const bonus = document.createElement("div");
        bonus.className = "hint";
        bonus.style.marginTop = "10px";
        bonus.style.color = "var(--muted)";
        bonus.textContent = "За этот раунд звёзды уже начислялись ранее.";
        fb.appendChild(bonus);
      }
    }
  }

  // Вызываем awardQuizStars() в конце finish() через обёртку
  const _origFinish = finish;
  finish = function () {
    _origFinish();
    awardQuizStars();
  };

  // Первичная проверка целей и достижений при загрузке
  setTimeout(checkGoalsAndAchRewards, 300);






/* =====================================
   АВТОРИЗАЦИЯ SUPABASE
===================================== */

let currentUser = null;

async function initAuth() {
  if (!window.supabase) {
    console.error('Ошибка: клиент Supabase не создан.');
    return;
  }
  const { data: { session } } = await window.supabase.auth.getSession();
  currentUser = session?.user || null;
  updateAuthButton();

  window.supabase.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;
    updateAuthButton();
    if (currentUser) loadProgressFromSupabase();
  });

  if (currentUser) await loadProgressFromSupabase();
}

function updateAuthButton() {
  const btn = document.getElementById('authBtn');
  if (!btn) return;
  btn.textContent = currentUser
    ? '👤 ' + (currentUser.user_metadata?.name || currentUser.email)
    : 'Войти';
}

async function signUp(email, password, name) {
  const { data, error } = await window.supabase.auth.signUp({
    email,
    password,
    options: { data: { name } }
  });
  if (error) throw error;
  return data.user;
}

async function signIn(email, password) {
  const { data, error } = await window.supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

async function signOut() {
  await window.supabase.auth.signOut();
  currentUser = null;
  updateAuthButton();
}

function openAuthModal(mode = 'login') {
  let overlay = document.getElementById('authOverlay');
  if (overlay) overlay.remove();

  overlay = document.createElement('div');
  overlay.id = 'authOverlay';
  overlay.style.cssText = `
    position:fixed; inset:0; background:rgba(0,0,0,.6); z-index:99999;
    display:flex; align-items:center; justify-content:center; padding:16px;
  `;

  overlay.innerHTML = `
    <div style="background:#1b2233; color:#fff; border-radius:20px; padding:24px; width:100%; max-width:360px; box-shadow:0 20px 60px #0008;">
      <h2 style="margin:0 0 16px; font-size:20px;">${mode === 'login' ? 'Вход' : 'Регистрация'}</h2>
      ${mode === 'register' ? '<input id="authName" placeholder="Имя" style="width:100%; padding:12px; border-radius:12px; border:1px solid #ffffff22; background:#0f172a; color:#fff; margin-bottom:10px; box-sizing:border-box;">' : ''}
      <input id="authEmail" type="email" placeholder="Email" style="width:100%; padding:12px; border-radius:12px; border:1px solid #ffffff22; background:#0f172a; color:#fff; margin-bottom:10px; box-sizing:border-box;">
      <input id="authPassword" type="password" placeholder="Пароль (минимум 6 символов)" style="width:100%; padding:12px; border-radius:12px; border:1px solid #ffffff22; background:#0f172a; color:#fff; margin-bottom:10px; box-sizing:border-box;">
      <div id="authError" style="color:#ff7b7b; font-size:14px; margin-bottom:10px; display:none;"></div>
      <button id="authSubmit" style="width:100%; padding:12px; border-radius:12px; border:0; background:#ffd56a; color:#222; font-weight:700; font-size:16px; cursor:pointer; margin-bottom:10px;">
        ${mode === 'login' ? 'Войти' : 'Создать аккаунт'}
      </button>
      <button id="authToggle" style="width:100%; padding:10px; border-radius:12px; border:1px solid #ffffff22; background:transparent; color:#fff; font-size:14px; cursor:pointer; margin-bottom:6px;">
        ${mode === 'login' ? 'Нет аккаунта? Регистрация' : 'Уже есть аккаунт? Войти'}
      </button>
      <button id="authCancel" style="width:100%; padding:10px; border-radius:12px; border:0; background:transparent; color:#aaa; font-size:14px; cursor:pointer;">
        Отмена
      </button>
    </div>
  `;

  document.body.appendChild(overlay);

  overlay.querySelector('#authCancel').onclick = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
  overlay.querySelector('#authToggle').onclick = () => {
    overlay.remove();
    openAuthModal(mode === 'login' ? 'register' : 'login');
  };
  overlay.querySelector('#authSubmit').onclick = async () => {
    const email = overlay.querySelector('#authEmail').value.trim();
    const password = overlay.querySelector('#authPassword').value;
    const name = overlay.querySelector('#authName')?.value.trim();
    const err = overlay.querySelector('#authError');
    err.style.display = 'none';
    try {
      if (mode === 'login') await signIn(email, password);
      else await signUp(email, password, name);
      overlay.remove();
    } catch (e) {
      err.style.display = 'block';
      err.textContent =
        e.message?.includes('Invalid login') ? 'Неверный email или пароль'
        : e.message?.includes('already registered') ? 'Такой email уже занят'
        : e.message?.includes('Password') ? 'Пароль слишком короткий (минимум 6 символов)'
        : 'Ошибка: ' + e.message;
    }
  };
}

initAuth();

document.getElementById('authBtn')?.addEventListener('click', () => {
  if (currentUser) {
    if (confirm('Выйти из аккаунта?')) signOut();
  } else {
    openAuthModal('login');
  }
});

document.getElementById('menuToggle')?.addEventListener('click', () => {
  document.getElementById('navlinks')?.classList.toggle('open');
});

// Синхронизация звёзд в мобильное меню
setInterval(() => {
  const desktopStars = document.getElementById('globalStars');
  const mobileStars = document.getElementById('mobileStars');
  if (desktopStars && mobileStars) {
    mobileStars.textContent = desktopStars.textContent;
  }
}, 1000);


/* =====================================
   СИНХРОНИЗАЦИЯ ПРОГРЕССА С SUPABASE
===================================== */

// Собираем весь прогресс в один объект
function collectProgress() {
  return {
    known: [...known],
    best: { ...best },
    review: [...review],
    learned: [...learned],
    viewedWords: [...viewedWords],
    readLessons: [...readLessons],
    passedGrammar: [...passedGrammar],
    passedWordsQuiz: passedWordsQuiz,
    quizzesDone: quizzesDone,
    streak: streak,
    daily: daily,
    stars: stars,
    custom: custom,
    customGoals: customGoals,
    achievements: achievements,
    rewardedWordGame: [...rewardedWordGame],
    rewardedRuns: [...rewardedRuns],
    rewardedGoals: [...rewardedGoals],
    rewardedAch: [...rewardedAch],
    theme: localStorage.getItem("el:theme") || ""
  };
}

// Применяем загруженный с сервера прогресс
function applyProgress(data) {
  if (!data || typeof data !== 'object') return;

  const safeArr = (v) => Array.isArray(v) ? v : [];
  const safeSet = (v) => new Set(safeArr(v));

  if (Array.isArray(data.known)) known = new Set(data.known);
  if (data.best && typeof data.best === 'object') {
    best = Object.create(null);
    Object.keys(data.best).forEach(k => {
      if (Number.isInteger(data.best[k]) && data.best[k] >= 0 && data.best[k] <= 10) best[k] = data.best[k];
    });
  }
  if (Array.isArray(data.review)) review = new Set(data.review);
  if (Array.isArray(data.learned)) learned = new Set(data.learned);
  if (Array.isArray(data.viewedWords)) viewedWords = new Set(data.viewedWords);
  if (Array.isArray(data.readLessons)) readLessons = new Set(data.readLessons);
  if (Array.isArray(data.passedGrammar)) passedGrammar = new Set(data.passedGrammar);
  if (typeof data.passedWordsQuiz === 'boolean') passedWordsQuiz = data.passedWordsQuiz;
  if (Number.isInteger(data.quizzesDone)) quizzesDone = data.quizzesDone;
  if (data.streak && typeof data.streak === 'object') {
    streak = { count: data.streak.count || 0, last: data.streak.last || "" };
  }
  if (data.daily && typeof data.daily === 'object') {
    daily = {
      date: data.daily.date || "",
      viewed: safeArr(data.daily.viewed),
      learned: safeArr(data.daily.learned),
      grammar: safeArr(data.daily.grammar),
      quiz: !!data.daily.quiz
    };
  }
  if (Number.isInteger(data.stars)) stars = data.stars;
  if (Array.isArray(data.custom)) custom = data.custom;
  if (Array.isArray(data.customGoals)) customGoals = data.customGoals;
  if (data.achievements && typeof data.achievements === 'object') {
    achievements = Object.create(null);
    Object.keys(data.achievements).forEach(k => {
      if (typeof data.achievements[k] === 'number') achievements[k] = data.achievements[k];
    });
  }
  if (Array.isArray(data.rewardedWordGame)) rewardedWordGame = new Set(data.rewardedWordGame);
  if (Array.isArray(data.rewardedRuns)) rewardedRuns = new Set(data.rewardedRuns);
  if (Array.isArray(data.rewardedGoals)) rewardedGoals = new Set(data.rewardedGoals);
  if (Array.isArray(data.rewardedAch)) rewardedAch = new Set(data.rewardedAch);
  if (data.theme === 'dark' || data.theme === 'light') applyTheme(data.theme);
}

// Отправка на сервер (с дебаунсом, чтобы не спамить при каждом клике)
let syncTimer = null;
function syncProgressToSupabase() {
  if (!currentUser) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    syncTimer = null;
    if (!currentUser) return;
    try {
      const { error } = await window.supabase
        .from('user_state')
        .upsert({
          user_id: currentUser.id,
          data: collectProgress(),
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id' });
      if (error) console.warn('[sync] error:', error.message);
    } catch (e) {
      console.warn('[sync] exception:', e);
    }
  }, 1500); // отправляем через 1.5 сек после последнего изменения
}

// Загрузка при входе
async function loadProgressFromSupabase() {
  if (!currentUser) return;
  try {
    const { data, error } = await window.supabase
      .from('user_state')
      .select('data')
      .eq('user_id', currentUser.id)
      .single();
    if (error && error.code !== 'PGRST116') { // PGRST116 = нет записи
      console.warn('[sync] load error:', error.message);
      return;
    }
    if (data && data.data) {
      applyProgress(data.data);
      // Перерисовываем UI
      wTopicSet(wTopic);
      updateFlame();
      updateGlobalStars();
    }
  } catch (e) {
    console.warn('[sync] load exception:', e);
  }
}
// Загрузка при входе
async function loadProgressFromSupabase() {
  if (!currentUser) return;
  try {
    const { data, error } = await window.supabase
      .from('user_state')
      .select('data')
      .eq('user_id', currentUser.id)
      .single();
    if (error && error.code !== 'PGRST116') { // PGRST116 = нет записи
      console.warn('[sync] load error:', error.message);
      return;
    }
    if (data && data.data) {
      applyProgress(data.data);
      // Перерисовываем UI
      wTopicSet(wTopic);
      updateFlame();
      updateGlobalStars();
    }
  } catch (e) {
    console.warn('[sync] load exception:', e);
  }
}
