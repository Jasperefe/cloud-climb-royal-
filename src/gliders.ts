import * as THREE from 'three';
import { GliderId } from './types';

export interface GliderVisualRig {
  gliderId: GliderId;
  root: THREE.Group;
  wingMount: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  leftTipNode: THREE.Object3D;
  rightTipNode: THREE.Object3D;
  centerCanopy?: THREE.Object3D;
  glowMats: THREE.MeshStandardMaterial[];
  sparkleGroup?: THREE.Object3D;
  windSwirlGroup: THREE.Group;
  windSwirlRibbons: THREE.Mesh[];
  windSwirlMats: THREE.MeshBasicMaterial[];
  leftTipLocal: THREE.Vector3;
  rightTipLocal: THREE.Vector3;
  trailColors: [string, string];
  trailPalette: string[];
  windColor: string;
  windAccent: string;
  deployAmount: number; // 0 = folded neatly on back, 1 = fully deployed
  bankAngle: number;
  pitchAngle: number;
  animPhase: number;
  swirlPhase: number;
}

function makeMat(
  color: string,
  opts?: {
    roughness?: number;
    metalness?: number;
    emissive?: string;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
  },
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts?.roughness ?? 0.26,
    metalness: opts?.metalness ?? 0.12,
    emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    side: opts?.side ?? THREE.FrontSide,
    envMapIntensity: 1.3,
  });
}

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((n) => {
    if (n instanceof THREE.Mesh && !(n.material instanceof THREE.MeshBasicMaterial)) {
      n.castShadow = true;
      n.receiveShadow = true;
    }
  });
}

/**
 * Creates a sculpted feather blade mesh with rounded quill + tapered vane
 */
function createFeatherBlade(
  length: number,
  width: number,
  thickness: number,
  mat: THREE.Material,
): THREE.Mesh {
  const geo = new THREE.CapsuleGeometry(width * 0.5, Math.max(0.05, length - width), 8, 16);
  geo.rotateZ(Math.PI / 2);
  geo.scale(1, thickness / Math.max(0.02, width), 1);
  // Shift so root is at x = 0 and tip extends along +X
  geo.translate(length * 0.5, 0, 0);
  return new THREE.Mesh(geo, mat);
}

export interface GliderVfxPalette {
  trailColors: [string, string];
  trailPalette: string[];
  windColor: string;
  windAccent: string;
}

export function getGliderVfxPalette(gliderId: GliderId): GliderVfxPalette {
  switch (gliderId) {
    case 'cloud_feather':
      return {
        trailColors: ['#ffffff', '#7dd3fc'],
        trailPalette: ['#ffffff', '#bae6fd', '#7dd3fc', '#ffe066'],
        windColor: '#e0f7ff',
        windAccent: '#ffe066',
      };
    case 'aero_hang':
      return {
        trailColors: ['#38bdf8', '#0ea5e9'],
        trailPalette: ['#38bdf8', '#0ea5e9', '#7ceeff', '#ffe066'],
        windColor: '#7ceeff',
        windAccent: '#38bdf8',
      };
    case 'starlight_wings':
      return {
        trailColors: ['#a855f7', '#ec4899'],
        trailPalette: ['#a855f7', '#ec4899', '#38bdf8', '#fef08a'],
        windColor: '#d8b4fe',
        windAccent: '#f472b6',
      };
    case 'phoenix_gold':
      return {
        trailColors: ['#ffe066', '#ff7b00'],
        trailPalette: ['#ffe066', '#ff9f1c', '#ff5d00', '#ff3b5c'],
        windColor: '#ffe066',
        windAccent: '#ff7b00',
      };
    default:
      return {
        trailColors: ['#ffffff', '#7dd3fc'],
        trailPalette: ['#ffffff', '#7dd3fc', '#ffe066'],
        windColor: '#e0f7ff',
        windAccent: '#7dd3fc',
      };
  }
}

// Cached shared tapered helical wind-swirl ribbon geometries (zero per-rig geometry overhead)
let sharedWindSwirlGeos: THREE.BufferGeometry[] | null = null;

function createTaperedHelixRibbonGeo(
  radiusStart: number,
  radiusEnd: number,
  arcAngle: number,
  zStart: number,
  zEnd: number,
  maxHalfWidth: number,
  angleOffset: number,
  segments = 20,
): THREE.BufferGeometry {
  const positions = new Float32Array((segments + 1) * 2 * 3);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const ang = angleOffset + t * arcAngle;
    const r = radiusStart + (radiusEnd - radiusStart) * t;
    const z = zStart + (zEnd - zStart) * t;
    // Smooth sine-bell taper: crisp 0 at both ends, sleek arc in the middle
    const halfW = Math.sin(t * Math.PI) * maxHalfWidth;

    const cx = Math.cos(ang) * r;
    const cy = Math.sin(ang) * r;
    // Ribbon normal faces radially outward; width spans along Z & slight radial tilt for 3D readability
    const rx = Math.cos(ang) * (halfW * 0.35);
    const ry = Math.sin(ang) * (halfW * 0.35);
    const rz = halfW * 0.94;

    const v0 = i * 2 * 3;
    positions[v0] = cx + rx;
    positions[v0 + 1] = cy + ry;
    positions[v0 + 2] = z + rz;

    const v1 = (i * 2 + 1) * 3;
    positions[v1] = cx - rx;
    positions[v1 + 1] = cy - ry;
    positions[v1 + 2] = z - rz;

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function getSharedWindSwirlGeos(): THREE.BufferGeometry[] {
  if (!sharedWindSwirlGeos) {
    sharedWindSwirlGeos = [
      // Outer sweeping helical air-stream ribbon #1
      createTaperedHelixRibbonGeo(0.78, 1.32, Math.PI * 1.18, 0.12, -1.25, 0.095, 0, 18),
      // Counter-offset outer helical air-stream ribbon #2
      createTaperedHelixRibbonGeo(0.78, 1.32, Math.PI * 1.18, 0.12, -1.25, 0.095, Math.PI, 18),
      // Inner tight lift-vortex swirl ribbon #3
      createTaperedHelixRibbonGeo(0.46, 0.96, Math.PI * 1.38, -0.04, -1.52, 0.068, Math.PI * 0.5, 18),
    ];
  }
  return sharedWindSwirlGeos;
}

export function createGliderVisual(gliderId: GliderId): GliderVisualRig | null {
  if (gliderId === 'none') return null;

  const palette = getGliderVfxPalette(gliderId);

  const root = new THREE.Group();
  root.name = `GliderWings_${gliderId}`;

  const wingMount = new THREE.Group();
  root.add(wingMount);

  const leftWing = new THREE.Group();
  const rightWing = new THREE.Group();
  // Mirror left wing cleanly along X
  leftWing.position.set(-0.11, 0.04, -0.04);
  rightWing.position.set(0.11, 0.04, -0.04);
  wingMount.add(leftWing, rightWing);

  const leftTipNode = new THREE.Object3D();
  const rightTipNode = new THREE.Object3D();

  // Dynamic wind-swirl ribbon rig mounted behind the wings (fades in smoothly when deployed)
  const windSwirlGroup = new THREE.Group();
  windSwirlGroup.name = 'GliderWindSwirl';
  windSwirlGroup.position.set(0, 0.04, -0.18);
  windSwirlGroup.visible = false;
  wingMount.add(windSwirlGroup);

  const swirlGeos = getSharedWindSwirlGeos();
  const windSwirlRibbons: THREE.Mesh[] = [];
  const windSwirlMats: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < swirlGeos.length; i++) {
    const col = i === 1 ? palette.windAccent : palette.windColor;
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(swirlGeos[i], mat);
    windSwirlGroup.add(mesh);
    windSwirlRibbons.push(mesh);
    windSwirlMats.push(mat);
  }

  const glowMats: THREE.MeshStandardMaterial[] = [];

  const rig: GliderVisualRig = {
    gliderId,
    root,
    wingMount,
    leftWing,
    rightWing,
    leftTipNode,
    rightTipNode,
    glowMats,
    windSwirlGroup,
    windSwirlRibbons,
    windSwirlMats,
    leftTipLocal: new THREE.Vector3(-1.18, 0.16, -0.22),
    rightTipLocal: new THREE.Vector3(1.18, 0.16, -0.22),
    trailColors: palette.trailColors,
    trailPalette: palette.trailPalette,
    windColor: palette.windColor,
    windAccent: palette.windAccent,
    deployAmount: 0,
    bankAngle: 0,
    pitchAngle: 0,
    animPhase: 0,
    swirlPhase: 0,
  };

  if (gliderId === 'cloud_feather') {
    // Cloud Feather Wings: lush, puffy multi-layered ivory & sky-blue angel-cloud feathers
    const harnessMat = makeMat('#38bdf8', { roughness: 0.24, metalness: 0.28 });
    const goldClaspMat = makeMat('#ffe066', {
      roughness: 0.18,
      metalness: 0.72,
      emissive: '#ffca28',
      emissiveIntensity: 0.2,
    });
    const featherWhite = makeMat('#fffdf9', { roughness: 0.28, metalness: 0.04 });
    const featherSky = makeMat('#bae6fd', {
      roughness: 0.26,
      metalness: 0.08,
      emissive: '#38bdf8',
      emissiveIntensity: 0.18,
    });
    const featherTip = makeMat('#7dd3fc', {
      roughness: 0.2,
      metalness: 0.12,
      emissive: '#38bdf8',
      emissiveIntensity: 0.35,
    });
    glowMats.push(featherTip, goldClaspMat);

    // Sculpted back harness medallion
    const medallion = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.08, 24), harnessMat);
    medallion.rotation.x = Math.PI / 2;
    wingMount.add(medallion);
    const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 1), goldClaspMat);
    clasp.position.z = -0.05;
    wingMount.add(clasp);

    const buildFeatherSide = (side: -1 | 1, container: THREE.Group) => {
      const inner = new THREE.Group();
      inner.scale.x = side;
      container.add(inner);

      // Puffy cloud shoulder bolster
      const puffGeo = new THREE.SphereGeometry(0.115, 16, 12);
      for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(puffGeo, featherWhite);
        puff.position.set(0.08 + i * 0.11, 0.06 - i * 0.025, -0.02);
        puff.scale.set(1.15, 0.85, 0.75);
        inner.add(puff);
      }

      // Upper primary feathers (5 fanned long sculpted blades)
      const primarySpecs = [
        { len: 1.08, wid: 0.17, y: 0.14, z: -0.03, rz: 0.24, ry: -0.14, mat: featherWhite },
        { len: 1.18, wid: 0.175, y: 0.08, z: -0.05, rz: 0.12, ry: -0.18, mat: featherWhite },
        { len: 1.06, wid: 0.165, y: 0.0, z: -0.07, rz: -0.02, ry: -0.2, mat: featherSky },
        { len: 0.90, wid: 0.15, y: -0.08, z: -0.08, rz: -0.17, ry: -0.22, mat: featherSky },
        { len: 0.72, wid: 0.135, y: -0.16, z: -0.08, rz: -0.34, ry: -0.24, mat: featherTip },
      ];
      for (const sp of primarySpecs) {
        const blade = createFeatherBlade(sp.len, sp.wid, 0.048, sp.mat);
        blade.position.set(0.04, sp.y, sp.z);
        blade.rotation.set(0.12, sp.ry, sp.rz);
        inner.add(blade);
      }

      // Lower secondary cover feathers (4 layered shorter blades for rich 3D depth)
      for (let i = 0; i < 4; i++) {
        const cover = createFeatherBlade(0.62 - i * 0.07, 0.13, 0.042, i % 2 === 0 ? featherWhite : featherSky);
        cover.position.set(0.06, 0.06 - i * 0.065, -0.005);
        cover.rotation.set(0.16, -0.12 - i * 0.03, 0.16 - i * 0.14);
        inner.add(cover);
      }
    };

    buildFeatherSide(-1, leftWing);
    buildFeatherSide(1, rightWing);

    rig.leftTipLocal.set(-1.18, 0.20, -0.10);
    rig.rightTipLocal.set(1.18, 0.20, -0.10);
    leftTipNode.position.copy(rig.leftTipLocal);
    rightTipNode.position.copy(rig.rightTipLocal);
    leftWing.add(leftTipNode);
    rightWing.add(rightTipNode);
    enableShadows(root);
    return rig;
  }

  if (gliderId === 'aero_hang') {
    // Aero Hang-Glider: sleek Clean-Vector delta sail wing with carbon struts & glowing aero winglets
    const frameMat = makeMat('#1e2942', { roughness: 0.25, metalness: 0.72 });
    const canopyCoral = makeMat('#ff5d6c', { roughness: 0.22, metalness: 0.08 });
    const canopySky = makeMat('#29b6f6', { roughness: 0.22, metalness: 0.1 });
    const stripeWhite = makeMat('#ffffff', { roughness: 0.24, metalness: 0.06 });
    const tipGlow = makeMat('#ffe066', {
      roughness: 0.16,
      metalness: 0.3,
      emissive: '#ffca28',
      emissiveIntensity: 0.5,
    });
    glowMats.push(tipGlow);

    // Center aero keel & nose cone
    const keel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.68, 16), frameMat);
    keel.rotation.x = Math.PI / 2;
    keel.position.set(0, 0.16, -0.16);
    wingMount.add(keel);

    const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.22, 18), tipGlow);
    noseCone.rotation.x = Math.PI / 2;
    noseCone.position.set(0, 0.16, 0.22);
    wingMount.add(noseCone);

    const buildAeroSide = (side: -1 | 1, container: THREE.Group) => {
      const inner = new THREE.Group();
      inner.scale.x = side;
      container.add(inner);

      // Leading edge spar
      const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 1.28, 14), frameMat);
      spar.rotation.z = -Math.PI / 2;
      spar.rotation.y = -0.34;
      spar.position.set(0.58, 0.12, -0.14);
      inner.add(spar);

      // Sculpted delta sail panels (swept airfoil slices)
      const mainSailShape = new THREE.Shape();
      mainSailShape.moveTo(0, 0.14);
      mainSailShape.lineTo(1.24, -0.32);
      mainSailShape.lineTo(1.16, -0.56);
      mainSailShape.lineTo(0.45, -0.34);
      mainSailShape.lineTo(0, -0.44);
      mainSailShape.closePath();

      const sailGeo = new THREE.ExtrudeGeometry(mainSailShape, {
        depth: 0.028,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 3,
      });
      sailGeo.rotateX(Math.PI / 2);
      const mainSail = new THREE.Mesh(sailGeo, canopySky);
      mainSail.position.set(-0.02, 0.15, -0.06);
      inner.add(mainSail);

      // Crisp racing chevron stripe on top of sail
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.036, 0.12), stripeWhite);
      stripe.position.set(0.55, 0.155, -0.22);
      stripe.rotation.y = 0.34;
      inner.add(stripe);

      const accentPanel = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.038, 0.15), canopyCoral);
      accentPanel.position.set(0.68, 0.158, -0.32);
      accentPanel.rotation.y = 0.32;
      inner.add(accentPanel);

      // Upturned aerodynamic wingtip fin with golden glow trim
      const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.26), canopyCoral);
      winglet.position.set(1.21, 0.24, -0.38);
      winglet.rotation.z = -0.26;
      inner.add(winglet);

      const tipCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.22, 6, 12), tipGlow);
      tipCap.rotation.x = Math.PI / 2;
      tipCap.position.set(1.24, 0.33, -0.39);
      inner.add(tipCap);

      // Diagonal support strut under wing
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.62, 10), frameMat);
      strut.rotation.z = -1.25;
      strut.position.set(0.32, 0.0, -0.14);
      inner.add(strut);
    };

    buildAeroSide(-1, leftWing);
    buildAeroSide(1, rightWing);

    rig.leftTipLocal.set(-1.24, 0.33, -0.39);
    rig.rightTipLocal.set(1.24, 0.33, -0.39);
    leftTipNode.position.copy(rig.leftTipLocal);
    rightTipNode.position.copy(rig.rightTipLocal);
    leftWing.add(leftTipNode);
    rightWing.add(rightTipNode);
    enableShadows(root);
    return rig;
  }

  if (gliderId === 'starlight_wings') {
    // Starlight Wings: luminous crystalline cosmic-violet & cyan nebula vanes with floating star shards
    const coreMetal = makeMat('#312e81', { roughness: 0.16, metalness: 0.82 });
    const crystalViolet = makeMat('#a855f7', {
      roughness: 0.12,
      metalness: 0.28,
      emissive: '#9333ea',
      emissiveIntensity: 0.62,
      transparent: true,
      opacity: 0.92,
    });
    const crystalCyan = makeMat('#38bdf8', {
      roughness: 0.1,
      metalness: 0.22,
      emissive: '#0ea5e9',
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.9,
    });
    const starGold = makeMat('#fef08a', {
      roughness: 0.1,
      metalness: 0.4,
      emissive: '#ffe066',
      emissiveIntensity: 0.95,
    });
    glowMats.push(crystalViolet, crystalCyan, starGold);

    // Cosmic core ring on back
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.026, 14, 32), coreMetal);
    ring.position.set(0, 0.06, -0.04);
    wingMount.add(ring);
    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), starGold);
    coreGem.position.set(0, 0.06, -0.05);
    wingMount.add(coreGem);

    const sparkleGroup = new THREE.Group();
    sparkleGroup.position.set(0, 0.08, -0.14);
    const spGeo = new THREE.OctahedronGeometry(0.042, 0);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const sp = new THREE.Mesh(spGeo, i % 2 === 0 ? starGold : crystalCyan);
      sp.position.set(Math.cos(ang) * 0.24, Math.sin(ang) * 0.24, 0);
      sparkleGroup.add(sp);
    }
    wingMount.add(sparkleGroup);
    rig.sparkleGroup = sparkleGroup;

    const buildStarlightSide = (side: -1 | 1, container: THREE.Group) => {
      const inner = new THREE.Group();
      inner.scale.x = side;
      container.add(inner);

      // Swept metallic wing arch rib
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.024, 10, 28, Math.PI * 0.65), coreMetal);
      rib.position.set(0.45, -0.22, -0.05);
      rib.rotation.z = 0.42;
      rib.rotation.y = -0.18;
      inner.add(rib);

      // 6 faceted cosmic crystal vanes
      const vanes = [
        { len: 1.12, wid: 0.15, y: 0.22, z: -0.05, rz: 0.34, ry: -0.15, mat: crystalCyan },
        { len: 1.24, wid: 0.16, y: 0.12, z: -0.07, rz: 0.18, ry: -0.18, mat: crystalViolet },
        { len: 1.08, wid: 0.14, y: 0.02, z: -0.09, rz: 0.02, ry: -0.21, mat: crystalCyan },
        { len: 0.92, wid: 0.13, y: -0.08, z: -0.10, rz: -0.16, ry: -0.24, mat: crystalViolet },
        { len: 0.72, wid: 0.11, y: -0.18, z: -0.10, rz: -0.35, ry: -0.26, mat: crystalCyan },
      ];
      for (const v of vanes) {
        const shardGeo = new THREE.OctahedronGeometry(v.wid * 0.55, 0);
        shardGeo.scale(v.len / Math.max(0.08, v.wid * 1.1), 1.0, 0.32);
        shardGeo.translate(v.len * 0.48, 0, 0);
        const shard = new THREE.Mesh(shardGeo, v.mat);
        shard.position.set(0.06, v.y, v.z);
        shard.rotation.set(0.08, v.ry, v.rz);
        inner.add(shard);
      }

      // Floating glowing star crystal at wingtip
      const tipStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.078, 0), starGold);
      tipStar.scale.set(1.25, 1.25, 0.7);
      tipStar.position.set(1.26, 0.30, -0.26);
      inner.add(tipStar);
    };

    buildStarlightSide(-1, leftWing);
    buildStarlightSide(1, rightWing);

    rig.leftTipLocal.set(-1.26, 0.30, -0.26);
    rig.rightTipLocal.set(1.26, 0.30, -0.26);
    leftTipNode.position.copy(rig.leftTipLocal);
    rightTipNode.position.copy(rig.rightTipLocal);
    leftWing.add(leftTipNode);
    rightWing.add(rightTipNode);
    enableShadows(root);
    return rig;
  }

  // 'phoenix_gold': Radiant layered Golden Phoenix Wings with royal gold filigree & glowing coral-amber flame tips
  const goldFiligree = makeMat('#ffca28', {
    roughness: 0.14,
    metalness: 0.88,
    emissive: '#f59e0b',
    emissiveIntensity: 0.32,
  });
  const flameGold = makeMat('#ffe066', {
    roughness: 0.18,
    metalness: 0.55,
    emissive: '#ffb703',
    emissiveIntensity: 0.55,
  });
  const flameOrange = makeMat('#ff7b00', {
    roughness: 0.2,
    metalness: 0.25,
    emissive: '#ff5d00',
    emissiveIntensity: 0.65,
  });
  const flameCoral = makeMat('#ff3b5c', {
    roughness: 0.18,
    metalness: 0.18,
    emissive: '#ff2e63',
    emissiveIntensity: 0.72,
  });
  glowMats.push(flameGold, flameOrange, flameCoral);

  // Royal golden sun crest on back
  const sunCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.08, 28), goldFiligree);
  sunCrest.rotation.x = Math.PI / 2;
  sunCrest.position.set(0, 0.06, -0.04);
  wingMount.add(sunCrest);
  const rubyCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), flameCoral);
  rubyCore.position.set(0, 0.06, -0.075);
  wingMount.add(rubyCore);

  const buildPhoenixSide = (side: -1 | 1, container: THREE.Group) => {
    const inner = new THREE.Group();
    inner.scale.x = side;
    container.add(inner);

    // Sculpted golden shoulder armor arch
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.036, 12, 24, Math.PI * 0.75), goldFiligree);
    arch.position.set(0.28, -0.04, -0.02);
    arch.rotation.z = 0.52;
    arch.rotation.y = -0.15;
    inner.add(arch);

    // Outer radiant phoenix pinions (6 sweeping layered flame-gold plumes)
    const plumes = [
      { len: 1.24, wid: 0.17, y: 0.24, z: -0.04, rz: 0.34, ry: -0.14, mat: flameGold },
      { len: 1.34, wid: 0.18, y: 0.14, z: -0.06, rz: 0.20, ry: -0.18, mat: flameOrange },
      { len: 1.20, wid: 0.17, y: 0.03, z: -0.08, rz: 0.04, ry: -0.21, mat: flameCoral },
      { len: 1.02, wid: 0.15, y: -0.08, z: -0.09, rz: -0.14, ry: -0.23, mat: flameOrange },
      { len: 0.84, wid: 0.14, y: -0.19, z: -0.09, rz: -0.32, ry: -0.25, mat: flameCoral },
      { len: 0.64, wid: 0.12, y: -0.28, z: -0.08, rz: -0.50, ry: -0.26, mat: flameGold },
    ];
    for (const pl of plumes) {
      const blade = createFeatherBlade(pl.len, pl.wid, 0.046, pl.mat);
      blade.position.set(0.05, pl.y, pl.z);
      blade.rotation.set(0.12, pl.ry, pl.rz);
      inner.add(blade);
    }

    // Inner metallic gold royal covert feathers
    for (let i = 0; i < 4; i++) {
      const covert = createFeatherBlade(0.68 - i * 0.08, 0.13, 0.044, i % 2 === 0 ? goldFiligree : flameGold);
      covert.position.set(0.06, 0.10 - i * 0.075, 0.0);
      covert.rotation.set(0.16, -0.10 - i * 0.03, 0.22 - i * 0.15);
      inner.add(covert);
    }
  };

  buildPhoenixSide(-1, leftWing);
  buildPhoenixSide(1, rightWing);

  rig.leftTipLocal.set(-1.32, 0.32, -0.14);
  rig.rightTipLocal.set(1.32, 0.32, -0.14);
  leftTipNode.position.copy(rig.leftTipLocal);
  rightTipNode.position.copy(rig.rightTipLocal);
  leftWing.add(leftTipNode);
  rightWing.add(rightTipNode);
  enableShadows(root);
  return rig;
}

export function animateGliderVisual(
  rig: GliderVisualRig,
  dt: number,
  params: {
    gliding: boolean;
    grounded: boolean;
    turnRate: number;
    speedNorm: number;
    vy: number;
    isDashing: boolean;
  },
): void {
  const safeDt = Math.min(0.05, Math.max(0, dt));
  rig.animPhase += safeDt * (params.gliding ? 5.6 : 2.6);

  // Smoothly unfurl on glide deploy, fold neatly back when released or landed
  const targetDeploy = params.gliding ? 1.0 : 0.0;
  const deployRate = params.gliding ? 14.0 : 10.5;
  rig.deployAmount += (targetDeploy - rig.deployAmount) * (1 - Math.exp(-deployRate * safeDt));

  const d = rig.deployAmount;

  // Scale wings from compact folded back-ornament (0.44x) to full majestic wingspan (1.06x)
  const wingScaleX = 0.44 + d * 0.62;
  const wingScaleY = 0.56 + d * 0.48;
  const wingScaleZ = 0.52 + d * 0.52;
  rig.leftWing.scale.set(wingScaleX, wingScaleY, wingScaleZ);
  rig.rightWing.scale.set(wingScaleX, wingScaleY, wingScaleZ);

  // Folded angle: swept backward tightly along the back; Deployed angle: wide open with gentle aerodynamic flutter
  const flutter = params.gliding
    ? Math.sin(rig.animPhase * 1.65) * 0.065
    : !params.grounded
      ? Math.sin(rig.animPhase * 1.4) * 0.04
      : Math.sin(rig.animPhase * 0.9) * 0.02;

  // Sweep backward when folded (rotY ~ 0.92), spread wide when deployed (rotY ~ 0.14)
  const sweepY = (1 - d) * 0.88 + d * 0.12;
  // Folded wings droop slightly; deployed wings lift slightly with dihedral & gentle flap
  const dihedralZ = (1 - d) * -0.46 + d * (0.14 + flutter);

  rig.leftWing.rotation.y = -sweepY;
  rig.rightWing.rotation.y = sweepY;
  rig.leftWing.rotation.z = -dihedralZ;
  rig.rightWing.rotation.z = dihedralZ;

  // Dynamic aerodynamic banking & pitch tilt on the entire wing mount when gliding!
  const targetBank = params.gliding
    ? Math.max(-0.42, Math.min(0.42, -params.turnRate * 0.065 * Math.max(0.4, params.speedNorm)))
    : 0;
  const targetPitch = params.gliding
    ? 0.24 + Math.max(-0.12, Math.min(0.14, params.vy * 0.025))
    : params.isDashing
      ? 0.35
      : 0.04;

  const tiltLerp = 1 - Math.exp(-11.0 * safeDt);
  rig.bankAngle += (targetBank - rig.bankAngle) * tiltLerp;
  rig.pitchAngle += (targetPitch - rig.pitchAngle) * tiltLerp;

  rig.wingMount.rotation.z = rig.bankAngle;
  rig.wingMount.rotation.x = rig.pitchAngle;
  // Slightly lift wings when deployed so they clear the shoulders cleanly
  rig.wingMount.position.y = d * 0.12;

  // Subtle emissive shimmer boost while actively gliding
  const pulse = 0.5 + 0.5 * Math.sin(rig.animPhase * 2.2);
  for (const gm of rig.glowMats) {
    gm.emissiveIntensity = params.gliding ? 0.62 + pulse * 0.36 : 0.24 + pulse * 0.1;
  }

  if (rig.sparkleGroup) {
    rig.sparkleGroup.rotation.z += safeDt * (params.gliding ? 3.8 : 1.4);
    const spScale = 0.72 + d * 0.48;
    rig.sparkleGroup.scale.setScalar(spScale);
  }

  // Dynamic swirling wind ribbons behind & around the gliding wings
  if (d > 0.02) {
    rig.windSwirlGroup.visible = true;
    const airSpeedFactor = 1.0 + params.speedNorm * 0.75 + Math.min(0.6, Math.abs(params.vy) * 0.08);
    rig.swirlPhase += safeDt * 5.2 * airSpeedFactor;
    const swirlScale = 0.52 + d * 0.54;
    const breathe = 1.0 + Math.sin(rig.swirlPhase * 1.4) * 0.06;
    rig.windSwirlGroup.scale.set(swirlScale * breathe, swirlScale * breathe, swirlScale * (0.9 + d * 0.28));
    rig.windSwirlGroup.rotation.z = rig.swirlPhase;

    const fade = d * d;
    for (let i = 0; i < rig.windSwirlRibbons.length; i++) {
      const rib = rig.windSwirlRibbons[i];
      const mat = rig.windSwirlMats[i];
      const wave = 0.74 + 0.26 * Math.sin(rig.swirlPhase * 1.8 + i * 2.1);
      // Inner vortex spins slightly faster in reverse for rich layered air turbulence
      rib.rotation.z = i === 2 ? -rig.swirlPhase * 0.65 : Math.sin(rig.swirlPhase * 0.9 + i) * 0.18;
      rib.position.z = -0.06 - ((rig.swirlPhase * 0.14 + i * 0.33) % 0.36);
      mat.opacity = fade * (i === 2 ? 0.52 : 0.64) * wave;
    }
  } else {
    rig.windSwirlGroup.visible = false;
    for (const mat of rig.windSwirlMats) {
      mat.opacity = 0;
    }
  }
}
