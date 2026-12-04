// 3D overview: category × status bar chart rendered with Three.js (loaded from the CDN via the import map in index.html).
// app.js imports this module dynamically, so if the CDN is blocked the rest of the dashboard still works.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CSS2DObject, CSS2DRenderer } from "three/addons/renderers/CSS2DRenderer.js";

const GAP = 1.3;
const BAR = 0.82;
const MAX_H = 2.8;
const MIN_H = 0.04;

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";
}

/**
 * @param {HTMLElement} container  element the canvas fills (needs a height)
 * @param {object} opts
 * @param {Record<string,string>} opts.categories  key → label (X axis)
 * @param {Record<string,string>} opts.statuses    key → label (Z axis)
 * @param {(n:number)=>string} opts.format         number formatter for the tooltip
 * @param {(pick:{category:string,status:string})=>void} opts.onPick  click on a bar
 */
export function createScene3D(container, { categories, statuses, format, onPick }) {
  const catKeys = Object.keys(categories);
  const statusKeys = Object.keys(statuses);
  const x0 = -((catKeys.length - 1) * GAP) / 2;
  const z0 = -((statusKeys.length - 1) * GAP) / 2;

  // ---- renderer, camera, controls
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.append(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.domElement.className = "labels3d";
  container.append(labelRenderer.domElement);

  const tooltip = document.createElement("div");
  tooltip.className = "tip3d";
  tooltip.hidden = true;
  container.append(tooltip);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(-1.6, 6.4, 9.6);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.4, 0.3);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 6;
  controls.maxDistance = 20;
  controls.maxPolarAngle = 1.35;
  controls.autoRotate = !reducedMotion.matches;
  controls.autoRotateSpeed = 0.8;
  controls.addEventListener("start", () => { controls.autoRotate = false; });
  setTimeout(() => { controls.autoRotate = false; }, 8000); // short intro spin, then hold still

  // ---- lights + ground
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8170, 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(4, 9, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  sun.shadow.radius = 4;
  scene.add(sun);

  const plateW = catKeys.length * GAP + 0.5;
  const plateD = statusKeys.length * GAP + 0.5;
  const plateMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const plate = new THREE.Mesh(new RoundedBoxGeometry(plateW, 0.14, plateD, 4, 0.07), plateMat);
  plate.position.y = -0.07;
  plate.receiveShadow = true;
  scene.add(plate);

  // ---- bars + axis labels
  const tileGeo = new THREE.PlaneGeometry(BAR + 0.1, BAR + 0.1);
  const tileMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6 });
  const barGeo = new RoundedBoxGeometry(BAR, 1, BAR, 3, 0.06);
  barGeo.translate(0, 0.5, 0); // grow from the floor

  const bars = [];
  catKeys.forEach((category, i) => {
    statusKeys.forEach((status, j) => {
      const x = x0 + i * GAP;
      const z = z0 + j * GAP;
      const tile = new THREE.Mesh(tileGeo, tileMat);
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(x, 0.002, z);
      scene.add(tile);

      const mat = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.05, transparent: true });
      const mesh = new THREE.Mesh(barGeo, mat);
      mesh.position.set(x, 0, z);
      mesh.scale.y = MIN_H;
      mesh.castShadow = true;
      mesh.userData = { category, status, count: 0, amount: 0, target: MIN_H, opacity: 1, pulse: 0 };
      scene.add(mesh);
      bars.push(mesh);
    });
  });

  const label = (text, cls, x, y, z) => {
    const el = document.createElement("div");
    el.className = `axis3d ${cls}`;
    el.textContent = text;
    const obj = new CSS2DObject(el);
    obj.position.set(x, y, z);
    scene.add(obj);
    return el;
  };
  const zFront = z0 + (statusKeys.length - 1) * GAP + GAP * 0.85;
  catKeys.forEach((k, i) => label(categories[k], "cat", x0 + i * GAP, 0, zFront));
  const xSide = x0 - GAP * 1.25;
  const statusLabels = statusKeys.map((k, j) => label(statuses[k], `st st-${k}`, xSide, 0, z0 + j * GAP));

  // ---- theme (reads the same CSS variables as the rest of the page)
  function applyTheme() {
    plateMat.color.set(cssVar("--surface-2"));
    tileMat.color.set(cssVar("--line"));
    hemi.groundColor.set(cssVar("--surface-2"));
    for (const bar of bars) bar.material.color.set(cssVar(`--${bar.userData.status}`));
    statusLabels.forEach((el, j) => { el.style.color = cssVar(`--${statusKeys[j]}`); });
    requestRender();
  }
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);

  // ---- hover + click
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let hovered = null;
  let downAt = null;

  function pick(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(bars, false)[0]?.object ?? null;
  }

  function setHover(bar, ev) {
    if (hovered && hovered !== bar) hovered.material.emissive.setHex(0x000000);
    hovered = bar;
    renderer.domElement.style.cursor = bar ? "pointer" : "grab";
    if (!bar) { tooltip.hidden = true; return; }
    bar.material.emissive.set(cssVar(`--${bar.userData.status}`)).multiplyScalar(0.35);
    const d = bar.userData;
    tooltip.replaceChildren(
      Object.assign(document.createElement("strong"), { textContent: `${categories[d.category]} · ${statuses[d.status]}` }),
      Object.assign(document.createElement("span"), { textContent: `${d.count} ใบ · ฿${format(d.amount)}` }),
    );
    const r = container.getBoundingClientRect();
    tooltip.style.left = `${ev.clientX - r.left + 14}px`;
    tooltip.style.top = `${ev.clientY - r.top + 14}px`;
    tooltip.hidden = false;
  }

  renderer.domElement.addEventListener("pointermove", (ev) => { setHover(pick(ev), ev); requestRender(); });
  renderer.domElement.addEventListener("pointerleave", () => { setHover(null); requestRender(); });
  renderer.domElement.addEventListener("pointerdown", (ev) => { downAt = [ev.clientX, ev.clientY]; });
  renderer.domElement.addEventListener("pointerup", (ev) => {
    if (!downAt || Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 5) return; // it was a drag
    const bar = pick(ev);
    if (bar) onPick({ category: bar.userData.category, status: bar.userData.status });
  });

  // ---- sizing + render loop (only runs while something moves and the card is on screen)
  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    if (!w || !h) return;
    renderer.setSize(w, h);
    labelRenderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    requestRender();
  }
  new ResizeObserver(resize).observe(container);

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; requestRender(); }).observe(container);

  let frame = 0;
  function requestRender() {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  controls.addEventListener("change", requestRender);

  function tick() {
    frame = 0;
    if (!visible || document.hidden) return;
    let moving = controls.update() || controls.autoRotate;
    const k = reducedMotion.matches ? 1 : 0.12;
    for (const bar of bars) {
      const d = bar.userData;
      const dy = d.target - bar.scale.y;
      const dop = d.opacity - bar.material.opacity;
      if (d.pulse > 0) {
        // live event: flash the bar, then fade back (hover keeps its own glow)
        d.pulse = Math.max(0, d.pulse - 0.025);
        if (bar !== hovered) bar.material.emissive.set(cssVar(`--${d.status}`)).multiplyScalar(d.pulse * 0.9);
        moving = true;
      }
      if (Math.abs(dy) > 0.001 || Math.abs(dop) > 0.005) {
        bar.scale.y += dy * k;
        bar.material.opacity += dop * k;
        moving = true;
      } else {
        bar.scale.y = d.target;
        bar.material.opacity = d.opacity;
      }
      bar.material.depthWrite = bar.material.opacity > 0.9;
    }
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
    if (moving) requestRender();
  }
  document.addEventListener("visibilitychange", requestRender);

  applyTheme();
  resize();

  return {
    /** @param {{category:string,status:string,count:number,amount:number}[]} cells */
    update(cells) {
      const max = Math.max(0, ...cells.map((c) => c.amount));
      for (const bar of bars) {
        const cell = cells.find((c) => c.category === bar.userData.category && c.status === bar.userData.status);
        const amount = cell?.amount ?? 0;
        Object.assign(bar.userData, {
          count: cell?.count ?? 0,
          amount,
          target: amount > 0 && max > 0 ? 0.18 + (MAX_H - 0.18) * (amount / max) : MIN_H,
        });
      }
      requestRender();
    },
    /** Flashes the bar of one category + status, e.g. when a live event touches it. */
    pulse({ category, status }) {
      if (reducedMotion.matches) return;
      const bar = bars.find((b) => b.userData.category === category && b.userData.status === status);
      if (!bar) return;
      bar.userData.pulse = 1;
      requestRender();
    },
    /** Dims bars that don't match the table's current status / category filter. */
    highlight({ status, category }) {
      for (const bar of bars) {
        const match = (!status || bar.userData.status === status) && (!category || bar.userData.category === category);
        bar.userData.opacity = match ? 1 : 0.18;
      }
      requestRender();
    },
  };
}
