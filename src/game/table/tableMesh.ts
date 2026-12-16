import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LANE_DIVIDERS, PALETTE, WALLS, WORLD, type WallDef } from './layout';
import {
  makeBackglassFallbackTexture,
  makeEmblemTexture,
  makeGinghamTexture,
  makeNeonTextTexture,
  makeWoodTexture,
} from './textures';

export interface TableStatic {
  group: THREE.Group;
  backglassMaterial: THREE.MeshStandardMaterial;
  setBackglassTexture(tex: THREE.Texture): void;
  dispose(): void;
}

/** physics (x, y) → world (x − 280, lift, 490 − y) */
export function toWorld(x: number, y: number, lift = 0): THREE.Vector3 {
  return new THREE.Vector3(x - WORLD.centerX, lift, WORLD.z0 - y);
}

function addSegmentBox(
  parent: THREE.Object3D,
  material: THREE.Material,
  a: { x: number; y: number },
  b: { x: number; y: number },
  height: number,
  thickness: number,
  opts: { radius?: number; overlap?: number; cast?: boolean } = {},
): THREE.Mesh | null {
  const ax = a.x - WORLD.centerX;
  const az = WORLD.z0 - a.y;
  const bx = b.x - WORLD.centerX;
  const bz = WORLD.z0 - b.y;
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return null;
  const overlap = opts.overlap ?? 2;
  const L = len + overlap;
  const radius = Math.min(opts.radius ?? 3, thickness / 2 - 0.3, L / 2 - 0.3);
  const geo = new RoundedBoxGeometry(L, height, thickness, 2, Math.max(0.4, radius));
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set((ax + bx) / 2, height / 2, (az + bz) / 2);
  mesh.rotation.y = Math.atan2(-dz, dx);
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function buildTable(scene: THREE.Scene): TableStatic {
  const group = new THREE.Group();
  group.name = 'table';
  scene.add(group);

  // ------------------------------------------------------------ materials
  const woodTex = makeWoodTexture();
  const oakMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xd8b48c, roughness: 0.52, metalness: 0.05 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x7a5a3c, roughness: 0.5, metalness: 0.05 });
  const railMat = new THREE.MeshPhysicalMaterial({
    map: woodTex,
    color: 0xffe2b8,
    roughness: 0.3,
    metalness: 0.05,
    clearcoat: 0.6,
    clearcoatRoughness: 0.25,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe9eef5, metalness: 1, roughness: 0.18 });
  const dividerMat = new THREE.MeshStandardMaterial({ color: 0xf3f6fb, metalness: 1, roughness: 0.22 });

  // ------------------------------------------------------------ cabinet + cloth
  const baseGeo = new RoundedBoxGeometry(652, 66, 1090, 4, 16);
  const base = new THREE.Mesh(baseGeo, darkWoodMat);
  base.position.set(0, -34, -8);
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const clothTex = makeGinghamTexture(14, 26);
  const clothMat = new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.82, metalness: 0.0 });
  const clothGeo = new THREE.PlaneGeometry(560, 1016);
  const cloth = new THREE.Mesh(clothGeo, clothMat);
  cloth.rotation.x = -Math.PI / 2;
  cloth.position.set(0, 0.35, -13);
  cloth.receiveShadow = true;
  group.add(cloth);

  // front chrome molding below the lockdown bar area
  const molding = new THREE.Mesh(new RoundedBoxGeometry(660, 20, 26, 3, 8), railMat);
  molding.position.set(0, -6, 524);
  molding.castShadow = true;
  group.add(molding);

  // ------------------------------------------------------------ walls / rails
  const materialFor = (def: WallDef): { mat: THREE.Material; height: number; thickness: number } => {
    switch (def.material) {
      case 'chrome':
        return { mat: chromeMat, height: def.height ?? 20, thickness: 14 };
      case 'wood':
        return { mat: oakMat, height: def.height ?? 28, thickness: 20 };
      case 'divider':
        return { mat: dividerMat, height: def.height ?? 14, thickness: 10 };
      case 'rail':
      default:
        return { mat: railMat, height: def.height ?? 22, thickness: 16 };
    }
  };

  for (const def of WALLS) {
    const { mat, height, thickness } = materialFor(def);
    for (let i = 0; i < def.points.length - 1; i++) {
      addSegmentBox(group, mat, def.points[i], def.points[i + 1], height, thickness, {
        radius: def.id === 'targetBankCap' || def.id === 'targetBankBack' ? 4 : 3,
        overlap: def.material === 'rail' ? 3 : 2,
      });
    }
  }

  for (const d of LANE_DIVIDERS) {
    addSegmentBox(group, dividerMat, { x: d.x, y: d.y1 }, { x: d.x, y: d.y2 }, 14, 10, { radius: 4, overlap: 0 });
  }

  // decorative chrome corner caps at the bottom corners of the cabinet
  for (const sx of [-1, 1]) {
    const capGeo = new RoundedBoxGeometry(38, 30, 38, 3, 8);
    const cap = new THREE.Mesh(capGeo, chromeMat);
    cap.position.set(sx * 306, 1, 512);
    cap.castShadow = true;
    group.add(cap);
  }

  // ------------------------------------------------------------ backboard / marquee
  const backboardZ = -516;
  const frame = new THREE.Mesh(new RoundedBoxGeometry(664, 292, 30, 4, 10), darkWoodMat);
  frame.position.set(0, 146, backboardZ - 17);
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  const fallbackTex = makeBackglassFallbackTexture();
  const backglassMaterial = new THREE.MeshStandardMaterial({
    map: fallbackTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: fallbackTex,
    emissiveIntensity: 0.42,
    roughness: 0.42,
    metalness: 0.0,
  });
  const backglass = new THREE.Mesh(new THREE.PlaneGeometry(600, 206), backglassMaterial);
  backglass.position.set(0, 138, backboardZ - 1.5);
  group.add(backglass);

  // gold inner frame strips around backglass
  const stripMat = new THREE.MeshStandardMaterial({ color: 0xe0a83a, metalness: 0.9, roughness: 0.3 });
  const stripTop = new THREE.Mesh(new RoundedBoxGeometry(612, 10, 8, 2, 3), stripMat);
  stripTop.position.set(0, 243, backboardZ + 0.5);
  group.add(stripTop);
  const stripBottom = stripTop.clone();
  stripBottom.position.set(0, 33, backboardZ + 0.5);
  group.add(stripBottom);
  for (const sx of [-1, 1]) {
    const stripSide = new THREE.Mesh(new RoundedBoxGeometry(10, 216, 8, 2, 3), stripMat);
    stripSide.position.set(sx * 301, 138, backboardZ + 0.5);
    group.add(stripSide);
  }

  // marquee neon sign
  const signTex = makeNeonTextTexture('PIZZA CADET', {
    width: 1024,
    height: 150,
    fontSize: 118,
    color: '#fff0dc',
    glow: '#ff3d7f',
  });
  const signMat = new THREE.MeshBasicMaterial({
    map: signTex,
    transparent: true,
    toneMapped: false,
    depthWrite: false,
    color: 0xffffff,
  });
  signMat.color.setRGB(1.5, 1.5, 1.5); // HDR so only the neon trips the bloom threshold
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(420, 62), signMat);
  sign.position.set(0, 268, backboardZ + 2);
  group.add(sign);

  // marquee bulbs
  const bulbGeo = new THREE.SphereGeometry(5.5, 12, 10);
  const pinkBulb = new THREE.MeshBasicMaterial({ color: 0xff6fa1, toneMapped: false });
  pinkBulb.color.setRGB(2.0, 0.7, 1.1);
  const amberBulb = new THREE.MeshBasicMaterial({ color: 0xffcf5a, toneMapped: false });
  amberBulb.color.setRGB(2.0, 1.3, 0.3);
  for (let i = 0; i < 11; i++) {
    const bulb = new THREE.Mesh(bulbGeo, i % 2 === 0 ? pinkBulb : amberBulb);
    bulb.position.set(-310 + i * 62, 279, backboardZ + 4);
    group.add(bulb);
  }

  // ------------------------------------------------------------ lockdown bar
  const lockdown = new THREE.Mesh(new RoundedBoxGeometry(700, 28, 46, 4, 11), chromeMat);
  lockdown.position.set(0, 16, 517);
  lockdown.castShadow = true;
  lockdown.receiveShadow = true;
  group.add(lockdown);
  const lockdownStripe = new THREE.Mesh(
    new RoundedBoxGeometry(560, 6, 12, 2, 3),
    new THREE.MeshStandardMaterial({ color: PALETTE.red, roughness: 0.35, metalness: 0.1 }),
  );
  lockdownStripe.position.set(0, 31, 517);
  group.add(lockdownStripe);

  // ------------------------------------------------------------ center emblem decal
  const emblemTex = makeEmblemTexture();
  if (emblemTex) {
    const emblemMat = new THREE.MeshStandardMaterial({
      map: emblemTex,
      transparent: true,
      opacity: 0.62,
      roughness: 0.7,
      metalness: 0,
      depthWrite: false,
    });
    const emblem = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), emblemMat);
    emblem.rotation.x = -Math.PI / 2;
    // center playfield, between bumpers and slingshots
    const pos = toWorld(253, 592, 0.55);
    emblem.position.copy(pos);
    emblem.renderOrder = 1;
    group.add(emblem);
  }

  const setBackglassTexture = (tex: THREE.Texture) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    backglassMaterial.map = tex;
    backglassMaterial.emissiveMap = tex;
    backglassMaterial.needsUpdate = true;
  };

  const dispose = () => {
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
      }
    });
    for (const m of [oakMat, darkWoodMat, railMat, chromeMat, dividerMat, clothMat, backglassMaterial, signMat, stripMat, pinkBulb, amberBulb]) {
      m.dispose();
    }
    woodTex?.dispose();
    clothTex?.dispose();
    fallbackTex?.dispose();
    signTex?.dispose();
    emblemTex?.dispose();
  };

  return { group, backglassMaterial, setBackglassTexture, dispose };
}
