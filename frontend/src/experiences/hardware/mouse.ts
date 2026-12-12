// ============================================================
// NEXUSPLAY — Procedural 3D gaming mouse.
// A matte shell and separated mechanical layers, directed by scroll.
// No autonomous trails or pulsing effects compete with the product.
// ============================================================
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import {
  ExplodeRig,
  contactShadow,
  glowMaterial,
  metalMaterial,
  pcbTexture,
  plasticMaterial,
  type CameraSpec,
  type HardwareModel,
} from "./core";
import { mouseButtonPoint, mouseOutline, mouseSurface } from "./shapes";

const BLUE = 0x47e8d7;
const SENSOR_RED = 0xff3355;
const SCALE = 2.0;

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
function buttonPatch(u0: number, u1: number, v0: number, v1: number, segU = 36, segV = 30): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= segV; j += 1) {
    for (let i = 0; i <= segU; i += 1) {
      const u = u0 + ((u1 - u0) * i) / segU;
      const v = v0 + ((v1 - v0) * j) / segV;
      const [x, y, z] = mouseButtonPoint(u, v, 1);
      positions.push(x, y + 0.025, z);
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

export class MouseModel implements HardwareModel {
  readonly root = new THREE.Group();
  readonly environment = new THREE.Group();
  readonly anchors: THREE.Object3D[] = [];
  readonly camera: CameraSpec = { distance: 16.5, elevation: 0.92, targetY: 0.3, fov: 32 };
  readonly floorY = -0.34;

  private readonly rig = new ExplodeRig();
  private readonly body = new THREE.Group();
  private readonly circuit = new THREE.Group();
  private readonly wheelSpin = new THREE.Group();
  private readonly shellMaterial = plasticMaterial(0x172836, {
    metalness: 0.18,
    roughness: 0.72,
    clearcoat: 0.08,
    clearcoatRoughness: 0.12,
    side: THREE.DoubleSide,
  });
  private readonly buttonMaterial = plasticMaterial(0x2c4256, {
    metalness: 0.18,
    roughness: 0.65,
    clearcoat: 0.08,
    side: THREE.DoubleSide,
  });
  private readonly rim = metalMaterial(0x74869b, 0.48);
  private readonly sensorGlow = glowMaterial(SENSOR_RED);
  private readonly shadow = contactShadow(7.5, 7.5);

  constructor() {
    this.shadow.position.y = this.floorY + 0.004;
    this.environment.add(this.shadow);
    this.build();
  }

  setExplode(amount: number): void {
    this.rig.apply(amount);
    this.circuit.visible = amount > 0.12;
    this.root.position.y = -amount * 2.7;
  }

  update(_time: number, _delta: number, explode: number): void {
    this.body.rotation.y = 0.62;
    this.wheelSpin.rotation.x = explode * 1.4;

  }

  private build(): void {
    this.body.scale.setScalar(SCALE);
    this.body.rotation.y = 0.62;
    this.root.add(this.body);

    const layer = (): THREE.Group => {
      const group = new THREE.Group();
      this.body.add(group);
      return group;
    };
    const baseLayer = layer();
    const pcbLayer = this.circuit;
    this.body.add(pcbLayer);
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
        emissiveIntensity: 0.18,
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
      const microSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.3), steel);
      microSwitch.position.set(side * 0.45, 0.2, -0.9);
      pcbLayer.add(microSwitch);
      const button = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.16), glowMaterial(BLUE));
      button.position.set(side * 0.45, 0.32, -0.9);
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
    shellLayer.add(new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 180, 0.012, 6, true), this.rim));

    // --- click buttons ---------------------------------------------------------
    const ranges: Array<[number, number]> = [[-0.96, -0.14], [0.14, 0.96]];
    for (const [u0, u1] of ranges) {
      const geometry = buttonPatch(u0, u1, -0.93, -0.12);
      const patch = new THREE.Mesh(geometry, this.buttonMaterial);

      buttonLayer.add(patch);
    }
    const buttonAnchor = new THREE.Object3D();
    buttonAnchor.position.set(...mouseButtonPoint(-0.55, -0.55));
    buttonLayer.add(buttonAnchor);

    // Two curved inlays follow the palm profile on the same shell throughout.
    const ice = glowMaterial(BLUE);
    for (const sign of [-1, 1]) {
      const rail = [0, .13, .29, .45, .62, .75].map((v, i) =>
        new THREE.Vector3(...mouseButtonPoint(sign * (.88 - i * .11), v, 1.015)));
      shellLayer.add(new THREE.Mesh(new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(rail), 32, .014, 6, false), ice));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.19, .014, 6, 32), ice);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = sign * .102;
      this.wheelSpin.add(ring);
    }
    const palm = new THREE.Object3D();
    palm.position.set(...mouseButtonPoint(.56, .38));
    shellLayer.add(palm);
    this.anchors.push(buttonAnchor, palm, wheelAnchor, sensorAnchor, battery, base);

    this.rig.add(pcbLayer, [-0.48, 0.86, 0.26]);
    this.rig.add(battery, [.55, .38, .38], { delay: .35 });
    this.rig.add(wheelLayer, [0, 1.48, -.45], { delay: 0.1 });
    this.rig.add(shellLayer, [0.48, 2.42, 0.36], { delay: 0.15, rotate: [-0.32, 0, 0] });
    this.rig.add(buttonLayer, [-.28, 2.95, -.4], { delay: 0.25, rotate: [-0.08, 0, 0] });
    this.setExplode(0);
  }
}
