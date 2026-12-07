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
  // Crowd figure designs (toggle above the crowd). Drawn in currentColor so one colour attribute styles all.
  const DESIGNS = {
    silhouette: { label: "Silhouettes",
      shape: '<g fill="currentColor"><circle cy="-6.5" r="3.3"/><path d="M-5.2,9 Q-5.4,-2 0,-2 Q5.4,-2 5.2,9 Z"/></g>' },
    stick: { label: "Stick figures",
      shape: '<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
             '<circle cy="-7" r="2.6" fill="currentColor" stroke="none"/><path d="M0,-4.2 L0,3 M-4.5,-1 L0,-2.6 L4.5,-1 M-3.8,9.5 L0,3 L3.8,9.5"/></g>' },
    marcher: { label: "Marchers with flags",
      shape: '<g fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">' +
             '<circle cx="-1.5" cy="-5.5" r="2.2"/><path d="M-1.5,-3.3 L-2,3 M-2,3 L-5,9.5 M-2,3 L1.5,6 L1,9.5 M-1.8,-1.8 L-4.8,1.5 M-1.6,-2 L2.8,-5"/>' +
             '<path d="M3,-11.5 L3,2"/><path d="M3,-11.5 Q5.5,-12.8 8,-11.5 L8,-7.5 Q5.5,-8.8 3,-7.5"/></g>' },
  };
  let crowdDesign = "silhouette";
  // Two specifications everywhere: without controls, and with all controls except the electoral ones
  // (Table II/III column 1, which gives the paper's headline numbers). The steps with election controls
  // stay in data/effects.json for a later robustness section.
  const WITH_CONTROLS = "+ University, internet, ethnicity";
  const X_EFFECT = 0.1;          // effects are shown for 10% more VK users, as in the paper's headline numbers
  const z = 1.96;
  const fmtInt = VK.fmtInt, pp = VK.pp;

  Promise.all([loadData("data/effects.json"), loadData("data/cities.geojson"), loadData("data/tables/table1.json")]).then(([data, cities, table1]) => {
    const byKey = Object.fromEntries(data.outcomes.map(o => [o.key, o]));
    const types = cityTypes(cities);

    makePanel(document.getElementById("crowd-panel"), {
      crowdDesigns: true,                  // toggle between figure designs for the crowd
      slopes: true,                        // OLS and IV on one slope chart
      outcomes: [
        { key: "logprot", tab: "Number of protesters", render: renderCrowd },
        { key: "dumprot", tab: "Chance of a protest", render: renderThermometer },
        // For a later robustness section (placebo: protests in 1987-92, before VK existed):
        // { key: "logoldprot", tab: "Placebo: protesters 1987–92", render: renderCrowd, placebo: true },
        // { key: "dumoldprot", tab: "Placebo: chance of protest 1987–92", render: renderThermometer, placebo: true },
      ],
    }, byKey, types);

    makePanel(document.getElementById("ballot-panel"), {
      slopes: true,                        // OLS and IV on one slope chart
      timeline: true,
      outcomes: [
        { key: "statusquo1_07", year: 2007, kind: "Parliament", tab: "United Russia", render: renderBallots, party: { name: "United Russia", short: "UR", color: "#1f5aa6" } },
        { key: "statusquo1_08", year: 2008, kind: "President",  tab: "Medvedev",      render: renderBallots, party: { name: "Medvedev", short: "DM", color: "#5b4a9e" } },
        { key: "statusquo1_11", year: 2011, kind: "Parliament", tab: "United Russia", render: renderBallots, party: { name: "United Russia", short: "UR", color: "#1f5aa6" } },
        { key: "statusquo1_12", year: 2012, kind: "President",  tab: "Putin",         render: renderBallots, party: { name: "Putin", short: "VP", color: "#b23a48" } },
        { key: "statusquo1_16", year: 2016, kind: "Parliament", tab: "United Russia", render: renderBallots, party: { name: "United Russia", short: "UR", color: "#1f5aa6" } },
      ],
    }, byKey, types);

    firstStage(document.getElementById("first-stage-slopes"), table1, types);
  }).catch(err => {
    document.querySelectorAll(".effect-panel").forEach(el => {
      el.innerHTML = '<p class="note">Could not load data/effects.json. Re-run Rscript R/export_for_website.R to rebuild data/site_data.js.</p>';
    });
    console.error(err);
  });

  // ------------------------------------------------------------------ panel with shared controls
  function makePanel(el, config, byKey, types) {
    const steps = byKey[config.outcomes[0].key].specs.map(s => s.controls);
    const SPECS = [{ label: "Without controls", step: 0 }, { label: "With controls", step: steps.indexOf(WITH_CONTROLS) }];
    const state = { outcome: 0, est: "ols", spec: 1, x: X_EFFECT };

    el.innerHTML = `
      <div class="${config.timeline ? "timeline" : "pill-row"} outcome-tabs"></div>
      <div class="effect-controls">
        <div class="control-row est-row"><span class="control-label">Estimator</span><div class="est-toggle"></div></div>
        <div class="control-row"><span class="control-label">Specification</span><div class="pill-row spec-toggle"></div></div>
      </div>
      ${config.crowdDesigns ? '<div class="pill-row small design-row" hidden><span class="control-label">Figures:</span></div>' : ""}
      <div class="effect-viz"></div>
      <p class="effect-summary"></p>
      ${config.slopes ? '<div class="slopes"></div>' : ""}`;

    const tabs = el.querySelector(".outcome-tabs");
    config.outcomes.forEach((o, i) => {
      const select = () => { state.outcome = i; update(); };
      if (config.timeline) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "tl-stop";
        b.innerHTML = `<span class="tl-dot" style="--c:${o.party.color}"></span><span class="tl-year">${o.year}</span>` +
          `<span class="tl-name">${o.tab}</span><span class="tl-kind">${o.kind}</span>`;
        b.addEventListener("click", select);
        tabs.appendChild(b);
      } else {
        tabs.appendChild(pill(o.tab, select));
      }
    });
    const estEl = el.querySelector(".est-toggle");
    Object.entries(EST).forEach(([k, e]) => {
      const b = pill(e.label, () => { state.est = k; update(); });
      b.dataset.est = k;
      b.style.setProperty("--pill", e.color);
      estEl.appendChild(b);
    });
    const specEl = el.querySelector(".spec-toggle");
    SPECS.forEach((sp, i) => specEl.appendChild(pill(sp.label, () => { state.spec = i; update(); }, String(i))));

    const viz = d3.select(el.querySelector(".effect-viz"));
    const designRow = el.querySelector(".design-row");
    if (designRow) Object.entries(DESIGNS).forEach(([k, d]) => designRow.appendChild(pill(d.label, () => { crowdDesign = k; update(); }, k)));
    const slopes = config.slopes ? makeSlopes(el.querySelector(".slopes"), {
      title: "OLS vs IV on one chart",
      footLeft: "VK users today", footRight: x => `VK users +${Math.round(x * 100)}%`,
      state: () => ({ step: SPECS[state.spec].step, x: state.x, steps: SPECS.map(sp => sp.step) }),
      compute: st => outcomeSlopes(config.outcomes[state.outcome], byKey[config.outcomes[state.outcome].key], types.avg, st),
    }) : null;
    let lastOutcome = -1;

    function update() {
      const o = config.outcomes[state.outcome];
      const data = byKey[o.key];
      const step = SPECS[state.spec].step;
      const s = data.specs[step][state.est];
      const est = { b: s.b, lo: s.b - z * s.se, hi: s.b + z * s.se, color: EST[state.est].color, label: EST[state.est].label };
      const crowd = o.render === renderCrowd;

      tabs.querySelectorAll("button").forEach((b, i) => b.classList.toggle("active", i === state.outcome));
      estEl.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.est === state.est));
      specEl.querySelectorAll("button").forEach((b, i) => b.classList.toggle("active", i === state.spec));
      el.querySelector(".est-row").hidden = crowd;        // the crowd shows OLS and IV side by side
      if (lastOutcome !== state.outcome) { viz.selectAll("*").remove(); lastOutcome = state.outcome; }
      if (designRow) {
        designRow.hidden = !crowd;
        designRow.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.id === crowdDesign));
      }
      el.querySelector(".effect-summary").innerHTML = crowd
        ? renderCrowdPair(viz, data, step, state.x, o)
        : o.render(viz, data, est, state.x, o);
      if (slopes) slopes.draw();
    }
    update();

    // Elections: keep the timeline floating under the menu bar while the visuals below it are on screen.
    if (config.timeline) floating(tabs, el.querySelector(".slopes") || el.querySelector(".effect-viz"));
  }

  function floating(target, endEl) {
    const slot = document.createElement("div");
    slot.className = "float-slot";
    target.parentNode.insertBefore(slot, target);
    slot.appendChild(target);
    target.classList.add("floater");
    const header = document.querySelector(".site-header");
    let state = "normal", ticking = false;

    function set(next) {
      if (next === state) return;
      if (next === "normal") {
        slot.style.minHeight = "";
        target.classList.remove("floating", "floating-hidden");
        target.style.left = target.style.width = target.style.top = "";
      } else {
        if (state === "normal") slot.style.minHeight = slot.offsetHeight + "px";   // keep the layout from jumping
        target.classList.add("floating");
        target.classList.toggle("floating-hidden", next === "hidden");
      }
      state = next;
    }
    function check() {
      ticking = false;
      const top = header ? header.getBoundingClientRect().bottom : 0;
      const r = slot.getBoundingClientRect();
      const endBottom = endEl.getBoundingClientRect().bottom;
      if (r.top >= top + 8) return set("normal");
      const h = target.offsetHeight;
      set(endBottom > top + h + 40 ? "visible" : "hidden");
      // line the floating bar up with its original place
      const panel = slot.closest(".effect-panel").getBoundingClientRect();
      target.style.top = top + 8 + "px";
      target.style.left = (target.classList.contains("timeline") ? panel.left : r.left) + "px";
      if (target.classList.contains("timeline")) target.style.width = panel.width + "px";
    }
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(check); } };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    check();
  }

  // ------------------------------------------------------------------ slope charts ("before -> after")
  // Generic block: a control-step slider and an x% slider, then one chart with all lines starting
  // from the average city.

  // Starting point of the slope charts: the average city.
  function cityTypes(cities) {
    const C = cities.features.map(f => f.properties);
    return { avg: { id: "avg", label: "the average city", cities: C, vk: d3.mean(C, c => Math.exp(c.logvk)) } };
  }

  // Lines and starting value for the protest and election panels, with the visuals' own formulas.
  function outcomeSlopes(o, data, type, st) {   // type: the average city
    let m;
    if (o.render === renderCrowd) {
      const base = data.mean_protesters;
      m = { base, at: (b, x) => VK.protesters(base, b, x), fmt: v => fmtInt(v), unit: "protesters" };
    } else if (o.render === renderThermometer) {
      const base = data.mean * 100;
      m = { base, at: (b, x) => clamp(base + VK.protestChange(b, x), 0, 100), fmt: v => Math.round(v) + "%", unit: "chance of a protest" };
    } else {
      const base = data.mean * 100;
      m = { base, at: (b, x) => clamp(base + VK.voteChange(b, x) * 100, 0, 100),
            fmt: v => (Math.round(v * 10) / 10).toFixed(1) + "%", unit: `${o.party.name} vote share` };
    }
    const linesAt = (step, x) => ["ols", "iv"].map(k => {
      const sp = data.specs[step][k];
      return { k, label: EST[k].label, color: EST[k].color, v: m.at(sp.b, x), ci: [m.at(sp.b - z * sp.se, x), m.at(sp.b + z * sp.se, x)] };
    });
    return { m, lines: linesAt(st.step, st.x), linesAt };
  }

  // opt.state() supplies { step, x, steps } from the panel; without it the block gets its own
  // two-option specification toggle (opt.specs) and a fixed x (opt.x).
  function makeSlopes(root, opt) {
    const own = { spec: opt.defaultSpec ?? 1 };
    root.innerHTML = `
      <h3 class="slopes-title">${opt.title}</h3>
      ${opt.specs ? '<div class="slopes-controls"><div class="control-row"><span class="control-label">Specification</span><div class="pill-row spec-toggle"></div></div></div>' : ""}
      <div class="slope-chart both"></div>`;
    if (opt.specs) {
      const specEl = root.querySelector(".spec-toggle");
      opt.specs.forEach((sp, i) => specEl.appendChild(pill(sp.label, () => { own.spec = i; draw(); }, String(i))));
    }
    const both = d3.select(root.querySelector(".slope-chart.both"));

    function draw() {
      const st = opt.state ? opt.state() : { step: opt.specs[own.spec].step, x: opt.x, steps: opt.specs.map(sp => sp.step) };
      if (opt.specs) root.querySelectorAll(".spec-toggle button").forEach((b, i) => b.classList.toggle("active", i === own.spec));
      const res = opt.compute(st);
      // the scale covers both specifications, so switching moves the lines, not the axis;
      // the first stage zooms in on the selected one (small changes on a large base)
      const vals = [res.m.base];
      (opt.zeroBased === false ? [st.step] : st.steps).forEach(i => res.linesAt(i, st.x).forEach(l => vals.push(l.v)));
      const [vmin, vmax] = d3.extent(vals), pad = (vmax - vmin) * 0.12 || 1;
      const domain = opt.zeroBased === false ? [vmin - pad, vmax + pad] : [Math.min(0, vmin), Math.max(vmax * 1.08, 1)];
      slopeChart(both, res.lines, res.m, { left: opt.footLeft, right: opt.footRight(st.x) }, domain, true, "");
    }

    draw();
    return { draw };
  }

  // First stage: VK users before and after 50% more SPbSU students from each cohort (Table I).
  function firstStage(root, table1, types) {
    if (!root) return;
    const COH = [
      { k: "durov", row: "same 5-year cohort", label: "Durov's cohort", color: EST.iv.color },
      { k: "younger", row: "one cohort younger", label: "One cohort younger", color: "#6b7280", dash: true },
      { k: "older", row: "one cohort older", label: "One cohort older", color: "#a3a9b1", dash: true },
    ];
    const num = s => +String(s).replace(/[\[\]−]/g, m => (m === "−" ? "-" : ""));
    const rowOf = text => table1.body.findIndex(r => r[0].includes(text));
    const cols = table1.columns.length - 1;
    const coefs = COH.map(c => { const i = rowOf(c.row); return d3.range(cols).map(j => ({ b: num(table1.body[i][j + 1]), se: num(table1.body[i + 1][j + 1]) })); });
    makeSlopes(root, {
      title: "VK users before and after 50% more students from each cohort",
      // Table I column (1) = no controls; column (5) = all controls except the electoral ones
      specs: [{ label: "Without controls", step: 0 }, { label: "With controls", step: 4 }], x: 0.5, zeroBased: false,
      footLeft: "Students today", footRight: x => `Students +${Math.round(x * 100)}%`,
      compute: st => {
        const base = types.avg.vk;
        const m = { base, at: (b, x) => VK.protesters(base, b, x), fmt: v => fmtInt(v), unit: "VK users" };
        const linesAt = (step, x) => COH.map((c, i) => {
          const { b, se } = coefs[i][step];
          return { k: c.k, label: c.label, color: c.color, dash: c.dash, v: m.at(b, x), ci: [m.at(b - z * se, x), m.at(b + z * se, x)] };
        });
        return { m, lines: linesAt(st.step, st.x), linesAt };
      },
    });
  }

  function slopeChart(container, lines, m, labels, domain, combined, title) {
    const W = combined ? 760 : 360, H = 300, X0 = combined ? 200 : 80, X1 = combined ? 430 : 200, T = 34, B = 258;
    const y = d3.scaleLinear().domain(domain).range([B, T]);
    const t = d3.transition().duration(600).ease(d3.easeCubicInOut);
    let svg = container.select("svg");
    if (svg.empty()) {
      svg = container.append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img");
      svg.append("text").attr("class", "sl-title").attr("x", combined ? X0 - 80 : 10).attr("y", 16);
      [X0, X1].forEach(x => svg.append("line").attr("class", "sl-axis").attr("x1", x).attr("x2", x).attr("y1", T - 8).attr("y2", B + 6));
      svg.append("text").attr("class", "sl-foot x0").attr("x", X0).attr("y", B + 26);
      svg.append("text").attr("class", "sl-foot x1").attr("x", X1).attr("y", B + 26);
      svg.append("g").attr("class", "sl-lines");
      svg.append("circle").attr("class", "sl-base").attr("cx", X0).attr("r", 6);
      svg.append("text").attr("class", "sl-base-label").attr("x", X0 - 12).attr("dy", "0.35em");
      svg.append("g").attr("class", "sl-labels");
    }
    svg.select(".sl-title").text(title).style("fill", combined ? null : lines[0].color);
    svg.select(".sl-foot.x0").text(labels.left);
    svg.select(".sl-foot.x1").text(labels.right);
    svg.select(".sl-base").transition(t).attr("cy", y(m.base));
    svg.select(".sl-base-label").text(m.fmt(m.base)).transition(t).attr("y", y(m.base));
    svg.attr("aria-label", `${m.unit}: from ${m.fmt(m.base)} to ${lines.map(l => `${m.fmt(l.v)} (${l.label})`).join(", ")}`);

    const g = svg.select(".sl-lines").selectAll("g.sl-line").data(lines, d => d.k).join(enter => {
      const e = enter.append("g").attr("class", "sl-line");
      e.append("line").attr("x1", X0).attr("x2", X1).attr("y1", y(m.base)).attr("y2", y(m.base));
      e.append("circle").attr("cx", X1).attr("r", 6).attr("cy", y(m.base));
      return e;
    });
    g.select("line").attr("stroke", d => d.color).attr("stroke-dasharray", d => (d.dash ? "7 5" : null))
      .transition(t).attr("y1", y(m.base)).attr("y2", d => y(d.v));
    g.select("circle").attr("fill", d => d.color).transition(t).attr("cy", d => y(d.v));

    // value labels on the right, pushed apart so they never overlap (and kept inside the chart)
    const GAPY = 38;
    const labs = lines.map(l => ({ ...l, ly: y(l.v) })).sort((a, b) => a.ly - b.ly);
    for (let i = 1; i < labs.length; i++) labs[i].ly = Math.max(labs[i].ly, labs[i - 1].ly + GAPY);
    const over = labs.length ? labs[labs.length - 1].ly - (B - 22) : 0;     // keep the CI line above the axis caption
    if (over > 0) labs.forEach(l => { l.ly -= over; });
    const L = svg.select(".sl-labels").selectAll("g.sl-lab").data(labs, d => d.k).join(enter => {
      const e = enter.append("g").attr("class", "sl-lab");
      e.append("text").attr("class", "sl-val").attr("x", X1 + 14).attr("dy", "0.35em");
      e.append("text").attr("class", "sl-ci").attr("x", X1 + 14).attr("dy", "1.75em");
      return e;
    });
    L.select(".sl-val").attr("fill", d => d.color).text(d => `${m.fmt(d.v)}${combined ? " " + d.label : ""}`).transition(t).attr("y", d => d.ly);
    L.select(".sl-ci").text(d => `95% CI ${m.fmt(d.ci[0])}–${m.fmt(d.ci[1])}`).transition(t).attr("y", d => d.ly);
  }


  // ------------------------------------------------------------------ icon grid shared by crowd & cities
  // Icons [0, base) = before; up to `point` = with more VK users; up to `hi` = faded (95% CI upper bound).
  // The crowd grows from left to right and shrinks from right to left (figures are in reading order).
  function iconGrid(viz, { base, point, hi, max, cols, w, h, shape, color, id = "crowd-icon" }) {
    point = clamp(point, 0, max); hi = clamp(Math.max(hi, point), 0, max);
    const n = Math.max(base, hi);
    const rows = Math.ceil(Math.max(n, cols) / cols);
    let svg = viz.select("svg.icons");
    if (svg.empty()) {
      svg = viz.append("svg").attr("class", "icons");
      svg.append("defs").append("g").attr("id", id);
    }
    if (svg.property("_shape") !== shape) { svg.select("#" + id).html(shape); svg.property("_shape", shape); }
    svg.attr("viewBox", `0 0 ${cols * w} ${Math.max(rows, 4) * h}`);
    const prevN = svg.property("_n") || 0, prevPoint = svg.property("_point") ?? Math.round(point);
    const P = Math.round(point), growing = P >= prevPoint;
    svg.property("_n", n).property("_point", P);
    const kind = i => (i < Math.min(base, P) ? "base" : i < P ? "added" : i < base ? "removed" : "ci");
    const col = { base: GREY, added: color, removed: "#c9ced8", ci: FADE };
    const at = (i, sc) => `translate(${(i % cols) * w + w / 2},${Math.floor(i / cols) * h + h / 2}) scale(${sc})`;
    const STEP = 4;   // ms between neighbouring figures

    svg.selectAll("use").data(d3.range(n), d => d).join(
      enter => enter.append("use").attr("href", "#" + id).attr("transform", i => at(i, 0))
        .attr("color", i => col[kind(i)])
        .call(e => e.transition("grow").duration(350).delay(i => Math.max(0, i - prevN) * STEP).attr("transform", i => at(i, 1))),
      update => update,
      exit => exit.transition("grow").duration(250).delay(i => Math.max(0, prevN - 1 - i) * STEP)
        .attr("transform", i => at(i, 0)).remove()
    )
      .attr("opacity", i => (kind(i) === "removed" ? 0.5 : 1))
      .transition("colour").duration(350)
      .delay(i => Math.max(0, growing ? i - prevPoint : prevPoint - i) * STEP)
      .attr("color", i => col[kind(i)]);
  }

  // ------------------------------------------------------------------ crowd of protesters: OLS and IV side by side
  // renderCrowd only marks the protester tabs (the panel then draws renderCrowdPair with both estimators).
  function renderCrowd() { return ""; }

  function renderCrowdPair(viz, data, step, x, o) {
    const base0 = data.mean_protesters;                    // average protest size in protesting cities
    const PER = Math.max(10, Math.ceil(base0 / 1000) * 10), MAX = 200;
    const base = Math.round(base0 / PER);
    let pair = viz.select(".crowd-pair");
    if (pair.empty()) {
      pair = viz.append("div").attr("class", "crowd-pair");
      ["ols", "iv"].forEach(k => {
        const col = pair.append("div").attr("class", "crowd-col").attr("data-est", k);
        col.append("div").attr("class", "crowd-head").style("--c", EST[k].color)
          .html(`<span class="crowd-dot"></span>${k === "ols" ? "OLS · simple comparison" : "IV · natural experiment"}`);
        col.append("div").attr("class", "crowd-grid");
        col.append("div").attr("class", "crowd-num");
      });
    }
    const parts = ["ols", "iv"].map(k => {
      const s = data.specs[step][k];
      const at = b => VK.protesters(base0, b, x);
      const r = { k, n: at(s.b), lo: at(s.b - z * s.se), hi: at(s.b + z * s.se) };
      const col = pair.select(`.crowd-col[data-est=${k}]`);
      iconGrid(col.select(".crowd-grid"), {
        base, point: r.n / PER, hi: r.hi / PER, max: MAX, cols: 20, w: 16, h: 24, color: EST[k].color,
        shape: DESIGNS[crowdDesign].shape, id: "crowd-icon-" + k,
      });
      col.select(".crowd-num").html(`≈ <strong>${fmtInt(r.n)}</strong> protesters (${signedPct(r.n / base0 - 1)})`);
      return r;
    });
    const [ols, iv] = parts;
    return `Each figure = ${PER} people. Grey: the average protest, <strong>${fmtInt(base0)}</strong> people (in cities that had one).
      With ${Math.round(x * 100)}% more VK users, <strong style="color:${EST.ols.color}">OLS</strong> predicts ≈ ${fmtInt(ols.n)}
      (95% CI ${fmtInt(ols.lo)} to ${fmtInt(ols.hi)}) and <strong style="color:${EST.iv.color}">IV</strong> ≈ ${fmtInt(iv.n)}
      (95% CI ${fmtInt(iv.lo)} to ${fmtInt(iv.hi)}). Faded figures show the upper end of each interval.`;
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
            return `translate(${14 + col * 23.5},${BH - 72 - row * 19})`;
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
      Regressions weighted by log population.`;
  }

  // ------------------------------------------------------------------ coefficient ladder
  // Not shown in the panels any more (only two specifications); kept for a later robustness section.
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
  function pill(label, onClick, id) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "pill"; b.textContent = label;
    if (id) b.dataset.id = id;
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
