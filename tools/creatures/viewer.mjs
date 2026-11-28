// Browser side of the creature gallery: an orbitable three.js view per card, started while the card is on screen
// (browsers cap live WebGL contexts at about 16), and a full-screen viewer that a click on a card opens, with a button
// per clip the GLB carries (#118). Until a model loads, or without WebGL, the hero PNG shows instead.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const MAX_LIVE = 8;
const DRAG = 5; // pixels a pointer may move between press and release and still count as a click
const SPIN = 1.5; // OrbitControls autoRotateSpeed: one turn every 40 s
const live = new Map();
const visible = new Set();
const loader = new GLTFLoader();
const models = new Map();

/** The parsed GLB at `url`, fetched once per page (the server sends no-store, so the browser won't cache it). */
function model(url) {
  if (!models.has(url)) models.set(url, loader.loadAsync(url));
  return models.get(url);
}
const background = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
const hero = JSON.parse(document.body.dataset.hero);
const lighting = JSON.parse(document.body.dataset.lighting);

/**
 * A three.js view of the GLB at `url` on a new canvas, `size` pixels square and framed like the hero render. Calls
 * `ready(creature, animations)` once the model is in. Returns the view, or null without WebGL.
 */
function createView(url, size, ready) {
  const canvas = document.createElement("canvas");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (error) {
    console.info("gallery: no WebGL, showing the hero PNG instead", error);
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(size, size, false);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  // The software renderer's painted-art lighting. three's lights reach a matte surface divided by π, so each takes π.
  scene.add(new THREE.AmbientLight(0xffffff, lighting.ambient * Math.PI));
  const key = new THREE.DirectionalLight(0xffffff, lighting.key.strength * Math.PI);
  key.position.set(...lighting.key.direction);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(hero.fov, 1, 0.01, 20);
  const controls = new OrbitControls(camera, canvas);

  const view = {
    canvas,
    controls,
    renderer,
    disposed: false,
    render: () => renderer.render(scene, camera),
    dispose() {
      view.disposed = true;
      renderer.setAnimationLoop(null);
      controls.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
  model(url).then(
    (gltf) => {
      if (view.disposed) return;
      const creature = gltf.scene.clone();
      scene.add(creature);
      const sphere = new THREE.Box3().setFromObject(creature).getBoundingSphere(new THREE.Sphere());
      const distance = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(hero.fov / 2))) * hero.margin;
      camera.position
        .setFromSphericalCoords(distance, THREE.MathUtils.degToRad(90 - hero.elevation), THREE.MathUtils.degToRad(hero.azimuth))
        .add(sphere.center);
      camera.near = distance / 50;
      camera.far = distance * 4;
      camera.updateProjectionMatrix();
      controls.target.copy(sphere.center);
      controls.update();
      ready(creature, gltf.animations);
    },
    (error) => console.info(`gallery: couldn't load ${url}, showing the hero PNG instead`, error),
  );
  return view;
}

/** Starts a live view in a card's `element`; returns its dispose function, or null without WebGL. */
function start(element) {
  const view = createView(element.dataset.glb, element.clientWidth, () => {
    element.append(view.canvas);
    element.classList.add("live");
    view.render();
  });
  if (!view) return null;
  view.controls.addEventListener("change", view.render);
  return () => {
    view.dispose();
    element.classList.remove("live");
  };
}

/** Gives free live slots to on-screen cards that don't have a view yet. */
function fill() {
  for (const element of visible) {
    if (live.size >= MAX_LIVE) return;
    if (live.has(element)) continue;
    const dispose = start(element);
    if (dispose) {
      live.set(element, dispose);
    } else {
      observer.unobserve(element);
      visible.delete(element);
    }
  }
}

const observer = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        visible.add(target);
      } else {
        visible.delete(target);
        live.get(target)?.();
        live.delete(target);
      }
    }
    fill();
  },
  { rootMargin: "100px" },
);
document.querySelectorAll("[data-glb]").forEach((element) => observer.observe(element));

// The full-screen viewer: the card's hero PNG at once, then the model, turning slowly until it is dragged, playing its
// idle until another clip's button is pressed.
const dialog = document.getElementById("viewer");
const stage = dialog.querySelector(".stage");
const caption = dialog.querySelector(".caption");
const clips = dialog.querySelector(".clips");
let closeView = null;

/** Buttons for the creature's `animations`, played on `mixer`: the looping ones repeat, the others play once. */
function clipButtons(mixer, animations) {
  const buttons = animations.map((clip) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = clip.name;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => play(clip));
    return button;
  });
  function play(clip) {
    mixer.stopAllAction();
    mixer.clipAction(clip).reset().setLoop(clip.userData.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity).play();
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(animations[i] === clip)));
  }
  clips.replaceChildren(...buttons);
  const idle = animations.find((clip) => clip.name === "idle");
  if (idle) play(idle);
}

function open(card) {
  const element = card.querySelector("[data-glb]");
  const png = element.querySelector("img");
  stage.replaceChildren(png.cloneNode());
  caption.textContent = `${card.querySelector(".open").textContent} · ${card.querySelector(".object").textContent}`;
  dialog.showModal();
  let size = stage.clientWidth;
  const view = createView(element.dataset.glb, size, (creature, animations) => {
    stage.append(view.canvas);
    const mixer = new THREE.AnimationMixer(creature);
    clipButtons(mixer, animations);
    let last = performance.now();
    view.renderer.setAnimationLoop((now) => {
      if (stage.clientWidth !== size) view.renderer.setSize((size = stage.clientWidth), size, false);
      const seconds = (now - last) / 1000;
      view.controls.update(seconds);
      mixer.update(seconds);
      last = now;
      view.render();
    });
  });
  if (!view) return;
  Object.assign(view.controls, { autoRotate: true, autoRotateSpeed: SPIN, enablePan: false });
  view.controls.addEventListener("start", () => (view.controls.autoRotate = false));
  view.controls.addEventListener("end", () => (view.controls.autoRotate = true));
  closeView = view.dispose;
}

dialog.addEventListener("close", () => {
  closeView?.();
  closeView = null;
  stage.replaceChildren();
  clips.replaceChildren();
});
// Esc closes a modal dialog natively. A click outside the model and its clip buttons closes it too, unless it began on
// the model (a drag).
let pressedOnStage = false;
dialog.addEventListener("pointerdown", (event) => (pressedOnStage = stage.contains(event.target)));
dialog.addEventListener("click", (event) => {
  if (!pressedOnStage && !stage.contains(event.target) && !clips.contains(event.target)) dialog.close();
});
dialog.querySelector(".close").addEventListener("click", () => dialog.close());

for (const card of document.querySelectorAll(".card")) {
  let pressed = null;
  card.addEventListener("pointerdown", (event) => (pressed = [event.clientX, event.clientY]));
  card.addEventListener("click", (event) => {
    const dragged = pressed && event.detail > 0 && Math.hypot(event.clientX - pressed[0], event.clientY - pressed[1]) > DRAG;
    pressed = null;
    if (!dragged) open(card);
  });
}
