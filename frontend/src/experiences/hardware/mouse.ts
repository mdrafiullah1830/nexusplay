// ============================================================
// NEXUSPLAY — Procedural 3D gaming mouse.
// A sculpted shell, split click buttons, a spinning wheel, an
// RGB rim and a sensor that sweeps a glowing trail across the desk.
// When the section opens up, the shell turns to smoked glass so the
// board and sensor underneath show through.
// ============================================================
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import {
  ExplodeRig,
  additiveMaterial,
  clamp01,
  contactShadow,
  glowMaterial,
  haloSprite,
  metalMaterial,
  pcbTexture,
  plasticMaterial,
  rgbFlowMaterial,
  smoothstep,
  type CameraSpec,
  type HardwareModel,
} from "./core";
import { mouseButtonPoint, mouseOutline, mouseSurface } from "./shapes";

const BLUE = 0x3b82ff;
const CYAN = 0x22d3ee;
const SENSOR_RED = 0xff3355;
const SCALE = 2.0;
const TRAIL_POINTS = 140;
const BLUE_COLOUR = new THREE.Color(BLUE);

/** The desk footprint of the shell as an extrudable shape (y = -z so it lies flat after a -90° turn). */
function footprint(scale: number): THREE.Shape {
  const shape = new THREE.Shape();
  mouseOutline(96, scale).forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

/** A curved patch of the shell surface, used for the left and right click buttons. */
function buttonPatch(u0: number, u1: number, v0: number, v1: number, segU = 20, segV = 16): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= segV; j += 1) {
    for (let i = 0; i <= segU; i += 1) {
      const u = u0 + ((u1 - u0) * i) / segU;
      const v = v0 + ((v1 - v0) * j) / segV;
      positions.push(...mouseButtonPoint(u, v));
    }
  }
  for (let j = 0; j < segV; j += 1) {
    for (let i = 0; i < segU; i += 1) {
      const a = j * (segU + 1) + i;
      const b = a + segU + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const pathX = (time: number): number => Math.sin(time * 0.9) * 1.5;
const pathZ = (time: number): number => Math.sin(time * 1.3 + 1) * 0.7;

export class MouseModel implements HardwareModel {
  readonly root = new THREE.Group();
  readonly environment = new THREE.Group();
  readonly anchors: THREE.Object3D[] = [];
  readonly camera: CameraSpec = { distance: 16.5, elevation: 0.92, targetY: 0.3, fov: 32 };
  readonly floorY = -0.34;

  private readonly rig = new ExplodeRig();
  private readonly body = new THREE.Group();
  private readonly patches: THREE.Mesh[] = [];
  private readonly wheelSpin = new THREE.Group();
  private readonly shellMaterial = plasticMaterial(0x10141d, {
    metalness: 0.45,
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    side: THREE.DoubleSide,
    transparent: true,
  });
  private readonly buttonMaterial = plasticMaterial(0x1a2030, {
    metalness: 0.5,
    roughness: 0.25,
    clearcoat: 1,
    side: THREE.DoubleSide,
    transparent: true,
  });
  private readonly rim = rgbFlowMaterial({ speed: 0.3, span: 1 });
  private readonly sensorGlow = glowMaterial(SENSOR_RED);
  private readonly edgeMaterial = new THREE.LineBasicMaterial({ color: BLUE, transparent: true });
  private readonly trail: THREE.Line;
  private readonly trailPositions = new Float32Array(TRAIL_POINTS * 3);
  private readonly ripple: THREE.Mesh;
  private readonly dot = haloSprite(CYAN, 1.7, 0.85);
  private readonly shadow = contactShadow(7.5, 7.5);
  private explodeAmount = 0;

  constructor() {
    // The glowing desk trail the sensor leaves behind.
    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute("position", new THREE.BufferAttribute(this.trailPositions, 3).setUsage(THREE.DynamicDrawUsage));
    const colours = new Float32Array(TRAIL_POINTS * 3);
    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      const fade = Math.pow(i / (TRAIL_POINTS - 1), 1.6);
      colours[i * 3] = BLUE_COLOUR.r * fade;
      colours[i * 3 + 1] = BLUE_COLOUR.g * fade;
      colours[i * 3 + 2] = BLUE_COLOUR.b * fade;
    }
    trailGeometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    this.trail = new THREE.Line(
      trailGeometry,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.trail.frustumCulled = false;

    this.ripple = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 64), additiveMaterial(BLUE, 0.5));
    this.ripple.rotation.x = -Math.PI / 2;
    this.shadow.position.y = this.floorY + 0.004;
    this.environment.add(this.shadow, this.trail, this.ripple, this.dot);

    this.build();
  }

  setExplode(amount: number): void {
    this.explodeAmount = amount;
    this.rig.apply(amount);
    this.root.position.y = -amount * 1.6;

    // Smoked-glass shell: the closer to fully open, the more you can see through it.
    const glass = smoothstep((amount - 0.1) / 0.5);
    const shell = 1 - 0.8 * glass;
    const buttons = 1 - 0.55 * glass;
    this.shellMaterial.opacity = shell;
    this.shellMaterial.depthWrite = shell > 0.96;
    this.buttonMaterial.opacity = buttons;
    this.buttonMaterial.depthWrite = buttons > 0.96;
    this.edgeMaterial.opacity = 0.5 + 0.5 * glass;
  }

  update(time: number, _delta: number, explode: number): void {
    // The mouse glides around the desk, then settles when the shell opens.
    const k = 1 - clamp01(explode * 1.4);
    const px = pathX(time) * k;
    const pz = pathZ(time) * k;
    this.root.position.x = px;
    this.root.position.z = pz;
    this.body.rotation.y = Math.PI / 2 - Math.cos(time * 0.9) * 0.12 * k;

    this.wheelSpin.rotation.x = time * 3.2;

    // Left and right buttons click in turn.
    const cycle = (time * 1.1) % 2;
    const side = Math.floor(cycle);
    const press = Math.sin(clamp01((cycle - side) * 1.8) * Math.PI);
    this.patches.forEach((patch, i) => {
      patch.position.y = -(i === side ? press : 0) * 0.03;
    });

    this.sensorGlow.opacity = 0.6 + 0.4 * Math.sin(time * 5);
    this.rim.uniforms.uTime.value = time;

    // Trail: replay the path backwards in time so the newest point is under the mouse.
    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      const age = (TRAIL_POINTS - 1 - i) * 0.028;
      this.trailPositions[i * 3] = pathX(time - age) * k;
      this.trailPositions[i * 3 + 1] = this.floorY + 0.012;
      this.trailPositions[i * 3 + 2] = pathZ(time - age) * k;
    }
    const attribute = this.trail.geometry.getAttribute("position");
    attribute.needsUpdate = true;

    const phase = (time * 0.7) % 1;
    this.ripple.position.set(px, this.floorY + 0.014, pz);
    this.ripple.scale.setScalar(0.25 + phase * 2.6);
    (this.ripple.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.5;
    this.dot.position.set(px, this.floorY + 0.05, pz);
    this.dot.material.opacity = 0.65 + 0.2 * Math.sin(time * 4) - this.explodeAmount * 0.4;
    this.shadow.position.x = px;
    this.shadow.position.z = pz;
  }

  private build(): void {
    this.body.scale.setScalar(SCALE);
    this.body.rotation.y = Math.PI / 2; // nose to the left, so the long side faces the camera
    this.root.add(this.body);

    const layer = (): THREE.Group => {
      const group = new THREE.Group();
      this.body.add(group);
      return group;
    };
    const baseLayer = layer();
    const pcbLayer = layer();
    const wheelLayer = layer();
    const shellLayer = layer();
    const buttonLayer = layer();

    const dark = plasticMaterial(0x07090d, { metalness: 0.5, roughness: 0.35 });
    const steel = metalMaterial(0xaab4c2, 0.3);

    // --- base plate and glide feet -----------------------------------------
    const baseGeometry = new THREE.ExtrudeGeometry(footprint(1), {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 3,
      curveSegments: 1,
    });
    const base = new THREE.Mesh(baseGeometry, plasticMaterial(0x0d1118, { metalness: 0.6, roughness: 0.4 }));
    base.rotation.x = -Math.PI / 2;
    base.position.y = -0.1;
    baseLayer.add(base);
    for (const [fx, fz] of [[-0.6, -1.0], [0.6, -1.0], [-0.6, 1.0], [0.6, 1.0]]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 24), plasticMaterial(0xdfe6f0, { roughness: 0.6 }));
      foot.position.set(fx, -0.15, fz);
      baseLayer.add(foot);
    }

    // --- circuit board ---------------------------------------------------------
    const pcbGeometry = new THREE.ExtrudeGeometry(footprint(0.8), { depth: 0.05, bevelEnabled: false, curveSegments: 1 });
    pcbGeometry.computeBoundingBox();
    const box = pcbGeometry.boundingBox ?? new THREE.Box3();
    const size = box.getSize(new THREE.Vector3());
    const traces = pcbTexture(BLUE, 5, 512, 768);
    traces.repeat.set(1 / size.x, 1 / size.y);
    traces.offset.set(-box.min.x / size.x, -box.min.y / size.y);
    const pcb = new THREE.Mesh(
      pcbGeometry,
      new THREE.MeshStandardMaterial({
        map: traces,
        emissiveMap: traces,
        emissive: 0xffffff,
        emissiveIntensity: 0.7,
        roughness: 0.5,
        metalness: 0.3,
      }),
    );
    pcb.rotation.x = -Math.PI / 2;
    pcb.position.y = 0.1;
    pcbLayer.add(pcb);

    const sensor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.5), dark);
    sensor.position.set(0, 0.21, 0.1);
    pcbLayer.add(sensor);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 32), this.sensorGlow);
    lens.position.set(0, 0.28, 0.1);
    pcbLayer.add(lens);
    const sensorAnchor = new THREE.Object3D();
    sensorAnchor.position.set(0, 0.3, 0.1);
    pcbLayer.add(sensorAnchor);

    for (const side of [-1, 1]) {
      const microSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.34), steel);
      microSwitch.position.set(side * 0.5, 0.25, -0.9);
      pcbLayer.add(microSwitch);
      const button = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.16), glowMaterial(BLUE));
      button.position.set(side * 0.5, 0.41, -0.9);
      pcbLayer.add(button);
    }
    const battery = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.2, 1.05, 3, 0.06), plasticMaterial(0x16202e, { metalness: 0.3 }));
    battery.position.set(0, 0.24, 0.95);
    pcbLayer.add(battery);
    const mcu = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.45), dark);
    mcu.position.set(-0.55, 0.17, 0.2);
    pcbLayer.add(mcu);
    const encoder = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), dark);
    encoder.position.set(0, 0.22, -0.5);
    pcbLayer.add(encoder);

    // --- scroll wheel ---------------------------------------------------------
    const [wx, wy, wz] = mouseButtonPoint(0, -0.5, 1);
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(wx, wy, wz);
    const tyreGeometry = new THREE.CylinderGeometry(0.24, 0.24, 0.2, 20);
    tyreGeometry.rotateZ(Math.PI / 2);
    const tyre = new THREE.Mesh(tyreGeometry, new THREE.MeshStandardMaterial({ color: 0x0b0d11, roughness: 0.8, flatShading: true }));
    const hubGeometry = new THREE.CylinderGeometry(0.1, 0.1, 0.215, 16);
    hubGeometry.rotateZ(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeometry, glowMaterial(BLUE));
    this.wheelSpin.add(tyre, hub);
    wheelGroup.add(this.wheelSpin);
    const wheelAnchor = new THREE.Object3D();
    wheelAnchor.position.y = 0.28;
    wheelGroup.add(wheelAnchor);
    wheelLayer.add(wheelGroup);

    // --- shell -------------------------------------------------------------------
    const dome = new THREE.SphereGeometry(1, 96, 48, 0, Math.PI * 2, 0, Math.PI / 2);
    const positions = dome.getAttribute("position");
    for (let i = 0; i < positions.count; i += 1) {
      const [x, y, z] = mouseSurface(positions.getX(i), positions.getY(i), positions.getZ(i));
      positions.setXYZ(i, x, y, z);
    }
    // Weld the seam so the shading is continuous all the way round.
    dome.deleteAttribute("uv");
    dome.deleteAttribute("normal");
    const shellGeometry = mergeVertices(dome, 1e-4);
    shellGeometry.computeVertexNormals();
    shellLayer.add(new THREE.Mesh(shellGeometry, this.shellMaterial));

    const rimPoints = mouseOutline(120, 1.012).map(([x, z]) => new THREE.Vector3(x, 0.035, z));
    const rimCurve = new THREE.CatmullRomCurve3(rimPoints, true);
    shellLayer.add(new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 240, 0.035, 8, true), this.rim));

    // --- click buttons ---------------------------------------------------------
    const ranges: Array<[number, number]> = [[-0.96, -0.14], [0.14, 0.96]];
    for (const [u0, u1] of ranges) {
      const geometry = buttonPatch(u0, u1, -0.93, -0.12);
      const patch = new THREE.Mesh(geometry, this.buttonMaterial);
      patch.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 40), this.edgeMaterial));
      buttonLayer.add(patch);
      this.patches.push(patch);
    }
    const buttonAnchor = new THREE.Object3D();
    buttonAnchor.position.set(...mouseButtonPoint(-0.55, -0.55));
    buttonLayer.add(buttonAnchor);

    this.anchors.push(buttonAnchor, wheelAnchor, sensorAnchor);

    this.rig.add(pcbLayer, [0, 0.8, 0]);
    this.rig.add(wheelLayer, [0, 1.5, 0], { delay: 0.1 });
    this.rig.add(shellLayer, [0, 2.4, 0], { delay: 0.15 });
    this.rig.add(buttonLayer, [0, 3.4, 0], { delay: 0.25, rotate: [-0.08, 0, 0] });
    this.setExplode(0);
  }
}
