// "For the curious": cards that show a faded preview and expand to full width when clicked.
(function () {
  const cards = [...document.querySelectorAll(".curious-card")];
  function set(card, open) {
    card.classList.toggle("open", open);
    const head = card.querySelector(".curious-head"), body = card.querySelector(".curious-body");
    head.setAttribute("aria-expanded", open);
    head.querySelector(".curious-toggle").textContent = open ? "Click to close" : "Click to expand";
    body.inert = !open;                       // the preview is not interactive until the card is open
    window.dispatchEvent(new Event("resize")); // let charts and floating bars re-measure
  }
  cards.forEach(card => {
    set(card, false);
    const head = card.querySelector(".curious-head");
    // while editing text (js/editor.js), clicks on editable text must not open or close the card
    const editingText = e => document.body.classList.contains("editing") && e.target.closest("[contenteditable=true]");
    head.addEventListener("click", e => { e.stopPropagation(); if (!editingText(e)) set(card, !card.classList.contains("open")); });
    head.addEventListener("keydown", e => {
      if ((e.key === "Enter" || e.key === " ") && !editingText(e)) { e.preventDefault(); set(card, !card.classList.contains("open")); }
    });
    card.addEventListener("click", e => { if (!card.classList.contains("open") && !editingText(e)) set(card, true); });
  });
  // used by the to-do list: open the card that contains an element before jumping to it
  window.openCurious = el => { const card = el && el.closest(".curious-card"); if (card && !card.classList.contains("open")) set(card, true); };
})();
