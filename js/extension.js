// Extension: the effect of VK by city size (data/heterogeneity.json, written by R/heterogeneity.R).
// Line = IV effect of 10% more VK users at each city size (log population interaction) with 95% band;
// dots = separate estimates for cities below / above the median population; dashed = one effect for all.
(function () {
  const IV = "#d9622b", RED = "#b8322a", GREY = "#c3c6cc", z = 1.96;
  const OUT = {
    // the paper's convention (js/formulas.js): 10% more VK users -> b x 10%
    dumprot: { tab: "Chance of a protest", unit: "percentage points", f: b => VK.protestChange(b, 0.1), fmt: v => d3.format("+.1f")(v) + " pp" },
    logprot: { tab: "Number of protesters", unit: "% more protesters", f: b => b * 0.1 * 100, fmt: v => d3.format("+.0f")(v) + "%" },
  };
  const root = document.getElementById("extension-chart");
  if (!root) return;

  Promise.all([loadData("data/heterogeneity.json"), loadData("data/effects.json")]).then(([H, E]) => {
    let key = "dumprot";
    const tabs = document.createElement("div");
    tabs.className = "pill-row ext-tabs";
    Object.entries(OUT).forEach(([k, o]) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "pill"; b.textContent = o.tab; b.dataset.k = k;
      b.addEventListener("click", () => { key = k; draw(); });
      tabs.appendChild(b);
    });
    root.appendChild(tabs);
    const W = 820, Hh = 380, m = { t: 22, r: 24, b: 70, l: 92 };
    const svg = d3.select(root).append("svg").attr("viewBox", `0 0 ${W} ${Hh}`).attr("role", "img");
    const tip = d3.select("body").append("div").attr("class", "chart-tooltip").style("opacity", 0);
    const table = d3.select(root).append("div").attr("class", "ext-table");
    const x = d3.scaleLog().domain([H.pop_range[0] / 1.1, H.pop_range[1] * 1.1]).range([m.l, W - m.r]);
    const layers = {};
    ["grid", "band", "zero", "ref", "line", "dots", "rug", "axes", "hover"].forEach(n => { layers[n] = svg.append("g").attr("class", "ext-" + n); });

    function draw() {
      tabs.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.k === key));
      const o = OUT[key], C = H.outcomes[key].continuous, S = H.outcomes[key].split;
      const at = pop => {                                   // effect and 95% CI at a given population
        const c = Math.log(pop / 1000) - H.mean_logpop;
        const b = C.b[0] + c * C.b[1], se = Math.sqrt(C.V[0][0] + c * c * C.V[1][1] + 2 * c * C.V[0][1]);
        return { pop, v: o.f(b), lo: o.f(b - z * se), hi: o.f(b + z * se) };
      };
      const pts = d3.range(0, 1.0001, 0.01).map(t => at(Math.exp(Math.log(x.domain()[0]) + t * (Math.log(x.domain()[1]) - Math.log(x.domain()[0])))));
      const spec = E.outcomes.find(d => d.key === key).specs;
      const ref = o.f(spec.find(s => s.controls === "+ University, internet, ethnicity").iv.b);   // one effect for all (Table II col. 1)
      const small = { b: S.b[0], se: Math.sqrt(S.V[0][0]) }, big = { b: S.b[0] + S.b[1], se: Math.sqrt(S.V[0][0] + S.V[1][1] + 2 * S.V[0][1]) };
      const pops = H.cities.map(c => c.p).sort(d3.ascending);
      const groups = [
        { name: "Smaller cities", pop: d3.median(pops.filter(p => p <= H.median_pop)), ...small, n: H.n.small, prot: H.n.small_protests },
        { name: "Bigger cities", pop: d3.median(pops.filter(p => p > H.median_pop)), ...big, n: H.n.big, prot: H.n.big_protests },
      ].map(g => ({ ...g, v: o.f(g.b), lo: o.f(g.b - z * g.se), hi: o.f(g.b + z * g.se) }));
      const vals = [0, ref, ...pts.flatMap(p => [p.lo, p.hi]), ...groups.flatMap(g => [g.lo, g.hi])];
      const y = d3.scaleLinear().domain(d3.extent(vals)).nice().range([Hh - m.b, m.t]);
      const t = d3.transition().duration(500);

      layers.grid.selectAll("line").data(y.ticks(5)).join("line").attr("x1", m.l).attr("x2", W - m.r).transition(t).attr("y1", y).attr("y2", y);
      layers.band.selectAll("path").data([pts]).join("path").attr("class", "ext-band-area").transition(t)
        .attr("d", d3.area().x(p => x(p.pop)).y0(p => y(p.lo)).y1(p => y(p.hi)));
      layers.zero.selectAll("line").data([0]).join("line").attr("x1", m.l).attr("x2", W - m.r).transition(t).attr("y1", y(0)).attr("y2", y(0));
      layers.ref.selectAll("line").data([ref]).join("line").attr("x1", m.l).attr("x2", W - m.r).transition(t).attr("y1", y).attr("y2", y);
      layers.ref.selectAll("text").data([ref]).join("text").attr("x", W - m.r - 4).attr("text-anchor", "end")
        .text(`One effect for all cities (the paper's model): ${o.fmt(ref)}`).transition(t).attr("y", d => y(d) - 6);
      layers.line.selectAll("path").data([pts]).join("path").attr("stroke", IV).transition(t)
        .attr("d", d3.line().x(p => x(p.pop)).y(p => y(p.v)));
      const g = layers.dots.selectAll("g").data(groups).join(e => { const gg = e.append("g"); gg.append("line"); gg.append("circle").attr("r", 6); gg.append("text"); return gg; });
      g.select("line").attr("x1", d => x(d.pop)).attr("x2", d => x(d.pop)).transition(t).attr("y1", d => y(d.lo)).attr("y2", d => y(d.hi));
      g.select("circle").attr("cx", d => x(d.pop)).transition(t).attr("cy", d => y(d.v));
      g.select("text").attr("x", d => x(d.pop) + 10).text(d => `${d.name}: ${o.fmt(d.v)}`).transition(t).attr("y", d => y(d.v) + 4);

      // rug: one tick per city at the bottom (red = protest)
      layers.rug.selectAll("line").data(H.cities).join("line").attr("x1", c => x(c.p)).attr("x2", c => x(c.p))
        .attr("y1", Hh - m.b + 4).attr("y2", Hh - m.b + 12).attr("stroke", c => (c.d ? RED : GREY));
      // axes
      const xt = [20000, 50000, 100000, 200000, 500000, 1000000].filter(v => v >= x.domain()[0] && v <= x.domain()[1]);
      layers.axes.selectAll("text.xt").data(xt).join("text").attr("class", "xt").attr("x", x).attr("y", Hh - m.b + 28)
        .text(v => (v >= 1e6 ? v / 1e6 + "M" : v / 1000 + "k"));
      layers.axes.selectAll("text.yt").data(y.ticks(5)).join("text").attr("class", "yt").attr("x", m.l - 8).attr("dy", "0.35em")
        .text(v => (key === "dumprot" ? d3.format("+")(v) + " pp" : d3.format("+")(v) + "%")).transition(t).attr("y", y);
      layers.axes.selectAll("text.xtitle").data([0]).join("text").attr("class", "xtitle").attr("x", (m.l + W - m.r) / 2).attr("y", Hh - 18)
        .text("City population (log scale). Ticks: one per city, red = protest in Dec 2011");
      layers.axes.selectAll("text.ytitle").data([0]).join("text").attr("class", "ytitle")
        .attr("transform", `translate(16,${(m.t + Hh - m.b) / 2}) rotate(-90)`).text(`Effect of 10% more VK users (${o.unit})`);
      svg.attr("aria-label", `IV effect of 10% more VK users on ${o.tab.toLowerCase()} by city size`);

      // hover: crosshair + tooltip
      const cross = layers.hover.selectAll("line").data([0]).join("line").attr("class", "ext-cross").attr("y1", m.t).attr("y2", Hh - m.b).style("opacity", 0);
      layers.hover.selectAll("rect").data([0]).join("rect").attr("x", m.l).attr("y", m.t).attr("width", W - m.l - m.r).attr("height", Hh - m.t - m.b)
        .attr("fill", "transparent")
        .on("mousemove", ev => {
          const [mx] = d3.pointer(ev, svg.node()), p = at(x.invert(mx));
          cross.attr("x1", mx).attr("x2", mx).style("opacity", 1);
          tip.html(`<strong>City of ${d3.format(",")(Math.round(p.pop / 1000) * 1000)} people</strong><br>
            Effect of 10% more VK users: ${o.fmt(p.v)}<br>95% CI: ${o.fmt(p.lo)} to ${o.fmt(p.hi)}`)
            .style("opacity", 1).style("left", ev.pageX + 14 + "px").style("top", ev.pageY - 12 + "px");
        })
        .on("mouseleave", () => { cross.style("opacity", 0); tip.style("opacity", 0); });

      table.html(`<table class="reg ext-reg"><thead><tr><th>Group</th><th>Cities</th><th>With a protest</th>
          <th>Effect of 10% more VK users</th><th>95% CI</th></tr></thead><tbody>` +
        groups.map(d => `<tr><td>${d.name} (${d.name.startsWith("Smaller") ? "≤" : ">"} ${d3.format(",")(Math.round(H.median_pop))} people)</td>
          <td>${d.n}</td><td>${d.prot}</td><td>${o.fmt(d.v)}</td><td>${o.fmt(d.lo)} to ${o.fmt(d.hi)}</td></tr>`).join("") +
        `<tr><td>All cities (the paper's model)</td><td>${H.n.small + H.n.big}</td><td>${H.n.small_protests + H.n.big_protests}</td><td>${o.fmt(ref)}</td><td></td></tr>` +
        `</tbody></table>`);
    }
    draw();
  }).catch(err => console.error("Extension:", err));
})();
