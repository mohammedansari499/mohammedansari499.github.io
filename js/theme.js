export function initTheme() {
  const root = document.documentElement;
  const button = document.querySelector(".theme");
  const meta = document.querySelector('meta[name="theme-color"]');

  function label() {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    button.setAttribute("aria-label", "Switch to " + next + " theme");
  }

  button.addEventListener("click", () => {
    const light = root.dataset.theme === "dark";
    root.classList.add("changing-theme");
    root.dataset.theme = light ? "light" : "dark";
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("changing-theme")));
    meta.content = light ? "#f6f3ea" : "#090e0c";
    label();
    try { localStorage.setItem("portfolio-theme", root.dataset.theme); }
    catch { /* The selection still works for this visit. */ }
  });
  label();
  button.hidden = false;
}
