// Study questions (.study-q): click an option to check it. Your choice turns green if right, red if
// wrong; the right option is always shown in green. The answer and explanation appear after a choice.
// Without JavaScript, or in edit mode (js/editor.js), everything is simply shown as text.
(function () {
  document.querySelectorAll(".study-q[data-answer]").forEach(box => {
    const correct = box.dataset.answer.charCodeAt(0) - 65;          // "A" -> 0
    const opts = [...box.querySelectorAll(".study-q-options > li")];
    const answer = box.querySelector(".study-q-answer");
    box.classList.add("js");
    const hint = document.createElement("p");
    hint.className = "study-q-hint";
    hint.textContent = "Click an option to check your answer.";
    answer.before(hint);
    const again = document.createElement("button");
    again.type = "button"; again.className = "study-q-again"; again.textContent = "Try again";
    answer.after(again);

    function reset() {
      box.classList.remove("answered");
      opts.forEach(li => li.classList.remove("right", "wrong", "chosen"));
    }
    function choose(i) {
      if (document.body.classList.contains("editing") || box.classList.contains("answered")) return;
      box.classList.add("answered");
      opts[i].classList.add("chosen", i === correct ? "right" : "wrong");
      opts[correct].classList.add("right");
    }
    opts.forEach((li, i) => {
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.addEventListener("click", e => { if (!e.target.closest(".todo-tags")) choose(i); });
      li.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(i); } });
    });
    again.addEventListener("click", reset);
  });
})();
