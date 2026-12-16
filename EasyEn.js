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

 

    /* ---------- Огонёк учёбы: серия дней ---------- */
  const STREAK_KEY = "el:streak";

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

  function flameConditionsMet() {
    return viewedWords.size >= 20 && learned.size >= 10 && passedGrammar.size >= 2 && passedWordsQuiz;
  }

  function updateStreak() {
    const today = todayStr();
    const met = flameConditionsMet();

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
      '<p class="flame-modal-lead">Занимайся каждый день. День засчитывается, когда выполнены все условия. Пропустил день — серия сбрасывается.</p>' +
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

    const cond = {
      words: viewedWords.size >= 20,
      learned: learned.size >= 10,
      grammar: passedGrammar.size >= 2,
      quiz: passedWordsQuiz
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
  }

  function save() {
  try {
    localStorage.setItem("el:known", JSON.stringify([...known]));
    localStorage.setItem("el:best", JSON.stringify(best));
    localStorage.setItem("el:review", JSON.stringify([...review]));
    localStorage.setItem("el:learned", JSON.stringify([...learned]));
  } catch (e) {}
  updateFlame();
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

  /* ---------- 12. Раздел «Слова» ---------- */
  let wTopic = "Все", wOrder = [], wPos = 0, wBusy = false;
  const wordsOf = (t) => ALL.map((_, i) => i).filter((i) =>
  t === "Все" ||
  (t === REVIEW ? review.has(ALL[i].en) :
   t === VIEWED ? viewedWords.has(ALL[i].en) :
   ALL[i].topic === t)
);

  const scene = $("wScene"), wCard = $("wCard");

  function wRender() {
    const w = ALL[wOrder[wPos]];

    
    // Возвращаем карточку лицевой стороной мгновенно, без анимации,
    // иначе во время переворота мелькает перевод новой карточки.
    wCard.style.transition = "none";
    wCard.classList.remove("flipped");
    void wCard.offsetWidth;
    wCard.style.transition = "";

    $("wTag").textContent = w.topic;
    $("wEn").textContent = w.en;
    $("wRu").textContent = w.ru;
    $("wReview").textContent = review.has(w.en) ? "Убрать из повторения" : "В повторение";
    $("wInfo").textContent = "";

    const k = wOrder.filter((i) => known.has(ALL[i].en)).length;
    $("wPos").textContent = "Слово " + (wPos + 1) + " из " + wOrder.length;
    $("wKnown").textContent = "Знаю: " + k + " из " + wOrder.length;
    $("wBar").style.width = (k / wOrder.length * 100) + "%";
  }

  function wGo(step) {
    wPos = (wPos + step + wOrder.length) % wOrder.length;

    if (!reduceMotion()) {
      scene.classList.remove("slide");
      void scene.offsetWidth;
      scene.classList.add("slide");
      setTimeout(() => scene.classList.remove("slide"), 350);
    }

    wRender();
  }

  function wTopicSet(t) {
    const list = wordsOf(t);

    if (!list.length) {
      $("wInfo").textContent = "В теме «" + t + "» пока нет слов. Нажимай «В повторение» на карточках.";
      $("wSelect").value = wTopic;
      return;
    }

    wTopic = t;
    wOrder = list;
    wPos = 0;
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

  // Обновляет число слов у пункта «Для повторения».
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
    wOrder = shuffle(wOrder);
    wPos = 0;
    wRender();
  });

  // Кнопка «В повторение»: добавляет слово в тему «Для повторения» или убирает его оттуда.
  $("wReview").addEventListener("click", () => {
    const en = ALL[wOrder[wPos]].en;
    learned.delete(en);

    if (review.has(en)) {
      review.delete(en);
      save();
      refreshReview();

      if (wTopic === REVIEW) {
        wOrder.splice(wPos, 1);

        if (!wOrder.length) {
          wTopicSet("Все");
          $("wInfo").textContent = "В «Для повторения» больше нет слов.";
          return;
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
    review.delete(en);
    refreshReview();
  }

  known.add(en);
  save();

  if (!reduceMotion()) scene.classList.add("celebrate");

  setTimeout(() => {
    scene.classList.remove("celebrate");

    if (wTopic === REVIEW) {
      wOrder = wordsOf(REVIEW);
      if (!wOrder.length) {
        wTopicSet("Все");
        wBusy = false;
        return;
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

    // Для одной конкретной темы — 3 вопроса.
    // Для общей подборки или группы — 10 вопросов.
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
        saveFlame();
      }
    }

    // Слова: один раунд из 10 вопросов, минимум 8 правильных.
    if (mode === "words" && n === 10 && s >= 8) {
      passedWordsQuiz = true;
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
