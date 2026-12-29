import * as THREE from '/js/vendor/three-0.170.0.module.min.js';
import { equatorial } from '/js/scenes/sky-math.js';

// Segment count, simplified Chinese and international name, in stars-v1.bin
// order (d3-celestial, see images/sky/NOTICE.txt). Both Serpens runs are adjacent.
const FIGURES = [
  [16, '仙女座', 'Andromeda'],
  [2, '唧筒座', 'Antlia'],
  [3, '天燕座', 'Apus'],
  [14, '宝瓶座', 'Aquarius'],
  [9, '天鹰座', 'Aquila'],
  [6, '天坛座', 'Ara'],
  [3, '白羊座', 'Aries'],
  [10, '御夫座', 'Auriga'],
  [13, '牧夫座', 'Boötes'],
  [3, '雕具座', 'Caelum'],
  [7, '鹿豹座', 'Camelopardalis'],
  [4, '巨蟹座', 'Cancer'],
  [1, '猎犬座', 'Canes Venatici'],
  [11, '大犬座', 'Canis Major'],
  [1, '小犬座', 'Canis Minor'],
  [10, '摩羯座', 'Capricornus'],
  [18, '船底座', 'Carina'],
  [4, '仙后座', 'Cassiopeia'],
  [15, '半人马座', 'Centaurus'],
  [11, '仙王座', 'Cepheus'],
  [15, '鲸鱼座', 'Cetus'],
  [5, '蝘蜒座', 'Chamaeleon'],
  [2, '圆规座', 'Circinus'],
  [4, '天鸽座', 'Columba'],
  [2, '后发座', 'Coma Berenices'],
  [7, '南冕座', 'Corona Austrina'],
  [6, '北冕座', 'Corona Borealis'],
  [5, '乌鸦座', 'Corvus'],
  [9, '巨爵座', 'Crater'],
  [2, '南十字座', 'Crux'],
  [8, '天鹅座', 'Cygnus'],
  [5, '海豚座', 'Delphinus'],
  [7, '剑鱼座', 'Dorado'],
  [15, '天龙座', 'Draco'],
  [2, '小马座', 'Equuleus'],
  [26, '波江座', 'Eridanus'],
  [2, '天炉座', 'Fornax'],
  [11, '双子座', 'Gemini'],
  [8, '天鹤座', 'Grus'],
  [17, '武仙座', 'Hercules'],
  [5, '时钟座', 'Horologium'],
  [18, '长蛇座', 'Hydra'],
  [5, '水蛇座', 'Hydrus'],
  [5, '印第安座', 'Indus'],
  [10, '蝎虎座', 'Lacerta'],
  [9, '狮子座', 'Leo'],
  [5, '小狮座', 'Leo Minor'],
  [10, '天兔座', 'Lepus'],
  [6, '天秤座', 'Libra'],
  [12, '豺狼座', 'Lupus'],
  [6, '天猫座', 'Lynx'],
  [7, '天琴座', 'Lyra'],
  [3, '山案座', 'Mensa'],
  [5, '显微镜座', 'Microscopium'],
  [8, '麒麟座', 'Monoceros'],
  [6, '苍蝇座', 'Musca'],
  [4, '矩尺座', 'Norma'],
  [3, '南极座', 'Octans'],
  [17, '蛇夫座', 'Ophiuchus'],
  [24, '猎户座', 'Orion'],
  [10, '孔雀座', 'Pavo'],
  [14, '飞马座', 'Pegasus'],
  [23, '英仙座', 'Perseus'],
  [7, '凤凰座', 'Phoenix'],
  [2, '绘架座', 'Pictor'],
  [23, '双鱼座', 'Pisces'],
  [9, '南鱼座', 'Piscis Austrinus'],
  [11, '船尾座', 'Puppis'],
  [3, '罗盘座', 'Pyxis'],
  [4, '网罟座', 'Reticulum'],
  [3, '天箭座', 'Sagitta'],
  [29, '人马座', 'Sagittarius'],
  [13, '天蝎座', 'Scorpius'],
  [3, '玉夫座', 'Sculptor'],
  [4, '盾牌座', 'Scutum'],
  [13, '巨蛇座', 'Serpens'],
  [3, '六分仪座', 'Sextans'],
  [11, '金牛座', 'Taurus'],
  [2, '望远镜座', 'Telescopium'],
  [3, '三角座', 'Triangulum'],
  [3, '南三角座', 'Triangulum Australe'],
  [6, '杜鹃座', 'Tucana'],
  [21, '大熊座', 'Ursa Major'],
  [7, '小熊座', 'Ursa Minor'],
  [7, '船帆座', 'Vela'],
  [12, '处女座', 'Virgo'],
  [6, '飞鱼座', 'Volans'],
  [4, '狐狸座', 'Vulpecula'],
];

const ENTER = 42, EXIT = 58, FADE_IN = 330, FADE_OUT = 640;

// Create the GPU resources only when a mouse first enters the sky. This also
// handles plugging in a mouse or widening the window without remounting the scene.
export function mountFigures(container, celestial, camera, segments, signal) {
  const enabled = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 769px)');
  let layer, pointer;
  const leave = () => { pointer = null; };
  const reset = () => { leave(); layer?.reset(); };
  window.addEventListener('pointermove', e => {
    const host = container.closest('.home-banner-container') || container;
    const target = e.target instanceof Element ? e.target : null;
    if (!enabled.matches || e.pointerType !== 'mouse' || !target || !host.contains(target) ||
        target.closest('a, button, .description, .social-contacts')) return leave();
    const rect = container.getBoundingClientRect();
    pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top, w: rect.width, h: rect.height };
    layer ??= createLayer(container, celestial, camera, segments);
  }, { passive: true, signal });
  document.documentElement.addEventListener('pointerleave', leave, { signal });
  window.addEventListener('pointercancel', leave, { signal });
  window.addEventListener('blur', leave, { signal });
  window.addEventListener('scroll', leave, { passive: true, signal });
  window.addEventListener('resize', reset, { signal });
  enabled.addEventListener('change', reset, { signal });
  document.addEventListener('visibilitychange', reset, { signal });
  signal.addEventListener('abort', reset, { once: true });
  return dt => layer?.update(pointer, dt);
}

function createLayer(container, celestial, camera, segments) {
  // Each figure occupies a contiguous run of vertex pairs in the shared draw call.
  const groups = [], starts = [];
  FIGURES.forEach(([count], id) => {
    starts.push(groups.length * 2);
    for (let i = 0; i < count; i++) groups.push(id);
  });
  starts.push(groups.length * 2);
  if (groups.length !== segments.length) return null;
  const positions = new Float32Array(segments.length * 6);
  segments.forEach(([ra, dec, ra2, dec2], i) => {
    positions.set([...equatorial(ra, dec), ...equatorial(ra2, dec2)].map(v => v * 1200), i * 6);
  });
  const geometry = new THREE.BufferGeometry();
  const fade = new THREE.BufferAttribute(new Float32Array(segments.length * 2), 1);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('fade', fade.setUsage(THREE.DynamicDrawUsage));
  const lines = new THREE.LineSegments(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float fade;
      varying float strength;
      void main() {
        float altitude = normalize((modelMatrix * vec4(position, 1.)).xyz).y;
        strength = fade * smoothstep(.03, .2, altitude);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying float strength;
      void main() {
        gl_FragColor = vec4(vec3(.62, .74, .95) * .044, strength);
        #include <colorspace_fragment>
      }`
  }));
  lines.visible = false;
  lines.renderOrder = 4;
  celestial.add(lines);

  const projection = new THREE.Matrix4();
  const a = new THREE.Vector4(), b = new THREE.Vector4();
  const active = new Map();
  let focus = -1;

  function project(i, w, h) {
    a.set(positions[i], positions[i + 1], positions[i + 2], 1).applyMatrix4(projection);
    b.set(positions[i + 3], positions[i + 4], positions[i + 5], 1).applyMatrix4(projection);
    if (a.w < 1 || b.w < 1) return false;
    a.x = (1 + a.x / a.w) * w / 2;
    a.y = (1 - a.y / a.w) * h / 2;
    b.x = (1 + b.x / b.w) * w / 2 - a.x;
    b.y = (1 - b.y / b.w) * h / 2 - a.y;
    return true;
  }

  // Compare in CSS pixels. Give the previous figure a small advantage at crossings.
  function nearest({ x, y, w, h }) {
    camera.updateMatrixWorld();
    celestial.updateMatrixWorld();
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(lines.matrixWorld);
    let hit, best = ENTER;
    for (let i = 0; i < positions.length; i += 6) {
      if (!project(i, w, h)) continue;
      const dx = x - a.x, dy = y - a.y;
      const t = THREE.MathUtils.clamp((dx * b.x + dy * b.y) / (b.x ** 2 + b.y ** 2 || 1), 0, 1);
      if (a.y + t * b.y > h * .75) continue;
      const id = groups[i / 6];
      const distance = Math.hypot(dx - t * b.x, dy - t * b.y) - (id === focus ? EXIT - ENTER : 0);
      if (distance < best) {
        best = distance;
        hit = { id, i, t, side: b.x * dy > b.y * dx ? -1 : 1 };
      }
    }
    return hit;
  }

  // Anchor the label to the original hit on the sky rather than chasing the cursor.
  function positionLabel(item, { w, h }) {
    const { el, id, i, t, side } = item;
    const name = FIGURES[id][document.documentElement.lang.startsWith('en') ? 2 : 1];
    if (el.textContent !== name) {
      el.textContent = name;
      item.half = el.offsetWidth / 2 + 9;
    }
    if (!project(i, w, h)) return;
    const len = Math.hypot(b.x, b.y) || 1;
    const offset = side * (20 + Math.abs(b.y / len) * item.half);
    const x = THREE.MathUtils.clamp(a.x + t * b.x - b.y / len * offset, item.half, w - item.half);
    const y = THREE.MathUtils.clamp(a.y + t * b.y + b.x / len * offset, 86, h * .77);
    el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)';
  }

  function update(pointer, dt) {
    if (!pointer && !active.size) return;
    const hit = pointer && nearest(pointer);
    focus = hit?.id ?? -1;
    if (hit && !active.has(focus)) {
      const el = document.createElement('span');
      el.className = 'aden-sky-name';
      el.setAttribute('aria-hidden', 'true');
      container.append(el);
      active.set(focus, { ...hit, el, level: 0 });
    }
    for (const [id, item] of active) {
      if (id === focus) positionLabel(item, pointer);
      const next = THREE.MathUtils.clamp(item.level + (id === focus ? dt / FADE_IN : -dt / FADE_OUT), 0, 1);
      if (item.level === next) continue;
      item.level = next;
      const alpha = next * next * (3 - 2 * next);
      item.el.style.opacity = String(alpha * .7);
      fade.array.fill(alpha, starts[id], starts[id + 1]);
      fade.needsUpdate = true;
      if (!next) {
        item.el.remove();
        active.delete(id);
      }
    }
    lines.visible = active.size > 0;
  }

  function reset() {
    focus = -1;
    for (const { el } of active.values()) el.remove();
    active.clear();
    lines.visible = false;
    fade.array.fill(0);
    fade.needsUpdate = true;
  }
  return { update, reset };
}
