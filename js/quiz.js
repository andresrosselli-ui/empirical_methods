// Two short quizzes (3 questions each, one at a time, score + medal at the end).
// Every correct answer is computed from the data files (cities.geojson, effects.json, city_wiki.json)
// and, for the protest quiz, with the same formulas as the visuals (js/formulas.js).
(function () {
  const FAR_EAST_LON = 110;            // same edge as the map's "Far East" view

  Promise.all([loadData("data/cities.geojson"), loadData("data/effects.json"), loadData("data/city_wiki.json")])
    .then(([cities, effects, wiki]) => {
      const C = cities.features.map(f => ({ ...f.properties, lon: f.geometry.coordinates[0] }));
      const nameOf = c => (wiki[c.city] && wiki[c.city].name) || c.city;
      const outcome = key => effects.outcomes.find(o => o.key === key);

      makeQuiz(document.getElementById("map-quiz"), "Map quiz", mapQuestions(C, nameOf));
      makeQuiz(document.getElementById("protest-quiz"), "Protest quiz", protestQuestions(outcome));
    })
    .catch(err => console.error("Quiz:", err));

  // ------------------------------------------------------------------ questions: map
  function mapQuestions(C, nameOf) {
    const fmt = d3.format(",");
    // 1. Largest protest: the top city by n_ave; distractors are the next three largest protests.
    const top = C.slice().sort((a, b) => b.n_ave - a.n_ave).slice(0, 4);
    const q1 = {
      type: "choice",
      text: "Which city had the largest protest in December 2011?",
      options: top.map(nameOf),
      correct: 0,
      explain: top.map(c => `${nameOf(c)}: about ${fmt(Math.round(c.n_ave))}`).join(" · "),
    };
    // 2. Far East, no students from Durov's cohort but some from the cohort one older.
    const farEast = C.filter(c => c.lon >= FAR_EAST_LON && c.SPbSU2 === 0 && c.SPbSU3 > 0);
    const q2 = {
      type: "typed",
      text: "Name a city in Russia's Far East (east of 110°E) that sent no students from Durov's cohort, but some from the cohort one older.",
      hint: "Tip: switch the map to “The instrument” and the “Far East” view, and compare the cohorts.",
      answers: farEast, nameOf,
    };
    // 3. Any city with a protest that sent at least one student from Durov's cohort.
    const both = C.filter(c => c.dumprot === 1 && c.SPbSU2 > 0);
    const q3 = {
      type: "typed",
      text: "Name a city that had a protest in December 2011 and sent at least one student from Durov's cohort.",
      answers: both, nameOf,
    };
    return [q1, q2, q3];
  }

  // ------------------------------------------------------------------ questions: protests (OLS vs IV)
  function protestQuestions(outcome) {
    const prot = outcome("logprot"), chance = outcome("dumprot");
    const base = prot.mean_protesters;
    const steps = prot.specs.map(s => s.controls);
    // Control steps by their label in effects.json (see R/export_for_website.R); "all" = the last step.
    const step = label => { const i = steps.indexOf(label); if (i < 0) throw new Error("No control step " + label); return i; };
    const STEP = { pop: step("+ Population"), age: step("+ Age & education"), all: steps.length - 1 };
    const coef = (o, step, est) => o.specs[step][est].b;
    // Same rounding as the visual: it shows the baseline and the prediction as whole numbers.
    const predicted = (step, est, x) => Math.round(VK.protesters(base, coef(prot, step, est), x));
    const extra = (step, est, x) => predicted(step, est, x) - Math.round(base);
    const ppText = (step, est, x) => VK.pp(VK.protestChange(coef(chance, step, est), x) / 100);
    const people = v => `${v >= 0 ? "+" : "−"}${VK.fmtInt(Math.abs(v))} protesters`;
    const label = (step, est, x) => `${est === "iv" ? "IV" : "OLS"}, “${steps[step]}”, ${Math.round(x * 100)}% more VK users`;

    // 1. IV, "+ Age & education", 80% more VK users: additional protesters (prediction minus baseline).
    const s1 = STEP.age, x1 = 0.8;
    const q1 = choice(
      `Controlling for age and education, how many additional protesters does the IV estimate predict in a city with 80% more VK users? (The average protest had ${VK.fmtInt(base)} people.)`,
      people(extra(s1, "iv", x1)),
      [people(extra(s1, "ols", x1)), people(extra(s1 - 1, "iv", x1)), people(extra(s1 + 1, "iv", x1)),
       people(extra(s1, "iv", 0.5)), people(extra(s1, "iv", 0.7)), people(extra(s1, "iv", 0.9))],
      `${label(s1, "iv", x1)}: b = ${coef(prot, s1, "iv").toFixed(3)}, so ${VK.fmtInt(base)} × 1.8^${coef(prot, s1, "iv").toFixed(3)} ≈ ` +
      `${VK.fmtInt(predicted(s1, "iv", x1))} protesters, i.e. ${people(extra(s1, "iv", x1))}.`
    );
    // 2. IV, "+ Population", 70% more VK users: change in the chance of a protest, b × ln(1.7) × 100.
    const s2 = STEP.pop, x2 = 0.7;
    const q2 = choice(
      "After controlling for population, by how many percentage points does the 2SLS (IV) estimate raise the probability of a protest when VK users increase by 70%?",
      ppText(s2, "iv", x2),
      [ppText(s2, "ols", x2), ppText(s2 - 1, "iv", x2), ppText(s2 + 1, "iv", x2),
       ppText(s2, "iv", 0.5), ppText(s2, "iv", 0.8), ppText(s2, "iv", 0.6)],
      `${label(s2, "iv", x2)}: b = ${coef(chance, s2, "iv").toFixed(3)}, so ${coef(chance, s2, "iv").toFixed(3)} × ln(1.7) × 100 = ${ppText(s2, "iv", x2)}.`
    );
    // 3. All controls, 50% more VK users: IV prediction minus OLS prediction (protesters).
    const s3 = STEP.all, x3 = 0.5;
    const gap = (step, x) => predicted(step, "iv", x) - predicted(step, "ols", x);
    const q3 = choice(
      "With all controls, how much larger is the IV prediction than the OLS prediction for the number of protesters, for 50% more VK users?",
      people(gap(s3, x3)).replace(/^\+/, ""),
      [gap(s3 - 1, x3), gap(s3, 0.4), gap(s3, 0.6), gap(s3 - 2, x3),
       predicted(s3, "iv", x3) - Math.round(base)].map(v => people(v).replace(/^\+/, "")),
      `IV predicts ${VK.fmtInt(predicted(s3, "iv", x3))} and OLS ${VK.fmtInt(predicted(s3, "ols", x3))} protesters ` +
      `(“${steps[s3]}”, 50% more VK users): a gap of ${VK.fmtInt(gap(s3, x3))}.`
    );
    return [q1, q2, q3];
  }

  // A multiple-choice question: the correct option plus the first three distinct wrong ones.
  function choice(text, correct, wrongPool, explain) {
    const wrong = [...new Set(wrongPool)].filter(w => w !== correct).slice(0, 3);
    return { type: "choice", text, options: [correct, ...wrong], correct: 0, explain };
  }

  // ------------------------------------------------------------------ quiz widget
  // Matching ignores case, spaces, hyphens, apostrophes (and accents).
  const norm = s => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[\s\-'’‘`ʼʹ]/g, "");

  function makeQuiz(el, title, questions) {
    if (!el) return;
    let i = 0, score = 0;
    el.innerHTML = `
      <div class="qz-head"><span class="qz-title">${title}</span><span class="qz-progress"></span></div>
      <div class="qz-body"></div>`;
    const body = el.querySelector(".qz-body"), progress = el.querySelector(".qz-progress");

    function show() {
      const q = questions[i];
      progress.textContent = `Question ${i + 1} of ${questions.length}`;
      body.innerHTML = `<p class="qz-q">${q.text}</p>${q.hint ? `<p class="qz-hint">${q.hint}</p>` : ""}`;
      if (q.type === "choice") showChoice(q); else showTyped(q);
    }

    function showChoice(q) {
      // shuffle the options; remember which one is correct
      const order = d3.shuffle(q.options.map((text, k) => ({ text, ok: k === q.correct })));
      const grid = append(body, "div", "qz-options");
      order.forEach(o => {
        const b = append(grid, "button", "qz-option");
        b.type = "button"; b.textContent = o.text;
        b.addEventListener("click", () => {
          grid.querySelectorAll("button").forEach((x, k) => {
            x.disabled = true;
            if (order[k].ok) x.classList.add("right");
          });
          if (!o.ok) b.classList.add("wrong"); else score++;
          feedback(o.ok, q.explain);
        });
      });
    }

    function showTyped(q) {
      const accepted = new Set(q.answers.flatMap(c => [norm(c.city), norm(q.nameOf(c))]));
      const row = append(body, "div", "qz-typed");
      const input = append(row, "input", "qz-input");
      input.type = "text"; input.placeholder = "Type a city"; input.setAttribute("aria-label", "Your answer");
      input.autocomplete = "off"; input.spellcheck = false;
      const check = append(row, "button", "qz-check");
      check.type = "button"; check.textContent = "Check"; check.disabled = true;
      input.addEventListener("input", () => { check.disabled = !input.value.trim(); });
      input.addEventListener("keydown", e => { if (e.key === "Enter" && !check.disabled) check.click(); });
      check.addEventListener("click", () => {
        const ok = accepted.has(norm(input.value));
        input.disabled = check.disabled = true;
        input.classList.add(ok ? "right" : "wrong");
        if (ok) score++;
        const names = q.answers.map(q.nameOf);
        const sample = d3.shuffle(names.slice()).slice(0, 5);
        const more = names.length > sample.length ? ` and ${names.length - sample.length} more` : "";
        feedback(ok, `${names.length} cities are correct, for example: ${sample.join(", ")}${more}.`);
      });
      input.focus({ preventScroll: true });
    }

    function feedback(ok, text) {
      const f = append(body, "p", "qz-feedback " + (ok ? "right" : "wrong"));
      f.innerHTML = `<strong>${ok ? "Correct!" : "Not quite."}</strong> ${text}`;
      const next = append(body, "button", "qz-next");
      next.type = "button";
      next.textContent = i < questions.length - 1 ? "Next question →" : "See your score";
      next.addEventListener("click", () => { i++; i < questions.length ? show() : finish(); });
      next.focus({ preventScroll: true });
    }

    function finish() {
      const medal = ["none", "bronze", "silver", "gold"][score];
      progress.textContent = "Done";
      body.innerHTML = `
        <div class="qz-result">
          <div class="qz-medal ${medal}" aria-hidden="true"><span>${score === 0 ? "–" : score}</span></div>
          <div>
            <p class="qz-score">${score} / ${questions.length}</p>
            <p class="qz-medal-name">${medal === "none" ? "No medal this time" : medal[0].toUpperCase() + medal.slice(1) + " medal"}</p>
          </div>
        </div>`;
      const again = append(body, "button", "qz-next");
      again.type = "button"; again.textContent = "Try again";
      again.addEventListener("click", () => { i = 0; score = 0; show(); });
    }

    show();
  }

  function append(parent, tag, cls) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    parent.appendChild(e);
    return e;
  }
})();
