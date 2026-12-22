export function navigation() {
  const menu = document.querySelector(".menu");
  const nav = document.querySelector("#nav");
  const links = [...nav.querySelectorAll("a")];
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  const header = document.querySelector(".header");
  const isOpen = () => menu.getAttribute("aria-expanded") === "true";
  function setOpen(open) {
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  menu.hidden = false;
  menu.addEventListener("click", () => setOpen(!isOpen()));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && isOpen()) {
      setOpen(false);
      menu.focus();
    }
  });
  document.addEventListener("click", event => {
    if (isOpen() && !menu.contains(event.target)) setOpen(false);
  });
  document.addEventListener("focusin", event => {
    if (isOpen() && !header.contains(event.target)) setOpen(false);
  });
  matchMedia("(max-width: 890px)").addEventListener("change", () => setOpen(false));

  if (!document.querySelector("#home")) return;
  let active = -1;
  function updateSection() {
    const top = header.offsetHeight + 32;
    const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 3;
    const index = atEnd ? links.length - 1 :
      sections.findLastIndex(section => section && section.getBoundingClientRect().top <= top);
    if (index === active) return;
    links[active]?.removeAttribute("aria-current");
    links[index]?.setAttribute("aria-current", "location");
    active = index;
  }
  window.addEventListener("scroll", updateSection, { passive: true });
  window.addEventListener("resize", updateSection);
  // The header and filters can change height during setup. Read the layout after first paint.
  requestAnimationFrame(() => requestAnimationFrame(updateSection));
}
