// Prediction formulas and number formats shared by the visuals (effects.js), the extension and the quizzes.
// b = coefficient on log VK users; x = increase in VK users (0.1 = 10% more).
// The paper reads its coefficients as "coefficient x percentage change": a 10% increase in VK users
// changes the outcome by b x 10% (e.g. 0.466 -> 4.66 percentage points, 1.911 -> 19% more protesters).
// The site uses the same convention so its numbers match the paper's headline numbers.
window.VK = {
  // Number of protesters (log outcome): changes by b * x (in proportion).
  protesters: (base, b, x) => Math.max(0, base * (1 + b * x)),
  // Chance of a protest (0-100 scale): changes by b * x * 100 percentage points.
  protestChange: (b, x) => b * x * 100,
  // Vote share (0-1 scale): changes by b * x.
  voteChange: (b, x) => b * x,

  fmtInt: v => d3.format(",")(Math.round(v)),
  // Percentage points with one decimal and a sign; v is on the 0-1 scale.
  pp: v => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toFixed(1) + " pp",
};
