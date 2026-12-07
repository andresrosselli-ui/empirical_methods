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
    card.querySelector(".curious-head").addEventListener("click", e => { e.stopPropagation(); set(card, !card.classList.contains("open")); });
    card.addEventListener("click", () => { if (!card.classList.contains("open")) set(card, true); });
  });
  // used by the to-do list: open the card that contains an element before jumping to it
  window.openCurious = el => { const card = el && el.closest(".curious-card"); if (card && !card.classList.contains("open")) set(card, true); };
})();
