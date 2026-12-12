// ============================================================
// NEXUSPLAY — Procedural 3D tenkeyless mechanical keyboard.
// 87 instanced keys, a rolling RGB wave, self-typing keys and a
// six-layer exploded view.
// ============================================================
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  ExplodeRig,
  metalMaterial,
  pcbTexture,
  plasticMaterial,
  rgbFlowMaterial,
  type CameraSpec,
  type HardwareModel,
} from "./core";
import { keyboardLayout, mulberry32 } from "./shapes";

const CYAN = 0x22d3ee;
const SCALE = 0.4;
const CAP_Y = 0.95;
const STEM_Y = 0.92;
const HOUSING_Y = 0.62;
const GLOW_Y = 0.535;
const STEM_COLOURS = [0xff4a56, 0x4aa8ff, 0xffd84a];

interface CapGroup {
  mesh: THREE.InstancedMesh;
  indices: number[];
}

export class KeyboardModel implements HardwareModel {
  readonly root = new THREE.Group();
  readonly environment = new THREE.Group();
  readonly anchors: THREE.Object3D[] = [];
  readonly camera: CameraSpec = { distance: 15.8, elevation: 0.74, targetY: 0.5, fov: 32 };
  readonly floorY = -0.5;

  private readonly rig = new ExplodeRig();
  /** Scaled down and tilted back, like a board on its feet. */
  private readonly body = new THREE.Group();
  private readonly layout = keyboardLayout();
  private readonly pressed = new Float32Array(this.layout.keys.length);
  private readonly capGroups: CapGroup[] = [];
  private readonly flows: THREE.ShaderMaterial[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly baseColour = new THREE.Color(0x121826);
  private readonly hitColour = new THREE.Color(0xffffff);
  private readonly waveColour = new THREE.Color();
  private readonly colour = new THREE.Color();
  private stems!: THREE.InstancedMesh;
  private glow!: THREE.InstancedMesh;
  private grid!: THREE.GridHelper;
  private knobRing!: THREE.Mesh;
  private typingTimer = 0;

  constructor() {
    this.build();
    this.grid.visible = false;
  }

  setExplode(amount: number): void {
    this.rig.apply(amount);
    this.root.position.y = -amount * 1.05;
  }

  update(time: number, delta: number, _explode: number): void {
    const { keys, width } = this.layout;

    // A key somewhere on the board gets hit every so often.
    this.typingTimer -= delta;
    if (this.typingTimer <= 0) {
      this.typingTimer = 0.07 + Math.random() * 0.16;
      this.pressed[Math.floor(Math.random() * keys.length)] = 1;
    }

    for (let i = 0; i < keys.length; i += 1) this.pressed[i] = Math.max(0, this.pressed[i] - delta * 5);

    for (const group of this.capGroups) {
      group.indices.forEach((keyIndex, local) => {
        const key = keys[keyIndex];
        const nx = (key.x + width / 2) / width;
        const wave = Math.pow(Math.max(0, Math.sin(nx * 3.4 - time * 1.5 + key.z * 0.22)), 6);
        const hue = 0.56;
        const hit = this.pressed[keyIndex];

        this.waveColour.setHSL(hue, 0.9, 0.55, THREE.SRGBColorSpace);
        this.colour.copy(this.baseColour).lerp(this.waveColour, wave * 0.2).lerp(this.hitColour, hit * 0.7);
        group.mesh.setColorAt(local, this.colour);

        this.dummy.position.set(key.x, CAP_Y + wave * 0.05 - hit * 0.3, key.z);
        this.dummy.updateMatrix();
        group.mesh.setMatrixAt(local, this.dummy.matrix);
      });
      group.mesh.instanceMatrix.needsUpdate = true;
      if (group.mesh.instanceColor) group.mesh.instanceColor.needsUpdate = true;
    }

    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const nx = (key.x + width / 2) / width;
      const wave = Math.pow(Math.max(0, Math.sin(nx * 3.4 - time * 1.5 + key.z * 0.22)), 6);
      const hue = 0.56;
      this.colour.setHSL(hue, 1, 0.5, THREE.SRGBColorSpace).multiplyScalar(0.28 + wave * 0.9 + this.pressed[i] * 1.2);
      this.glow.setColorAt(i, this.colour);

      this.dummy.position.set(key.x, STEM_Y - this.pressed[i] * 0.3, key.z);
      this.dummy.updateMatrix();
      this.stems.setMatrixAt(i, this.dummy.matrix);
    }
    this.stems.instanceMatrix.needsUpdate = true;
    if (this.glow.instanceColor) this.glow.instanceColor.needsUpdate = true;

    for (const flow of this.flows) flow.uniforms.uTime.value = time;
    this.knobRing.rotation.z = time * 0.8;
    // The floor grid scrolls one cell at a time, which loops seamlessly.
    this.grid.position.z = (time * 0.4) % 0.5;
  }

  private build(): void {
    const { keys, width, depth } = this.layout;
    const count = keys.length;
    this.body.scale.setScalar(SCALE);
    this.body.rotation.x = 0.07;
    this.root.add(this.body);

    const layer = (): THREE.Group => {
      const group = new THREE.Group();
      this.body.add(group);
      return group;
    };
    const caseLayer = layer();
    const pcbLayer = layer();
    const plateLayer = layer();
    const housingLayer = layer();
    const stemLayer = layer();
    const capLayer = layer();

    // --- case -----------------------------------------------------------------
    const caseWidth = width + 2.4;
    const caseDepth = depth + 2.6;
    const caseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(caseWidth, 1.1, caseDepth, 4, 0.45),
      plasticMaterial(0x111722, { metalness: 0.85, roughness: 0.34, clearcoat: 0.5 }),
    );
    caseMesh.position.y = -0.15;
    caseLayer.add(caseMesh);

    const barMaterial = rgbFlowMaterial({ speed: 0.25, span: 1.2 });
    this.flows.push(barMaterial);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(caseWidth - 2.6, 0.09, 0.12), barMaterial);
    bar.position.set(0, -0.2, caseDepth / 2 + 0.005);
    caseLayer.add(bar);

    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.55, 48), metalMaterial(0xc6ceda, 0.25));
    knob.position.set(width / 2 + 0.72, 0.675, keys[0].z);
    caseLayer.add(knob);
    const ringMaterial = rgbFlowMaterial({ speed: 0.5 });
    this.flows.push(ringMaterial);
    this.knobRing = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 8, 48), ringMaterial);
    this.knobRing.rotation.x = -Math.PI / 2;
    this.knobRing.position.set(knob.position.x, 0.96, knob.position.z);
    caseLayer.add(this.knobRing);

    // --- PCB ------------------------------------------------------------------
    const traces = pcbTexture(CYAN, 23, 1024, 384);
    const pcbTop = new THREE.MeshStandardMaterial({
      map: traces,
      emissiveMap: traces,
      emissive: 0xffffff,
      emissiveIntensity: 0.7,
      roughness: 0.5,
      metalness: 0.3,
    });
    const pcbSide = new THREE.MeshStandardMaterial({ color: 0x0a1c24, roughness: 0.6 });
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.08, depth + 0.4), [
      pcbSide, pcbSide, pcbTop, pcbSide, pcbSide, pcbSide,
    ]);
    pcb.position.y = 0.05;
    pcbLayer.add(pcb);

    const chips = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.7, 0.14, 0.45),
      plasticMaterial(0x06080c, { metalness: 0.5, roughness: 0.35 }),
      16,
    );
    const rnd = mulberry32(7);
    for (let i = 0; i < 16; i += 1) {
      this.dummy.position.set((rnd() - 0.5) * (width - 1.5), 0.16, (rnd() - 0.5) * (depth - 1));
      this.dummy.scale.set(0.7 + rnd() * 0.9, 1, 0.7 + rnd() * 0.8);
      this.dummy.updateMatrix();
      chips.setMatrixAt(i, this.dummy.matrix);
    }
    this.dummy.scale.set(1, 1, 1);
    chips.frustumCulled = false;
    pcbLayer.add(chips);
    const pcbAnchor = new THREE.Object3D();
    pcbAnchor.position.set(-width / 2 + 1.6, 0.12, 1.4);
    pcbLayer.add(pcbAnchor);

    // --- plate + under-key glow -------------------------------------------------
    const plate = new THREE.Mesh(
      new RoundedBoxGeometry(width + 0.5, 0.12, depth + 0.5, 2, 0.05),
      plasticMaterial(0x0a0e15, { metalness: 0.9, roughness: 0.3 }),
    );
    plate.position.y = 0.46;
    plateLayer.add(plate);

    const glowGeometry = new THREE.PlaneGeometry(1, 1);
    glowGeometry.rotateX(-Math.PI / 2);
    this.glow = new THREE.InstancedMesh(glowGeometry, new THREE.MeshBasicMaterial({ toneMapped: false }), count);
    this.glow.frustumCulled = false;
    keys.forEach((key, i) => {
      this.dummy.position.set(key.x, GLOW_Y, key.z);
      this.dummy.scale.set(key.w * 0.99, 1, 0.99);
      this.dummy.updateMatrix();
      this.glow.setMatrixAt(i, this.dummy.matrix);
    });
    this.dummy.scale.set(1, 1, 1);
    plateLayer.add(this.glow);

    // --- switch housings --------------------------------------------------------
    const housings = new THREE.InstancedMesh(
      new RoundedBoxGeometry(0.82, 0.34, 0.82, 2, 0.06),
      new THREE.MeshPhysicalMaterial({
        color: 0xa6dcff,
        transparent: true,
        opacity: 0.5,
        roughness: 0.15,
        metalness: 0,
        clearcoat: 1,
        depthWrite: false,
      }),
      count,
    );
    housings.frustumCulled = false;
    keys.forEach((key, i) => {
      this.dummy.position.set(key.x, HOUSING_Y, key.z);
      this.dummy.updateMatrix();
      housings.setMatrixAt(i, this.dummy.matrix);
    });
    housingLayer.add(housings);

    // --- stems ------------------------------------------------------------------
    this.stems = new THREE.InstancedMesh(
      new RoundedBoxGeometry(0.34, 0.34, 0.34, 1, 0.05),
      plasticMaterial(0xffffff, { clearcoat: 0.6, roughness: 0.35, metalness: 0.1 }),
      count,
    );
    this.stems.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.stems.frustumCulled = false;
    const stemColour = new THREE.Color();
    for (let i = 0; i < count; i += 1) this.stems.setColorAt(i, stemColour.setHex(STEM_COLOURS[i % STEM_COLOURS.length]));
    stemLayer.add(this.stems);

    // --- keycaps: one instanced mesh per key width so the bevel stays honest ------
    const capMaterial = plasticMaterial(0xffffff, { metalness: 0.25, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3 });
    for (const w of new Set(keys.map((key) => key.w))) {
      const indices: number[] = [];
      keys.forEach((key, i) => {
        if (key.w === w) indices.push(i);
      });
      const mesh = new THREE.InstancedMesh(new RoundedBoxGeometry(w * 0.94, 0.62, 0.94, 3, 0.16), capMaterial, indices.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      capLayer.add(mesh);
      this.capGroups.push({ mesh, indices });
    }
    const capAnchor = new THREE.Object3D();
    capAnchor.position.set(-5.5, CAP_Y + 0.4, -0.5);
    capLayer.add(capAnchor);
    const stemAnchor = new THREE.Object3D();
    stemAnchor.position.set(3.5, STEM_Y, 0.5);
    stemLayer.add(stemAnchor);
    const housing = new THREE.Object3D();
    housing.position.set(-3.5, HOUSING_Y, 1.5);
    housingLayer.add(housing);
    this.anchors.push(capAnchor, stemAnchor, housing, plate, pcbAnchor, caseMesh);

    this.rig.add(pcbLayer, [-0.65, 1.15, 0.85]);
    this.rig.add(plateLayer, [0.6, 2.4, 0.35], { delay: 0.08 });
    this.rig.add(housingLayer, [0, 3.7, 0], { delay: 0.16 });
    this.rig.add(stemLayer, [0, 5.0, 0], { delay: 0.24 });
    this.rig.add(capLayer, [0, 6.4, 0], { delay: 0.32 });

    // --- floor grid ---------------------------------------------------------------
    this.grid = new THREE.GridHelper(36, 72, CYAN, CYAN);
    const gridMaterial = this.grid.material as THREE.LineBasicMaterial;
    gridMaterial.transparent = true;
    gridMaterial.opacity = 0.16;
    gridMaterial.depthWrite = false;
    this.grid.position.y = this.floorY - 0.02;
    this.environment.add(this.grid);

    this.update(0, 0, 0);
  }
}
