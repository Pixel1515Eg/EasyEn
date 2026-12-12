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
    { name: "Основы предложения", items: [0, 7, 17, 44, 43, 62] },
    { name: "Времена", items: [2, 3, 50, 4, 51, 20, 5, 52, 11, 33, 12, 21, 22, 36, 34, 35] },
    { name: "Страдательный залог", items: [14, 37, 38] },
    { name: "Условные предложения и wish", items: [13, 24, 48, 29] },
    { name: "Модальные глаголы", items: [9, 25, 60, 61] },
    { name: "Косвенная речь и придаточные", items: [23, 19, 41, 47] },
    { name: "Существительные, артикли, местоимения", items: [1, 32, 6, 15, 55, 45, 18, 27, 42] },
    { name: "Прилагательные и наречия", items: [8, 53, 26, 28, 40, 49] },
    { name: "Формы глагола", items: [16, 39, 59] },
    { name: "Предлоги", items: [10, 31, 54, 58] },
    { name: "Слова и сочетания", items: [30, 46, 56, 57, 63] }
  ];

  /* ---------- 10. Мелкие помощники ---------- */
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Сохранение прогресса в браузере (если браузер не разрешает, всё просто работает без сохранения)
  let known = new Set(), best = Object.create(null);   // Object.create(null): у объекта нет прототипа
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
  const validWords = new Set(ALL.map((w) => w.en));
  let review = new Set();
  try {
    const r = JSON.parse(localStorage.getItem("el:review") || "[]");
    if (Array.isArray(r)) review = new Set(r.filter((x) => typeof x === "string" && validWords.has(x)).slice(0, 10000));
  } catch (e) {}
  function save() {
    try {
      localStorage.setItem("el:known", JSON.stringify([...known]));
      localStorage.setItem("el:best", JSON.stringify(best));
      localStorage.setItem("el:review", JSON.stringify([...review]));
    } catch (e) {}
  }

  function speak(text) {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text).replace(/^to /, "").slice(0, 100));
    u.lang = "en-US"; u.rate = 0.9;
    speechSynthesis.speak(u);
  }

  /* ---------- 11. Переключение разделов по адресу #words, #grammar, #practice ---------- */
  const VIEWS = ["words", "grammar", "practice"];
  function route() {
    const name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "words";
    VIEWS.forEach((v) => { $(v).hidden = v !== name; });
    document.querySelectorAll("nav a").forEach((a) => {
      if (a.dataset.tab === name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);

  /* ---------- 12. Раздел «Слова» ---------- */
  let wTopic = "Все", wOrder = [], wPos = 0, wBusy = false;
  const wordsOf = (t) => ALL.map((_, i) => i).filter((i) => t === "Все" || (t === REVIEW ? review.has(ALL[i].en) : ALL[i].topic === t));
  const scene = $("wScene"), wCard = $("wCard");

  function wRender() {
    const w = ALL[wOrder[wPos]];
    // Возвращаем карточку лицевой стороной мгновенно, без анимации,
    // иначе во время переворота мелькает перевод новой карточки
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
      scene.classList.remove("slide"); void scene.offsetWidth; scene.classList.add("slide");
      setTimeout(() => scene.classList.remove("slide"), 350);
    }
    wRender();
  }
  function wTopicSet(t) {
    const list = wordsOf(t);
    if (!list.length) {          // например, «Для повторения» пока пусто
      $("wInfo").textContent = "В теме «" + t + "» пока нет слов. Нажимай «В повторение» на карточках.";
      $("wSelect").value = wTopic;
      return;
    }
    wTopic = t; wOrder = list; wPos = 0;
    $("wSelect").value = t;
    wRender();
  }
  ["Все", REVIEW].concat(TOPICS).forEach((t) => {
    const o = document.createElement("option");
    o.value = t; o.textContent = t + " (" + wordsOf(t).length + ")";
    $("wSelect").appendChild(o);
  });
  // обновляет число слов у пункта «Для повторения»
  function refreshReview() {
    const o = [...$("wSelect").options].find((x) => x.value === REVIEW);
    if (o) o.textContent = REVIEW + " (" + review.size + ")";
  }
  $("wSelect").addEventListener("change", () => wTopicSet($("wSelect").value));

  wCard.addEventListener("click", () => wCard.classList.toggle("flipped"));
  wCard.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); wCard.classList.toggle("flipped"); } });
  $("wPrev").addEventListener("click", () => wGo(-1));
  $("wNext").addEventListener("click", () => { if (!wBusy) wGo(1); });   // просто следующая карточка, без отметок
  $("wSpeak").addEventListener("click", () => speak(ALL[wOrder[wPos]].en));
  $("wAgain").addEventListener("click", () => { known.delete(ALL[wOrder[wPos]].en); save(); wGo(1); });
  $("wShuffle").addEventListener("click", () => { wOrder = shuffle(wOrder); wPos = 0; wRender(); });
  // Кнопка «В повторение»: добавляет слово в тему «Для повторения» или убирает его оттуда
  $("wReview").addEventListener("click", () => {
    const en = ALL[wOrder[wPos]].en;
    if (review.has(en)) {
      review.delete(en);
      save(); refreshReview();
      if (wTopic === REVIEW) {                       // в подборке «Для повторения» слово сразу исчезает
        wOrder.splice(wPos, 1);
        if (!wOrder.length) { wTopicSet("Все"); $("wInfo").textContent = "В «Для повторения» больше нет слов."; return; }
        wPos = wPos % wOrder.length;
        wRender();
      }
      $("wInfo").textContent = "Убрано из «Для повторения»: " + en;
    } else {
      review.add(en);
      save(); refreshReview();
      $("wInfo").textContent = "Добавлено в «Для повторения»: " + en;
    }
    $("wReview").textContent = review.has(ALL[wOrder[wPos]].en) ? "Убрать из повторения" : "В повторение";
  });
  $("wKnow").addEventListener("click", () => {
    if (wBusy) return;
    wBusy = true;
    known.add(ALL[wOrder[wPos]].en); save();
    if (!reduceMotion()) scene.classList.add("celebrate");
    setTimeout(() => { scene.classList.remove("celebrate"); wGo(1); wBusy = false; }, reduceMotion() ? 0 : 450);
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
      const parts = line.split(/\s+[-–—]\s+|\||\t/).map((x) => x.replace(/[\u0000-\u001f\u007f]/g, "").trim());   // разделитель: тире, | или Tab
      if (parts.length >= 2 && parts[0] && parts[1]) added.push([parts[0].slice(0, 60), parts.slice(1).join(" - ").slice(0, 120)]);
    });
    if (custom.length + added.length > MAX_CUSTOM) { $("cInfo").textContent = "Слишком много слов: можно хранить не больше " + MAX_CUSTOM + "."; return; }
    if (!added.length) { $("cInfo").textContent = "Не нашёл ни одной пары. Пиши так: apple - яблоко"; return; }
    try { localStorage.setItem("el:custom", JSON.stringify(custom.concat(added))); }
    catch (e) { $("cInfo").textContent = "Браузер не даёт сохранить слова."; return; }
    location.reload();   // перезагружаем страницу, чтобы появилась тема «Мои слова»
  });
  $("cClear").addEventListener("click", () => {
    try { localStorage.removeItem("el:custom"); } catch (e) {}
    location.reload();
  });

  /* ---------- 13. Раздел «Грамматика» ---------- */
  // Один урок: раскрывающийся блок (номер в названии не пишем: у каждой группы свой порядок)
  const lessonHtml = (i) => { const l = LESSONS[i]; return (
    '<details id="lesson' + i + '"><summary>' + esc(l.t) + '</summary><div class="lesson">' +
    "<p>" + esc(l.intro) + "</p><ul>" + l.rules.map((r) => "<li>" + esc(r) + "</li>").join("") + "</ul>" +
    '<div class="ex">' + l.ex.map((e) => "<div><b>" + esc(e[0]) + "</b><span>" + esc(e[1]) + "</span></div>").join("") + "</div>" +
    '<div class="tip"><b>Частая ошибка.</b> ' + esc(l.tip) + "</div>" +
    '<button class="btn main" data-lesson="' + i + '">Потренировать эту тему</button></div></details>'
  ); };
  // Показывает все группы или одну выбранную
  function renderGrammar(group) {
    $("gList").innerHTML = GROUPS.filter((g) => group === "Все" || g.name === group).map((g) =>
      '<h2 class="gh">' + esc(g.name) + " <span>" + g.items.length + "</span></h2>" + g.items.map(lessonHtml).join("")
    ).join("");
  }
  ["Все"].concat(GROUPS.map((g) => g.name)).forEach((name) => {
    const b = document.createElement("button");
    b.className = "chip"; b.textContent = name;
    b.addEventListener("click", () => {
      [...$("gChips").children].forEach((c) => c.setAttribute("aria-pressed", c === b));
      renderGrammar(name);
    });
    $("gChips").appendChild(b);
  });
  $("gChips").firstChild.setAttribute("aria-pressed", "true");
  renderGrammar("Все");
  $("gList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-lesson]");
    if (!b) return;
    setMode("grammar");
    $("pTopic").value = b.dataset.lesson;
    location.hash = "#practice";
  });

  /* ---------- 14. Раздел «Задания» ---------- */
  let mode = "grammar", run = null;

  function setMode(m) {
    mode = m; run = null;
    $("mGrammar").setAttribute("aria-pressed", m === "grammar");
    $("mWords").setAttribute("aria-pressed", m === "words");
    const opts = m === "grammar"
      ? ['<option value="all">Все темы</option>'].concat(GROUPS.map((g, gi) =>
          '<optgroup label="' + esc(g.name) + '"><option value="g' + gi + '">Вся группа: ' + esc(g.name) + "</option>" +
          g.items.map((i) => '<option value="' + i + '">' + esc(LESSONS[i].t) + "</option>").join("") + "</optgroup>"))
      : ['<option value="all">Все темы</option>', '<option value="' + esc(REVIEW) + '">' + esc(REVIEW) + " (" + review.size + ")</option>"]
          .concat(TOPICS.map((t) => '<option value="' + esc(t) + '">' + esc(t) + "</option>"));
    $("pTopic").innerHTML = opts.join("");
    $("pSetup").hidden = false; $("pQuiz").hidden = true;
    showBest();
  }
  function bestKey() { return mode + ":" + $("pTopic").value; }
  function showBest() {
    const b = best[bestKey()];
    $("pBest").textContent = b === undefined ? "" : "Твой лучший результат в этой теме: " + b + " из 10";
  }
  $("pTopic").addEventListener("change", showBest);
  $("mGrammar").addEventListener("click", () => setMode("grammar"));
  $("mWords").addEventListener("click", () => setMode("words"));

  function buildGrammar(topic) {
    let pool;
    if (topic === "all") pool = GQ;
    else if (/^g\d+$/.test(topic)) {                       // вся группа тем
      const g = GROUPS[Number(topic.slice(1))];
      const set = new Set(g ? g.items : []);
      pool = GQ.filter((q) => set.has(q[0]));
    } else pool = GQ.filter((q) => q[0] === Number(topic));
    return shuffle(pool).slice(0, 10).map((q) => ({
      text: q[1], grammar: true, expl: q[4], lesson: q[0],
      opts: shuffle(q[2].map((t, i) => ({ t, ok: i === q[3] })))
    }));
  }
  function buildWords(topic) {
    const pool = ALL.filter((w) => topic === "all" || (topic === REVIEW ? review.has(w.en) : w.topic === topic));
    const base = pool.length >= 4 ? pool : ALL;
    return shuffle(pool).slice(0, 10).map((w) => {
      const toRu = Math.random() < 0.5;                       // случайно: с английского на русский или наоборот
      const wrong = shuffle(base.filter((x) => x.en !== w.en)).slice(0, 3);
      return {
        text: toRu ? "Как переводится «" + w.en + "»?" : "Как по-английски «" + w.ru + "»?",
        speakWord: w.en,
        en: w.en,
        expl: w.en + " — " + w.ru,
        opts: shuffle([{ t: toRu ? w.ru : w.en, ok: true }].concat(wrong.map((x) => ({ t: toRu ? x.ru : x.en, ok: false }))))
      };
    });
  }

  $("pStart").addEventListener("click", () => {
    const topic = $("pTopic").value;
    const qs = mode === "grammar" ? buildGrammar(topic) : buildWords(topic);
    if (!qs.length) {
      $("pBest").textContent = topic === REVIEW ? "В «Для повторения» пока нет слов. Нажимай «В повторение» на карточках." : "В этой теме пока нет вопросов.";
      return;
    }
    run = { qs, i: 0, score: 0, wrong: [], key: bestKey() };
    $("pSetup").hidden = true; $("pQuiz").hidden = false;
    ask();
  });

  function ask() {
    const q = run.qs[run.i];
    const prompt = esc(q.text).replace("___", '<span class="blank">_____</span>');
    $("pQuiz").innerHTML =
      '<div class="qmeta"><span>Вопрос ' + (run.i + 1) + " из " + run.qs.length + "</span><span>Верно: " + run.score + "</span></div>" +
      '<div class="prompt">' + prompt + "</div>" +
      '<div class="opts">' + q.opts.map((o, k) => '<button class="opt" data-k="' + k + '">' + esc(o.t) + "</button>").join("") + "</div>" +
      '<div id="pFb" hidden></div>';
    $("pQuiz").querySelectorAll(".opt").forEach((b) => b.addEventListener("click", () => answer(Number(b.dataset.k))));
  }

  function answer(k) {
    const q = run.qs[run.i], good = q.opts[k].ok;
    document.querySelectorAll(".opt").forEach((b, j) => {
      b.disabled = true;
      if (q.opts[j].ok) b.classList.add("ok");
      else if (j === k) b.classList.add("bad");
    });
    if (good) run.score++; else run.wrong.push(q);
    const last = run.i === run.qs.length - 1;
    const fb = $("pFb");
    fb.hidden = false;
    fb.className = "fb " + (good ? "ok" : "bad");
    fb.innerHTML = "<b>" + (good ? "Верно!" : "Неверно.") + "</b> " + esc(q.expl) +
      '<div class="controls">' + (q.speakWord ? '<button class="btn" id="pSay">Озвучить</button>' : "") +
      '<button class="btn main" id="pNext">' + (last ? "Результат" : "Дальше") + "</button></div>";
    if (q.speakWord) $("pSay").addEventListener("click", () => speak(q.speakWord));
    $("pNext").addEventListener("click", () => { run.i++; if (run.i < run.qs.length) ask(); else finish(); });
    $("pNext").focus();
  }

  function finish() {
    const n = run.qs.length, s = run.score;
    if (best[run.key] === undefined || s > best[run.key]) { best[run.key] = s; save(); }
    const msg = s >= 9 ? "Отлично!" : s >= 7 ? "Хорошо!" : s >= 5 ? "Неплохо, но стоит повторить тему." : "Пока тяжело. Загляни в раздел " + (mode === "grammar" ? "«Грамматика»" : "«Слова»") + " и попробуй ещё раз.";
    const mistakes = run.wrong.length
      ? '<p><b>Над чем поработать:</b></p><ul class="review">' + run.wrong.map((q) => {
          const right = q.opts.find((o) => o.ok).t;
          return "<li>" + esc(q.text).replace("___", "<b>" + esc(right) + "</b>") + (q.grammar ? "" : " <b>" + esc(right) + "</b>") + "<br><span class=\"hint\">" + esc(q.expl) + "</span></li>";
        }).join("") + "</ul>"
      : "";
    $("pQuiz").innerHTML = '<div class="hint">Раунд завершён</div><div class="score">' + s + " из " + n + "</div><p>" + msg + "</p>" + mistakes +
      '<div class="controls"><button class="btn main" id="pAgain">Ещё раз</button><button class="btn" id="pOther">Другая тема</button>' +
      (mode === "words" && run.wrong.length ? '<button class="btn" id="pToReview">Добавить ошибки в «Для повторения»</button>' : "") +
      '</div><div class="hint" id="pInfo"></div>';
    $("pAgain").addEventListener("click", () => $("pStart").click());
    $("pOther").addEventListener("click", () => setMode(mode));
    if ($("pToReview")) $("pToReview").addEventListener("click", () => {
      run.wrong.forEach((q) => { if (q.en) review.add(q.en); });
      save(); refreshReview();
      $("pToReview").disabled = true;
      $("pInfo").textContent = "Добавлено слов в «Для повторения»: " + run.wrong.length;
    });
  }

  /* ---------- 15. Запуск ---------- */
  wTopicSet("Все");
  setMode("grammar");
  route();