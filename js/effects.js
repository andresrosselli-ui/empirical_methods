// OLS vs IV visualisations: a crowd of protesters, a protest-chance thermometer, and two ballot boxes.
// Prediction formulas live in js/formulas.js (shared with the quizzes).
// Estimates come from data/effects.json (written by R/export_for_website.R): for each outcome,
// the coefficient on log VK users for OLS and IV as controls are added step by step.
(function () {
  const EST = {
    ols: { label: "OLS", color: "#2a5db0" },
    iv:  { label: "IV",  color: "#d9622b" },
  };
  const GREY = "#6b7280", FADE = "#e1e4e9";
  const z = 1.96;
  const fmtInt = VK.fmtInt, pp = VK.pp;

  loadData("data/effects.json").then(data => {
    const byKey = Object.fromEntries(data.outcomes.map(o => [o.key, o]));

    makePanel(document.getElementById("crowd-panel"), {
      outcomes: [
        { key: "logprot", tab: "Number of protesters", render: renderCrowd },
        { key: "dumprot", tab: "Chance of a protest", render: renderThermometer },
        { key: "logoldprot", tab: "Placebo: protesters 1987–92", render: renderCrowd, placebo: true },
        { key: "dumoldprot", tab: "Placebo: chance of protest 1987–92", render: renderThermometer, placebo: true },
      ],
    }, byKey);

    makePanel(document.getElementById("ballot-panel"), {
      timeline: true,
      outcomes: [
        { key: "statusquo1_07", year: 2007, kind: "Parliament", tab: "United Russia", render: renderBallots, party: { name: "United Russia", short: "UR", color: "#1f5aa6" } },
        { key: "statusquo1_08", year: 2008, kind: "President",  tab: "Medvedev",      render: renderBallots, party: { name: "Medvedev", short: "DM", color: "#5b4a9e" } },
        { key: "statusquo1_11", year: 2011, kind: "Parliament", tab: "United Russia", render: renderBallots, party: { name: "United Russia", short: "UR", color: "#1f5aa6" } },
        { key: "statusquo1_12", year: 2012, kind: "President",  tab: "Putin",         render: renderBallots, party: { name: "Putin", short: "VP", color: "#b23a48" } },
        { key: "statusquo1_16", year: 2016, kind: "Parliament", tab: "United Russia", render: renderBallots, party: { name: "United Russia", short: "UR", color: "#1f5aa6" } },
      ],
    }, byKey);
  }).catch(err => {
    document.querySelectorAll(".effect-panel").forEach(el => {
      el.innerHTML = '<p class="note">Could not load data/effects.json. Re-run Rscript R/export_for_website.R to rebuild data/site_data.js.</p>';
    });
    console.error(err);
  });

  // ------------------------------------------------------------------ panel with shared controls
  function makePanel(el, config, byKey) {
    const state = { outcome: 0, est: "ols", step: 4, x: 0.5 };
    const steps = byKey[config.outcomes[0].key].specs.map(s => s.controls);

    el.innerHTML = `
      <div class="${config.timeline ? "timeline" : "pill-row"} outcome-tabs"></div>
      <div class="effect-controls">
        <div class="control-row"><span class="control-label">Estimator</span><div class="est-toggle"></div></div>
        <div class="control-row">
          <span class="control-label">Controls added (cumulative)<span class="step-now"></span></span>
          <div class="step-track" style="--n:${steps.length}">
            <input type="range" class="step-range" min="0" max="${steps.length - 1}" step="1" value="${state.step}">
            <div class="step-ticks">${steps.map((s, i) => `<button type="button" class="step-tick" data-i="${i}">${s}</button>`).join("")}</div>
          </div>
        </div>
        <div class="control-row"><span class="control-label">VK users higher by: <strong class="x-label"></strong></span>
          <input type="range" class="x-range" min="10" max="100" step="10" value="${state.x * 100}"></div>
      </div>
      <div class="effect-viz"></div>
      <p class="effect-summary"></p>
      <div class="ladder"></div>`;

    const tabs = el.querySelector(".outcome-tabs");
    config.outcomes.forEach((o, i) => {
      const select = () => { state.outcome = i; update(true); };
      if (config.timeline) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "tl-stop";
        b.innerHTML = `<span class="tl-dot" style="--c:${o.party.color}"></span><span class="tl-year">${o.year}</span>` +
          `<span class="tl-name">${o.tab}</span><span class="tl-kind">${o.kind}</span>`;
        b.addEventListener("click", select);
        tabs.appendChild(b);
      } else {
        const b = pill(o.tab, select);
        if (o.placebo) b.classList.add("placebo");
        tabs.appendChild(b);
      }
    });
    const estEl = el.querySelector(".est-toggle");
    Object.entries(EST).forEach(([k, e]) => {
      const b = pill(e.label, () => { state.est = k; update(); });
      b.dataset.est = k;
      b.style.setProperty("--pill", e.color);
      estEl.appendChild(b);
    });
    el.querySelector(".step-range").addEventListener("input", e => { state.step = +e.target.value; update(); });
    el.querySelector(".x-range").addEventListener("input", e => { state.x = e.target.value / 100; update(); });
    el.querySelectorAll(".step-tick").forEach(t => t.addEventListener("click", () => { state.step = +t.dataset.i; update(); }));

    const viz = d3.select(el.querySelector(".effect-viz"));
    const ladder = d3.select(el.querySelector(".ladder"));
    let lastOutcome = -1;

    function update() {
      const o = config.outcomes[state.outcome];
      const data = byKey[o.key];
      const s = data.specs[state.step][state.est];
      const est = { b: s.b, lo: s.b - z * s.se, hi: s.b + z * s.se, color: EST[state.est].color, label: EST[state.est].label };

      tabs.querySelectorAll("button").forEach((b, i) => b.classList.toggle("active", i === state.outcome));
      estEl.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.est === state.est));
      el.querySelectorAll(".step-tick").forEach((t, i) => {
        t.classList.toggle("on", i <= state.step);
        t.classList.toggle("current", i === state.step);
      });
      el.querySelector(".step-now").textContent = ": " + steps[state.step];
      el.querySelector(".x-label").textContent = Math.round(state.x * 100) + "%";
      el.querySelector(".step-range").value = state.step;

      if (lastOutcome !== state.outcome) { viz.selectAll("*").remove(); lastOutcome = state.outcome; }
      el.querySelector(".effect-summary").innerHTML = o.render(viz, data, est, state.x, o);
      drawLadder(ladder, data, state, steps, (step, estKey) => { state.step = step; state.est = estKey; update(); });
    }
    update();
  }

  // ------------------------------------------------------------------ icon grid shared by crowd & cities
  // Icons [0, base) = before; up to `point` = with more VK users; up to `hi` = faded (95% CI upper bound).
  function iconGrid(viz, { base, point, hi, max, cols, w, h, shape, color }) {
    point = clamp(point, 0, max); hi = clamp(Math.max(hi, point), 0, max);
    const n = Math.max(base, hi);
    const rows = Math.ceil(Math.max(n, cols) / cols);
    let svg = viz.select("svg.icons");
    if (svg.empty()) {
      svg = viz.append("svg").attr("class", "icons");
      svg.append("defs").html(shape);
    }
    svg.attr("viewBox", `0 0 ${cols * w} ${Math.max(rows, 4) * h}`);
    const kind = i => (i < Math.min(base, point) ? "base" : i < point ? "added" : i < base ? "removed" : "ci");
    const fill = { base: GREY, added: color, removed: "none", ci: FADE };

    svg.selectAll("use").data(d3.range(n), d => d).join(
      enter => enter.append("use").attr("href", "#icon")
        .attr("transform", i => `translate(${(i % cols) * w + w / 2},${Math.floor(i / cols) * h + h / 2}) scale(0)`)
        .call(e => e.transition("grow").duration(450).delay(i => Math.max(0, i - base) * 3)
          .attr("transform", i => `translate(${(i % cols) * w + w / 2},${Math.floor(i / cols) * h + h / 2}) scale(1)`)),
      update => update,
      exit => exit.transition("grow").duration(300)
        .attr("transform", i => `translate(${(i % cols) * w + w / 2},${Math.floor(i / cols) * h + h / 2}) scale(0)`).remove()
    )
      .attr("stroke", i => (kind(i) === "removed" ? GREY : "none"))
      .attr("stroke-dasharray", i => (kind(i) === "removed" ? "2 2" : null))
      .transition("colour").duration(450)
      .attr("fill", i => fill[kind(i)]);
  }

  // ------------------------------------------------------------------ crowd of protesters
  function renderCrowd(viz, data, est, x, o) {
    const base0 = data.mean_protesters;                    // average protest size in protesting cities
    const PER = Math.max(10, Math.ceil(base0 / 1000) * 10), MAX = 400;
    const mult = b => VK.protesters(1, b, x);              // log-log: protesters scale by (1+x)^b
    const base = Math.round(base0 / PER);
    iconGrid(viz, {
      base, point: base * mult(est.b), hi: base * mult(est.hi), max: MAX, cols: 40, w: 16, h: 24, color: est.color,
      shape: '<g id="icon"><circle cy="-6.5" r="3.3"/><path d="M-5.2,9 Q-5.4,-2 0,-2 Q5.4,-2 5.2,9 Z"/></g>',
    });
    const n = base0 * mult(est.b);
    const capped = base * mult(est.hi) > MAX ? ` (faded figures are capped at ${fmtInt(MAX * PER)})` : "";
    return placeboNote(o) + `Each figure = ${PER} people. In cities that had a protest, the average protest had <strong>${fmtInt(base0)}</strong> people (grey).
      With ${Math.round(x * 100)}% more VK users, <strong style="color:${est.color}">${est.label}</strong> predicts
      <strong>≈ ${fmtInt(n)}</strong> protesters (${signedPct(mult(est.b) - 1)}).
      95% confidence interval: ${fmtInt(base0 * mult(est.lo))} to ${fmtInt(base0 * mult(est.hi))}; faded figures show the upper end${capped}.`;
  }

  // ------------------------------------------------------------------ thermometer: chance of a protest
  // Grey = share of cities with a protest today; estimator colour = predicted increase;
  // faded = up to the upper end of the 95% CI; dashed outline = predicted decrease.
  function renderThermometer(viz, data, est, x, o) {
    const p0 = data.mean * 100;
    const d = b => VK.protestChange(b, x);                 // percentage-point change in protest probability
    const p = clamp(p0 + d(est.b), 0, 100), hi = clamp(p0 + d(est.hi), 0, 100), lo = clamp(p0 + d(est.lo), 0, 100);
    const W = 400, H = 360, TX = 70, TW = 44, TOP = 18, BOT = 292, BULB = 30;
    const y = d3.scaleLinear().domain([0, 100]).range([BOT, TOP]);
    const t = d3.transition().duration(650).ease(d3.easeCubicInOut);

    let svg = viz.select("svg.thermo");
    if (svg.empty()) {
      svg = viz.append("svg").attr("class", "thermo").attr("viewBox", `0 0 ${W} ${H}`)
        .attr("role", "img").attr("aria-label", "Thermometer of the share of cities with a protest");
      const clipId = "thermo-clip-" + Math.random().toString(36).slice(2, 8);
      svg.append("clipPath").attr("id", clipId).append("rect")
        .attr("x", TX).attr("y", TOP).attr("width", TW).attr("height", BOT - TOP + 6).attr("rx", TW / 2);
      svg.append("rect").attr("class", "tube").attr("x", TX).attr("y", TOP).attr("width", TW).attr("height", BOT - TOP + 6).attr("rx", TW / 2);
      const fill = svg.append("g").attr("clip-path", `url(#${clipId})`);
      ["base", "added", "ci", "drop"].forEach(c => fill.append("rect").attr("class", "seg " + c).attr("x", TX).attr("width", TW).attr("y", BOT).attr("height", 0));
      svg.append("circle").attr("class", "bulb").attr("cx", TX + TW / 2).attr("cy", BOT + BULB - 2).attr("r", BULB);
      svg.append("rect").attr("class", "tube-outline").attr("x", TX).attr("y", TOP).attr("width", TW).attr("height", BOT - TOP + 6).attr("rx", TW / 2);
      const axis = svg.append("g").attr("class", "thermo-axis");
      [0, 25, 50, 75, 100].forEach(v => {
        axis.append("line").attr("x1", TX - 12).attr("x2", TX - 4).attr("y1", y(v)).attr("y2", y(v));
        axis.append("text").attr("x", TX - 16).attr("y", y(v)).attr("dy", "0.35em").text(v + "%");
      });
      svg.append("g").attr("class", "thermo-labels");
    }
    const top = Math.max(p, p0);
    const segs = {
      base:  [0, Math.min(p0, p)],
      added: [p0, Math.max(p0, p)],
      ci:    [top, Math.max(top, hi)],
      drop:  [Math.min(p, p0), p < p0 ? p0 : Math.min(p, p0)],
    };
    Object.entries(segs).forEach(([k, [a, b]]) => {
      svg.select(".seg." + k).transition(t).attr("y", y(b)).attr("height", Math.max(0, y(a) - y(b)));
    });
    svg.select(".seg.added").attr("fill", est.color);
    svg.select(".seg.ci").attr("fill", hexFade(est.color));
    svg.select(".seg.drop").attr("stroke", est.color);

    // Labels to the right, pushed apart so they never overlap.
    const labels = [
      { key: "now", v: p0, text: `Now: ${Math.round(p0)}%`, cls: "now" },
      { key: "pred", v: p, text: `${est.label} prediction: ${Math.round(p)}%`, cls: "pred", color: est.color },
      { key: "hi", v: hi, text: `95% CI upper end: ${Math.round(hi)}%`, cls: "ci" },
    ].filter(l => l.key !== "hi" || Math.round(hi) > Math.round(Math.max(p, p0)));
    labels.forEach(l => { l.y = y(l.v); });
    labels.sort((a, b) => b.y - a.y);
    for (let i = 1; i < labels.length; i++) labels[i].y = Math.min(labels[i].y, labels[i - 1].y - 22);
    const LX = TX + TW + 30;
    svg.select(".thermo-labels").selectAll("g.lab").data(labels, l => l.key).join(enter => {
      const g = enter.append("g").attr("class", "lab").attr("transform", `translate(0,${BOT})`);
      g.append("path"); g.append("text").attr("x", LX + 6).attr("dy", "0.35em");
      return g;
    }).each(function (l) {
      const g = d3.select(this).attr("class", "lab " + l.cls);
      g.transition(t).attr("transform", "translate(0,0)");
      g.select("path").transition(t).attr("d", `M${TX + TW + 4},${y(l.v)} L${LX - 10},${y(l.v)} L${LX},${l.y}`);
      g.select("text").attr("fill", l.color || null).text(l.text).transition(t).attr("y", l.y);
    });

    return placeboNote(o) + `Grey: <strong>${Math.round(p0)}%</strong> of cities had a protest.
      With ${Math.round(x * 100)}% more VK users, <strong style="color:${est.color}">${est.label}</strong> predicts
      <strong>${Math.round(p)}%</strong> (${pp(d(est.b) / 100)}); 95% CI: ${Math.round(lo)}% to ${Math.round(hi)}%.
      Faded: upper end of the confidence interval. A dashed outline means the prediction goes down.`;
  }

  // ------------------------------------------------------------------ ballot boxes
  function renderBallots(viz, data, est, x, o) {
    const s0 = data.mean;
    const delta = b => VK.voteChange(b, x);                // change in vote share (0-1 scale)
    const s1 = clamp(s0 + delta(est.b), 0, 1), s1hi = clamp(s0 + delta(est.hi), 0, 1);
    const boxes = [
      { title: "Average city", share: s0, hi: s0 },
      { title: `With ${Math.round(x * 100)}% more VK users (${est.label})`, share: s1, hi: s1hi },
    ];
    const BW = 260, BH = 300, GAP = 80;
    let svg = viz.select("svg.ballots");
    if (svg.empty()) {
      svg = viz.append("svg").attr("class", "ballots").attr("viewBox", `0 0 ${BW * 2 + GAP} ${BH + 60}`);
      const g = svg.selectAll("g.box").data(boxes).join("g").attr("class", "box")
        .attr("transform", (d, i) => `translate(${i * (BW + GAP)},20)`);
      g.append("rect").attr("class", "box-body").attr("x", 0).attr("y", 30).attr("width", BW).attr("height", BH - 30).attr("rx", 6);
      g.append("rect").attr("class", "box-lid").attr("x", -8).attr("y", 14).attr("width", BW + 16).attr("height", 18).attr("rx", 4);
      g.append("rect").attr("class", "box-slot").attr("x", BW / 2 - 40).attr("y", 20).attr("width", 80).attr("height", 5).attr("rx", 2);
      g.append("text").attr("class", "box-title").attr("x", BW / 2).attr("y", 0);
      g.append("text").attr("class", "box-share").attr("x", BW / 2).attr("y", BH + 30);
      const badge = g.append("g").attr("class", "badge").attr("transform", `translate(${BW / 2},${BH - 34})`);
      badge.append("circle").attr("r", 20);
      badge.append("text").attr("class", "badge-short").attr("dy", "0.35em");
      g.each(function () {
        const ballots = d3.select(this).append("g").attr("class", "ballot-slips");
        ballots.selectAll("rect").data(d3.range(100)).join("rect")
          .attr("width", 20).attr("height", 14).attr("rx", 1.5)
          .attr("transform", i => {
            const col = i % 10, row = Math.floor(i / 10);
            const rot = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 24 - 12;   // fixed pseudo-random tilt
            return `translate(${14 + col * 23.5},${BH - 72 - row * 19}) rotate(${rot} 10 7)`;
          });
      });
    }
    svg.selectAll("g.box").data(boxes).each(function (d) {
      const g = d3.select(this);
      g.select(".box-title").text(d.title);
      g.select(".box-share").text(`${Math.round(d.share * 1000) / 10}% ${o.party.name}`).attr("fill", o.party.color);
      g.select(".badge circle").attr("fill", o.party.color);
      g.select(".badge-short").text(o.party.short);
      const n = Math.round(d.share * 100), nHi = Math.round(d.hi * 100);
      g.selectAll(".ballot-slips rect").transition().duration(500).delay(i => i * 4)
        .attr("fill", i => (i < n ? o.party.color : i < nHi ? hexFade(o.party.color) : "#f4f5f7"))
        .attr("stroke", i => (i < n ? "none" : "#c5cad3"));
    });
    // bring the badge to the front of the slips
    svg.selectAll("g.badge").raise();

    const placebo = o.key.endsWith("07") || o.key.endsWith("08")
      ? " VK was founded in late 2006 and was still small at this election, so a large effect here would be a warning sign."
      : "";
    return `Each box holds 100 ballots; coloured ballots are votes for <strong>${o.party.name}</strong>.
      <strong style="color:${est.color}">${est.label}</strong>: ${Math.round(x * 100)}% more VK users changes the vote share by
      <strong>${pp(delta(est.b))}</strong> (95% CI ${pp(delta(est.lo))} to ${pp(delta(est.hi))}).${placebo}
      Regressions weighted by log population, as in our replication code.`;
  }

  // ------------------------------------------------------------------ coefficient ladder
  function drawLadder(container, data, state, steps, onPick) {
    const W = 760, H = 230, m = { t: 28, r: 12, b: 46, l: 48 };
    let svg = container.select("svg");
    if (svg.empty()) {
      svg = container.append("svg").attr("viewBox", `0 0 ${W} ${H}`);
      svg.append("text").attr("class", "ladder-title").attr("x", m.l).attr("y", 14)
        .text("Coefficient on log VK users as controls are added (lines: 95% CI) — click a point");
      svg.append("g").attr("class", "y-axis").attr("transform", `translate(${m.l},0)`);
      svg.append("g").attr("class", "x-axis").attr("transform", `translate(0,${H - m.b})`);
      svg.append("line").attr("class", "zero");
      svg.append("g").attr("class", "marks");
    }
    const all = data.specs.flatMap(s => ["ols", "iv"].map(k => [s[k].b - z * s[k].se, s[k].b + z * s[k].se])).flat();
    const y = d3.scaleLinear().domain(d3.extent([...all, 0])).nice().range([H - m.b, m.t]);
    const x = d3.scaleBand().domain(d3.range(steps.length)).range([m.l, W - m.r]).padding(0.25);
    svg.select(".y-axis").transition().duration(400).call(d3.axisLeft(y).ticks(5));
    svg.select(".x-axis").call(d3.axisBottom(x).tickFormat(i => steps[i]))
      .selectAll("text").call(wrap, x.bandwidth() + 20);
    svg.select(".zero").attr("x1", m.l).attr("x2", W - m.r).transition().duration(400).attr("y1", y(0)).attr("y2", y(0));

    const pts = data.specs.flatMap((s, i) => ["ols", "iv"].map(k => ({ i, k, b: s[k].b, se: s[k].se })));
    const g = svg.select(".marks").selectAll("g.pt").data(pts, d => d.i + d.k).join(enter => {
      const e = enter.append("g").attr("class", "pt");
      e.append("line"); e.append("circle"); e.append("rect").attr("class", "hit");
      return e;
    });
    const cx = d => x(d.i) + x.bandwidth() / 2 + (d.k === "ols" ? -9 : 9);
    const on = d => d.i === state.step && d.k === state.est;
    g.style("cursor", "pointer").on("click", (ev, d) => onPick(d.i, d.k));
    g.select("line").attr("x1", cx).attr("x2", cx).attr("stroke", d => EST[d.k].color).attr("stroke-width", d => (on(d) ? 3 : 1.5))
      .attr("opacity", d => (on(d) ? 1 : 0.45))
      .transition().duration(400).attr("y1", d => y(d.b - z * d.se)).attr("y2", d => y(d.b + z * d.se));
    g.select("circle").attr("cx", cx).attr("fill", d => EST[d.k].color).attr("opacity", d => (on(d) ? 1 : 0.55))
      .attr("stroke", d => (on(d) ? "#1d2330" : "none")).attr("stroke-width", 1.5)
      .transition().duration(400).attr("cy", d => y(d.b)).attr("r", d => (on(d) ? 6 : 4));
    g.select(".hit").attr("x", d => cx(d) - 8).attr("width", 16).attr("y", m.t).attr("height", H - m.t - m.b).attr("fill", "transparent");

    // legend
    const lg = svg.selectAll("g.lg").data(Object.entries(EST)).join(enter => {
      const e = enter.append("g").attr("class", "lg");
      e.append("circle").attr("r", 4.5); e.append("text").attr("x", 8).attr("dy", "0.35em");
      return e;
    }).attr("transform", (d, i) => `translate(${W - m.r - 90 + i * 48},14)`);
    lg.select("circle").attr("fill", d => d[1].color);
    lg.select("text").text(d => d[1].label);
  }

  // ------------------------------------------------------------------ helpers
  function pill(label, onClick) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "pill"; b.textContent = label;
    b.addEventListener("click", onClick);
    return b;
  }
  function placeboNote(o) {
    return o && o.placebo
      ? `<span class="placebo-note"><strong>Placebo test.</strong> These protests (1987–1992) happened long before VK existed (2006), so VK use in 2011 should not predict them. An estimate close to zero supports the paper's design.</span> `
      : "";
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function signedPct(v) { return (v >= 0 ? "+" : "−") + Math.abs(Math.round(v * 100)) + "%"; }
  function hexFade(hex) { return d3.interpolateRgb(hex, "#ffffff")(0.65); }
  function wrap(text, width) {
    text.each(function () {
      const t = d3.select(this), words = t.text().split(/\s+/);
      t.text(null);
      let line = [], tspan = t.append("tspan").attr("x", 0).attr("dy", "1.1em");
      words.forEach(word => {
        line.push(word); tspan.text(line.join(" "));
        if (tspan.node().getComputedTextLength() > width && line.length > 1) {
          line.pop(); tspan.text(line.join(" ")); line = [word];
          tspan = t.append("tspan").attr("x", 0).attr("dy", "1.1em").text(word);
        }
      });
    });
  }
})();
