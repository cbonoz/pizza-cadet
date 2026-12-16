import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CAMERA, PALETTE } from './layout';

export type EffectsQuality = 'high' | 'low';

export interface RenderEnv {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  setEffects(quality: EffectsQuality): void;
  resize(width: number, height: number, dpr: number): void;
  /** Small camera offset from the fitted position (used for the title-screen drift). */
  setDrift(offsetX: number, offsetY: number): void;
  render(): void;
  dispose(): void;
  rendererInfo: () => { calls: number; triangles: number };
}

const TARGET = new THREE.Vector3(CAMERA.target.x, CAMERA.target.y, CAMERA.target.z);
const DIR = new THREE.Vector3(CAMERA.dir.x, CAMERA.dir.y, CAMERA.dir.z).normalize();
const BOX_CORNERS: THREE.Vector3[] = [];
for (const x of [CAMERA.box.minX, CAMERA.box.maxX]) {
  for (const y of [CAMERA.box.minY, CAMERA.box.maxY]) {
    for (const z of [CAMERA.box.minZ, CAMERA.box.maxZ]) {
      BOX_CORNERS.push(new THREE.Vector3(x, y, z));
    }
  }
}

export function createRenderEnv(canvas: HTMLCanvasElement): RenderEnv {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.navy0);
  scene.fog = new THREE.Fog(new THREE.Color(PALETTE.navy0), 2100, 4200);

  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 10, 6000);

  // environment reflections (chrome ball, steel rails)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envRT = pmrem.fromScene(room, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.3;
  room.dispose?.();
  pmrem.dispose();

  // lights: warm key with shadows, cool fill, pink + amber neon practicals
  const hemi = new THREE.HemisphereLight(0xffe4c4, 0x121936, 0.28);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffe0b8, 1.05);
  key.position.set(160, 760, 360);
  key.target.position.set(0, 0, -40);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -460;
  key.shadow.camera.right = 460;
  key.shadow.camera.top = 520;
  key.shadow.camera.bottom = -520;
  key.shadow.camera.near = 200;
  key.shadow.camera.far = 1900;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 1.2;
  key.shadow.radius = 3;
  scene.add(key);
  scene.add(key.target);

  const fill = new THREE.DirectionalLight(0x9fb6ff, 0.2);
  fill.position.set(-120, 520, 820);
  scene.add(fill);

  const pink = new THREE.PointLight(0xff3d7f, 12000, 2200, 2);
  pink.position.set(-380, 250, -110);
  scene.add(pink);

  const amber = new THREE.PointLight(0xffb627, 10000, 2000, 2);
  amber.position.set(370, 210, 80);
  scene.add(amber);

  const rim = new THREE.PointLight(0xfff1d6, 8000, 1800, 2);
  rim.position.set(0, 330, -330);
  scene.add(rim);

  // backdrop: big soft gradient "wall" far behind the table for depth
  const backdropGeo = new THREE.PlaneGeometry(7000, 3600);
  const backdropCanvas = document.createElement('canvas');
  backdropCanvas.width = 64;
  backdropCanvas.height = 64;
  const bctx = backdropCanvas.getContext('2d');
  if (bctx) {
    const g = bctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, '#0d1326');
    g.addColorStop(0.55, '#1a1f3d');
    g.addColorStop(1, '#0d1326');
    bctx.fillStyle = g;
    bctx.fillRect(0, 0, 64, 64);
  }
  const backdropTex = new THREE.CanvasTexture(backdropCanvas);
  backdropTex.colorSpace = THREE.SRGBColorSpace;
  const backdropMat = new THREE.MeshBasicMaterial({ map: backdropTex, fog: false });
  const backdrop = new THREE.Mesh(backdropGeo, backdropMat);
  backdrop.position.set(0, 720, -1500);
  scene.add(backdrop);

  // post-processing
  let composer: EffectComposer | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  let quality: EffectsQuality = 'high';
  let lastW = 1;
  let lastH = 1;
  let lastDpr = 1;

  const buildComposer = () => {
    if (composer) return;
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(lastW, lastH), 0.4, 0.4, 1.0);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
    composer.setPixelRatio(Math.min(lastDpr, 1.5));
    composer.setSize(lastW, lastH);
  };

  const basePos = new THREE.Vector3();
  let fitted = false;

  const fitCamera = (aspect: number) => {
    let lo = 500;
    let hi = 4500;
    const v = new THREE.Vector3();
    for (let iter = 0; iter < 28; iter++) {
      const mid = (lo + hi) / 2;
      camera.position.copy(TARGET).addScaledVector(DIR, mid);
      camera.lookAt(TARGET);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      let fits = true;
      for (const corner of BOX_CORNERS) {
        v.copy(corner).project(camera);
        if (Math.abs(v.x) > CAMERA.ndcX || Math.abs(v.y) > CAMERA.ndcY || v.z > 1) {
          fits = false;
          break;
        }
      }
      if (fits) hi = mid;
      else lo = mid;
    }
    basePos.copy(TARGET).addScaledVector(DIR, hi);
    fitted = true;
    camera.position.copy(basePos);
    camera.lookAt(TARGET);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  };

  const setDrift = (offsetX: number, offsetY: number) => {
    if (!fitted) return;
    camera.position.set(basePos.x + offsetX, basePos.y + offsetY, basePos.z);
    camera.lookAt(TARGET);
    camera.updateMatrixWorld(true);
  };

  const resize = (width: number, height: number, dpr: number) => {
    lastW = Math.max(1, width);
    lastH = Math.max(1, height);
    lastDpr = dpr;
    renderer.setPixelRatio(Math.min(dpr, 2));
    renderer.setSize(lastW, lastH, false);
    fitCamera(lastW / lastH);
    if (composer) {
      composer.setPixelRatio(Math.min(dpr, 1.5));
      composer.setSize(lastW, lastH);
    }
  };

  const setEffects = (q: EffectsQuality) => {
    quality = q;
    if (q === 'high') {
      buildComposer();
      if (composer) {
        composer.setPixelRatio(Math.min(lastDpr, 1.5));
        composer.setSize(lastW, lastH);
      }
    }
  };

  const render = () => {
    if (quality === 'high') {
      if (!composer) buildComposer();
      composer!.render();
    } else {
      renderer.render(scene, camera);
    }
  };

  const dispose = () => {
    composer?.dispose();
    envRT.dispose();
    backdropGeo.dispose();
    backdropMat.dispose();
    backdropTex.dispose();
    renderer.dispose();
  };

  return {
    renderer,
    scene,
    camera,
    setEffects,
    resize,
    setDrift,
    render,
    dispose,
    rendererInfo: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
  };
}
