// ============================================================
// NEXUSPLAY — Procedural 3D gamepad.
// Built entirely from primitives: no model files to download.
// ============================================================
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  additiveMaterial,
  cylinderZ,
  ExplodeRig,
  glowMaterial,
  metalMaterial,
  pcbTexture,
  plasticMaterial,
  rubberMaterial,
  clamp01,
  type CameraSpec,
  type HardwareModel,
} from "./core";
import { traceControllerOutline } from "./shapes";

const RED = 0xff4a56;
const PINK = 0xff4de1;
const TOP = 0.65; // height of the shell's top surface
const FACE = 0.09; // height of the faceplate above TOP

const RED_COLOR = new THREE.Color(RED);
const PINK_COLOR = new THREE.Color(PINK);

export class ControllerModel implements HardwareModel {
  readonly root = new THREE.Group();
  readonly environment = new THREE.Group();
  readonly anchors: THREE.Object3D[] = [];
  readonly camera: CameraSpec = { distance: 14.8, elevation: 0.82, targetY: 0.3, fov: 32 };
  readonly floorY = -1.55;

  private readonly rig = new ExplodeRig();
  /** Shape space: x right, y away from the player, z up. Rotated flat into the world. */
  private readonly plane = new THREE.Group();
  private readonly top = new THREE.Group();
  private readonly internals = new THREE.Group();
  private readonly sticks: THREE.Group[] = [];
  private readonly faceButtons: Array<{ press: THREE.Group; glyph: THREE.MeshBasicMaterial }> = [];
  private readonly bumpers: THREE.Mesh[] = [];
  private readonly triggers: THREE.Mesh[] = [];
  private readonly leds: THREE.MeshBasicMaterial[] = [];
  private readonly spinners: THREE.Group[] = [];
  private readonly orbit = new THREE.Group();
  private readonly orbiters: THREE.Group[] = [];
  private readonly tint = new THREE.Color();
  private guideRing!: THREE.MeshBasicMaterial;
  private socGlow!: THREE.MeshBasicMaterial;
  private triggerAnchor!: THREE.Object3D;

  constructor() {
    this.build();
    this.orbit.visible = false;
  }

  setExplode(amount: number): void {
    this.rig.apply(amount);
    this.root.position.y = -amount * 1.7;
  }

  update(time: number, delta: number, _explode: number): void {
    this.sticks.forEach((pivot, i) => {
      pivot.rotation.x = Math.sin(time * 1.35 + i * 2.2) * 0.2;
      pivot.rotation.y = Math.cos(time * 1.1 + i * 1.4) * 0.2;
    });

    // Face buttons take turns being pressed.
    const cycle = (time * 1.4) % 4;
    const active = Math.floor(cycle);
    const press = Math.sin(clamp01((cycle - active) * 1.7) * Math.PI);
    this.faceButtons.forEach((button, i) => {
      const k = i === active ? press : 0;
      button.press.position.z = -k * 0.07;
      button.glyph.opacity = 0.45 + k * 0.55;
    });

    this.triggers.forEach((trigger, i) => {
      trigger.rotation.x = -0.3 + Math.max(0, Math.sin(time * 1.1 + i * Math.PI)) * 0.28;
    });
    this.bumpers.forEach((bumper, i) => {
      bumper.rotation.x = -Math.max(0, Math.sin(time * 0.9 + 1 + i * Math.PI)) * 0.12;
    });

    this.tint.copy(RED_COLOR).lerp(PINK_COLOR, 0.5 + 0.5 * Math.sin(time * 0.9));
    this.leds.forEach((material) => material.color.copy(this.tint));
    this.guideRing.opacity = 0.62 + 0.38 * Math.sin(time * 3);
    this.socGlow.opacity = 0.55 + 0.45 * Math.sin(time * 4.2);
    this.spinners.forEach((spinner) => {
      spinner.rotation.z += delta * 24;
    });

    this.orbit.rotation.y = time * 0.32;
    this.orbiters.forEach((orbiter, i) => {
      orbiter.rotation.y = time * 0.9 + i;
      orbiter.position.y = Math.sin(time * 1.2 + i * 1.6) * 0.25;
    });
  }

  private led(): THREE.MeshBasicMaterial {
    const material = glowMaterial(RED);
    this.leds.push(material);
    return material;
  }

  private build(): void {
    const shellMat = plasticMaterial(0x161a23, { metalness: 0.4, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.16 });
    const faceMat = plasticMaterial(0x0c0f15, { metalness: 0.55, roughness: 0.26 });
    const trimMat = plasticMaterial(0x232a38, { metalness: 0.6, roughness: 0.3 });
    const rubber = rubberMaterial(0x090a0e);
    const steel = metalMaterial(0xaab4c2, 0.28);

    this.plane.rotation.x = -Math.PI / 2;
    this.root.add(this.plane);

    // --- shell and faceplate --------------------------------------------
    const outline = new THREE.Shape();
    traceControllerOutline(outline);

    const shellGeometry = new THREE.ExtrudeGeometry(outline, {
      depth: 0.7,
      bevelEnabled: true,
      bevelThickness: 0.3,
      bevelSize: 0.28,
      bevelSegments: 10,
      curveSegments: 48,
    });
    shellGeometry.translate(0, 0, -0.35);
    this.plane.add(new THREE.Mesh(shellGeometry, shellMat));

    const faceGeometry = new THREE.ExtrudeGeometry(outline, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.05,
      bevelSegments: 4,
      curveSegments: 48,
    });
    faceGeometry.computeBoundingBox();
    const centre = new THREE.Vector3();
    faceGeometry.boundingBox?.getCenter(centre);
    faceGeometry.translate(-centre.x, -centre.y, 0);
    const faceplate = new THREE.Mesh(faceGeometry, faceMat);
    faceplate.position.set(centre.x, centre.y, 0.02);
    faceplate.scale.set(0.92, 0.9, 1);
    this.top.add(faceplate);

    this.top.position.z = TOP;
    this.plane.add(this.top);
    this.rig.add(this.top, [0, 0, 2.8]);

    // --- analogue sticks ----------------------------------------------------
    const leftStick = this.addStick(-1.75, 0.6, steel, rubber);
    this.addStick(1.05, -0.5, steel, rubber);
    this.anchors.push(leftStick);

    // --- d-pad -----------------------------------------------------------------
    const dpad = new THREE.Group();
    dpad.position.set(-1.05, -0.5, FACE);
    const dpadDisc = cylinderZ(0.58, 0.58, 0.05, trimMat, 48);
    dpadDisc.position.z = 0.025;
    dpad.add(dpadDisc);
    const dpadMat = plasticMaterial(0x05070a, { metalness: 0.7, roughness: 0.25 });
    const armH = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.31, 0.12, 2, 0.05), dpadMat);
    const armV = new THREE.Mesh(new RoundedBoxGeometry(0.31, 0.98, 0.12, 2, 0.05), dpadMat);
    armH.position.z = 0.1;
    armV.position.z = 0.1;
    dpad.add(armH, armV);
    for (const [dx, dy] of [[0.38, 0], [-0.38, 0], [0, 0.38], [0, -0.38]]) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), this.led());
      dot.position.set(dx, dy, 0.17);
      dpad.add(dot);
    }
    this.top.add(dpad);
    this.rig.add(dpad, [0, 0, 0.75], { delay: 0.35 });

    // --- A B X Y ----------------------------------------------------------------
    const cluster = new THREE.Group();
    cluster.position.set(1.85, 0.55, FACE);
    const defs = [
      { x: 0, y: -0.46, color: 0x4dff88 },
      { x: 0.46, y: 0, color: 0xff4a56 },
      { x: -0.46, y: 0, color: 0x4aa8ff },
      { x: 0, y: 0.46, color: 0xffd84a },
    ];
    for (const def of defs) {
      const press = new THREE.Group();
      press.position.set(def.x, def.y, 0);
      const cap = cylinderZ(0.21, 0.2, 0.12, trimMat, 32);
      cap.position.z = 0.06;
      press.add(cap);
      const glyph = glowMaterial(def.color);
      const mark = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 8, 32), glyph);
      mark.position.z = 0.125;
      press.add(mark);
      cluster.add(press);
      this.faceButtons.push({ press, glyph });
    }
    this.top.add(cluster);
    this.rig.add(cluster, [0, 0, 0.75], { delay: 0.4 });

    // --- guide, menu, view and light bar --------------------------------------
    const guide = new THREE.Group();
    guide.position.set(0, 0.95, FACE);
    const guideCap = cylinderZ(0.21, 0.21, 0.08, steel, 36);
    guideCap.position.z = 0.04;
    guide.add(guideCap);
    this.guideRing = glowMaterial(RED);
    const guideMark = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 8, 36), this.guideRing);
    guideMark.position.z = 0.09;
    guide.add(guideMark);
    this.top.add(guide);
    this.rig.add(guide, [0, 0, 0.6], { delay: 0.45 });

    for (const side of [-1, 1]) {
      const small = cylinderZ(0.1, 0.1, 0.06, steel, 20);
      small.position.set(side * 0.55, 0.55, FACE + 0.03);
      this.top.add(small);
    }
    const lightBar = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.07, 0.05, 2, 0.02), this.led());
    lightBar.position.set(0, 1.2, FACE + 0.02);
    this.top.add(lightBar);
    for (const side of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.9, 4, 10), this.led());
      stripe.position.set(side * 2.55, -1.0, FACE + 0.02);
      stripe.rotation.z = -side * 0.28;
      this.top.add(stripe);
    }

    // --- bumpers and triggers -------------------------------------------------
    for (const side of [-1, 1]) {
      const bumperGroup = new THREE.Group();
      bumperGroup.position.set(side * 2.15, 1.72, 0.5);
      bumperGroup.rotation.z = -side * 0.22;
      const bumper = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.42, 0.34, 3, 0.12), trimMat);
      bumperGroup.add(bumper);
      this.bumpers.push(bumper);
      this.plane.add(bumperGroup);
      this.rig.add(bumperGroup, [side * 0.45, 0.35, 0.9], { delay: 0.25 });

      const triggerGroup = new THREE.Group();
      triggerGroup.position.set(side * 2.3, 2.12, 0.28);
      triggerGroup.rotation.z = -side * 0.24;
      const trigger = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.6, 0.5, 3, 0.2), shellMat);
      trigger.rotation.x = -0.3;
      triggerGroup.add(trigger);
      this.triggers.push(trigger);
      if (side === 1) {
        const anchor = new THREE.Object3D();
        triggerGroup.add(anchor);
        this.triggerAnchor = anchor;
      }
      this.plane.add(triggerGroup);
      this.rig.add(triggerGroup, [side * 0.35, 1.2, 0.5], { delay: 0.15 });
    }

    // --- internals: board, SoC, battery, haptic motors -------------------------
    const traces = pcbTexture(RED, 11, 768, 448);
    const pcbTop = new THREE.MeshStandardMaterial({
      map: traces,
      emissiveMap: traces,
      emissive: 0xffffff,
      emissiveIntensity: 0.65,
      roughness: 0.5,
      metalness: 0.3,
    });
    const pcbSide = new THREE.MeshStandardMaterial({ color: 0x0a1c24, roughness: 0.6 });
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(5.1, 2.9, 0.06), [pcbSide, pcbSide, pcbSide, pcbSide, pcbTop, pcbSide]);
    pcb.position.set(0, -0.2, 0);
    this.internals.add(pcb);

    const chipMat = plasticMaterial(0x06080c, { metalness: 0.5, roughness: 0.35 });
    const soc = new THREE.Mesh(new RoundedBoxGeometry(0.85, 0.85, 0.1, 2, 0.03), chipMat);
    soc.position.set(0.35, -0.1, 0.08);
    this.internals.add(soc);
    this.socGlow = glowMaterial(RED);
    const socMark = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), this.socGlow);
    socMark.position.set(0.35, -0.1, 0.135);
    this.internals.add(socMark);
    for (const [cx, cy] of [[-1.6, -0.2], [-0.9, -0.95], [1.75, -0.85], [1.45, 0.55], [-0.6, 0.55]]) {
      const chip = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.3, 0.08, 1, 0.02), chipMat);
      chip.position.set(cx, cy, 0.07);
      this.internals.add(chip);
    }

    const motors: THREE.Mesh[] = [];
    const battery = new THREE.Mesh(new RoundedBoxGeometry(1.9, 1.0, 0.3, 3, 0.08), plasticMaterial(0x1a2330, { metalness: 0.3 }));
    battery.position.set(0, -0.3, -0.22);

    const batteryStripe = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.02), this.led());
    batteryStripe.position.set(0, -0.3, -0.06);


    for (const side of [-1, 1]) {
      const motor = cylinderZ(0.3, 0.3, 0.5, steel, 28);
      motor.position.set(side * 2.4, -1.35, -0.12);
      motors.push(motor);
      const spin = new THREE.Group();
      spin.position.set(side * 2.4, -1.35, 0.17);
      const weight = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.16), this.led());
      weight.position.x = 0.14;
      spin.add(weight);

      this.spinners.push(spin);
    }

    const pcbAnchor = new THREE.Object3D();
    pcbAnchor.position.set(-1.2, 0.3, 0.1);
    this.internals.add(pcbAnchor);
    // Separate the pack and the grip motors from the board at full travel.
    const pack = new THREE.Group();
    pack.add(battery, batteryStripe);
    this.internals.add(pack);
    this.rig.add(pack, [0, -1.85, -0.32], { delay: 0.32 });
    this.spinners.forEach((spin, i) => {
      const motor = motors[i];
      const mount = new THREE.Group();
      mount.add(motor, spin);
      this.internals.add(mount);
      this.rig.add(mount, [i ? 0.92 : -0.92, -0.45, 0.12], { delay: 0.2 });
    });
    this.plane.add(this.internals);
    this.rig.add(this.internals, [0, 0, 1.4]);

    this.anchors.push(this.triggerAnchor, cluster, pcbAnchor, motors[1], battery);
    this.buildOrbit();
    this.rig.apply(0);
  }

  private addStick(x: number, y: number, steel: THREE.Material, rubber: THREE.Material): THREE.Object3D {
    const base = new THREE.Group();
    base.position.set(x, y, FACE);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.06, 16, 56), steel);
    ring.position.z = 0.03;
    base.add(ring);
    const well = cylinderZ(0.5, 0.5, 0.05, rubber, 48);
    well.position.z = 0.02;
    base.add(well);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.012, 8, 64), this.led());
    halo.position.z = 0.03;
    base.add(halo);

    const pivot = new THREE.Group();
    pivot.position.z = 0.06;
    base.add(pivot);
    const stem = cylinderZ(0.13, 0.16, 0.3, steel, 20);
    stem.position.z = 0.15;
    pivot.add(stem);
    const cap = cylinderZ(0.42, 0.38, 0.2, rubber, 48);
    cap.position.z = 0.36;
    pivot.add(cap);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 10, 48), steel);
    rim.position.z = 0.37;
    pivot.add(rim);
    const dimple = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.014, 8, 40), this.led());
    dimple.position.z = 0.465;
    pivot.add(dimple);
    const anchor = new THREE.Object3D();
    anchor.position.z = 0.47;
    pivot.add(anchor);

    this.sticks.push(pivot);
    this.top.add(base);
    this.rig.add(base, [0, 0, 0.9], { delay: 0.3 });
    return anchor;
  }

  /** Four geometric glyphs that circle the pad like satellites. */
  private buildOrbit(): void {
    const ringGlyph = (segments: number, inner: number, outer: number, spin: number, color: number): THREE.Object3D => {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, segments), additiveMaterial(color, 0.95));
      mesh.rotation.z = spin;
      return mesh;
    };
    const cross = (): THREE.Object3D => {
      const group = new THREE.Group();
      for (const angle of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.08), additiveMaterial(0x4aa8ff, 0.95));
        bar.rotation.z = angle;
        group.add(bar);
      }
      return group;
    };
    const glyphs: THREE.Object3D[] = [
      ringGlyph(3, 0.27, 0.34, Math.PI / 2, 0x4dff88),
      ringGlyph(48, 0.28, 0.34, 0, 0xff4a56),
      cross(),
      ringGlyph(4, 0.26, 0.34, Math.PI / 4, PINK),
    ];
    const radius = 5.2;
    glyphs.forEach((glyph, i) => {
      const angle = (i / glyphs.length) * Math.PI * 2;
      const flat = new THREE.Group();
      flat.rotation.x = -Math.PI / 2;
      flat.add(glyph);
      const spinner = new THREE.Group();
      spinner.add(flat);
      spinner.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      this.orbit.add(spinner);
      this.orbiters.push(spinner);
    });
    const path = new THREE.Mesh(new THREE.RingGeometry(radius - 0.012, radius + 0.012, 160), additiveMaterial(RED, 0.18));
    path.rotation.x = -Math.PI / 2;
    this.orbit.add(path);
    this.orbit.position.y = this.floorY + 1.7;
    this.environment.add(this.orbit);
  }
}
