import { initTheme } from "./theme.js";

import { navigation } from "./navigation.js";

function projects() {
  const controls = document.querySelector(".filters");
  const buttons = [...controls.querySelectorAll("button")];
  const articles = [...document.querySelectorAll("[data-group]")];
  const more = document.querySelector(".other");
  const status = document.querySelector("#filter-result");

  function select(filter) {
    let count = 0;
    buttons.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.filter === filter)));
    articles.forEach(article => {
      article.hidden = filter !== "all" && !article.dataset.group.split(" ").includes(filter);
      if (!article.hidden) count++;
    });
    more.hidden = filter !== "all";
    status.textContent = count + (count === 1 ? " project shown" : " projects shown");
  }
  controls.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    select(button.dataset.filter);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      articles.filter(a => !a.hidden).forEach(a => a.animate(
        [{ opacity: .55, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }],
        { duration: 250, easing: "ease-out" }
      ));
    }
  });
  controls.hidden = false;
  function showLinkedProject() {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.closest("[data-group]")?.hidden) {
      select("all");
      target.scrollIntoView();
    }
  }
  window.addEventListener("hashchange", showLinkedProject);
}

function contact() {
  const button = document.querySelector(".copy");
  const email = document.querySelector(".email-row a");
  const feedback = document.querySelector("#feedback");
  let timer;
  button.hidden = false;
  button.addEventListener("click", async () => {
    clearTimeout(timer);
    let copied = false;
    try {
      await navigator.clipboard.writeText(email.textContent);
      copied = true;
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(email);
      try { copied = document.execCommand("copy"); } catch { /* Leave the address selected. */ }
      if (copied) selection.removeAllRanges();
    }
    feedback.textContent = copied ? "Email copied" : "Address selected. Use your device’s Copy command.";
    timer = setTimeout(() => { feedback.textContent = ""; }, 4500);
  });
}

initTheme();
navigation();
projects();
contact();

if ("IntersectionObserver" in window) {
  const entrances = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("entered");
      entrances.unobserve(entry.target);
    }
  });
  document.querySelectorAll("h2").forEach(h => entrances.observe(h));

  // Keep the static frame if motion is reduced, data saving is on or WebGL fails.
  const stage = document.querySelector(".optic");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let loaded = false;
  function enhance() {
    if (loaded || motion.matches || navigator.connection?.saveData) return;
    loaded = true;
    import("./scene.js").then(module => module.mount(stage)).catch(() => {
      stage.querySelector("canvas")?.remove();
    });
  }
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    motion.addEventListener("change", enhance);
    if ("requestIdleCallback" in window) requestIdleCallback(enhance, { timeout: 1200 });
    else setTimeout(enhance, 80);
  }, { rootMargin: "250px" });
  observer.observe(stage);
}
