import * as THREE from 'three';
import { HatId } from './types';

export interface HatVisualRig {
  hatId: HatId;
  root: THREE.Group;
  propeller?: THREE.Object3D;
  leftEar?: THREE.Object3D;
  rightEar?: THREE.Object3D;
  poofGroup?: THREE.Object3D;
  floatGroup?: THREE.Object3D;
  orbitGroup?: THREE.Object3D;
  sparkleGroup?: THREE.Object3D;
  floatBaseY: number;
  animPhase: number;
}

function makeMat(
  color: string,
  opts?: {
    roughness?: number;
    metalness?: number;
    emissive?: string;
    emissiveIntensity?: number;
  },
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts?.roughness ?? 0.28,
    metalness: opts?.metalness ?? 0.08,
    emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    envMapIntensity: 1.25,
  });
}

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((n) => {
    if (n instanceof THREE.Mesh) {
      n.castShadow = true;
      n.receiveShadow = true;
    }
  });
}

export function createHatVisual(hatId: HatId): HatVisualRig | null {
  if (hatId === 'none') return null;

  const root = new THREE.Group();
  root.name = `CustomHat_${hatId}`;
  const rig: HatVisualRig = {
    hatId,
    root,
    floatBaseY: 0,
    animPhase: 0,
  };

  if (hatId === 'party_hat') {
    const coneMat = makeMat('#ff5d6c', { roughness: 0.30 });
    const stripeGold = makeMat('#ffe066', { roughness: 0.22, metalness: 0.18 });
    const stripeSky = makeMat('#38bdf8', { roughness: 0.24, metalness: 0.12 });
    const rimMat = makeMat('#fffdf7', { roughness: 0.36 });
    const pomMat = makeMat('#ffca28', { roughness: 0.42, emissive: '#ffca28', emissiveIntensity: 0.18 });

    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.285, 0.58, 32), coneMat);
    cone.position.y = 0.29;
    root.add(cone);

    // Crisp festive ribbon bands around the cone
    const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.024, 14, 36), stripeGold);
    band1.rotation.x = Math.PI / 2;
    band1.position.y = 0.15;
    root.add(band1);

    const band2 = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.021, 14, 32), stripeSky);
    band2.rotation.x = Math.PI / 2;
    band2.position.y = 0.31;
    root.add(band2);

    // Scalloped base rim with cute festive pom-beads
    const baseRim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.036, 16, 36), rimMat);
    baseRim.rotation.x = Math.PI / 2;
    baseRim.position.y = 0.02;
    root.add(baseRim);

    const beadGeo = new THREE.SphereGeometry(0.038, 14, 12);
    const beadColors = [stripeGold, stripeSky, makeMat('#10d998'), makeMat('#a855f7')];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const bead = new THREE.Mesh(beadGeo, beadColors[i % beadColors.length]);
      bead.position.set(Math.cos(ang) * 0.295, 0.02, Math.sin(ang) * 0.295);
      root.add(bead);
    }

    // Fluffy golden pom-pom on top
    const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.098, 2), pomMat);
    pom.position.y = 0.60;
    root.add(pom);

    // Slight playful tilt
    root.rotation.z = -0.08;
    enableShadows(root);
    return rig;
  }

  if (hatId === 'propeller_cap') {
    const panelColors = ['#ff5d6c', '#ffca28', '#10d998', '#29b6f6'];
    const rimMat = makeMat('#ffffff', { roughness: 0.28 });
    const billMat = makeMat('#ff4757', { roughness: 0.26 });
    const chromeMat = makeMat('#f1f5f9', { roughness: 0.14, metalness: 0.85 });
    const bladeMat = makeMat('#ffe066', {
      roughness: 0.20,
      metalness: 0.18,
      emissive: '#ffca28',
      emissiveIntensity: 0.16,
    });
    const tipMat = makeMat('#ff5d6c', { roughness: 0.22 });

    // 4 vibrant Clean Vector dome panels
    for (let i = 0; i < 4; i++) {
      const panelGeo = new THREE.SphereGeometry(
        0.335,
        16,
        16,
        i * (Math.PI / 2),
        Math.PI / 2 + 0.02,
        0,
        Math.PI * 0.52,
      );
      const panel = new THREE.Mesh(panelGeo, makeMat(panelColors[i], { roughness: 0.28 }));
      panel.scale.set(1.0, 0.86, 1.0);
      panel.position.y = -0.02;
      root.add(panel);
    }

    // Crisp white cap trim band
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.032, 14, 36), rimMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.0;
    root.add(band);

    // Sculpted front cap visor bill (+Z is forward on climber head)
    const bill = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.042, 24, 1, false, -Math.PI * 0.45, Math.PI * 0.9), billMat);
    bill.scale.set(1.02, 1.0, 1.32);
    bill.position.set(0, 0.01, 0.20);
    bill.rotation.x = 0.12;
    root.add(bill);

    // Chrome top button & shaft
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), chromeMat);
    button.scale.set(1, 0.65, 1);
    button.position.y = 0.28;
    root.add(button);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.11, 14), chromeMat);
    stem.position.y = 0.34;
    root.add(stem);

    // Spinning 2-blade propeller hub
    const propGroup = new THREE.Group();
    propGroup.position.y = 0.40;
    const hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 12), tipMat);
    propGroup.add(hubCap);

    const bladeGeo = new THREE.CapsuleGeometry(0.036, 0.22, 8, 16);
    bladeGeo.rotateZ(Math.PI / 2);

    const leftBlade = new THREE.Mesh(bladeGeo, bladeMat);
    leftBlade.scale.set(1, 0.32, 1.25);
    leftBlade.position.x = -0.16;
    leftBlade.rotation.x = 0.24;
    propGroup.add(leftBlade);

    const rightBlade = new THREE.Mesh(bladeGeo, bladeMat);
    rightBlade.scale.set(1, 0.32, 1.25);
    rightBlade.position.x = 0.16;
    rightBlade.rotation.x = -0.24;
    propGroup.add(rightBlade);

    const tipGeo = new THREE.SphereGeometry(0.042, 12, 10);
    const tipL = new THREE.Mesh(tipGeo, tipMat);
    tipL.scale.set(1.0, 0.38, 1.15);
    tipL.position.x = -0.29;
    propGroup.add(tipL);

    const tipR = new THREE.Mesh(tipGeo, tipMat);
    tipR.scale.set(1.0, 0.38, 1.15);
    tipR.position.x = 0.29;
    propGroup.add(tipR);

    root.add(propGroup);
    rig.propeller = propGroup;

    enableShadows(root);
    return rig;
  }

  if (hatId === 'bunny_ears') {
    const bandMat = makeMat('#ff6b9d', { roughness: 0.28 });
    const whiteMat = makeMat('#fffdf9', { roughness: 0.34 });
    const innerPinkMat = makeMat('#ff9ec4', { roughness: 0.36 });
    const bowGoldMat = makeMat('#ffe066', { roughness: 0.22, metalness: 0.2 });

    // Snug pastel headband arch
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 16, 36, Math.PI), bandMat);
    headband.position.y = -0.18;
    root.add(headband);

    // Cute center bow knot
    const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), bowGoldMat);
    bowCenter.position.set(0, 0.14, 0.12);
    root.add(bowCenter);

    const buildEar = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.155, 0.09, 0.0);

      const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.32, 12, 20), whiteMat);
      outer.scale.set(0.88, 1.0, 0.56);
      outer.position.y = 0.24;
      pivot.add(outer);

      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.24, 10, 16), innerPinkMat);
      inner.scale.set(0.86, 1.0, 0.42);
      inner.position.set(0, 0.24, 0.032);
      pivot.add(inner);

      // Cute playful asymmetry: right ear tips forward slightly
      if (side === 1) {
        pivot.rotation.z = -0.18;
        pivot.rotation.x = 0.22;
      } else {
        pivot.rotation.z = 0.14;
        pivot.rotation.x = -0.05;
      }
      return pivot;
    };

    const leftEar = buildEar(-1);
    const rightEar = buildEar(1);
    root.add(leftEar, rightEar);
    rig.leftEar = leftEar;
    rig.rightEar = rightEar;

    enableShadows(root);
    return rig;
  }

  if (hatId === 'chef_hat') {
    const whiteMat = makeMat('#ffffff', { roughness: 0.34 });
    const creamMat = makeMat('#f6f8fc', { roughness: 0.38 });
    const stripeMat = makeMat('#ff5d6c', { roughness: 0.28 });

    // Structured cylindrical chef toque band
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.265, 0.22, 32), creamMat);
    band.position.y = 0.11;
    root.add(band);

    // Red chef trim stripe
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.272, 0.022, 14, 36), stripeMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.035;
    root.add(trim);

    // Puffy multi-lobed cloud poof crown
    const poofGroup = new THREE.Group();
    poofGroup.position.y = 0.24;

    const centerPoof = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 18), whiteMat);
    centerPoof.scale.set(1.05, 0.92, 1.05);
    centerPoof.position.y = 0.14;
    poofGroup.add(centerPoof);

    const lobeGeo = new THREE.SphereGeometry(0.165, 20, 16);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const lobe = new THREE.Mesh(lobeGeo, whiteMat);
      lobe.position.set(Math.cos(ang) * 0.20, 0.11 + (i % 2) * 0.03, Math.sin(ang) * 0.20);
      poofGroup.add(lobe);
    }

    root.add(poofGroup);
    rig.poofGroup = poofGroup;

    enableShadows(root);
    return rig;
  }

  if (hatId === 'star_halo') {
    const goldMat = makeMat('#ffe066', {
      roughness: 0.16,
      metalness: 0.65,
      emissive: '#ffca28',
      emissiveIntensity: 0.65,
    });
    const violetMat = makeMat('#a855f7', {
      roughness: 0.18,
      metalness: 0.35,
      emissive: '#a855f7',
      emissiveIntensity: 0.72,
    });
    const starMat = makeMat('#fff7c2', {
      roughness: 0.12,
      metalness: 0.3,
      emissive: '#ffe066',
      emissiveIntensity: 0.9,
    });

    const floatGroup = new THREE.Group();
    floatGroup.position.y = 0.24;

    // Outer radiant golden halo
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.036, 18, 48), goldMat);
    outerRing.rotation.x = Math.PI / 2;
    floatGroup.add(outerRing);

    // Inner glowing violet ring
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.018, 14, 40), violetMat);
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.025;
    floatGroup.add(innerRing);

    // Orbiting 3D sparkling stars around the halo
    const orbitGroup = new THREE.Group();
    const starGeo = new THREE.OctahedronGeometry(0.072, 0);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const star = new THREE.Mesh(starGeo, i % 2 === 0 ? starMat : violetMat);
      star.scale.set(1, 1.35, 1);
      star.position.set(Math.cos(ang) * 0.42, 0.05 + (i % 2) * 0.04, Math.sin(ang) * 0.42);
      orbitGroup.add(star);
    }
    floatGroup.add(orbitGroup);

    root.add(floatGroup);
    rig.floatGroup = floatGroup;
    rig.orbitGroup = orbitGroup;
    rig.floatBaseY = 0.24;

    enableShadows(root);
    return rig;
  }

  if (hatId === 'sunburst_visor') {
    const whiteMat = makeMat('#fffdf7', { roughness: 0.24, metalness: 0.12 });
    const goldMat = makeMat('#ffca28', {
      roughness: 0.16,
      metalness: 0.78,
      emissive: '#f59e0b',
      emissiveIntensity: 0.35,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: '#ff7b29',
      roughness: 0.08,
      metalness: 0.72,
      emissive: '#ff9f1c',
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 1.5,
    });
    const coreMat = makeMat('#fff7b2', {
      roughness: 0.1,
      metalness: 0.3,
      emissive: '#ffe066',
      emissiveIntensity: 0.95,
    });

    // Sleek athletic white-and-gold open-top visor headband
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.052, 16, 40), whiteMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.02;
    root.add(band);

    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.018, 12, 40), goldMat);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 0.058;
    root.add(goldRim);

    // Curved iridescent solar visor shield (+Z forward)
    const visorGeo = new THREE.CylinderGeometry(0.34, 0.38, 0.065, 32, 1, false, -Math.PI * 0.44, Math.PI * 0.88);
    const visor = new THREE.Mesh(visorGeo, lensMat);
    visor.scale.set(1.04, 1.0, 1.38);
    visor.position.set(0, 0.015, 0.14);
    visor.rotation.x = 0.16;
    root.add(visor);

    // Radiant 9-ray golden sunburst crest rising from the brow
    const rayGroup = new THREE.Group();
    rayGroup.position.set(0, 0.08, 0.25);
    const sunCore = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 16), coreMat);
    sunCore.scale.set(1.1, 1.1, 0.55);
    rayGroup.add(sunCore);

    const rayGeo = new THREE.ConeGeometry(0.036, 0.22, 12);
    for (let i = 0; i < 9; i++) {
      const ang = -Math.PI * 0.46 + (i / 8) * Math.PI * 0.92;
      const isLong = i % 2 === 0;
      const ray = new THREE.Mesh(rayGeo, isLong ? goldMat : coreMat);
      const len = isLong ? 0.175 : 0.135;
      ray.scale.set(isLong ? 1.0 : 0.8, isLong ? 1.08 : 0.78, 0.65);
      ray.position.set(Math.sin(ang) * len, Math.cos(ang) * len, 0);
      ray.rotation.z = -ang;
      rayGroup.add(ray);
    }
    root.add(rayGroup);
    rig.sparkleGroup = rayGroup;

    enableShadows(root);
    return rig;
  }

  if (hatId === 'storm_cloud_cap') {
    const darkCloudMat = makeMat('#3b4c7a', { roughness: 0.46, metalness: 0.06 });
    const midCloudMat = makeMat('#64748b', { roughness: 0.40, metalness: 0.05 });
    const topCloudMat = makeMat('#cbd5e1', { roughness: 0.34, metalness: 0.08 });
    const boltMat = makeMat('#ffe066', {
      roughness: 0.12,
      metalness: 0.25,
      emissive: '#38bdf8',
      emissiveIntensity: 1.05,
    });
    const sparkMat = makeMat('#7dd3fc', {
      roughness: 0.12,
      metalness: 0.2,
      emissive: '#38bdf8',
      emissiveIntensity: 0.95,
    });

    // Snug indigo storm headband
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.036, 14, 36), darkCloudMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.01;
    root.add(rim);

    // Sculpted multi-lobed billowing thunderhead cloud
    const poofGroup = new THREE.Group();
    poofGroup.position.y = 0.18;

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 18), midCloudMat);
    core.scale.set(1.22, 0.82, 1.08);
    core.position.y = 0.08;
    poofGroup.add(core);

    const puffSpecs: Array<[number, number, number, number, THREE.Material]> = [
      [-0.24, 0.04, 0.08, 0.17, darkCloudMat],
      [0.24, 0.05, 0.06, 0.175, darkCloudMat],
      [0.0, 0.21, -0.02, 0.20, topCloudMat],
      [-0.16, 0.17, -0.10, 0.165, topCloudMat],
      [0.17, 0.16, -0.09, 0.16, topCloudMat],
      [0.0, 0.06, 0.22, 0.16, midCloudMat],
      [0.0, 0.05, -0.22, 0.165, darkCloudMat],
    ];
    for (const [px, py, pz, r, mat] of puffSpecs) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
      puff.position.set(px, py, pz);
      poofGroup.add(puff);
    }
    root.add(poofGroup);
    rig.poofGroup = poofGroup;

    // Crackling 3D zigzag lightning bolt + orbiting electric sparks
    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 0.24;

    const boltGroup = new THREE.Group();
    boltGroup.position.set(0.30, 0.02, 0.18);
    const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.17, 0.036), boltMat);
    seg1.position.set(0, 0.07, 0);
    seg1.rotation.z = -0.34;
    const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.15, 0.036), boltMat);
    seg2.position.set(0.02, -0.04, 0);
    seg2.rotation.z = 0.42;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.12, 8), boltMat);
    tip.position.set(-0.01, -0.14, 0);
    tip.rotation.z = Math.PI + 0.22;
    boltGroup.add(seg1, seg2, tip);
    orbitGroup.add(boltGroup);

    const sparkGeo = new THREE.OctahedronGeometry(0.042, 0);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.5;
      const sp = new THREE.Mesh(sparkGeo, i % 2 === 0 ? sparkMat : boltMat);
      sp.position.set(Math.cos(ang) * 0.42, (i % 2) * 0.08 - 0.04, Math.sin(ang) * 0.42);
      orbitGroup.add(sp);
    }
    root.add(orbitGroup);
    rig.orbitGroup = orbitGroup;

    enableShadows(root);
    return rig;
  }

  if (hatId === 'comet_tiara') {
    const silverMat = makeMat('#e2e8f0', { roughness: 0.14, metalness: 0.88 });
    const crystalCyanMat = makeMat('#38bdf8', {
      roughness: 0.08,
      metalness: 0.35,
      emissive: '#38bdf8',
      emissiveIntensity: 0.72,
    });
    const crystalVioletMat = makeMat('#c084fc', {
      roughness: 0.10,
      metalness: 0.35,
      emissive: '#a855f7',
      emissiveIntensity: 0.68,
    });
    const starGoldMat = makeMat('#fff7b2', {
      roughness: 0.10,
      metalness: 0.4,
      emissive: '#ffe066',
      emissiveIntensity: 0.95,
    });

    // Sculpted silver crescent tiara band
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 16, 44, Math.PI * 1.45), silverMat);
    arch.rotation.x = Math.PI / 2;
    arch.rotation.z = -Math.PI * 0.225;
    arch.position.y = 0.04;
    root.add(arch);

    // Delicate forward tiara crown crest arches
    for (let i = -2; i <= 2; i++) {
      const ang = i * 0.34;
      const spireH = 0.16 + (2 - Math.abs(i)) * 0.085;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.032, spireH, 12), silverMat);
      spire.position.set(Math.sin(ang) * 0.31, 0.05 + spireH * 0.5, Math.cos(ang) * 0.31);
      spire.rotation.x = 0.18;
      root.add(spire);

      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(i === 0 ? 0.068 : 0.042, 0),
        i === 0 ? starGoldMat : i % 2 === 0 ? crystalVioletMat : crystalCyanMat,
      );
      gem.scale.set(1, 1.35, 0.75);
      gem.position.set(Math.sin(ang) * 0.325, 0.08 + spireH, Math.cos(ang) * 0.325);
      root.add(gem);
    }

    // Sweeping glowing comet-tail ribbon & orbiting stardust gems
    const floatGroup = new THREE.Group();
    floatGroup.position.y = 0.28;
    const tailArc = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.022, 12, 40, Math.PI * 1.35), crystalCyanMat);
    tailArc.rotation.x = Math.PI / 2 - 0.18;
    tailArc.rotation.z = 0.4;
    floatGroup.add(tailArc);

    const orbitGroup = new THREE.Group();
    const cometCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), starGoldMat);
    cometCore.position.set(0.39, 0.06, 0);
    orbitGroup.add(cometCore);
    for (let i = 1; i <= 5; i++) {
      const a = -i * 0.32;
      const dot = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.046 - i * 0.006, 0),
        i % 2 === 0 ? crystalVioletMat : crystalCyanMat,
      );
      dot.position.set(Math.cos(a) * 0.39, 0.06 - i * 0.015, Math.sin(a) * 0.39);
      orbitGroup.add(dot);
    }
    floatGroup.add(orbitGroup);
    root.add(floatGroup);
    rig.floatGroup = floatGroup;
    rig.orbitGroup = orbitGroup;
    rig.floatBaseY = 0.28;

    enableShadows(root);
    return rig;
  }

  if (hatId === 'golden_compass_helm') {
    const cobaltMat = makeMat('#1d4ed8', { roughness: 0.24, metalness: 0.45 });
    const brassMat = makeMat('#ffca28', {
      roughness: 0.16,
      metalness: 0.86,
      emissive: '#d97706',
      emissiveIntensity: 0.22,
    });
    const lensMat = makeMat('#38bdf8', {
      roughness: 0.08,
      metalness: 0.4,
      emissive: '#38bdf8',
      emissiveIntensity: 0.55,
    });
    const wingMat = makeMat('#fffdf7', { roughness: 0.24, metalness: 0.22 });
    const rubyMat = makeMat('#ff2e63', {
      roughness: 0.1,
      metalness: 0.3,
      emissive: '#ff2e63',
      emissiveIntensity: 0.78,
    });

    // Sculpted skyfarer cobalt dome + gilded brass rim
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.34, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.56), cobaltMat);
    dome.scale.set(1.0, 0.92, 1.04);
    dome.position.y = -0.02;
    root.add(dome);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.036, 16, 40), brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.0;
    root.add(rim);

    // Twin aviator goggles on the front brow
    for (const sx of [-0.115, 0.115]) {
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.022, 12, 24), brassMat);
      frame.position.set(sx, 0.11, 0.31);
      frame.rotation.y = sx > 0 ? 0.22 : -0.22;
      root.add(frame);

      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.076, 20), lensMat);
      glass.position.set(sx, 0.11, 0.318);
      glass.rotation.y = sx > 0 ? 0.22 : -0.22;
      root.add(glass);
    }

    // Swept sculpted skyfarer wings on both sides of the helm
    for (const side of [-1, 1] as const) {
      const wingGrp = new THREE.Group();
      wingGrp.position.set(side * 0.34, 0.12, -0.02);
      for (let f = 0; f < 3; f++) {
        const feather = new THREE.Mesh(new THREE.CapsuleGeometry(0.034 - f * 0.004, 0.20 - f * 0.03, 8, 14), wingMat);
        feather.scale.set(0.5, 1.0, 1.25);
        feather.position.set(side * (0.04 + f * 0.01), 0.06 - f * 0.055, -0.08 - f * 0.04);
        feather.rotation.z = side * (-0.95 - f * 0.12);
        feather.rotation.x = -0.45;
        wingGrp.add(feather);
      }
      root.add(wingGrp);
    }

    // Spinning cardinal Golden Compass Rose mounted on top
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.09, 16), brassMat);
    ped.position.y = 0.31;
    root.add(ped);

    const compassRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 14, 32), brassMat);
    compassRing.rotation.x = Math.PI / 2;
    compassRing.position.y = 0.36;
    root.add(compassRing);

    const compassNeedle = new THREE.Group();
    compassNeedle.position.y = 0.37;
    const northPtr = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.21, 8), rubyMat);
    northPtr.rotation.x = Math.PI / 2;
    northPtr.position.z = 0.105;
    const southPtr = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.19, 8), wingMat);
    southPtr.rotation.x = -Math.PI / 2;
    southPtr.position.z = -0.095;
    const eastPtr = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.14, 8), brassMat);
    eastPtr.rotation.z = -Math.PI / 2;
    eastPtr.position.x = 0.07;
    const westPtr = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.14, 8), brassMat);
    westPtr.rotation.z = Math.PI / 2;
    westPtr.position.x = -0.07;
    const centerPin = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 12), brassMat);
    compassNeedle.add(northPtr, southPtr, eastPtr, westPtr, centerPin);
    root.add(compassNeedle);
    rig.propeller = compassNeedle;

    enableShadows(root);
    return rig;
  }

  // 'royal_crown'
  const goldMat = makeMat('#ffca28', {
    roughness: 0.16,
    metalness: 0.82,
    emissive: '#f59e0b',
    emissiveIntensity: 0.22,
  });
  const velvetMat = makeMat('#c81d4e', { roughness: 0.62, metalness: 0.04 });
  const gemMats = [
    makeMat('#ff2e63', { roughness: 0.08, metalness: 0.25, emissive: '#ff2e63', emissiveIntensity: 0.45 }),
    makeMat('#38bdf8', { roughness: 0.08, metalness: 0.25, emissive: '#38bdf8', emissiveIntensity: 0.45 }),
    makeMat('#10d998', { roughness: 0.08, metalness: 0.25, emissive: '#10d998', emissiveIntensity: 0.45 }),
  ];
  const sparkleMat = makeMat('#fff9db', {
    roughness: 0.1,
    metalness: 0.2,
    emissive: '#ffe066',
    emissiveIntensity: 1.0,
  });

  // Base crown circlet & rolled rim
  const circlet = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.285, 0.20, 32), goldMat);
  circlet.position.y = 0.10;
  root.add(circlet);

  const bottomRim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.032, 16, 36), goldMat);
  bottomRim.rotation.x = Math.PI / 2;
  bottomRim.position.y = 0.015;
  root.add(bottomRim);

  // Plush royal velvet interior dome
  const cushion = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), velvetMat);
  cushion.scale.set(1, 0.85, 1);
  cushion.position.y = 0.11;
  root.add(cushion);

  // 5 sculpted golden crown points with royal orb tips & embedded jewels
  const prongGeo = new THREE.ConeGeometry(0.082, 0.21, 16);
  const orbGeo = new THREE.SphereGeometry(0.042, 14, 12);
  const gemGeo = new THREE.OctahedronGeometry(0.048, 0);
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const prong = new THREE.Mesh(prongGeo, goldMat);
    prong.position.set(Math.cos(ang) * 0.275, 0.27, Math.sin(ang) * 0.275);
    prong.rotation.z = -Math.cos(ang) * 0.16;
    prong.rotation.x = Math.sin(ang) * 0.16;
    root.add(prong);

    const orb = new THREE.Mesh(orbGeo, goldMat);
    orb.position.set(Math.cos(ang) * 0.295, 0.39, Math.sin(ang) * 0.295);
    root.add(orb);

    const gem = new THREE.Mesh(gemGeo, gemMats[i % gemMats.length]);
    gem.position.set(Math.cos(ang) * 0.315, 0.105, Math.sin(ang) * 0.315);
    gem.lookAt(Math.cos(ang) * 1.2, 0.105, Math.sin(ang) * 1.2);
    root.add(gem);
  }

  // Orbiting subtle royal sparkle diamonds above the crown
  const sparkleGroup = new THREE.Group();
  sparkleGroup.position.y = 0.44;
  const spGeo = new THREE.OctahedronGeometry(0.038, 0);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const sp = new THREE.Mesh(spGeo, sparkleMat);
    sp.position.set(Math.cos(ang) * 0.36, (i % 2) * 0.05, Math.sin(ang) * 0.36);
    sparkleGroup.add(sp);
  }
  root.add(sparkleGroup);
  rig.sparkleGroup = sparkleGroup;

  enableShadows(root);
  return rig;
}

export function animateHatVisual(
  rig: HatVisualRig,
  dt: number,
  params: {
    grounded: boolean;
    speedNorm: number;
    vy: number;
    isDashing: boolean;
    walkPhase: number;
    landingBounce: number;
  },
): void {
  rig.animPhase += dt * 3.4;

  if (rig.propeller) {
    if (rig.hatId === 'golden_compass_helm') {
      const spinSpeed = params.isDashing ? 11.0 : 2.1 + params.speedNorm * 2.4;
      rig.propeller.rotation.y += dt * spinSpeed;
    } else {
      const spinSpeed = params.isDashing
        ? 42
        : !params.grounded
          ? 28
          : 11 + params.speedNorm * 14;
      rig.propeller.rotation.y += dt * spinSpeed;
    }
  }

  if (rig.leftEar && rig.rightEar) {
    const hopLag = params.grounded
      ? Math.sin(params.walkPhase * 2) * 0.12 * params.speedNorm
      : Math.max(-0.42, Math.min(0.42, -params.vy * 0.032));
    const idleWiggle = Math.sin(rig.animPhase * 1.4) * 0.05;
    rig.leftEar.rotation.x = -0.05 + hopLag + idleWiggle;
    rig.rightEar.rotation.x = 0.22 + hopLag - idleWiggle;
    rig.leftEar.rotation.z = 0.14 + Math.abs(hopLag) * 0.25;
    rig.rightEar.rotation.z = -0.18 - Math.abs(hopLag) * 0.25;
  }

  if (rig.poofGroup) {
    const jiggle = params.landingBounce * 0.85 + Math.sin(params.walkPhase) * 0.06 * params.speedNorm;
    rig.poofGroup.rotation.z = Math.sin(rig.animPhase * 1.1) * 0.04 + jiggle * 0.35;
    const squash = 1 - Math.min(0.16, params.landingBounce * 0.45);
    rig.poofGroup.scale.set(1 + (1 - squash) * 0.5, squash, 1 + (1 - squash) * 0.5);
  }

  if (rig.floatGroup) {
    rig.floatGroup.position.y = rig.floatBaseY + Math.sin(rig.animPhase * 1.6) * 0.042;
    rig.floatGroup.rotation.z = Math.sin(rig.animPhase * 0.9) * 0.06;
  }

  if (rig.orbitGroup) {
    rig.orbitGroup.rotation.y += dt * (params.isDashing ? 4.8 : 1.9);
  }

  if (rig.sparkleGroup) {
    if (rig.hatId === 'sunburst_visor') {
      const pulse = 0.94 + Math.sin(rig.animPhase * 2.6) * 0.08;
      rig.sparkleGroup.scale.setScalar(pulse);
    } else {
      rig.sparkleGroup.rotation.y += dt * 1.5;
      rig.sparkleGroup.position.y = 0.44 + Math.sin(rig.animPhase * 1.8) * 0.035;
      const pulse = 0.86 + Math.sin(rig.animPhase * 3.2) * 0.22;
      rig.sparkleGroup.scale.setScalar(pulse);
    }
  }
}
