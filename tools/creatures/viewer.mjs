// Browser side of the creature gallery: an orbitable three.js view per card, started while the card is on screen
// (browsers cap live WebGL contexts at about 16). Until it loads, or without WebGL, the hero PNG shows instead.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const MAX_LIVE = 8;
const live = new Map();
const visible = new Set();
const loader = new GLTFLoader();
const background = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
const hero = JSON.parse(document.body.dataset.hero);

/** Starts a live view in `view`; returns its dispose function, or null without WebGL. */
function start(view) {
  const canvas = document.createElement("canvas");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (error) {
    console.info("gallery: no WebGL, showing the hero PNG instead", error);
    return null;
  }
  const size = view.clientWidth;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(size, size, false);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-0.6, 1, 0.8);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(hero.fov, 1, 0.01, 20);
  const controls = new OrbitControls(camera, canvas);
  const render = () => renderer.render(scene, camera);
  controls.addEventListener("change", render);

  const dispose = () => {
    controls.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    view.classList.remove("live");
  };
  loader.load(
    view.dataset.glb,
    (gltf) => {
      if (live.get(view) !== dispose) return;
      scene.add(gltf.scene);
      const sphere = new THREE.Box3().setFromObject(gltf.scene).getBoundingSphere(new THREE.Sphere());
      const distance = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(hero.fov / 2))) * hero.margin;
      camera.position
        .setFromSphericalCoords(distance, THREE.MathUtils.degToRad(90 - hero.elevation), THREE.MathUtils.degToRad(hero.azimuth))
        .add(sphere.center);
      camera.near = distance / 50;
      camera.far = distance * 4;
      camera.updateProjectionMatrix();
      controls.target.copy(sphere.center);
      controls.update();
      view.append(canvas);
      view.classList.add("live");
      render();
    },
    undefined,
    (error) => console.info(`gallery: couldn't load ${view.dataset.glb}, showing the hero PNG instead`, error),
  );
  return dispose;
}

/** Gives free live slots to on-screen cards that don't have a view yet. */
function fill() {
  for (const view of visible) {
    if (live.size >= MAX_LIVE) return;
    if (live.has(view)) continue;
    const dispose = start(view);
    if (dispose) {
      live.set(view, dispose);
    } else {
      observer.unobserve(view);
      visible.delete(view);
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
document.querySelectorAll("[data-glb]").forEach((view) => observer.observe(view));
