// Lists the red "To do (team)" boxes at the end of the page; each entry jumps to its box.
// The boxes themselves are plain HTML in index.html and can be edited with "Edit text".
// Remove a box (or this script and the #todo-list section) once the work is done.
(function () {
  const list = document.getElementById("todo-items");
  if (!list) return;
  function build() {
    list.innerHTML = "";
    document.querySelectorAll(".team-note").forEach((box, i) => {
      if (!box.id) box.id = "todo-" + (i + 1);
      const title = (box.querySelector(".team-note-title") || box).textContent.replace(/^\s*To do \(team\):\s*/i, "").trim();
      if (!title) return;                                   // emptied in edit mode
      const sec = box.closest("section[id], .hero, .site-footer");
      const h = sec && sec.querySelector("h1, h2");
      const place = box.closest(".site-footer") ? "Footer" : box.closest(".hero") ? "Header" : h ? h.textContent.trim() : "";
      const li = document.createElement("li");
      li.innerHTML = `<a href="#${box.id}"></a>`;
      li.firstChild.textContent = (place ? place + ": " : "") + title;
      list.appendChild(li);
    });
    const sec = document.getElementById("todo-list");
    if (sec) sec.hidden = !list.children.length;
  }
  build();
  document.addEventListener("input", e => { if (e.target.closest && e.target.closest(".team-note")) build(); });
})();
