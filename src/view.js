import * as T from 'three';
import { mesh } from './mesh.mjs';
import { loops } from './profile.mjs';
import { design } from './part.mjs';
import { drawing } from './drawing.mjs';
const v = (...p) => new T.Vector3(...p);
const clamp = T.MathUtils.clamp;
const { cos, sin, PI } = Math;

function shadedModel(p) {
  const { vertices, triangles } = mesh(p),
    rings = loops(p);
  const plane = vertices.length / 2;
  const walls = triangles.length - 2 * plane;
  const pos = [],
    norm = [],
    border = [],
    shade = [];
  const t = p.thickness;
  let base = 0;
  const outside = {};
  for (const [ri, ring] of rings.entries()) {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const h = ring[i],
        prev = ring[(i + n - 1) % n],
        next = ring[(i + 1) % n];
      const normal = (a, b) => v(b[1] - a[1], a[0] - b[0], 0).normalize();
      outside[base + i] = normal(prev, h).add(normal(h, next)).normalize();
      outside[base + i].inner = ri > 0;
      for (const z of [0, t]) border.push(...h, z, ...next, z);
      if (p.kind === 'plate' && !p.corner && !ri) border.push(...h, 0, ...h, t);
    }
    base += n;
  }
  for (const [k, tri] of triangles.entries()) {
    const wall = k >= walls;
    for (const a of tri) {
      pos.push(...vertices[a]);
      const smooth = outside[a % plane],
        bottom = a < plane;
      let normal = wall ? smooth : v(0, 0, bottom ? -1 : 1);
      if (wall && p.kind === 'plate' && !p.corner && !smooth.inner) {
        const [x, y, z] = tri.map((i) => v(...vertices[i]));
        normal = y.sub(x).cross(z.sub(x)).normalize();
      }
      norm.push(...normal.toArray());
      shade.push(wall ? (smooth.inner ? 0.47 : 0.79) : 1);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
  geo.setAttribute('tone', new T.Float32BufferAttribute(shade, 1));
  const lines = new T.BufferGeometry();
  lines.setAttribute('position', new T.Float32BufferAttribute(border, 3));
  return { geo, lines };
}

export class PartView {
  constructor(el, overlay) {
    this.canvas = el;
    this.overlay = overlay;
    this.camera = new T.OrthographicCamera();
    this.camera.up.set(0, 0, 1);
    try {
      this.renderer = new T.WebGLRenderer({ canvas: el, alpha: true, antialias: true });
    } catch {
      this.flat = true;
      return;
    }
    this.scene = new T.Scene();
    this.dimensions = true;
    this.material = new T.ShaderMaterial({
      uniforms: { tint: { value: new T.Color('#668cb6') }, thick: { value: 1 } },
      vertexShader: `attribute float tone; varying float f; varying vec3 xyz; varying vec3 n;
    void main(){ xyz=position; f=tone; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 tint; uniform float thick; varying vec3 xyz; varying vec3 n; varying float f;
    void main(){
      vec3 N=normalize(n);vec3 V=normalize(cameraPosition-xyz);
      float side=1.-abs(N.z);
      float diffuse=.57+.48*max(0.,dot(N,normalize(vec3(-.72,-.34,1.))));
      vec3 L=normalize(vec3(-.62,.65,1.));
      vec3 R=reflect(-V,N);
      float band=sin(dot(R,vec3(5.,-4.,2.))+.8)*.5+.5;
      float coat=.36*pow(max(0.,dot(R,L)),7.)+.135*pow(band,8.)*side;
      float grain=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.54)-.5;
      float brush=.009*sin(xyz.y*120.+2.*sin(xyz.x*2.7));
      float fresnel=pow(1.-clamp(dot(N,V),0.,1.),4.);
      float gradient=mix(.64,1.,smoothstep(-.1,1.,xyz.z/thick));
      vec3 base=tint*diffuse*(.82+.28*band)+vec3(coat+.018*fresnel+.015*grain+brush*.5);
      base*=f*mix(1.,gradient,side);
      gl_FragColor=vec4(base,1.);
      #include <colorspace_fragment>
    }`,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    this.solid = new T.Mesh(new T.BufferGeometry(), this.material);
    this.edges = new T.LineSegments(
      new T.BufferGeometry(),
      new T.LineBasicMaterial({ color: '#162f45', transparent: true, opacity: 0.81 }),
    );
    this.scene.add(this.solid, this.edges);
    this.reset();
    let drag;
    el.onpointerdown = (e) => {
      if (e.button !== 0 || this.plan) return;
      el.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    };
    el.onpointermove = (e) => {
      if (drag?.id !== e.pointerId) return;
      this.az += (e.clientX - drag.x) * 0.009;
      this.el = clamp(this.el + (e.clientY - drag.y) * 0.009, -1.56, 1.56);
      drag.x = e.clientX;
      drag.y = e.clientY;
      this.draw();
    };
    el.onlostpointercapture = () => (drag = null);
    el.onwheel = (e) => {
      if (e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      this.scale(Math.exp(-e.deltaY * 0.001));
    };
    el.onkeydown = (e) => {
      if (!e.key.startsWith('Arrow')) return;
      e.preventDefault();
      this.az += e.key === 'ArrowRight' ? 0.09 : e.key === 'ArrowLeft' ? -0.09 : 0;
      this.el = clamp(
        this.el + (e.key === 'ArrowUp' ? 0.09 : e.key === 'ArrowDown' ? -0.09 : 0),
        -1.56,
        1.56,
      );
      this.draw();
    };
  }
  reset() {
    this.az = 0.57;
    this.el = 0.74;
    this.zoom = 1;
    this.draw();
  }
  scale(n) {
    this.zoom = clamp(this.zoom * n, 0.4, 3.8);
    this.draw();
  }
  wire(on) {
    if (this.flat) return;
    this.solid.visible = !on;
    this.edges.material.opacity = on ? 0.68 : 0.81;
    this.draw();
  }
  tint(hex) {
    if (!this.flat) {
      this.material.uniforms.tint.value.set(hex);
      this.draw();
    }
  }
  set(part) {
    const m = design(part);
    if (!this.flat) {
      const { geo, lines } = shadedModel(part);
      this.solid.geometry.dispose();
      this.edges.geometry.dispose();
      this.solid.geometry = geo;
      this.edges.geometry = lines;
      this.material.uniforms.thick.value = part.thickness;
    }
    this.data = m;
    this.draw();
  }
  draw() {
    if (!this.data) return;
    const { metrics: m, part: p } = this.data;
    const cam = this.camera,
      canvas = this.canvas;
    const { width: w, height: h } = canvas.parentElement.getBoundingClientRect();
    if (!w || !h) return;
    if (this.flat || this.plan) {
      canvas.hidden = true;
      this.overlay.innerHTML = drawing(p);
      return;
    }
    canvas.hidden = false;
    const px = Math.min(2.5, devicePixelRatio);
    if (canvas.width !== Math.floor(w * px) || canvas.height !== Math.floor(h * px)) {
      this.renderer.setPixelRatio(px);
      this.renderer.setSize(w, h, false);
    }
    const aspect = w / h,
      unit = Math.max(m.width, m.height, p.thickness);
    const halfX = m.width / 2,
      halfY = m.height / 2,
      center = v(0, 0, p.thickness / 2);
    const bodyX =
      p.kind === 'plate'
        ? Math.abs(cos(this.az)) * m.width + Math.abs(sin(this.az)) * m.height
        : m.width;
    const bodyY =
      p.kind === 'plate'
        ? Math.abs(sin(this.az)) * m.width + Math.abs(cos(this.az)) * m.height
        : m.height;
    const vertical = Math.abs(sin(this.el)) * bodyY + cos(this.el) * m.thickness;
    const half =
      ((w < 480 ? 0.703 : 0.645) * Math.max(bodyX / aspect, vertical, unit * 0.38)) / this.zoom;
    cam.top = half;
    cam.bottom = -half;
    cam.left = -half * aspect;
    cam.right = -cam.left;
    cam.near = unit * 0.02;
    cam.far = unit * 8;
    cam.position
      .copy(v(sin(this.az) * cos(this.el), -cos(this.az) * cos(this.el), sin(this.el)))
      .multiplyScalar(unit * 4)
      .add(center);
    cam.lookAt(center);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.renderer.render(this.scene, cam);
    if (!this.dimensions) {
      this.overlay.replaceChildren();
      return;
    }
    const point = (x, y, z) => {
      const a = v(x, y, z).project(cam);
      return [((a.x + 1) * w) / 2, ((1 - a.y) * h) / 2];
    };
    const dim = (a, b, label, off = w < 480 ? 20 : 32) => {
      const [x, y] = a,
        [x2, y2] = b;
      const l = Math.hypot(x2 - x, y2 - y);
      if (l < 64) return '';
      let u = (y2 - y) / l,
        t = -(x2 - x) / l;
      if ((x + x2 - w) * u + (y + y2 - h) * t < 0) {
        u = -u;
        t = -t;
      }
      const end = (p, q, k) => `${p + k * u} ${q + k * t}`;
      const mx = (x + x2) / 2 + (off + 15) * u,
        my = (y + y2) / 2 + (off + 15) * t;
      if (mx < 25 || mx > w - 25 || my < 12 || my > h - 12) return '';
      let angle = (Math.atan2(y2 - y, x2 - x) * 180) / PI;
      if (angle > 90) angle -= 180;
      if (angle < -90) angle += 180;
      return `<g stroke="#c45229" stroke-width="1" fill="none"><path d="M${end(x, y, 4)}L${end(x, y, off + 6)} M${end(x2, y2, 4)}L${end(x2, y2, off + 6)} M${end(x, y, off)}L${end(x2, y2, off)}"/>
   <circle cx="${x + u * off}" cy="${y + t * off}" r="2" fill="#c45229"/><circle cx="${x2 + u * off}" cy="${y2 + t * off}" r="2" fill="#c45229"/></g>
   <text x="${mx}" y="${my}" transform="rotate(${angle} ${mx} ${my})" text-anchor="middle" dominant-baseline="central">${label}</text>`;
    };
    let main = '';
    const z = this.el < 0 ? p.thickness : 0;
    if (p.kind === 'plate') {
      const y = cos(this.az) >= 0 ? -halfY : halfY,
        x = sin(this.az) > 0 ? halfX : -halfX;
      main =
        dim(point(-halfX, y, z), point(halfX, y, z), m.width) +
        dim(point(x, -halfY, z), point(x, halfY, z), m.height);
    } else {
      const a = cos(this.az) * halfX,
        b = sin(this.az) * halfX;
      const width = (bodyY * h) / (2 * half);
      const pad = Math.min(w < 480 ? 12 : 19, Math.max(3, (h - (vertical * h) / (2 * half)) / 2 - 31));
      main = dim(
        point(-a, -b, z),
        point(a, b, z),
        'Ø' + m.width,
        0.5 * width * Math.abs(sin(this.el)) + pad,
      );
    }
    this.overlay.innerHTML = `<svg viewBox="0 0 ${w} ${h}" class="dimensions" aria-hidden="true">${main}</svg>`;
  }
}
