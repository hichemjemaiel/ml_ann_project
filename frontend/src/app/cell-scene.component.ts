import {
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  effect,
  input,
  viewChild,
} from '@angular/core';
import type * as THREE_NS from 'three';

type Three = typeof THREE_NS;

interface Cell {
  mesh: THREE_NS.Mesh;
  base: Float32Array;
  seed: number;
  spin: THREE_NS.Vector3;
  drift: number;
  home: THREE_NS.Vector3;
}

/** Cheap smooth 3D noise made of sines: enough for organic "cell membrane" bumps. */
function noise(x: number, y: number, z: number, t: number): number {
  return (
    Math.sin(x * 1.7 + t) * Math.cos(y * 1.3 - t * 0.7) * 0.5 +
    Math.sin(y * 2.3 + z * 1.1 + t * 0.6) * 0.3 +
    Math.cos(z * 2.9 - x * 0.8 + t * 0.9) * 0.2
  );
}

/**
 * Animated 3D cells drawn with three.js (loaded lazily so the first page stays light).
 * - mode "hero": a field of floating, slowly deforming cells with mouse parallax.
 * - mode "single": one cell whose colour and roughness follow `malignancy` (0 = benign, 1 = malignant).
 */
@Component({
  selector: 'cs-cell-scene',
  standalone: true,
  template: `<div #host class="h-full w-full" aria-hidden="true"></div>`,
  host: { class: 'block' },
})
export class CellSceneComponent implements OnDestroy {
  readonly mode = input<'hero' | 'single'>('hero');
  readonly malignancy = input(0.5);

  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');

  private T?: Three;
  private merge?: (g: THREE_NS.BufferGeometry) => THREE_NS.BufferGeometry;
  private renderer?: THREE_NS.WebGLRenderer;
  private scene?: THREE_NS.Scene;
  private camera?: THREE_NS.PerspectiveCamera;
  private cells: Cell[] = [];
  private dust?: THREE_NS.Points;
  private frame = 0;
  private visible = true;
  private disposed = false;
  private resizeObs?: ResizeObserver;
  private interObs?: IntersectionObserver;
  private mouse = { x: 0, y: 0 };
  private target = 0.5;
  private current = 0.5;
  private readonly reduceMotion =
    typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly onMouse = (e: PointerEvent) => {
    this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
  };

  constructor() {
    effect(() => {
      this.target = Math.min(1, Math.max(0, this.malignancy()));
    });
    afterNextRender(() => {
      void this.init();
    });
  }

  private async init(): Promise<void> {
    let T: Three;
    try {
      const [three, utils] = await Promise.all([
        import('three'),
        import('three/examples/jsm/utils/BufferGeometryUtils.js'),
      ]);
      T = three;
      this.merge = utils.mergeVertices;
    } catch {
      return;
    }
    if (this.disposed) return;
    this.T = T;
    const el = this.host().nativeElement;

    let renderer: THREE_NS.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return; // no WebGL: the page still works, just without 3D
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    this.renderer = renderer;

    const scene = new T.Scene();
    this.scene = scene;
    const camera = new T.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 0, this.mode() === 'hero' ? 9 : 4.2);
    this.camera = camera;

    scene.add(new T.AmbientLight(0xffffff, 0.75));
    const key = new T.PointLight(0xff6fa5, 90, 30);
    key.position.set(4, 3, 5);
    const rim = new T.PointLight(0x5b8cff, 80, 30);
    rim.position.set(-5, -2, 3);
    const top = new T.DirectionalLight(0xffffff, 0.9);
    top.position.set(0, 5, 4);
    scene.add(key, rim, top);

    if (this.mode() === 'hero') {
      const specs: Array<[number, number, number, number, number]> = [
        // x, y, z, radius, colour
        [2.6, 0.2, 0, 1.75, 0xe0457b],
        [-0.4, 1.9, -2.5, 0.75, 0x7c5cff],
        [4.9, -2.1, -1.5, 0.6, 0x38bdf8],
        [0.4, -2.2, -1, 0.5, 0xff9a62],
        [5.2, 2.4, -3, 0.85, 0x9b5cff],
        [-2.6, -1.4, -4, 0.55, 0xe0457b],
      ];
      specs.forEach(([x, y, z, r, c], i) => this.addCell(T, r, c, new T.Vector3(x, y, z), i * 1.37, r > 1 ? 6 : 4));
      this.addDust(T);
      window.addEventListener('pointermove', this.onMouse, { passive: true });
    } else {
      this.current = this.target;
      this.addCell(T, 1.15, 0xe0457b, new T.Vector3(0, 0, 0), 0.4, 5);
    }

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(el);
    this.interObs = new IntersectionObserver((entries) => {
      this.visible = entries.some((e) => e.isIntersecting);
      if (this.visible && !this.frame) this.loop();
    });
    this.interObs.observe(el);
    this.resize();
    this.loop();
  }

  private addCell(T: Three, radius: number, color: number, pos: THREE_NS.Vector3, seed: number, detail: number): void {
    // merge duplicated vertices so the membrane is shaded smoothly (not faceted)
    const raw = new T.IcosahedronGeometry(radius, detail);
    raw.deleteAttribute('normal');
    raw.deleteAttribute('uv');
    const geo = this.merge ? this.merge(raw) : raw;
    if (geo !== raw) raw.dispose();
    const mat = new T.MeshPhysicalMaterial({
      color,
      roughness: 0.38,
      metalness: 0.05,
      clearcoat: 0.6,
      clearcoatRoughness: 0.3,
      sheen: 1,
      sheenColor: new T.Color(0xffc2d9),
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.position.copy(pos);
    this.scene!.add(mesh);
    this.cells.push({
      mesh,
      base: Float32Array.from(geo.attributes['position'].array as ArrayLike<number>),
      seed,
      spin: new T.Vector3(0.0015 + Math.random() * 0.002, 0.002 + Math.random() * 0.003, 0),
      drift: 0.15 + Math.random() * 0.25,
      home: pos.clone(),
    });
  }

  private addDust(T: Three): void {
    const n = 350;
    const pts = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pts[i * 3] = (Math.random() - 0.5) * 22;
      pts[i * 3 + 1] = (Math.random() - 0.5) * 12;
      pts[i * 3 + 2] = -Math.random() * 10;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pts, 3));
    const mat = new T.PointsMaterial({ color: 0xffb3cf, size: 0.04, transparent: true, opacity: 0.7 });
    this.dust = new T.Points(geo, mat);
    this.scene!.add(this.dust);
  }

  private deform(cell: Cell, t: number, amp: number, freq: number): void {
    const pos = cell.mesh.geometry.attributes['position'] as THREE_NS.BufferAttribute;
    const arr = pos.array as Float32Array;
    const b = cell.base;
    for (let i = 0; i < arr.length; i += 3) {
      const x = b[i], y = b[i + 1], z = b[i + 2];
      const len = Math.hypot(x, y, z);
      const nx = x / len, ny = y / len, nz = z / len;
      const n = noise(nx * freq + cell.seed, ny * freq, nz * freq, t);
      const k = 1 + amp * n;
      arr[i] = x * k;
      arr[i + 1] = y * k;
      arr[i + 2] = z * k;
    }
    pos.needsUpdate = true;
    cell.mesh.geometry.computeVertexNormals();
  }

  private resize(): void {
    if (!this.renderer || !this.camera) return;
    const el = this.host().nativeElement;
    const w = Math.max(1, el.clientWidth);
    const h = Math.max(1, el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    // keep the composition on narrow screens
    this.camera.position.z = this.mode() === 'hero' ? (w / h < 1 ? 14 : 9) : 4.2;
    this.camera.updateProjectionMatrix();
    if (this.reduceMotion) this.renderOnce(0);
  }

  private renderOnce(t: number): void {
    const T = this.T!;
    if (this.mode() === 'single') {
      this.current += (this.target - this.current) * 0.06;
      const m = this.current;
      const cell = this.cells[0];
      this.deform(cell, t * (0.6 + m), 0.04 + 0.2 * m, 1.4 + 2.4 * m);
      const mat = cell.mesh.material as THREE_NS.MeshPhysicalMaterial;
      mat.color.copy(new T.Color(0x2dd4bf).lerp(new T.Color(0xe0457b), m));
      mat.roughness = 0.25 + 0.4 * m;
      cell.mesh.rotation.y += 0.006;
      cell.mesh.rotation.x += 0.002;
    } else {
      this.cells.forEach((c, i) => {
        this.deform(c, t * 0.8 + i, i === 0 ? 0.1 : 0.16, i === 0 ? 2.2 : 2.8);
        c.mesh.rotation.x += c.spin.x;
        c.mesh.rotation.y += c.spin.y;
        c.mesh.position.y = c.home.y + Math.sin(t * 0.5 + c.seed) * c.drift;
        c.mesh.position.x = c.home.x + Math.cos(t * 0.35 + c.seed) * c.drift * 0.6;
      });
      if (this.dust) this.dust.rotation.y = t * 0.01;
      const cam = this.camera!;
      cam.position.x += (this.mouse.x * 0.6 - cam.position.x) * 0.03;
      cam.position.y += (-this.mouse.y * 0.4 - cam.position.y) * 0.03;
      cam.lookAt(1.2, 0, 0);
    }
    this.renderer!.render(this.scene!, this.camera!);
  }

  private loop = (): void => {
    if (this.disposed || !this.renderer) return;
    if (this.reduceMotion) {
      this.renderOnce(0);
      this.frame = 0;
      return;
    }
    if (!this.visible) {
      this.frame = 0;
      return;
    }
    this.renderOnce(performance.now() / 1000);
    this.frame = requestAnimationFrame(this.loop);
  };

  ngOnDestroy(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    window.removeEventListener('pointermove', this.onMouse);
    this.resizeObs?.disconnect();
    this.interObs?.disconnect();
    this.cells.forEach((c) => {
      c.mesh.geometry.dispose();
      (c.mesh.material as THREE_NS.Material).dispose();
    });
    this.dust?.geometry.dispose();
    (this.dust?.material as THREE_NS.Material | undefined)?.dispose();
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
  }
}
