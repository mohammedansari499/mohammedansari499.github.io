import { initTheme } from "./theme.js";
import { navigation } from "./navigation.js";

initTheme();
navigation();

const gallery = document.querySelector(".prediction-gallery");
const viewer = document.querySelector(".viewer");
const stage = viewer.querySelector(".stage");
const toggle = viewer.querySelector(".size-toggle");
const images = [...document.querySelectorAll(".study-image")];
const caption = viewer.querySelector("#viewer-caption");
let current = 0;
let opener;

function setZoom(zoom) {
  stage.classList.toggle("magnified", zoom);
  toggle.setAttribute("aria-pressed", String(zoom));
  toggle.textContent = zoom ? "Fit image" : "Zoom in";
  stage.scrollLeft = zoom ? (stage.scrollWidth - stage.clientWidth) / 2 : 0;
  stage.scrollTop = zoom ? (stage.scrollHeight - stage.clientHeight) / 2 : 0;
}

function select(index) {
  current = (index + images.length) % images.length;
  const count = (current + 1) + " / " + images.length;
  if (viewer.open) {
    const figure = images[current];
    const image = figure.querySelector("img").cloneNode();
    image.loading = "eager";
    stage.style.setProperty("--native", image.getAttribute("width") + "px");
    stage.replaceChildren(image);
    viewer.querySelector("[data-counter]").textContent = count;
    caption.replaceChildren(...figure.querySelector("figcaption").cloneNode(true).childNodes);
    setZoom(false);
  } else if (gallery) {
    const linkFocused = document.activeElement?.matches(".prediction-gallery .zoom-link");
    images.forEach((figure, i) => { figure.hidden = current !== i; });
    gallery.querySelector("[data-counter]").textContent = count;
    if (linkFocused) images[current].querySelector(".zoom-link").focus({ preventScroll: true });
  }
}

// In the inline gallery only handle keys while focus is inside it.
function enableBrowsing(container, surface) {
  container.querySelectorAll("[data-step]").forEach(button => {
    button.addEventListener("click", () => select(current + Number(button.dataset.step)));
  });
  container.addEventListener("keydown", event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      select(current + (event.key === "ArrowRight" ? 1 : -1));
    }
  });
  let start;
  surface.addEventListener("touchstart", event => {
    start = event.touches.length === 1 && !stage.classList.contains("magnified")
      ? event.touches[0] : null;
  }, { passive: true });
  surface.addEventListener("touchcancel", () => { start = null; }, { passive: true });
  surface.addEventListener("touchend", event => {
    if (!start) return;
    const dx = event.changedTouches[0].clientX - start.clientX;
    const dy = event.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.6)) {
      if (event.cancelable) event.preventDefault();
      select(current + (dx < 0 ? 1 : -1));
    }
  }, { passive: false });
}

if (gallery) {
  gallery.classList.add("enhanced");
  gallery.querySelector(".gallery-nav").hidden = false;
  enableBrowsing(gallery, gallery);
  select(0);
}

if (typeof viewer.showModal === "function") {
  images.forEach((figure, index) => {
    const link = figure.querySelector(".zoom-link");
    link.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      viewer.showModal();
      select(index);
    });
  });
  enableBrowsing(viewer, stage);
  const zoom = () => setZoom(!stage.classList.contains("magnified"));
  toggle.addEventListener("click", zoom);
  stage.addEventListener("click", zoom);
  viewer.querySelector(".close").addEventListener("click", () => viewer.close());
  viewer.addEventListener("click", event => {
    if (event.target === viewer) {
      const bounds = viewer.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) viewer.close();
    }
  });
  viewer.addEventListener("close", () => {
    setZoom(false);
    if (gallery) select(current);
    const focusTarget = gallery ? images[current].querySelector(".zoom-link") : opener;
    focusTarget.focus({ preventScroll: true });
  });
}
