import {
  WebGLRenderer, Scene, PerspectiveCamera, Mesh, CanvasTexture, PlaneGeometry,
  MeshBasicMaterial, DirectionalLight, PMREMGenerator, ACESFilmicToneMapping,
  RoomEnvironment, GLTFLoader, MeshoptDecoder
} from "../vendor/three.js";

// Model and usage notes are in assets/gt3-rs-CREDITS.txt.
const modelURL = new URL("../assets/gt3-rs.glb", import.meta.url);
const initialAngle = -1.02;
const tau = Math.PI * 2;

function finish(car) {
  car.traverse(({ material: m }) => {
    if (!m) return;
    switch (m.name) {
      case "Racing yellow clearcoat":
        m.color.set(0xcad3db);
        m.metalness = .67;
        m.roughness = .26;
        m.clearcoat = .72;
        m.clearcoatRoughness = .15;
        break;
      case "Forged graphite aluminum":
        m.color.set(0xed1730);
        m.metalness = .48;
        m.roughness = .31;
        break;
      case "GT3 RS side stripe artwork":
        m.color.set(0xff2222);
        break;
      case "Performance tire rubber":
        m.color.set(0x121519);
        m.roughness = .72;
        break;
      case "Brushed brake steel":
        m.color.set(0x70747a);
        break;
      case "Smoked blue black glazing":
        m.color.set(0x0e1822);
        m.envMapIntensity = .55;
        m.roughness = .18;
        break;
      case "Clear coated carbon twill":
        m.color.set(0x969aa1);
        m.clearcoatRoughness = .26;
        break;
    }
  });
}

// Soft underbody and tyre shadows rotate with the car. The ground stays transparent.
function contactShadow() {
  const surface = document.createElement("canvas");
  surface.width = 512;
  surface.height = 1024;
  const ctx = surface.getContext("2d");
  ctx.translate(256, 512);
  ctx.scale(160, 160);
  function patch(x, z, w, h, opacity) {
    ctx.save();
    ctx.translate(x, z);
    ctx.scale(w, h);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, "rgba(0,0,0," + opacity + ")");
    gradient.addColorStop(.62, "rgba(0,0,0," + opacity * .68 + ")");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  patch(0, 0, 1.34, 2.76, .54);
  for (const z of [-1.18, 1.18]) {
    patch(0, z, 1.15, 1.34, .78);
    for (const x of [-.82, .82]) patch(x, z, .37, .57, .98);
  }
  const shadow = new Mesh(new PlaneGeometry(3.2,6.4),
    new MeshBasicMaterial({ map:new CanvasTexture(surface), transparent:true, depthWrite:false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -.002;
  return shadow;
}

function studio(renderer, scene) {
  const room = new RoomEnvironment();
  const generator = new PMREMGenerator(renderer);
  const env = generator.fromScene(room, .028, .1, 100, { size: 128 });
  room.dispose();
  generator.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = .72;
  const key = new DirectionalLight(0xfff5e7, 2.3);
  key.position.set(-4,6,3);
  const rim = new DirectionalLight(0xb9dbff, 3.5);
  rim.position.set(3,3,-4);
  scene.add(key, rim);
  return env;
}

export async function mount(stage) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) return;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha:true, antialias:true, powerPreference:"low-power" });
  if (!gl) return;

  const {scene:car} = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(modelURL.href);
  const renderer = new WebGLRenderer({canvas, context:gl, alpha:true});
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const scene = new Scene();
  const camera = new PerspectiveCamera(15.3, 15 / 8, .1, 50);
  const env = studio(renderer, scene);
  finish(car);
  car.add(contactShadow());
  scene.add(car);

  const events = new AbortController();
  const on = (elem, type, handler) => elem.addEventListener(type, handler, { signal:events.signal });
  let angle = initialAngle, target = initialAngle;
  let elevation = 2.8, tilt = elevation;
  let manual = false;
  let drag = null, frame = 0, last = 0, visible = false, resized = true, lost = false;
  canvas.tabIndex = 0;
  canvas.setAttribute("role","slider");
  canvas.setAttribute("aria-label","Porsche 911 GT3 RS viewing angle");
  canvas.setAttribute("aria-description","Drag or use the arrow keys to rotate. Press Escape to reset.");
  canvas.setAttribute("aria-valuemin","0");
  canvas.setAttribute("aria-valuemax","359");
  canvas.title = "Drag or use arrow keys to rotate. Double-click to reset.";

  function request() {
    if (!frame && visible && !lost && !document.hidden && !reduced.matches) {
      frame = requestAnimationFrame(draw);
    }
  }
  function draw(time) {
    frame = 0;
    if (lost || !visible || reduced.matches || document.hidden) return;
    if (resized) {
      const width = Math.min(1440, Math.round(stage.clientWidth * Math.min(devicePixelRatio, 2)));
      renderer.setSize(width, Math.round(width * 8/15), false);
      resized = false;
    }
    const ease = 1 - Math.exp(-Math.min(60, time - last) / (drag ? 36 : 108));
    last = time;
    angle += (target-angle) * ease;
    elevation += (tilt-elevation) * ease;
    car.rotation.y = angle;
    camera.position.set(0, elevation, 11.1);
    camera.lookAt(0,.69,0);
    renderer.render(scene, camera);
    if (!canvas.isConnected && !lost) stage.append(canvas);
    const degrees = (Math.round(angle * 360 / tau) % 360 + 360) % 360;
    canvas.setAttribute("aria-valuenow", degrees);
    canvas.setAttribute("aria-valuetext", degrees + " degrees");
    if (Math.abs(target-angle) + Math.abs(tilt-elevation) > .001) request();
  }
  function reset() {
    angle -= Math.round((angle-initialAngle) / tau) * tau;
    manual = false;
    target = initialAngle;
    tilt = 2.8;
    request();
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    request();
  });
  observer.observe(stage);
  const resize = new ResizeObserver(() => { resized = true; request(); });
  resize.observe(stage);
  on(canvas, "pointerdown", e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id:e.pointerId, x:e.clientX, start:angle };
  });
  on(canvas, "pointermove", e => {
    if (drag?.id !== e.pointerId) return;
    manual = true;
    target = drag.start + (e.clientX - drag.x) / canvas.clientWidth * tau;
    request();
  });
  on(canvas, "lostpointercapture", e => {
    if (drag?.id === e.pointerId) drag = null;
  });
  on(canvas,"dblclick",reset);
  on(canvas,"keydown",e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp", "Home", "End"].includes(e.key)) manual = true;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") target -= tau / 24;
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") target += tau / 24;
    else if (e.key === "Home") target = 0;
    else if (e.key === "End") target = 359 * tau / 360;
    else if (e.key === "Escape") reset();
    else return;
    e.preventDefault();
    request();
  });
  on(stage.closest(".work-intro"), "pointermove", e => {
    if (e.pointerType !== "mouse" || drag || e.buttons) return;
    const box = stage.getBoundingClientRect();
    const x = Math.min(1, Math.max(-1, 2 * (e.clientX-box.left) / box.width - 1));
    const y = Math.min(1, Math.max(-1, 2 * (e.clientY-box.top) / box.height - 1));
    if (!manual) target = initialAngle + x * .30;
    tilt = 2.8 - y * .8;
    request();
  });
  on(stage.closest(".work-intro"),"pointerleave",() => {
    if (drag) return;
    if (!manual) target = initialAngle;
    tilt = 2.8;
    request();
  });
  on(document,"visibilitychange",request);
  on(reduced,"change",() => {
    if (reduced.matches) canvas.remove();
    else request();
  });
  on(canvas,"webglcontextlost",e => { e.preventDefault(); lost = true; canvas.remove(); });
  on(canvas,"webglcontextrestored",() => { lost = false; resized = true; request(); });
  on(window,"pagehide", e => {
    if (e.persisted) return;
    events.abort();
    observer.disconnect();
    resize.disconnect();
    cancelAnimationFrame(frame);
    scene.traverse(obj => {
      obj.geometry?.dispose();
      obj.material?.map?.dispose();
      obj.material?.dispose();
    });
    env.dispose();
    renderer.dispose();
  });
}
