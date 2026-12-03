// Prediction formulas and number formats shared by the visuals (effects.js) and the quizzes (quiz.js),
// so that a quiz answer is always exactly what the sliders show for the same settings.
// b = coefficient on log VK users; x = increase in VK users (0.5 = 50% more).
window.VK = {
  // Number of protesters: log-log model, so protesters scale by (1 + x)^b.
  protesters: (base, b, x) => base * Math.pow(1 + x, b),
  // Chance of a protest (0-100 scale): linear in log VK users, so the change is b * ln(1 + x) * 100 points.
  protestChange: (b, x) => b * Math.log(1 + x) * 100,
  // Vote share (0-1 scale): change is b * ln(1 + x).
  voteChange: (b, x) => b * Math.log(1 + x),

  fmtInt: v => d3.format(",")(Math.round(v)),
  // Percentage points with one decimal and a sign; v is on the 0-1 scale.
  pp: v => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toFixed(1) + " pp",
};
