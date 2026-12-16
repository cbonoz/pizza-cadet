import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { World } from '../engine/physics';
import { BUMPERS, FLIPPERS, LANES, PLUNGER, SCOOP, SLINGS, TARGETS, WORLD } from './layout';
import { toWorld } from './tableMesh';
import {
  makeBrickTexture,
  makeLaneLetterTexture,
  makeNeonTextTexture,
  makePizzaTexture,
  makeRadialGlowTexture,
  makeTargetLabelTexture,
  makeWoodTexture,
} from './textures';

interface BumperView {
  group: THREE.Group;
  glowMat: THREE.MeshBasicMaterial;
  flash: number;
}

interface SlingView {
  flash: number;
  rubberMats: THREE.MeshStandardMaterial[];
}

interface TargetView {
  group: THREE.Group;
  currentY: number;
  targetY: number;
}

interface LaneView {
  mat: THREE.MeshBasicMaterial;
  bulbMat: THREE.MeshBasicMaterial;
  lit: boolean;
  flash: number;
}

const TARGET_DOWN_Y = -23;
const BALL_Y = 14.5;

export class Devices {
  readonly group = new THREE.Group();
  private disposables: { dispose(): void }[] = [];
  private textures: THREE.Texture[] = [];

  private flipperGroups: Record<'L' | 'R', THREE.Group>;
  private bumpers = new Map<string, BumperView>();
  private slings = new Map<string, SlingView>();
  private targets = new Map<string, TargetView>();
  private lanes = new Map<string, LaneView>();

  private ball!: THREE.Mesh;
  private plungerGroup!: THREE.Group;
  private plungerBaseZ = 466;
  private displayedCharge = 0;

  private ovenSignMat!: THREE.MeshBasicMaterial;
  private ovenEmberMat!: THREE.MeshBasicMaterial;
  private ovenReady = false;
  private ovenPulse = 0;
  private ovenTime = 0;
  private attract = false;

  constructor() {
    this.group.name = 'devices';
    this.flipperGroups = {
      L: this.buildFlipper('L'),
      R: this.buildFlipper('R'),
    };
    this.buildBumpers();
    this.buildSlings();
    this.buildTargets();
    this.buildLanes();
    this.buildOven();
    this.buildPlunger();
    this.buildBall();
  }

  private track<T extends { dispose(): void }>(thing: T): T {
    this.disposables.push(thing);
    return thing;
  }

  private trackTex<T extends THREE.Texture>(tex: T | null): T | null {
    if (tex) this.textures.push(tex);
    return tex;
  }

  private standard(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
    const m = this.track(new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1, ...opts }));
    return m;
  }

  private basic(color: number, opts: Partial<THREE.MeshBasicMaterialParameters> = {}): THREE.MeshBasicMaterial {
    const m = this.track(new THREE.MeshBasicMaterial({ color, ...opts }));
    return m;
  }

  private roundedBox(w: number, h: number, d: number, radius = 3, segments = 2): RoundedBoxGeometry {
    return this.track(new RoundedBoxGeometry(w, h, d, segments, radius));
  }

  // ------------------------------------------------------------ flippers
  private buildFlipper(side: 'L' | 'R'): THREE.Group {
    const def = FLIPPERS[side];
    const group = new THREE.Group();
    const pos = toWorld(def.pivot.x, def.pivot.y, 0);
    group.position.set(pos.x, 14, pos.z);

    const batMat = this.standard(0xc8102e, { roughness: 0.28, metalness: 0.15 });
    const batGeo = this.roundedBox(def.length, 15, 20, 6, 3);
    batGeo.translate(def.length / 2 - 4, 0, 0);
    const bat = new THREE.Mesh(batGeo, batMat);
    bat.castShadow = true;
    bat.receiveShadow = true;
    group.add(bat);

    const tipMat = this.standard(0xfff6e8, { roughness: 0.55, metalness: 0.05 });
    const tipGeo = this.track(new THREE.SphereGeometry(10.2, 18, 14));
    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.position.set(def.length - 6, 0, 0);
    tip.castShadow = true;
    group.add(tip);

    const chrome = this.standard(0xe9eef5, { metalness: 1, roughness: 0.2 });
    const pivotGeo = this.track(new THREE.CylinderGeometry(10.5, 11.5, 28, 20));
    const pivot = new THREE.Mesh(pivotGeo, chrome);
    pivot.position.set(0, -2, 0);
    pivot.castShadow = true;
    group.add(pivot);

    const capGeo = this.track(new THREE.CylinderGeometry(5.5, 5.5, 3, 16));
    const cap = new THREE.Mesh(capGeo, this.standard(0xffb627, { metalness: 0.7, roughness: 0.3 }));
    cap.position.set(0, 12.6, 0);
    group.add(cap);

    this.group.add(group);
    return group;
  }

  // ------------------------------------------------------------ bumpers
  private buildBumpers(): void {
    const pizzaTex = this.trackTex(makePizzaTexture());
    const crustMat = this.standard(0xc98336, { roughness: 0.6, metalness: 0.02 });
    const topMat = this.track(
      new THREE.MeshStandardMaterial({
        map: pizzaTex,
        roughness: 0.5,
        metalness: 0.02,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: pizzaTex,
        emissiveIntensity: 0.12,
      }),
    );
    const sideMat = crustMat;
    const bottomMat = crustMat;
    const discGeo = this.track(new THREE.CylinderGeometry(34, 36, 9, 44));
    const ringGeo = this.track(new THREE.TorusGeometry(36, 6.5, 12, 44));
    const glowGeo = this.track(new THREE.TorusGeometry(46, 2.4, 10, 56));

    for (const def of BUMPERS) {
      const group = new THREE.Group();
      const pos = toWorld(def.x, def.y, 0);
      group.position.set(pos.x, 0, pos.z);

      const disc = new THREE.Mesh(discGeo, [sideMat, topMat, bottomMat]);
      disc.position.y = 12;
      disc.castShadow = true;
      disc.receiveShadow = true;
      group.add(disc);

      const ring = new THREE.Mesh(ringGeo, crustMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 9.5;
      ring.castShadow = true;
      group.add(ring);

      const glowMat = this.basic(0xffb627, { toneMapped: false, transparent: true, opacity: 0.6 });
      glowMat.color.setRGB(2.2, 1.2, 0.25);
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.rotation.x = Math.PI / 2;
      glow.position.y = 4.5;
      group.add(glow);

      // little chrome cap in the middle
      const capMat = this.standard(0xfff1d6, { metalness: 0.3, roughness: 0.35 });
      const cap = new THREE.Mesh(this.track(new THREE.CylinderGeometry(6, 8, 5, 16)), capMat);
      cap.position.y = 18;
      group.add(cap);

      this.group.add(group);
      this.bumpers.set(def.id, { group, glowMat, flash: 0 });
    }
  }

  // ------------------------------------------------------------ slingshots
  private buildSlings(): void {
    const woodTex = this.trackTex(makeWoodTexture('#a8733f', '#6d4420', '#d3a066'));
    const bodyMat = this.standard(0xf2c892, { map: woodTex, roughness: 0.45, metalness: 0.05 });
    const chrome = this.standard(0xe9eef5, { metalness: 1, roughness: 0.22 });
    const postGeo = this.track(new THREE.CylinderGeometry(4.5, 4.5, 22, 12));

    for (const sling of SLINGS) {
      const rubberMats: THREE.MeshStandardMaterial[] = [];

      // wooden peel body from the kicker triangle
      const shape = new THREE.Shape();
      const pts = [sling.a, sling.b, sling.c];
      pts.forEach((p, i) => {
        const sx = p.x - WORLD.centerX;
        const sy = p.y - WORLD.z0;
        if (i === 0) shape.moveTo(sx, sy);
        else shape.lineTo(sx, sy);
      });
      shape.closePath();
      const extrude = this.track(
        new THREE.ExtrudeGeometry(shape, {
          depth: 14,
          bevelEnabled: true,
          bevelSize: 1.6,
          bevelThickness: 1.6,
          bevelSegments: 2,
          steps: 1,
        }),
      );
      const body = new THREE.Mesh(extrude, bodyMat);
      body.rotation.x = -Math.PI / 2;
      body.position.y = 1.5;
      body.castShadow = true;
      body.receiveShadow = true;
      this.group.add(body);

      // rubber bands along the active faces
      for (const [a, b] of sling.active) {
        const ax = a.x - WORLD.centerX;
        const az = WORLD.z0 - a.y;
        const bx = b.x - WORLD.centerX;
        const bz = WORLD.z0 - b.y;
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz);
        const mat = this.standard(0xd7263d, { roughness: 0.4, metalness: 0.05 });
        mat.emissive = new THREE.Color(0xff2a4d);
        mat.emissiveIntensity = 0.55;
        rubberMats.push(mat);
        const bandGeo = this.roundedBox(len, 5.5, 10, 2.5, 2);
        const band = new THREE.Mesh(bandGeo, mat);
        band.position.set((ax + bx) / 2, 17.5, (az + bz) / 2);
        band.rotation.y = Math.atan2(-dz, dx);
        band.castShadow = true;
        this.group.add(band);
      }

      for (const p of pts) {
        const post = new THREE.Mesh(postGeo, chrome);
        const wp = toWorld(p.x, p.y, 0);
        post.position.set(wp.x, 11, wp.z);
        post.castShadow = true;
        this.group.add(post);
      }

      this.slings.set(sling.id, { flash: 0, rubberMats });
    }
  }

  // ------------------------------------------------------------ drop targets
  private buildTargets(): void {
    const tileMats: Record<string, THREE.MeshStandardMaterial> = {};
    const tileBase = this.standard(0xfff4e6, { roughness: 0.45, metalness: 0.05 });
    const tileGeo = this.roundedBox(10, 34, 36, 4, 3);
    const labelGeo = this.track(new THREE.PlaneGeometry(33, 21));

    for (const def of TARGETS) {
      let mat = tileMats[def.color];
      if (!mat) {
        mat = this.standard(0xfff4e6, { roughness: 0.45, metalness: 0.05, emissive: new THREE.Color(def.color), emissiveIntensity: 0.12 });
        tileMats[def.color] = mat;
      }
      const group = new THREE.Group();
      const pos = toWorld(def.x, def.y, 0);
      group.position.set(pos.x, 0, pos.z);

      const tile = new THREE.Mesh(tileGeo, mat ?? tileBase);
      tile.position.y = 17;
      tile.castShadow = true;
      tile.receiveShadow = true;
      group.add(tile);

      const labelTex = this.trackTex(makeTargetLabelTexture(def.label, def.color));
      const labelMat = this.track(
        new THREE.MeshStandardMaterial({
          map: labelTex,
          roughness: 0.5,
          metalness: 0,
          emissive: new THREE.Color(0xffffff),
          emissiveMap: labelTex,
          emissiveIntensity: 0.22,
        }),
      );
      const label = new THREE.Mesh(labelGeo, labelMat);
      label.rotation.y = Math.PI / 2;
      label.position.set(5.35, 17, 0);
      group.add(label);

      this.group.add(group);
      this.targets.set(def.id, { group, currentY: 0, targetY: 0 });
    }
  }

  // ------------------------------------------------------------ rollover lanes
  private buildLanes(): void {
    const planeGeo = this.track(new THREE.PlaneGeometry(46, 46));
    const bulbGeo = this.track(new THREE.SphereGeometry(5.5, 12, 10));
    for (const lane of LANES) {
      const tex = this.trackTex(makeLaneLetterTexture(lane.letter));
      const mat = this.basic(0x4a443c, {
        map: tex,
        transparent: true,
        opacity: 0.72,
        toneMapped: false,
        depthWrite: false,
      });
      mat.color.setRGB(0.36, 0.32, 0.28);
      const plane = new THREE.Mesh(planeGeo, mat);
      const pos = toWorld(lane.x, lane.decalY, 0.75);
      plane.position.copy(pos);
      plane.rotation.x = -Math.PI / 2;
      plane.renderOrder = 2;
      this.group.add(plane);

      const bulbMat = this.basic(0x3a2f28, { toneMapped: false });
      bulbMat.color.setRGB(0.16, 0.13, 0.11);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      const bp = toWorld(lane.x, 832, 11);
      bulb.position.copy(bp);
      this.group.add(bulb);

      this.lanes.set(lane.id, { mat, bulbMat, lit: false, flash: 0 });
    }
  }

  // ------------------------------------------------------------ oven scoop
  private buildOven(): void {
    const oven = new THREE.Group();
    const pos = toWorld(SCOOP.x, SCOOP.y, 0);
    oven.position.set(pos.x, 0, pos.z);

    const brickTex = this.trackTex(makeBrickTexture());
    const brickMat = this.standard(0xffffff, { map: brickTex, roughness: 0.75, metalness: 0.02 });

    const body = new THREE.Mesh(this.roundedBox(58, 48, 68, 6, 3), brickMat);
    body.position.set(8, 24, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    oven.add(body);

    const lip = new THREE.Mesh(this.roundedBox(62, 8, 72, 3, 2), this.standard(0x6b4a3a, { roughness: 0.7 }));
    lip.position.set(8, 50, 0);
    lip.castShadow = true;
    oven.add(lip);

    const chimney = new THREE.Mesh(this.roundedBox(14, 18, 14, 3, 2), brickMat);
    chimney.position.set(20, 62, 10);
    chimney.castShadow = true;
    oven.add(chimney);

    // dark mouth facing the playfield (−x)
    const mouthMat = this.basic(0x120806);
    const mouth = new THREE.Mesh(this.track(new THREE.PlaneGeometry(46, 34)), mouthMat);
    mouth.rotation.y = -Math.PI / 2;
    mouth.position.set(8 - 29.4, 24, 0);
    oven.add(mouth);

    const glowTex = this.trackTex(makeRadialGlowTexture('#ff7b2e'));
    this.ovenEmberMat = this.basic(0xffffff, {
      map: glowTex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.ovenEmberMat.color.setRGB(1.9, 1.15, 0.55);
    const ember = new THREE.Mesh(this.track(new THREE.PlaneGeometry(44, 40)), this.ovenEmberMat);
    ember.rotation.y = -Math.PI / 2;
    ember.position.set(8 - 29.6, 22, 0);
    oven.add(ember);

    // ORDER UP neon sign on top, facing the player
    const signTex = this.trackTex(
      makeNeonTextTexture('ORDER UP', { width: 512, height: 140, fontSize: 94, color: '#ffe9d6', glow: '#ff3d7f' }),
    );
    this.ovenSignMat = this.basic(0xffffff, {
      map: signTex,
      transparent: true,
      opacity: 0.2,
      toneMapped: false,
      depthWrite: false,
    });
    this.ovenSignMat.color.setRGB(2.0, 2.0, 2.0);
    const sign = new THREE.Mesh(this.track(new THREE.PlaneGeometry(104, 30)), this.ovenSignMat);
    // stand on top of the housing, tilted slightly toward the camera
    sign.position.set(8, 76, 24);
    sign.rotation.y = -0.18;
    oven.add(sign);

    const signPost = new THREE.Mesh(this.track(new THREE.CylinderGeometry(2, 2, 18, 8)), this.standard(0x2a2a33, { metalness: 0.8, roughness: 0.4 }));
    signPost.position.set(8, 66, 22);
    oven.add(signPost);

    this.group.add(oven);
  }

  // ------------------------------------------------------------ plunger + ball
  private buildPlunger(): void {
    const group = new THREE.Group();
    group.position.set(PLUNGER.spawn.x - WORLD.centerX, 14, this.plungerBaseZ);

    const rod = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(3.5, 3.5, 68, 12)),
      this.standard(0xdfe6ef, { metalness: 1, roughness: 0.25 }),
    );
    rod.rotation.x = Math.PI / 2;
    rod.position.set(0, 0, -31);
    group.add(rod);

    const plate = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(12, 12, 5, 20)),
      this.standard(0xf5f7fa, { metalness: 0.9, roughness: 0.3 }),
    );
    plate.rotation.x = Math.PI / 2;
    plate.position.set(0, 0, -62);
    group.add(plate);

    const knobMat = this.standard(0xc8102e, { roughness: 0.3, metalness: 0.15 });
    const knob = new THREE.Mesh(this.track(new THREE.SphereGeometry(11, 20, 16)), knobMat);
    knob.position.set(0, 0, 10);
    knob.castShadow = true;
    group.add(knob);

    this.plungerGroup = group;
    this.group.add(group);
  }

  private buildBall(): void {
    const geo = this.track(new THREE.SphereGeometry(14.5, 36, 24));
    const mat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xf4f7fb,
        metalness: 1,
        roughness: 0.1,
        envMapIntensity: 1.6,
      }),
    );
    this.ball = new THREE.Mesh(geo, mat);
    this.ball.castShadow = true;
    this.ball.receiveShadow = false;
    const light = new THREE.PointLight(0xfff2dd, 3500, 190, 2);
    light.position.set(0, 8, 0);
    this.ball.add(light);
    this.ball.visible = false;
    this.group.add(this.ball);
  }

  // ------------------------------------------------------------ sync
  syncFromWorld(world: World): void {
    this.flipperGroups.L.rotation.y = world.flippers.L.angle;
    this.flipperGroups.R.rotation.y = world.flippers.R.angle;

    for (const t of world.targets) {
      const view = this.targets.get(t.id);
      if (view) view.targetY = t.up ? 0 : TARGET_DOWN_Y;
    }

    const ball = world.balls[0];
    if (ball && ball.mode !== 'captured') {
      this.ball.visible = true;
      this.ball.position.set(ball.p.x - WORLD.centerX, BALL_Y, WORLD.z0 - ball.p.y);
    } else {
      this.ball.visible = false;
    }

    const charge = world.plunger.charging ? world.plunger.charge : 0;
    this.plungerChargeTarget = charge;
  }

  private plungerChargeTarget = 0;

  // ------------------------------------------------------------ FX
  /** Gentle bumper glow cycling on the title attract screen. */
  setAttract(on: boolean): void {
    this.attract = on;
  }

  setLaneLit(id: string, lit: boolean): void {
    const view = this.lanes.get(id);
    if (!view || view.lit === lit) return;
    view.lit = lit;
    view.flash = lit ? 1 : 0.4;
    if (lit) view.mat.color.setRGB(2.2, 1.45, 0.5);
    else view.mat.color.setRGB(0.36, 0.32, 0.28);
    view.mat.opacity = lit ? 1 : 0.72;
    if (lit) view.bulbMat.color.setRGB(2.2, 1.4, 0.35);
    else view.bulbMat.color.setRGB(0.16, 0.13, 0.11);
  }

  setOvenReady(ready: boolean): void {
    this.ovenReady = ready;
  }

  fxBumper(id: string): void {
    const view = this.bumpers.get(id);
    if (view) view.flash = 1;
  }

  fxSling(id: string): void {
    const view = this.slings.get(id);
    if (view) view.flash = 1;
  }

  fxTarget(): void {
    /* handled via syncFromWorld target state */
  }

  fxScoopCapture(): void {
    this.ovenPulse = 1;
  }

  fxScoopEject(): void {
    this.ovenPulse = Math.max(this.ovenPulse, 0.6);
  }

  resetAll(): void {
    for (const v of this.bumpers.values()) v.flash = 0;
    for (const v of this.slings.values()) v.flash = 0;
    for (const id of this.lanes.keys()) this.setLaneLit(id, false);
    for (const v of this.targets.values()) {
      v.targetY = 0;
      v.currentY = 0;
    }
    this.plungerChargeTarget = 0;
    this.displayedCharge = 0;
    this.ovenPulse = 0;
    this.ovenReady = false;
  }

  update(dt: number): void {
    const k = Math.min(1, dt * 60);
    this.ovenTime += dt;

    // bumpers
    let bumperIndex = 0;
    for (const v of this.bumpers.values()) {
      v.flash = Math.max(0, v.flash - dt * 4.8);
      const s = 1 + 0.14 * v.flash * v.flash + 0.03 * v.flash;
      v.group.scale.set(s, 1 + 0.3 * v.flash, s);
      if (this.attract) {
        const wave = 0.5 + 0.5 * Math.sin(this.ovenTime * 2.4 + bumperIndex * 1.7);
        v.glowMat.opacity = 0.45 + 0.35 * wave;
        v.group.scale.y = 1 + 0.05 * wave;
      } else {
        v.glowMat.opacity = 0.5 + 0.5 * v.flash;
      }
      bumperIndex += 1;
    }

    // slings
    for (const v of this.slings.values()) {
      v.flash = Math.max(0, v.flash - dt * 5.2);
      for (const m of v.rubberMats) m.emissiveIntensity = 0.55 + 2.6 * v.flash;
    }

    // lanes
    for (const v of this.lanes.values()) {
      v.flash = Math.max(0, v.flash - dt * 2.4);
      const base = v.lit ? 0.95 : 0.72;
      v.mat.opacity = Math.min(1, base + 0.25 * v.flash);
    }

    // targets (ease toward their up/down state)
    for (const v of this.targets.values()) {
      const speed = v.targetY < v.currentY ? 22 : 10;
      const diff = v.targetY - v.currentY;
      if (Math.abs(diff) < 0.05) v.currentY = v.targetY;
      else v.currentY += diff * Math.min(1, dt * speed);
      v.group.position.y = v.currentY;
    }

    // plunger (tracks charge, snaps back on release)
    const rate = this.plungerChargeTarget > this.displayedCharge ? 16 : 26;
    const d = this.plungerChargeTarget - this.displayedCharge;
    this.displayedCharge += d * Math.min(1, dt * rate);
    this.plungerGroup.position.z = this.plungerBaseZ + this.displayedCharge * 25;

    // oven glow + ORDER UP sign
    this.ovenPulse = Math.max(0, this.ovenPulse - dt * 1.6);
    const flicker = 0.5 + 0.5 * Math.sin(this.ovenTime * 3.1);
    const baseEmber = 0.4 + 0.12 * flicker + (this.ovenReady ? 0.25 : 0) + 0.35 * this.ovenPulse;
    this.ovenEmberMat.opacity = Math.min(1, baseEmber);
    const signTarget = this.ovenReady ? 0.82 + 0.18 * Math.sin(this.ovenTime * 5) : 0.2;
    this.ovenSignMat.opacity += (signTarget - this.ovenSignMat.opacity) * Math.min(1, dt * 6 + k * 0);

    // ball self-rotation for a subtle rolling glint
    if (this.ball.visible) this.ball.rotation.y += dt * 0.4;
  }

  /** World position of a physics point on the table (used by HUD score pops if needed). */
  worldPositionOf(x: number, y: number, lift = 16): THREE.Vector3 {
    return toWorld(x, y, lift);
  }

  dispose(): void {
    for (const t of this.textures) t.dispose();
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
  }
}
