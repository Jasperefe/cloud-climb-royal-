import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  ArenaId,
  BumperDef,
  ClimberEntity,
  EmoteKind,
  GliderId,
  HatId,
  JetGeyserDef,
  LevelBlueprint,
  MysteryCrateDef,
  PendulumDef,
  PlatformDef,
  PopUpPadDef,
  PowerUpDef,
  PowerUpKind,
  RainbowGateDef,
  ShockwaveEmitterDef,
  SKINS,
  StarDef,
  WindmillDef,
  WindRingDef,
} from './types';
import { ArenaTheme, getArenaTheme } from './arenas';
import {
  BlendedWeatherState,
  computeTargetWeatherState,
  createBlendedWeatherState,
  WeatherId,
} from './weather';
import { createProceduralTextures, ProceduralTextures } from './textures';
import { animateHatVisual, createHatVisual, HatVisualRig } from './hats';
import { animateGliderVisual, createGliderVisual, getGliderVfxPalette, GliderVisualRig } from './gliders';

interface GliderWingRibbon {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mat: THREE.MeshBasicMaterial;
  positions: Float32Array;
  colors: Float32Array;
  points: THREE.Vector3[];
  activeCount: number;
  fadeAlpha: number;
  sampleAccum: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  spin: number;
  baseScale: number;
  disposeMat?: boolean;
}

interface ShockRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
  riseSpeed: number;
}

interface ClimberVisual {
  root: THREE.Group;
  modelRoot: THREE.Group;
  skinId: number;
  hatId: HatId;
  hatRig: HatVisualRig | null;
  gliderId: GliderId;
  gliderRig: GliderVisualRig | null;
  leftWingRibbon: GliderWingRibbon | null;
  rightWingRibbon: GliderWingRibbon | null;
  defaultHeadParts: THREE.Object3D[];
  torso: THREE.Object3D | null;
  head: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  rightArm: THREE.Object3D | null;
  leftLeg: THREE.Object3D | null;
  rightLeg: THREE.Object3D | null;
  leftBrow: THREE.Object3D | null;
  rightBrow: THREE.Object3D | null;
  leftEyeGroup: THREE.Object3D | null;
  rightEyeGroup: THREE.Object3D | null;
  propellerBlades: THREE.Object3D | null;
  floatingHalo: THREE.Object3D | null;
  scarfUpper: THREE.Object3D | null;
  scarfLower: THREE.Object3D | null;
  leftFlame: THREE.Mesh | null;
  rightFlame: THREE.Mesh | null;
  abilityAuraRing: THREE.Mesh | null;
  abilityAuraMat: THREE.MeshBasicMaterial | null;
  feverAuraRing: THREE.Mesh | null;
  feverAuraMat: THREE.MeshBasicMaterial | null;
  shieldBubbleMesh: THREE.Mesh | null;
  wingLeft: THREE.Object3D | null;
  wingRight: THREE.Object3D | null;
  orbitCharm: THREE.Object3D | null;
  orbitAxis: 'y' | 'z';
  packGlowMats: THREE.MeshStandardMaterial[];
  contactShadow: THREE.Mesh;
  shadowOpacity: number;
  labelSprite: THREE.Sprite | null;
  // Procedural animation state
  torsoBaseY: number;
  haloBaseY: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  prevGrounded: boolean;
  prevVy: number;
  prevDashTimer: number;
  prevYaw: number;
  bankAngle: number;
  idlePhase: number;
  flailPhase: number;
  scarfWavePhase: number;
  blinkTimer: number;
  dashTrailAccum: number;
  glideTrailAccum: number;
  gliderWingTrailAccum: number;
  gliderWindRingAccum: number;
  gliderTrailColorIdx: number;
  rainbowTrailAccum: number;
  rainbowColorIdx: number;
  feverTrailAccum: number;
  zipTrailAccum: number;
  landingBounce: number;
  skinColorHex: string;
  abilityAccentHex: string;
}

export class WorldRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private textures: ProceduralTextures;
  private envTargets = new Map<ArenaId, THREE.WebGLRenderTarget>();
  private currentArenaId: ArenaId | null = null;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private skyDome: THREE.Mesh;
  private skyUniforms: {
    uTime: { value: number };
    uTopColor: { value: THREE.Color };
    uUpperColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uNadirColor: { value: THREE.Color };
    uHorizonGlow: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uStarIntensity: { value: number };
    uSunDiscIntensity: { value: number };
    uLightningFlash: { value: number };
  };
  private cloudUniforms: {
    uCloudShadow: { value: THREE.Color };
    uCloudBounce: { value: THREE.Color };
    uCloudTop: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
  };

  // Dynamic weather cycle state (Golden Hour Sunset <-> Stormy Rain Clouds <-> Starry Night Skies)
  private weatherCurrent: BlendedWeatherState = createBlendedWeatherState();
  private weatherTarget: BlendedWeatherState = createBlendedWeatherState();
  private weatherInitialized = false;
  private forcedWeather: WeatherId | null = null;
  private lightningFlash = 0;
  private lightningCooldown = 4.6;
  private lightningDoublePulse = 0;
  private onThunderCallback: ((strength: number) => void) | null = null;
  private readonly tmpLightningColor = new THREE.Color('#dbeeff');

  private levelGroup = new THREE.Group();
  private climbersGroup = new THREE.Group();
  private cloudsGroup = new THREE.Group();
  private islandsGroup = new THREE.Group();
  private skyLifeGroup = new THREE.Group();
  private atmosphereGroup = new THREE.Group();
  private particlesGroup = new THREE.Group();

  private platformMeshes = new Map<number, THREE.Group>();
  private windmillMeshes = new Map<number, THREE.Group>();
  private bumperMeshes = new Map<number, THREE.Group>();
  private starMeshes = new Map<number, THREE.Object3D>();
  private starfallLandingRings = new Map<number, THREE.Mesh>();
  private powerUpMeshes = new Map<number, THREE.Group>();
  private windRingMeshes = new Map<number, THREE.Group>();
  private geyserMeshes = new Map<number, THREE.Group>();
  private popUpPadMeshes = new Map<number, THREE.Group>();
  private pendulumMeshes = new Map<number, THREE.Group>();
  private shockwaveMeshes = new Map<number, THREE.Group>();
  private mysteryCrateMeshes = new Map<number, THREE.Group>();
  private rainbowGateMeshes = new Map<number, THREE.Group>();
  private geyserParticleAccum = 0;
  private climberVisuals = new Map<string, ClimberVisual>();
  private crownObj: THREE.Object3D | null = null;
  private crownAuraRing: THREE.Mesh | null = null;
  private crownAuraRing2: THREE.Mesh | null = null;
  private crownGlowSprite: THREE.Sprite | null = null;

  private lavaMesh: THREE.Mesh;
  private lavaUniforms: { uTime: { value: number } };
  private lavaEmberAccum = 0;

  private clouds: { obj: THREE.Object3D; radius: number; angle: number; angularSpeed: number; baseY: number; phase: number; isSea?: boolean }[] = [];
  private islands: { obj: THREE.Group; baseY: number; phase: number; amp: number }[] = [];
  private islandFlags: { mesh: THREE.Mesh; phase: number }[] = [];
  private islandSpinners: { obj: THREE.Object3D; speed: number }[] = [];
  private balloons: { obj: THREE.Group; baseY: number; radius: number; angle: number; angularSpeed: number; bobPhase: number }[] = [];
  private birds: { root: THREE.Group; leftWing: THREE.Object3D; rightWing: THREE.Object3D; centerY: number; radius: number; angle: number; speed: number; flapPhase: number }[] = [];
  private sunbeams: { mesh: THREE.Mesh; baseOpacity: number; phase: number }[] = [];
  private dustMotes: THREE.Points | null = null;
  private dustBaseOffsets: Float32Array = new Float32Array(0);
  private windStreaks: { mesh: THREE.Mesh; speed: number; baseY: number; radius: number; angle: number }[] = [];
  private rainLines: THREE.LineSegments | null = null;
  private rainOffsets: Float32Array = new Float32Array(0);
  private rainSpeeds: Float32Array = new Float32Array(0);
  private starfieldPoints: THREE.Points | null = null;
  private starfieldUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
  };

  private particles: Particle[] = [];
  private shockRings: ShockRing[] = [];
  private particleMatCache = new Map<string, THREE.MeshStandardMaterial>();
  private isMobileGpu: boolean;
  private maxParticles: number;
  private readonly tmpTipL = new THREE.Vector3();
  private readonly tmpTipR = new THREE.Vector3();
  private readonly tmpRibbonSide = new THREE.Vector3();
  private readonly tmpRibbonDir = new THREE.Vector3();
  private readonly tmpRibbonColA = new THREE.Color();
  private readonly tmpRibbonColB = new THREE.Color();
  private readonly tmpRibbonColMix = new THREE.Color();

  // Loaded GLB templates
  private climberTemplates: (THREE.Group | null)[] = [null, null, null, null, null, null];
  private climberTemplate: THREE.Group | null = null;
  private crownTemplate: THREE.Group | null = null;
  private starTemplate: THREE.Group | null = null;
  private cloudTemplate: THREE.Group | null = null;

  // Shared high-poly geometries for crisp super-3D visuals with smooth FPS
  private sharedParticleGeo = new THREE.OctahedronGeometry(0.18, 1);
  private sharedConfettiGeo = new THREE.BoxGeometry(0.22, 0.03, 0.13);
  private sharedSparkGeo = new THREE.BoxGeometry(0.09, 0.09, 0.42);
  private sharedPuffGeo = new THREE.IcosahedronGeometry(0.22, 2);
  private sharedDashRingGeo = new THREE.TorusGeometry(0.62, 0.075, 16, 40);
  private sharedFlatRingGeo = new THREE.RingGeometry(0.38, 0.62, 36);
  private sharedFlameGeo = new THREE.ConeGeometry(0.068, 0.34, 16);
  private sharedStudGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.07, 20);
  private sharedStudDomeGeo = new THREE.SphereGeometry(0.095, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  private sharedThrusterRingGeo = new THREE.TorusGeometry(0.68, 0.075, 14, 32);
  private sharedThrusterCoreGeo = new THREE.SphereGeometry(0.28, 18, 14);
  private sharedCpPillarGeo = new THREE.CylinderGeometry(0.16, 0.22, 1.85, 24);
  private sharedCpPlinthGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.22, 24);
  private sharedCpRingGeo = new THREE.TorusGeometry(1.55, 0.14, 20, 48);
  private sharedCpInnerRingGeo = new THREE.TorusGeometry(1.22, 0.048, 14, 40);
  private sharedWindmillHubGeo = new THREE.CylinderGeometry(0.45, 0.54, 0.98, 32);
  private sharedWindmillCapGeo = new THREE.SphereGeometry(0.45, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
  private sharedWindmillCollarGeo = new THREE.TorusGeometry(0.48, 0.065, 14, 36);
  private sharedWindmillTipGeo = new THREE.SphereGeometry(0.35, 24, 18);

  constructor(canvas: HTMLCanvasElement) {
    const coarsePointer =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    this.isMobileGpu =
      (coarsePointer || 'ontouchstart' in window || navigator.maxTouchPoints > 0) &&
      Math.min(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight) <= 1024;
    this.maxParticles = this.isMobileGpu ? 64 : 140;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xffd6b2, 0.0036);

    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.2, 420);
    this.camera.position.set(0, 7, 13);

    this.textures = createProceduralTextures();
    this.sharedFlatRingGeo.rotateX(-Math.PI / 2);
    // Point thruster flame cone tip downward (-Y) with base at nozzle
    this.sharedFlameGeo.rotateX(Math.PI);
    this.sharedFlameGeo.translate(0, -0.17, 0);

    // Multi-stop Dynamic Arena Sky Dome Shader uniforms
    this.skyUniforms = {
      uTime: { value: 0 },
      uTopColor: { value: new THREE.Color('#1364d6') },
      uUpperColor: { value: new THREE.Color('#3ca4f8') },
      uMidColor: { value: new THREE.Color('#86d4ff') },
      uHorizonColor: { value: new THREE.Color('#ffc484') },
      uNadirColor: { value: new THREE.Color('#ef8e5c') },
      uHorizonGlow: { value: new THREE.Color('#ffcc8a') },
      uSunColor: { value: new THREE.Color('#fff4cc') },
      uSunDir: { value: new THREE.Vector3(0.55, 0.34, -0.76).normalize() },
      uStarIntensity: { value: 0.0 },
      uSunDiscIntensity: { value: 1.0 },
      uLightningFlash: { value: 0.0 },
    };
    this.cloudUniforms = {
      uCloudShadow: { value: new THREE.Color('#dbbfdb') },
      uCloudBounce: { value: new THREE.Color('#ffcc9e') },
      uCloudTop: { value: new THREE.Color('#fffcf2') },
      uSunDir: { value: new THREE.Vector3(0.55, 0.34, -0.76).normalize() },
    };
    this.skyDome = this.createSkyDome();
    this.scene.add(this.skyDome);

    // 3-Point Stylized Dynamic Arena Lighting
    this.hemiLight = new THREE.HemisphereLight(0x82ceff, 0xf2a26b, 0.98);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffebc4, 2.3);
    this.sunLight.position.set(22, 38, 18);
    this.sunLight.castShadow = true;
    const shadowSize = this.isMobileGpu ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.radius = this.isMobileGpu ? 2.0 : 3.0;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 115;
    const d = 18.5;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.022;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Cool/contrasting rim/fill directional light to separate silhouettes cleanly
    this.rimLight = new THREE.DirectionalLight(0x74c6ff, 0.88);
    this.rimLight.position.set(-24, 16, -22);
    this.scene.add(this.rimLight);

    // Animated rising neon lava plane
    this.lavaUniforms = { uTime: { value: 0 } };
    this.lavaMesh = this.createLavaMesh();
    this.lavaMesh.visible = false;
    this.scene.add(this.lavaMesh);

    this.scene.add(this.islandsGroup);
    this.scene.add(this.cloudsGroup);
    this.scene.add(this.skyLifeGroup);
    this.scene.add(this.atmosphereGroup);
    this.scene.add(this.levelGroup);
    this.scene.add(this.climbersGroup);
    this.scene.add(this.particlesGroup);

    this.populateSkyLife();
    this.createAtmosphereParticles();
    this.applyArenaTheme('golden_cloudlands');
    this.resize();
  }

  private setupArenaIBL(theme: ArenaTheme): void {
    let rt = this.envTargets.get(theme.id);
    if (!rt) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();

      const envScene = new THREE.Scene();
      const envSkyGeo = new THREE.SphereGeometry(20, 24, 16);
      const envSkyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          uSunDir: { value: new THREE.Vector3(...theme.sunDir).normalize() },
          uHorizon: { value: new THREE.Color(theme.skyHorizon) },
          uMid: { value: new THREE.Color(theme.skyMid) },
          uTop: { value: new THREE.Color(theme.skyTop) },
          uSunCol: { value: new THREE.Color(theme.sunColor) },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uSunDir;
          uniform vec3 uHorizon;
          uniform vec3 uMid;
          uniform vec3 uTop;
          uniform vec3 uSunCol;
          varying vec3 vDir;
          void main() {
            float h = vDir.y;
            vec3 col = mix(uHorizon, uMid, smoothstep(-0.2, 0.25, h));
            col = mix(col, uTop, smoothstep(0.22, 0.85, h));
            float s = max(dot(normalize(vDir), uSunDir), 0.0);
            col += uSunCol * 1.45 * pow(s, 12.0);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      envScene.add(new THREE.Mesh(envSkyGeo, envSkyMat));

      const sunPanel = new THREE.Mesh(
        new THREE.SphereGeometry(2.8, 16, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.sunLightColor).multiplyScalar(1.85) }),
      );
      sunPanel.position.set(theme.sunDir[0] * 14, theme.sunDir[1] * 14 + 4, theme.sunDir[2] * 14);
      envScene.add(sunPanel);

      const rimPanel = new THREE.Mesh(
        new THREE.SphereGeometry(3.2, 16, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.rimLightColor).multiplyScalar(1.35) }),
      );
      rimPanel.position.set(-theme.sunDir[0] * 14, 9, -theme.sunDir[2] * 14);
      envScene.add(rimPanel);

      rt = pmrem.fromScene(envScene, 0.035);
      this.envTargets.set(theme.id, rt);

      envSkyGeo.dispose();
      envSkyMat.dispose();
      pmrem.dispose();
    }
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = 0.64;
  }

  public applyArenaTheme(arenaId: ArenaId): void {
    if (this.currentArenaId === arenaId) return;
    this.currentArenaId = arenaId;
    const theme = getArenaTheme(arenaId);

    // Sky dome colors & starfield
    this.skyUniforms.uTopColor.value.set(theme.skyTop);
    this.skyUniforms.uUpperColor.value.set(theme.skyUpper);
    this.skyUniforms.uMidColor.value.set(theme.skyMid);
    this.skyUniforms.uHorizonColor.value.set(theme.skyHorizon);
    this.skyUniforms.uNadirColor.value.set(theme.skyNadir);
    this.skyUniforms.uHorizonGlow.value.set(theme.horizonGlow);
    this.skyUniforms.uSunColor.value.set(theme.sunColor);
    this.skyUniforms.uSunDir.value.set(...theme.sunDir).normalize();
    this.skyUniforms.uStarIntensity.value = theme.starIntensity;

    // Cloud shading uniforms
    this.cloudUniforms.uCloudShadow.value.set(theme.cloudShadow);
    this.cloudUniforms.uCloudBounce.value.set(theme.cloudBounce);
    this.cloudUniforms.uCloudTop.value.set(theme.cloudTop);
    this.cloudUniforms.uSunDir.value.set(...theme.sunDir).normalize();

    // Fog
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(theme.fogColor);
      this.scene.fog.density = theme.fogDensity;
    }

    // 3-Point lighting
    this.hemiLight.color.set(theme.hemiSky);
    this.hemiLight.groundColor.set(theme.hemiGround);
    this.hemiLight.intensity = theme.hemiIntensity;
    this.sunLight.color.set(theme.sunLightColor);
    this.sunLight.intensity = theme.sunLightIntensity;
    this.rimLight.color.set(theme.rimLightColor);
    this.rimLight.intensity = theme.rimLightIntensity;

    // IBL environment reflections
    this.setupArenaIBL(theme);

    // Atmosphere dust & sunbeam tinting
    if (this.dustMotes && this.dustMotes.material instanceof THREE.PointsMaterial) {
      this.dustMotes.material.color.set(theme.dustColor);
    }
    for (const sb of this.sunbeams) {
      const mat = sb.mesh.material as THREE.MeshBasicMaterial;
      mat.color.set(theme.beamColor);
      sb.baseOpacity = 0.08 * theme.beamOpacityScale;
    }

    // Rebuild surrounding floating island architecture for this arena!
    this.populateDistantIslands(theme);
  }

  /**
   * Two-phase model loading so the game appears fast:
   *  1. The player's own climber + crown, star and clouds (what the first screen needs).
   *  2. The other climbers stream in afterwards; anyone shown with a stand-in model is
   *     re-dressed automatically as soon as their real model arrives.
   * Models are meshopt-compressed (decoded by MeshoptDecoder).
   * @param firstClimbers climber model indices to load in phase 1
   * @param onFileDone called as each phase-1 file finishes (done count, total) for the loading screen
   */
  public async loadModels(firstClimbers: number[], onFileDone?: (done: number, total: number) => void): Promise<void> {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const first = Array.from(new Set(firstClimbers.filter((i) => i >= 0 && i < 6)));
    if (!first.length) first.push(0);
    const files = [
      ...first.map((idx) => `assets/models/climber_${idx}.glb`),
      'assets/models/summit_crown.glb',
      'assets/models/star_pickup.glb',
      'assets/models/cloud_cluster.glb',
    ];
    let done = 0;
    const results = await Promise.allSettled(
      files.map((f) =>
        loader.loadAsync(f).finally(() => {
          done++;
          onFileDone?.(done, files.length);
        }),
      ),
    );

    first.forEach((modelIdx, i) => {
      const res = results[i];
      if (res.status === 'fulfilled') this.registerClimberTemplate(modelIdx, res.value.scene);
    });
    const n = first.length;
    if (results[n].status === 'fulfilled') {
      this.crownTemplate = (results[n] as PromiseFulfilledResult<{ scene: THREE.Group }>).value.scene;
      this.enableShadows(this.crownTemplate, true, false);
    }
    if (results[n + 1].status === 'fulfilled') {
      this.starTemplate = (results[n + 1] as PromiseFulfilledResult<{ scene: THREE.Group }>).value.scene;
      this.enableShadows(this.starTemplate, true, false);
    }
    if (results[n + 2].status === 'fulfilled') {
      this.cloudTemplate = (results[n + 2] as PromiseFulfilledResult<{ scene: THREE.Group }>).value.scene;
    }

    this.populateClouds();

    // Phase 2: remaining climbers in the background, one at a time to keep bandwidth for gameplay
    const rest = [0, 1, 2, 3, 4, 5].filter((i) => !first.includes(i));
    void (async () => {
      for (const modelIdx of rest) {
        try {
          const gltf = await loader.loadAsync(`assets/models/climber_${modelIdx}.glb`);
          this.registerClimberTemplate(modelIdx, gltf.scene);
          this.refreshStandInClimbers(modelIdx);
        } catch {
          // keep the stand-in model if a file fails
        }
      }
    })();
  }

  private registerClimberTemplate(modelIdx: number, scene: THREE.Group): void {
    this.climberTemplates[modelIdx] = scene;
    this.enableShadows(scene, true, true);
    if (!this.climberTemplate || modelIdx === 0) this.climberTemplate = scene;
  }

  /** Re-dress climbers that were drawn with a stand-in while their own model was still loading. */
  private refreshStandInClimbers(loadedModelIdx: number): void {
    for (const vis of this.climberVisuals.values()) {
      const skin = SKINS[vis.skinId];
      if (!skin || (skin.modelIndex ?? vis.skinId) !== loadedModelIdx) continue;
      const skinId = vis.skinId;
      vis.skinId = -1;
      this.applySkinToVisual(vis, skinId);
    }
  }

  public resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / Math.max(1, h);
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? Math.min(70, 56 + (1 - aspect) * 24) : 56;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
  }

  public setThunderCallback(cb: ((strength: number) => void) | null): void {
    this.onThunderCallback = cb;
  }

  public setForcedWeather(weather: WeatherId | null): void {
    this.forcedWeather = weather;
    this.weatherInitialized = false;
  }

  public getWeatherState(): { weather: WeatherId; rainIntensity: number } {
    return {
      weather: this.weatherCurrent.dominantWeather,
      rainIntensity: this.weatherCurrent.rainIntensity,
    };
  }

  public buildLevelMeshes(level: LevelBlueprint): void {
    this.applyArenaTheme(level.arenaId);
    this.lightningFlash = 0;
    this.lightningDoublePulse = 0;
    this.lightningCooldown = 4.2;
    this.weatherInitialized = false;
    this.updateWeatherSystem(level, 0, null, 0, true);
    this.clearGroup(this.levelGroup);
    this.platformMeshes.clear();
    this.windmillMeshes.clear();
    this.bumperMeshes.clear();
    this.starMeshes.clear();
    this.starfallLandingRings.clear();
    this.powerUpMeshes.clear();
    this.windRingMeshes.clear();
    this.geyserMeshes.clear();
    this.popUpPadMeshes.clear();
    this.pendulumMeshes.clear();
    this.shockwaveMeshes.clear();
    this.mysteryCrateMeshes.clear();
    this.rainbowGateMeshes.clear();
    this.crownObj = null;
    this.crownAuraRing = null;
    this.crownAuraRing2 = null;
    this.crownGlowSprite = null;

    // Reset active glider wingtip ribbons cleanly on stage/mode transitions
    for (const vis of this.climberVisuals.values()) {
      this.resetGliderRibbon(vis.leftWingRibbon);
      this.resetGliderRibbon(vis.rightWingRibbon);
    }

    // Platforms
    for (const p of level.platforms) {
      const grp = this.createPlatformMesh(p);
      this.levelGroup.add(grp);
      this.platformMeshes.set(p.id, grp);
    }

    // Windmills
    for (const wm of level.windmills) {
      const grp = this.createWindmillMesh(wm);
      this.levelGroup.add(grp);
      this.windmillMeshes.set(wm.id, grp);
    }

    // Bouncy Bumper Pillars
    for (const b of level.bumpers) {
      const grp = this.createBumperMesh(b);
      this.levelGroup.add(grp);
      this.bumperMeshes.set(b.id, grp);
    }

    // Stars
    for (const st of level.stars) {
      const mesh = this.createStarMesh(st);
      this.levelGroup.add(mesh);
      this.starMeshes.set(st.id, mesh);
    }

    // Playful Mid-Course Power-Up Pickups (Shield Bubble & Rainbow Speed Fizz)
    for (const pu of level.powerUps) {
      const grp = this.createPowerUpMesh(pu);
      this.levelGroup.add(grp);
      this.powerUpMeshes.set(pu.id, grp);
    }

    // Glowing Golden-Cyan Sky Zip-Rings
    for (const wr of level.windRings) {
      const grp = this.createWindRingMesh(wr);
      this.levelGroup.add(grp);
      this.windRingMeshes.set(wr.id, grp);
    }

    // Vertical Swirling Jet-Stream Geysers
    for (const g of level.geysers) {
      const grp = this.createGeyserMesh(g);
      this.levelGroup.add(grp);
      this.geyserMeshes.set(g.id, grp);
    }

    // Springy Bumper Pop-Up Pads
    for (const pad of level.popUpPads) {
      const grp = this.createPopUpPadMesh(pad);
      this.levelGroup.add(grp);
      this.popUpPadMeshes.set(pad.id, grp);
    }

    // Swinging Sky Pendulums
    for (const pd of level.pendulums) {
      const grp = this.createPendulumMesh(pd);
      this.levelGroup.add(grp);
      this.pendulumMeshes.set(pd.id, grp);
    }

    // Timed Shockwave Ring Emitters
    for (const sw of level.shockwaves) {
      const grp = this.createShockwaveMesh(sw);
      this.levelGroup.add(grp);
      this.shockwaveMeshes.set(sw.id, grp);
    }

    // Mystery Sky Crates (golden-trimmed floating reward crates!)
    for (const crate of level.mysteryCrates) {
      const grp = this.createMysteryCrateMesh(crate);
      this.levelGroup.add(grp);
      this.mysteryCrateMeshes.set(crate.id, grp);
    }

    // Rainbow Dash Gates (glowing rainbow archways between distant platforms!)
    for (const gate of level.rainbowGates) {
      const grp = this.createRainbowGateMesh(gate);
      this.levelGroup.add(grp);
      this.rainbowGateMeshes.set(gate.id, grp);
    }

    // Summit Crown with radiant aura & golden light
    this.crownObj = this.createCrownMesh();
    this.crownObj.position.set(level.crownPos.x, level.crownPos.y, level.crownPos.z);
    this.levelGroup.add(this.crownObj);

    this.lavaMesh.visible = level.lavaEnabled;
    this.lavaMesh.position.y = -6.0;
  }

  public syncClimbers(climbers: ClimberEntity[], showLabels: boolean, dt: number): void {
    const activeIds = new Set<string>();
    const safeDt = Math.min(0.05, Math.max(0, dt));
    const lerpRate = (rate: number) => 1 - Math.exp(-rate * safeDt);

    for (const c of climbers) {
      activeIds.add(c.id);
      let vis = this.climberVisuals.get(c.id);
      if (!vis) {
        vis = this.createClimberVisual(c, showLabels);
        this.climbersGroup.add(vis.root);
        this.climberVisuals.set(c.id, vis);
      }

      vis.root.visible = c.alive;
      if (!c.alive) {
        this.resetGliderRibbon(vis.leftWingRibbon);
        this.resetGliderRibbon(vis.rightWingRibbon);
        continue;
      }

      vis.root.position.set(c.x, c.y, c.z);
      vis.root.rotation.y = c.yaw;

      const speed = Math.hypot(c.vx, c.vz);
      const speedNorm = Math.min(1, speed / 8.4);
      const isDashing = c.dashTimer > 0;
      const isStunned = c.stunTimer > 0;
      const isRunning = c.grounded && speed > 0.35;

      // Advance idle, blink & mid-air flail phases
      vis.idlePhase += safeDt * 3.0;
      vis.flailPhase += safeDt * 18.0;
      vis.blinkTimer -= safeDt;
      if (vis.blinkTimer <= -0.11) {
        vis.blinkTimer = 2.6 + ((vis.idlePhase * 1.7) % 2.4);
      }
      const blinkScaleY = vis.blinkTimer < 0 ? 0.12 : 1.0;
      if (vis.leftEyeGroup && vis.rightEyeGroup) {
        vis.leftEyeGroup.scale.y = blinkScaleY;
        vis.rightEyeGroup.scale.y = blinkScaleY;
      }

      // Dynamic turn banking lean when running/steering
      let yawDelta = c.yaw - vis.prevYaw;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      const turnRate = safeDt > 0.001 ? yawDelta / safeDt : 0;
      const targetBank = isRunning || !c.grounded
        ? Math.max(-0.22, Math.min(0.22, -turnRate * 0.032 * Math.max(0.3, speedNorm)))
        : 0;
      vis.bankAngle += (targetBank - vis.bankAngle) * lerpRate(12);
      vis.modelRoot.rotation.z = vis.bankAngle;

      // ---- Squash & Stretch triggers ----
      // Jump takeoff stretch
      if (vis.prevGrounded && !c.grounded && c.vy > 1.8) {
        vis.scaleX = 0.82;
        vis.scaleY = 1.30;
        vis.scaleZ = 0.82;
      }
      // Landing impact squash + follow-through bounce + crisp dust puffs
      if (!vis.prevGrounded && c.grounded) {
        const impact = Math.min(1, Math.abs(vis.prevVy) / 14.5);
        vis.scaleY = 1 - (0.17 + impact * 0.18);
        const expand = 1 + (0.11 + impact * 0.14);
        vis.scaleX = expand;
        vis.scaleZ = expand;
        vis.landingBounce = 0.2 + impact * 0.15;
        if (c.isLocal && impact > 0.14) {
          this.spawnLandingDust(c.x, c.y + 0.05, c.z, impact);
        } else if (!c.isLocal && impact > 0.35) {
          this.spawnLandingDust(c.x, c.y + 0.05, c.z, impact * 0.55);
        }
      }
      if (vis.landingBounce > 0) {
        vis.landingBounce = Math.max(0, vis.landingBounce - safeDt);
      }

      // Dash start lunge stretch + shock-ring pulse!
      if (vis.prevDashTimer <= 0 && c.dashTimer > 0) {
        vis.scaleX = 0.84;
        vis.scaleY = 0.84;
        vis.scaleZ = 1.32;
        this.spawnDashRing(c.x, c.y + 0.72, c.z, c.yaw, vis.skinColorHex);
      }

      // Dynamic jet-dash backpack thruster glow + animated plasma flame cones
      const thrusterIntensity = isDashing
        ? 3.8
        : !c.grounded && c.vy > 0.8
          ? 2.2
          : 0.72 + Math.sin(vis.idlePhase * 2.2) * 0.2;
      for (const gm of vis.packGlowMats) {
        gm.emissiveIntensity = thrusterIntensity;
      }

      if (vis.leftFlame && vis.rightFlame) {
        const flicker = 0.85 + Math.sin(vis.flailPhase * 2.4 + c.botWobbleSeed) * 0.22;
        if (isDashing) {
          vis.leftFlame.visible = true;
          vis.rightFlame.visible = true;
          vis.leftFlame.scale.set(1.35, 2.35 * flicker, 1.35);
          vis.rightFlame.scale.set(1.35, 2.35 * flicker, 1.35);
        } else if (!c.grounded && c.vy > 1.2) {
          vis.leftFlame.visible = true;
          vis.rightFlame.visible = true;
          const jumpBoost = Math.min(1.4, c.vy / 8.5) * flicker;
          vis.leftFlame.scale.set(0.95, 1.15 * jumpBoost, 0.95);
          vis.rightFlame.scale.set(0.95, 1.15 * jumpBoost, 0.95);
        } else {
          vis.leftFlame.visible = false;
          vis.rightFlame.visible = false;
        }
      }

      // Dash trail puffs + crisp energy sparks while dashing
      if (isDashing) {
        vis.dashTrailAccum += safeDt;
        if (vis.dashTrailAccum >= 0.024) {
          vis.dashTrailAccum = 0;
          const backX = c.x - Math.sin(c.yaw) * 0.48;
          const backZ = c.z - Math.cos(c.yaw) * 0.48;
          this.spawnDashTrailPuff(backX, c.y + 0.68, backZ, vis.skinColorHex);
        }
      } else {
        vis.dashTrailAccum = 0;
      }

      // Recover squash-and-stretch smoothly with idle breathing
      const breathe = c.grounded && !isRunning && !isDashing ? Math.sin(vis.idlePhase) * 0.03 : 0;
      const targetSX = 1.0 - breathe * 0.65;
      const targetSY = 1.0 + breathe;
      const targetSZ = isDashing ? 1.20 : 1.0 - breathe * 0.65;
      const sLerp = lerpRate(15);
      vis.scaleX += (targetSX - vis.scaleX) * sLerp;
      vis.scaleY += (targetSY - vis.scaleY) * sLerp;
      vis.scaleZ += (targetSZ - vis.scaleZ) * sLerp;
      vis.modelRoot.scale.set(vis.scaleX, vis.scaleY, vis.scaleZ);

      // Soft feathered AO contact shadow smoothly fading when airborne
      const shadowMat = vis.contactShadow.material as THREE.MeshBasicMaterial;
      const targetShadowOp = c.grounded ? 0.56 : 0.0;
      vis.shadowOpacity += (targetShadowOp - vis.shadowOpacity) * lerpRate(c.grounded ? 22 : 14);
      if (vis.shadowOpacity > 0.015) {
        vis.contactShadow.visible = true;
        const squashSpread = 1.0 + Math.max(0, 1 - vis.scaleY) * 0.45;
        vis.contactShadow.scale.setScalar(squashSpread);
        shadowMat.opacity = vis.shadowOpacity;
      } else {
        vis.contactShadow.visible = false;
      }

      // ---- Procedural Articulated Pose Targets ----
      const runSin = Math.sin(c.walkPhase);
      const runCos = Math.cos(c.walkPhase);
      const aLerp = lerpRate(21);

      let targetLeftLegX = 0;
      let targetRightLegX = 0;
      let targetLeftLegZ = 0;
      let targetRightLegZ = 0;

      let targetLeftArmX = 0;
      let targetRightArmX = 0;
      let targetLeftArmZ = 0.16;
      let targetRightArmZ = -0.16;

      let targetTorsoX = 0;
      let targetTorsoY = 0;
      let targetTorsoZ = 0;
      let targetTorsoBob = 0;

      let targetHeadX = 0;
      let targetHeadY = 0;
      let targetHeadZ = 0;
      let targetBrowTilt = 0;

      if (c.finished) {
        const cheer = Math.sin(vis.idlePhase * 3.2);
        targetTorsoBob = Math.abs(cheer) * 0.14;
        targetLeftArmX = -2.45 + cheer * 0.24;
        targetRightArmX = -2.45 - cheer * 0.24;
        targetLeftArmZ = 0.26;
        targetRightArmZ = -0.26;
        targetHeadZ = cheer * 0.12;
        targetBrowTilt = -0.14;
      } else if (isStunned) {
        const flail = Math.sin(vis.flailPhase * 1.2);
        targetTorsoX = -0.36;
        targetTorsoZ = flail * 0.20;
        targetLeftArmX = -1.65 + flail * 0.42;
        targetRightArmX = -1.65 - flail * 0.42;
        targetLeftArmZ = 0.36;
        targetRightArmZ = -0.36;
        targetLeftLegX = 0.45 + flail * 0.32;
        targetRightLegX = -0.45 - flail * 0.32;
        targetHeadX = -0.24;
        targetBrowTilt = -0.24;
      } else if (isDashing) {
        targetTorsoX = 0.58;
        targetTorsoBob = -0.04;
        targetLeftArmX = 1.15;
        targetRightArmX = 1.15;
        targetLeftArmZ = 0.24;
        targetRightArmZ = -0.24;
        targetLeftLegX = 0.78;
        targetRightLegX = 0.42;
        targetHeadX = -0.36;
        targetBrowTilt = 0.32;
      } else if (c.isGliding) {
        // Cloud Glide: graceful buoyant hover with arms angled gently outward like wings
        const glideSway = Math.sin(vis.idlePhase * 2.2);
        targetTorsoX = 0.20;
        targetTorsoZ = glideSway * 0.08;
        targetLeftArmX = -0.45;
        targetRightArmX = -0.45;
        targetLeftArmZ = 1.05 + glideSway * 0.08;
        targetRightArmZ = -1.05 + glideSway * 0.08;
        targetLeftLegX = 0.26 + glideSway * 0.08;
        targetRightLegX = 0.38 - glideSway * 0.08;
        targetHeadX = -0.14;
        targetBrowTilt = -0.06;
        vis.glideTrailAccum += safeDt;
        if (vis.glideTrailAccum >= 0.065) {
          vis.glideTrailAccum = 0;
          this.spawnGlideWisp(c.x, c.y + 0.35, c.z, vis.abilityAccentHex);
        }
      } else if (!c.grounded) {
        vis.glideTrailAccum = 0;
        if (c.vy > 1.2) {
          // Expressive heroic jump-ascent pose (one knee tucked, arms reaching skyward-forward)
          targetTorsoX = 0.14;
          targetLeftArmX = -2.25;
          targetRightArmX = -1.45;
          targetLeftArmZ = 0.22;
          targetRightArmZ = -0.22;
          targetLeftLegX = -0.72;
          targetRightLegX = 0.48;
          targetHeadX = -0.16;
          targetBrowTilt = -0.14;
        } else if (c.vy > -2.2) {
          // Graceful mid-air apex poise (arms forward-up, never stiff T-pose)
          targetTorsoX = 0.05;
          targetLeftArmX = -1.35;
          targetRightArmX = -1.10;
          targetLeftArmZ = 0.28;
          targetRightArmZ = -0.28;
          targetLeftLegX = -0.38;
          targetRightLegX = 0.26;
          targetHeadX = 0.02;
          targetBrowTilt = -0.06;
        } else {
          // Energetic descent wind-flutter (arms raised overhead with gentle alternating wave)
          const flail = Math.sin(vis.flailPhase * 0.85);
          targetTorsoX = -0.10;
          targetTorsoZ = flail * 0.07;
          targetLeftArmX = -2.05 + flail * 0.34;
          targetRightArmX = -2.05 - flail * 0.34;
          targetLeftArmZ = 0.32 + flail * 0.08;
          targetRightArmZ = -0.32 + flail * 0.08;
          targetLeftLegX = flail * 0.44;
          targetRightLegX = -flail * 0.44;
          targetLeftLegZ = 0.10;
          targetRightLegZ = -0.10;
          targetHeadX = 0.15;
          targetBrowTilt = -0.16;
        }
      } else if (isRunning) {
        vis.glideTrailAccum = 0;
        // Springy, expressive athletic run cycle with snappy stride & shoulder-hip counter-twist
        const stride = Math.sin(c.walkPhase);
        const lift = Math.abs(Math.sin(c.walkPhase));
        targetLeftLegX = stride * 0.96 * speedNorm;
        targetRightLegX = -stride * 0.96 * speedNorm;
        targetLeftArmX = -stride * 0.92 * speedNorm;
        targetRightArmX = stride * 0.92 * speedNorm;
        targetLeftArmZ = 0.16 + Math.abs(runCos) * 0.10;
        targetRightArmZ = -0.16 - Math.abs(runCos) * 0.10;
        targetTorsoX = 0.22 * speedNorm;
        targetTorsoY = -stride * 0.20 * speedNorm;
        targetTorsoZ = stride * 0.075 * speedNorm;
        targetTorsoBob = lift * 0.082 * speedNorm;
        targetHeadX = -0.10 * speedNorm;
        targetHeadY = stride * 0.11 * speedNorm;
      } else {
        vis.glideTrailAccum = 0;
        const idleWave = Math.sin(vis.idlePhase);
        const idleSlow = Math.sin(vis.idlePhase * 0.52);
        targetTorsoBob = idleWave * 0.025;
        targetTorsoZ = idleSlow * 0.032;
        targetLeftArmX = idleWave * 0.08;
        targetRightArmX = -idleWave * 0.08;
        targetLeftArmZ = 0.14 + idleWave * 0.04;
        targetRightArmZ = -0.14 - idleWave * 0.04;
        targetHeadY = idleSlow * 0.16;
        targetHeadZ = idleSlow * 0.05;
      }

      // Add subtle landing knee-absorb & head nod follow-through
      if (vis.landingBounce > 0 && c.grounded) {
        const b = vis.landingBounce * 2.4;
        targetTorsoBob -= b * 0.10;
        targetTorsoX += b * 0.24;
        targetHeadX += b * 0.18;
      }

      // Playful 3D Climber Emote overlay (works in Lobby, during climbs, and on Podium!)
      if (c.emoteTimer > 0 && c.emoteKind) {
        const dur = Math.max(0.1, c.emoteDuration || 1.15);
        const ep = Math.max(0, Math.min(1, 1 - c.emoteTimer / dur));
        if (c.emoteKind === 'spin_jump') {
          vis.modelRoot.rotation.y = ep * Math.PI * 2;
          vis.modelRoot.position.y = Math.sin(ep * Math.PI) * 0.68;
          targetLeftArmX = -2.45;
          targetRightArmX = -2.45;
          targetLeftArmZ = 0.42;
          targetRightArmZ = -0.42;
          targetHeadX = -0.14;
          targetBrowTilt = -0.18;
        } else if (c.emoteKind === 'wave') {
          vis.modelRoot.rotation.y = 0;
          vis.modelRoot.position.y = Math.abs(Math.sin(ep * Math.PI * 3)) * 0.14;
          targetRightArmX = -2.65;
          targetRightArmZ = -0.35 + Math.sin(ep * Math.PI * 6) * 0.48;
          targetLeftArmX = -0.35;
          targetLeftArmZ = 0.34;
          targetHeadZ = Math.sin(ep * Math.PI * 4) * 0.16;
          targetBrowTilt = -0.15;
        } else {
          // confetti_pop celebratory hop & double fist-pump!
          vis.modelRoot.rotation.y = Math.sin(ep * Math.PI * 2) * 0.22;
          vis.modelRoot.position.y = Math.sin(ep * Math.PI) * 0.48;
          targetLeftArmX = -2.65;
          targetRightArmX = -2.65;
          targetLeftArmZ = 0.32 + Math.sin(ep * Math.PI * 4) * 0.18;
          targetRightArmZ = -0.32 - Math.sin(ep * Math.PI * 4) * 0.18;
          targetTorsoBob += 0.08;
          targetBrowTilt = -0.2;
        }
      } else {
        vis.modelRoot.rotation.y *= 1 - lerpRate(18);
        vis.modelRoot.position.y *= 1 - lerpRate(18);
      }

      if (vis.leftLeg && vis.rightLeg) {
        vis.leftLeg.rotation.x += (targetLeftLegX - vis.leftLeg.rotation.x) * aLerp;
        vis.rightLeg.rotation.x += (targetRightLegX - vis.rightLeg.rotation.x) * aLerp;
        vis.leftLeg.rotation.z += (targetLeftLegZ - vis.leftLeg.rotation.z) * aLerp;
        vis.rightLeg.rotation.z += (targetRightLegZ - vis.rightLeg.rotation.z) * aLerp;
      }
      if (vis.leftArm && vis.rightArm) {
        vis.leftArm.rotation.x += (targetLeftArmX - vis.leftArm.rotation.x) * aLerp;
        vis.rightArm.rotation.x += (targetRightArmX - vis.rightArm.rotation.x) * aLerp;
        vis.leftArm.rotation.z += (targetLeftArmZ - vis.leftArm.rotation.z) * aLerp;
        vis.rightArm.rotation.z += (targetRightArmZ - vis.rightArm.rotation.z) * aLerp;
      }
      if (vis.torso) {
        vis.torso.rotation.x += (targetTorsoX - vis.torso.rotation.x) * aLerp;
        vis.torso.rotation.y += (targetTorsoY - vis.torso.rotation.y) * aLerp;
        vis.torso.rotation.z += (targetTorsoZ - vis.torso.rotation.z) * aLerp;
        vis.torso.position.y = vis.torsoBaseY + targetTorsoBob;
      }
      if (vis.head) {
        vis.head.rotation.x += (targetHeadX - vis.head.rotation.x) * aLerp;
        vis.head.rotation.y += (targetHeadY - vis.head.rotation.y) * aLerp;
        vis.head.rotation.z += (targetHeadZ - vis.head.rotation.z) * aLerp;
      }
      if (vis.leftBrow && vis.rightBrow) {
        vis.leftBrow.rotation.z += (-targetBrowTilt - vis.leftBrow.rotation.z) * aLerp;
        vis.rightBrow.rotation.z += (targetBrowTilt - vis.rightBrow.rotation.z) * aLerp;
      }

      if (vis.propellerBlades) {
        const spinSpeed = isDashing ? 34 : !c.grounded ? 25 : 14;
        vis.propellerBlades.rotation.y += safeDt * spinSpeed;
      }

      if (vis.floatingHalo) {
        const glideLift = c.isGliding ? 0.08 : 0;
        vis.floatingHalo.position.y = vis.haloBaseY + glideLift + Math.sin(vis.idlePhase * 1.6) * 0.045;
        vis.floatingHalo.rotation.y += safeDt * 0.9;
      }

      if (vis.hatId !== c.hatId) {
        this.applyHatToVisual(vis, c.hatId);
      }
      if (vis.hatRig) {
        animateHatVisual(vis.hatRig, safeDt, {
          grounded: c.grounded,
          speedNorm,
          vy: c.vy,
          isDashing,
          walkPhase: c.walkPhase,
          landingBounce: vis.landingBounce,
        });
      }

      if (vis.gliderId !== c.gliderId) {
        this.applyGliderToVisual(vis, c.gliderId);
      }
      if (vis.gliderRig) {
        animateGliderVisual(vis.gliderRig, safeDt, {
          gliding: c.isGliderActive,
          grounded: c.grounded,
          turnRate,
          speedNorm,
          vy: c.vy,
          isDashing,
        });
        if (c.isGliderActive) {
          vis.root.updateMatrixWorld(true);
          vis.gliderRig.leftTipNode.getWorldPosition(this.tmpTipL);
          vis.gliderRig.rightTipNode.getWorldPosition(this.tmpTipR);

          // Continuous colorful wingtip ribbon trails behind both wingtips
          this.updateGliderRibbon(
            vis.leftWingRibbon,
            this.tmpTipL,
            true,
            vis.gliderRig.trailPalette,
            safeDt,
          );
          this.updateGliderRibbon(
            vis.rightWingRibbon,
            this.tmpTipR,
            true,
            vis.gliderRig.trailPalette,
            safeDt,
          );

          // Styled colorful wingtip particles tinted to the equipped glider
          const trailInterval = this.isMobileGpu ? 0.056 : 0.034;
          vis.gliderWingTrailAccum += safeDt;
          if (vis.gliderWingTrailAccum >= trailInterval) {
            vis.gliderWingTrailAccum = 0;
            const palette = vis.gliderRig.trailPalette;
            const colL = palette[vis.gliderTrailColorIdx % palette.length];
            const colR = palette[(vis.gliderTrailColorIdx + 1) % palette.length];
            vis.gliderTrailColorIdx = (vis.gliderTrailColorIdx + 1) % palette.length;
            this.spawnGliderWingTrail(
              this.tmpTipL.x,
              this.tmpTipL.y,
              this.tmpTipL.z,
              vis.gliderRig.gliderId,
              colL,
              c.vx,
              c.vy,
              c.vz,
              c.yaw,
            );
            this.spawnGliderWingTrail(
              this.tmpTipR.x,
              this.tmpTipR.y,
              this.tmpTipR.z,
              vis.gliderRig.gliderId,
              colR,
              c.vx,
              c.vy,
              c.vz,
              c.yaw,
            );
          }

          // Dynamic air-resistance / lift wind rings streaming behind & around the gliding climber
          const ringInterval = this.isMobileGpu ? 0.40 : 0.25;
          vis.gliderWindRingAccum += safeDt;
          if (vis.gliderWindRingAccum >= ringInterval) {
            vis.gliderWindRingAccum = 0;
            this.spawnGliderWindRing(
              c.x,
              c.y + 0.85,
              c.z,
              c.yaw,
              vis.gliderRig.pitchAngle,
              vis.gliderRig.windColor,
              vis.gliderRig.windAccent,
            );
          }
        } else {
          vis.gliderWingTrailAccum = 0;
          vis.gliderWindRingAccum = 0;
          this.updateGliderRibbon(
            vis.leftWingRibbon,
            null,
            false,
            vis.gliderRig.trailPalette,
            safeDt,
          );
          this.updateGliderRibbon(
            vis.rightWingRibbon,
            null,
            false,
            vis.gliderRig.trailPalette,
            safeDt,
          );
        }
      } else if (vis.leftWingRibbon || vis.rightWingRibbon) {
        this.updateGliderRibbon(vis.leftWingRibbon, null, false, ['#ffffff', '#7dd3fc'], safeDt);
        this.updateGliderRibbon(vis.rightWingRibbon, null, false, ['#ffffff', '#7dd3fc'], safeDt);
      }

      // Secondary motion for unique character wings & orbiting arcane/magnetic charms
      if (vis.wingLeft && vis.wingRight) {
        const wingFlap = c.isGliding
          ? 0.55 + Math.sin(vis.idlePhase * 5.0) * 0.16
          : c.abilityFlashTimer > 0
            ? 0.72
            : !c.grounded
              ? 0.34 + Math.sin(vis.flailPhase * 0.7) * 0.12
              : 0.08 + Math.sin(vis.idlePhase * 1.5) * 0.05;
        vis.wingLeft.rotation.y += (wingFlap - vis.wingLeft.rotation.y) * aLerp;
        vis.wingRight.rotation.y += (-wingFlap - vis.wingRight.rotation.y) * aLerp;
      }
      if (vis.orbitCharm) {
        const orbitSpeed = c.abilityFlashTimer > 0 ? 6.5 : 2.4;
        if (vis.orbitAxis === 'z') {
          vis.orbitCharm.rotation.z += safeDt * orbitSpeed;
        } else {
          vis.orbitCharm.rotation.y += safeDt * orbitSpeed;
        }
      }
      if (vis.abilityAuraRing && vis.abilityAuraMat) {
        const showAura =
          c.abilityUnlocked &&
          (c.abilityFlashTimer > 0 ||
            c.isGliding ||
            (c.abilityId === 'lava_bounce' && c.lavaBounceReady) ||
            (c.abilityId === 'star_magnet' && c.isLocal));
        vis.abilityAuraRing.visible = showAura;
        if (showAura) {
          vis.abilityAuraRing.rotation.z += safeDt * (c.abilityFlashTimer > 0 ? 4.2 : 1.5);
          const pulse = 1.0 + Math.sin(vis.idlePhase * 2.4) * 0.07 + (c.abilityFlashTimer > 0 ? 0.18 : 0);
          vis.abilityAuraRing.scale.setScalar(pulse);
          vis.abilityAuraMat.opacity =
            c.abilityFlashTimer > 0
              ? 0.85
              : c.isGliding
                ? 0.72
                : c.abilityId === 'lava_bounce'
                  ? 0.52
                  : 0.34;
        }
      }

      // Iridescent Shield Bubble visual around climber when active
      if (vis.shieldBubbleMesh) {
        vis.shieldBubbleMesh.visible = c.hasShieldBubble;
        if (c.hasShieldBubble) {
          const wob = 1.0 + Math.sin(vis.idlePhase * 3.1) * 0.04;
          const wobY = 1.0 - Math.sin(vis.idlePhase * 3.1) * 0.035;
          vis.shieldBubbleMesh.scale.set(wob, wobY, wob);
          vis.shieldBubbleMesh.rotation.y += safeDt * 0.85;
        }
      }

      // Rainbow Speed Fizz OR Rainbow Dash Gate colorful speed-trail!
      if (c.rainbowFizzTimer > 0 || c.rainbowGateTrailTimer > 0) {
        vis.rainbowTrailAccum += safeDt;
        const interval = c.rainbowGateTrailTimer > 0 ? 0.024 : 0.036;
        if (vis.rainbowTrailAccum >= interval) {
          vis.rainbowTrailAccum = 0;
          const rainbow = ['#ff5d6c', '#ff9f1c', '#ffe066', '#10d998', '#38bdf8', '#a855f7'];
          const col = rainbow[vis.rainbowColorIdx % rainbow.length];
          vis.rainbowColorIdx++;
          const bx = c.x - Math.sin(c.yaw) * 0.38;
          const bz = c.z - Math.cos(c.yaw) * 0.38;
          this.spawnRainbowTrailSpark(bx, c.y + 0.58, bz, col);
        }
      } else {
        vis.rainbowTrailAccum = 0;
      }

      // Combo Fever golden aura ring + shimmering golden sparkle trail!
      if (vis.feverAuraRing && vis.feverAuraMat) {
        vis.feverAuraRing.visible = c.comboFever;
        if (c.comboFever) {
          vis.feverAuraRing.rotation.z -= safeDt * 4.4;
          const fPulse = 1.08 + Math.sin(vis.idlePhase * 4.2) * 0.14;
          vis.feverAuraRing.scale.setScalar(fPulse);
          vis.feverAuraMat.opacity = 0.68 + Math.sin(vis.idlePhase * 5.0) * 0.22;
        }
      }
      if (c.comboFever) {
        vis.feverTrailAccum += safeDt;
        if (vis.feverTrailAccum >= 0.065) {
          vis.feverTrailAccum = 0;
          const ang = Math.random() * Math.PI * 2;
          const rad = 0.35 + Math.random() * 0.35;
          this.spawnRainbowTrailSpark(
            c.x + Math.cos(ang) * rad,
            c.y + 0.35 + Math.random() * 0.85,
            c.z + Math.sin(ang) * rad,
            Math.random() < 0.65 ? '#ffe066' : '#ff9f1c',
          );
        }
      } else {
        vis.feverTrailAccum = 0;
      }

      // Sky Zip-Ring glowing golden-cyan speed-line particles while soaring!
      if (c.zipRingTrailTimer > 0) {
        vis.zipTrailAccum += safeDt;
        if (vis.zipTrailAccum >= 0.028) {
          vis.zipTrailAccum = 0;
          this.spawnZipSpeedLine(c.x, c.y + 0.72, c.z, c.vx, c.vy, c.vz);
        }
      } else {
        vis.zipTrailAccum = 0;
      }

      // Dynamic billowing explorer scarf tail reacting to movement, falls, dash, and idle breeze
      if (vis.scarfUpper && vis.scarfLower) {
        const windFreq = isDashing ? 22 : c.isGliding ? 11 : isRunning ? 12 + speedNorm * 6 : !c.grounded ? 15 : 4.2;
        vis.scarfWavePhase += safeDt * windFreq;
        const flutter1 = Math.sin(vis.scarfWavePhase);
        const flutter2 = Math.sin(vis.scarfWavePhase - 1.05);
        const fallLift = c.isGliding ? 0.72 : !c.grounded ? Math.max(-0.35, Math.min(0.85, -c.vy * 0.055)) : 0;
        const speedLift = isDashing ? 0.92 : speedNorm * 0.58;
        const targetScarfX = 0.24 + speedLift + fallLift + flutter1 * (0.09 + speedNorm * 0.12);
        const targetScarfZ = -vis.bankAngle * 1.1 + flutter1 * 0.08;
        const targetLowerX = 0.18 + speedLift * 0.42 + flutter2 * (0.14 + speedNorm * 0.16);
        vis.scarfUpper.rotation.x += (targetScarfX - vis.scarfUpper.rotation.x) * aLerp;
        vis.scarfUpper.rotation.z += (targetScarfZ - vis.scarfUpper.rotation.z) * aLerp;
        vis.scarfLower.rotation.x += (targetLowerX - vis.scarfLower.rotation.x) * aLerp;
      }

      vis.prevGrounded = c.grounded;
      vis.prevVy = c.vy;
      vis.prevDashTimer = c.dashTimer;
      vis.prevYaw = c.yaw;
    }

    // Remove unused visuals
    for (const [id, vis] of this.climberVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.disposeGliderRibbon(vis.leftWingRibbon);
        this.disposeGliderRibbon(vis.rightWingRibbon);
        vis.leftWingRibbon = null;
        vis.rightWingRibbon = null;
        this.climbersGroup.remove(vis.root);
        this.climberVisuals.delete(id);
      }
    }
  }

  public updateClimberSkin(climberId: string, skinId: number): void {
    const vis = this.climberVisuals.get(climberId);
    if (!vis) return;
    this.applySkinToVisual(vis, skinId);
  }

  public updateClimberHat(climberId: string, hatId: HatId): void {
    const vis = this.climberVisuals.get(climberId);
    if (!vis) return;
    this.applyHatToVisual(vis, hatId);
  }

  public updateClimberGlider(climberId: string, gliderId: GliderId): void {
    const vis = this.climberVisuals.get(climberId);
    if (!vis) return;
    this.applyGliderToVisual(vis, gliderId);
  }

  public updateLevelVisuals(
    level: LevelBlueprint,
    elapsed: number,
    lavaY: number,
    lavaVisible: boolean,
    focusPos: THREE.Vector3,
    dt: number,
  ): void {
    // Update sky dome to follow camera + subtle time shimmer + dynamic weather cycle
    this.skyDome.position.copy(this.camera.position);
    this.skyUniforms.uTime.value = elapsed;
    this.updateWeatherSystem(level, elapsed, focusPos, dt, false);

    // Update sun shadow frustum to track player
    this.sunLight.target.position.set(focusPos.x, focusPos.y, focusPos.z);
    this.sunLight.position.set(focusPos.x + 22, focusPos.y + 36, focusPos.z + 18);

    // Platforms
    for (const p of level.platforms) {
      const mesh = this.platformMeshes.get(p.id);
      if (!mesh) continue;
      if (p.kind === 'disappearing') {
        const drop = p.dropOffset ?? 0;
        if (p.vanishState === 'gone' && drop >= 4.4) {
          mesh.visible = false;
        } else {
          mesh.visible = true;
          const shaking = p.vanishState === 'shaking';
          const falling = p.vanishState === 'gone';
          const shake = shaking ? Math.sin(elapsed * 58) * 0.16 : 0;
          const shakeZ = shaking ? Math.cos(elapsed * 49) * 0.08 : 0;
          mesh.position.set(p.curX + shake, p.curY - drop, p.curZ + shakeZ);
          mesh.rotation.z = falling ? Math.min(0.45, drop * 0.11) : shaking ? Math.sin(elapsed * 44) * 0.04 : 0;
          const strip = mesh.getObjectByName('HazardGlowStrip') as THREE.Mesh | undefined;
          if (strip && strip.material instanceof THREE.MeshStandardMaterial) {
            const pulse = shaking
              ? 1.05 + Math.sin(elapsed * 32) * 0.75
              : 0.45 + Math.sin(elapsed * 3.5 + p.id) * 0.2;
            strip.material.emissiveIntensity = pulse;
          }
        }
      } else {
        mesh.position.set(p.curX, p.curY, p.curZ);
      }

      if (p.kind === 'moving') {
        const strip = mesh.getObjectByName('MovingGlowStrip') as THREE.Mesh | undefined;
        if (strip && strip.material instanceof THREE.MeshStandardMaterial) {
          strip.material.emissiveIntensity = 0.65 + Math.sin(elapsed * 4.5 + p.id) * 0.28;
        }
      }

      if (p.kind === 'boost') {
        const boostRing = mesh.getObjectByName('BoostPadRing') as THREE.Mesh | undefined;
        if (boostRing) {
          boostRing.rotation.z = elapsed * 2.2;
          const pulse = 1.0 + Math.sin(elapsed * 5.2 + p.id) * 0.08;
          boostRing.scale.setScalar(pulse);
        }
        const boostStrip = mesh.getObjectByName('BoostGlowStrip') as THREE.Mesh | undefined;
        if (boostStrip && boostStrip.material instanceof THREE.MeshStandardMaterial) {
          boostStrip.material.emissiveIntensity = 0.78 + Math.sin(elapsed * 5.2 + p.id) * 0.3;
        }
      }

      if (p.kind === 'trampoline') {
        const pad = mesh.getObjectByName('TrampolinePad') as THREE.Object3D | undefined;
        const rim = mesh.getObjectByName('TrampolineRim') as THREE.Mesh | undefined;
        const anim = p.bounceAnim ?? 0;
        if (pad) {
          if (anim > 0.001) {
            const springWave = Math.sin(anim * Math.PI * 3.5) * anim;
            pad.position.y = p.h * 0.5 + 0.24 - springWave * 0.16;
            pad.scale.set(1 + springWave * 0.14, 1 - springWave * 0.28, 1 + springWave * 0.14);
          } else {
            const idleBob = Math.sin(elapsed * 4.5 + p.id) * 0.03;
            pad.position.y = p.h * 0.5 + 0.24 + idleBob;
            pad.scale.set(1, 1, 1);
          }
        }
        if (rim && rim.material instanceof THREE.MeshStandardMaterial) {
          rim.material.emissiveIntensity = 0.85 + anim * 1.6 + Math.sin(elapsed * 5.5 + p.id) * 0.25;
        }
      }

      if (p.kind === 'swaying_cloud') {
        // Expressive gentle aerodynamic tilt matching sway velocity so climbers can time jumps!
        const tiltZ = Math.max(-0.14, Math.min(0.14, -p.velX * 0.028));
        const tiltX = Math.max(-0.14, Math.min(0.14, p.velZ * 0.028));
        mesh.rotation.z = tiltZ;
        mesh.rotation.x = tiltX;
      }

      if (p.kind === 'seesaw') {
        const ang = p.seesawAngle ?? 0;
        if (p.seesawAxis === 'z') {
          mesh.rotation.x = ang;
          mesh.rotation.z = 0;
        } else {
          mesh.rotation.z = -ang;
          mesh.rotation.x = 0;
        }
      }

      if (p.kind === 'conveyor') {
        const beltSpd = (p.conveyorSpeed ?? 5.0) * 0.36;
        const span = Math.min(p.w, p.d) * 0.72;
        for (let ci = 0; ci < 3; ci++) {
          const bar = mesh.getObjectByName(`ConveyorChevron${ci}`);
          if (bar) {
            const frac = ((elapsed * beltSpd + ci / 3) % 1 + 1) % 1;
            bar.position.z = (frac - 0.5) * span;
            const edgeFade = Math.sin(frac * Math.PI);
            bar.scale.set(0.85 + edgeFade * 0.2, 1, 0.85 + edgeFade * 0.2);
          }
        }
        const strip = mesh.getObjectByName('ConveyorGlowStrip') as THREE.Mesh | undefined;
        if (strip && strip.material instanceof THREE.MeshStandardMaterial) {
          strip.material.emissiveIntensity = 0.85 + Math.sin(elapsed * 6.5 + p.id) * 0.28;
        }
      }

      if (p.kind === 'checkpoint') {
        const ring = mesh.getObjectByName('CheckpointRing') as THREE.Mesh | undefined;
        const innerRing = mesh.getObjectByName('CheckpointInnerRing') as THREE.Mesh | undefined;
        if (innerRing) {
          innerRing.rotation.z = elapsed * (p.activated ? 2.6 : 1.1);
        }
        if (p.activated) {
          if (ring && ring.material instanceof THREE.MeshStandardMaterial) {
            ring.material.color.set('#10d998');
            ring.material.emissive.set('#10d998');
            ring.material.emissiveIntensity = 0.85 + Math.sin(elapsed * 4.0) * 0.2;
          }
          if (innerRing && innerRing.material instanceof THREE.MeshStandardMaterial) {
            innerRing.material.color.set('#6ee7b7');
            innerRing.material.emissive.set('#10d998');
            innerRing.material.emissiveIntensity = 1.0;
          }
        }
      }

      if (p.kind === 'summit') {
        const halo = mesh.getObjectByName('SummitHalo') as THREE.Mesh | undefined;
        if (halo) {
          halo.rotation.z = elapsed * 0.7;
        }
        const halo2 = mesh.getObjectByName('SummitHalo2') as THREE.Mesh | undefined;
        if (halo2) {
          halo2.rotation.z = -elapsed * 1.1;
        }
      }
    }

    // Windmills (bar rotates inside the stationary sweep-zone telegraph ring!)
    for (const wm of level.windmills) {
      const grp = this.windmillMeshes.get(wm.id);
      if (!grp) continue;
      const rotor = grp.getObjectByName('WindmillRotor');
      if (rotor) {
        rotor.rotation.y = -wm.angle;
      } else {
        grp.rotation.y = -wm.angle;
      }
      const sweepRing = grp.getObjectByName('WindmillSweepRing') as THREE.Mesh | undefined;
      if (sweepRing && sweepRing.material instanceof THREE.MeshBasicMaterial) {
        sweepRing.material.opacity = 0.34 + Math.sin(elapsed * 5.2 + wm.id) * 0.14;
      }
    }

    // Bouncy Bumper Pillars (springy squash-and-pop animation + glowing ring pulse)
    for (const b of level.bumpers) {
      const grp = this.bumperMeshes.get(b.id);
      if (!grp) continue;
      if (b.hitAnim > 0.001) {
        const wave = Math.sin(b.hitAnim * Math.PI * 3.0) * b.hitAnim;
        const sx = 1 + wave * 0.34;
        const sy = 1 - wave * 0.24;
        grp.scale.set(sx, sy, sx);
      } else {
        const idlePulse = 1 + Math.sin(elapsed * 4.2 + b.id) * 0.03;
        grp.scale.set(idlePulse, 1, idlePulse);
      }
      const ring = grp.getObjectByName('BumperGlowRing') as THREE.Mesh | undefined;
      if (ring && ring.material instanceof THREE.MeshStandardMaterial) {
        ring.material.emissiveIntensity = 0.8 + b.hitAnim * 1.8 + Math.sin(elapsed * 5.0 + b.id) * 0.22;
      }
    }

    // Stars (sync X/Y/Z so Star Magnet visually pulls stars toward the climber & Starfall stars rain down!)
    for (const st of level.stars) {
      const obj = this.starMeshes.get(st.id);
      if (obj) {
        obj.visible = !st.collected;
        if (!st.collected) {
          obj.rotation.y = elapsed * (st.isStarfall ? 3.8 : 2.2) + st.id;
          const isFalling = st.isStarfall && st.targetY !== undefined && st.y > st.targetY + 0.05;
          const bob = isFalling ? 0 : Math.sin(elapsed * 3.0 + st.id) * 0.22;
          obj.position.set(st.x, st.y + bob, st.z);
        }
      }
      const landRing = this.starfallLandingRings.get(st.id);
      if (landRing) {
        landRing.visible = !st.collected;
        if (!st.collected) {
          landRing.rotation.z = elapsed * 2.8 + st.id;
          const pulse = 1.0 + Math.sin(elapsed * 6.0 + st.id) * 0.16;
          landRing.scale.setScalar(pulse);
          if (landRing.material instanceof THREE.MeshBasicMaterial) {
            landRing.material.opacity = 0.58 + Math.sin(elapsed * 6.5 + st.id) * 0.24;
          }
        }
      }
    }

    // Playful Mid-Course Power-Up Pickups (Shield Bubble & Rainbow Speed Fizz)
    for (const pu of level.powerUps) {
      const grp = this.powerUpMeshes.get(pu.id);
      if (!grp) continue;
      grp.visible = !pu.collected;
      if (!pu.collected) {
        grp.position.set(pu.x, pu.y + Math.sin(elapsed * 3.4 + pu.id * 1.3) * 0.24, pu.z);
        grp.rotation.y = elapsed * 2.1 + pu.id;
        const outer = grp.getObjectByName('PowerUpOuter');
        if (outer) {
          const s = 1.0 + Math.sin(elapsed * 4.2 + pu.id) * 0.06;
          outer.scale.setScalar(s);
        }
      }
    }

    // Glowing Golden-Cyan Sky Zip-Rings
    for (const wr of level.windRings) {
      const grp = this.windRingMeshes.get(wr.id);
      if (!grp) continue;
      const spinner = grp.getObjectByName('WindRingSpinner');
      if (spinner) {
        spinner.rotation.z = wr.angle;
      }
      const innerSpinner = grp.getObjectByName('ZipInnerRing');
      if (innerSpinner) {
        innerSpinner.rotation.z = -wr.angle * 1.45;
      }
      const glow = grp.getObjectByName('WindRingGlow') as THREE.Mesh | undefined;
      if (glow && glow.material instanceof THREE.MeshBasicMaterial) {
        const alignBoost = Math.abs(Math.cos(wr.angle));
        glow.material.opacity = wr.cooldown > 0 ? 0.14 : 0.28 + alignBoost * 0.22;
      }
    }

    // Vertical Swirling Jet-Stream Geysers + ambient rising wind particles
    this.geyserParticleAccum += dt;
    const emitGeyserPuff = this.geyserParticleAccum >= (this.isMobileGpu ? 0.22 : 0.12);
    if (emitGeyserPuff) this.geyserParticleAccum = 0;

    for (const g of level.geysers) {
      const grp = this.geyserMeshes.get(g.id);
      if (!grp) continue;
      const col = grp.getObjectByName('GeyserColumn') as THREE.Mesh | undefined;
      if (col) {
        col.rotation.y = elapsed * 3.2 + g.phase;
        const pulseScale = 1.0 + g.activeAnim * 0.28 + Math.sin(elapsed * 5.0 + g.phase) * 0.05;
        col.scale.set(pulseScale, 1, pulseScale);
      }
      for (let r = 0; r < 3; r++) {
        const ring = grp.getObjectByName(`GeyserRing${r}`);
        if (ring) {
          const frac = ((elapsed * 0.85 + g.phase * 0.3 + r / 3) % 1 + 1) % 1;
          ring.position.y = 0.25 + frac * (g.height - 0.5);
          ring.rotation.z = elapsed * (r % 2 === 0 ? 3.5 : -3.5);
          const s = 0.72 + Math.sin(frac * Math.PI) * 0.38 + g.activeAnim * 0.22;
          ring.scale.setScalar(s);
        }
      }
      if (emitGeyserPuff) {
        const distSq =
          (g.x - focusPos.x) * (g.x - focusPos.x) +
          (g.y + g.height * 0.5 - focusPos.y) * (g.y + g.height * 0.5 - focusPos.y) +
          (g.z - focusPos.z) * (g.z - focusPos.z);
        if (distSq < 26 * 26) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * g.radius * 0.72;
          this.spawnRisingWindPuff(g.x + Math.cos(a) * r, g.y + 0.3, g.z + Math.sin(a) * r);
        }
      }
    }

    // Springy Bumper Pop-Up Pads (playful spring peek + cartoon squash-and-stretch bounce!)
    for (const pad of level.popUpPads) {
      const grp = this.popUpPadMeshes.get(pad.id);
      if (!grp) continue;
      const cap = grp.getObjectByName('PopUpCap');
      const coil = grp.getObjectByName('PopUpCoil');
      if (cap) {
        if (pad.popAnim > 0.001) {
          const wave = Math.sin(pad.popAnim * Math.PI * 3.5) * pad.popAnim;
          const lift = Math.max(0, Math.sin(pad.popAnim * Math.PI)) * 0.42;
          cap.position.y = 0.36 + lift + wave * 0.14;
          cap.scale.set(1 - wave * 0.22, 1 + wave * 0.38, 1 - wave * 0.22);
        } else {
          const idleBob = Math.sin(elapsed * 4.4 + pad.phase) * 0.055;
          cap.position.y = 0.36 + idleBob;
          const idleSquash = 1 + Math.sin(elapsed * 4.4 + pad.phase) * 0.05;
          cap.scale.set(idleSquash, 2 - idleSquash, idleSquash);
        }
      }
      if (coil && cap) {
        coil.scale.y = Math.max(0.45, cap.position.y / 0.36);
      }
    }

    // Swinging Sky Pendulums (rhythmic overhead mallet sweep)
    for (const pd of level.pendulums) {
      const grp = this.pendulumMeshes.get(pd.id);
      if (!grp) continue;
      const arm = grp.getObjectByName('PendulumArm');
      if (arm) {
        arm.rotation.z = pd.angle;
      }
      const warnArc = grp.getObjectByName('PendulumWarnStrip') as THREE.Mesh | undefined;
      if (warnArc && warnArc.material instanceof THREE.MeshBasicMaterial) {
        warnArc.material.opacity = 0.28 + Math.abs(Math.sin(elapsed * pd.speed + pd.phase)) * 0.24;
      }
    }

    // Timed Shockwave Rings (telegraph charge dome + expanding neon jump-ring!)
    for (const sw of level.shockwaves) {
      const grp = this.shockwaveMeshes.get(sw.id);
      if (!grp) continue;
      const beacon = grp.getObjectByName('ShockwaveBeacon') as THREE.Mesh | undefined;
      const chargeRing = grp.getObjectByName('ShockwaveChargeRing') as THREE.Mesh | undefined;
      const pulseRing = grp.getObjectByName('ShockwavePulseRing') as THREE.Mesh | undefined;

      if (beacon) {
        const s = 1.0 + sw.chargeRatio * 0.38 + (sw.active ? 0.16 : Math.sin(elapsed * 4.5 + sw.id) * 0.05);
        beacon.scale.set(s, s, s);
        if (beacon.material instanceof THREE.MeshStandardMaterial) {
          beacon.material.emissiveIntensity = 0.75 + sw.chargeRatio * 2.2 + (sw.active ? 1.4 : 0);
        }
      }

      if (chargeRing) {
        if (sw.chargeRatio > 0.01 && !sw.active) {
          chargeRing.visible = true;
          const shrink = 1.45 - sw.chargeRatio * 0.95;
          chargeRing.scale.setScalar(Math.max(0.35, shrink));
          if (chargeRing.material instanceof THREE.MeshBasicMaterial) {
            chargeRing.material.opacity = 0.25 + sw.chargeRatio * 0.65;
          }
        } else {
          chargeRing.visible = false;
        }
      }

      if (pulseRing) {
        if (sw.active && sw.currentRadius > 0.05) {
          pulseRing.visible = true;
          pulseRing.scale.set(sw.currentRadius, sw.currentRadius, 1);
          const fade = Math.max(0.15, 1.0 - (sw.currentRadius / sw.maxRadius) * 0.68);
          if (pulseRing.material instanceof THREE.MeshStandardMaterial) {
            pulseRing.material.opacity = fade;
            pulseRing.material.emissiveIntensity = 1.4 + fade * 1.2;
          }
        } else {
          pulseRing.visible = false;
        }
      }
    }

    // Mystery Sky Crates: gentle floating bob and cheerful spin
    for (const crate of level.mysteryCrates) {
      const grp = this.mysteryCrateMeshes.get(crate.id);
      if (!grp) continue;
      grp.visible = !crate.shattered;
      if (!crate.shattered) {
        grp.position.set(crate.x, crate.y + Math.sin(elapsed * 2.8 + crate.phase) * 0.22, crate.z);
        grp.rotation.y = elapsed * 1.15 + crate.phase;
        grp.rotation.x = Math.sin(elapsed * 1.9 + crate.phase) * 0.11;
      }
    }

    // Rainbow Dash Gates: shimmering prismatic arch + celebratory trigger pulse
    for (const gate of level.rainbowGates) {
      const grp = this.rainbowGateMeshes.get(gate.id);
      if (!grp) continue;
      const pulse = 1.0 + gate.triggerAnim * 0.16;
      grp.scale.set(pulse, pulse, pulse);
      const portal = grp.getObjectByName('RainbowGatePortal') as THREE.Mesh | undefined;
      if (portal && portal.material instanceof THREE.MeshBasicMaterial) {
        portal.material.opacity =
          gate.cooldown > 0 ? 0.16 : 0.28 + Math.sin(elapsed * 4.5 + gate.id) * 0.09 + gate.triggerAnim * 0.4;
      }
      const chev = grp.getObjectByName('RainbowGateChevron');
      if (chev) {
        chev.position.z = Math.sin(elapsed * 5.2 + gate.id) * 0.18;
      }
    }

    // Summit Crown + Dual Orbiting Aura Rings
    if (this.crownObj) {
      this.crownObj.rotation.y = elapsed * 1.4;
      this.crownObj.position.y = level.crownPos.y + Math.sin(elapsed * 2.4) * 0.24;
      if (this.crownAuraRing) {
        this.crownAuraRing.rotation.x = Math.PI * 0.36 + Math.sin(elapsed * 1.8) * 0.14;
        this.crownAuraRing.rotation.z = elapsed * 1.1;
      }
      if (this.crownAuraRing2) {
        this.crownAuraRing2.rotation.x = -Math.PI * 0.34 + Math.cos(elapsed * 1.5) * 0.16;
        this.crownAuraRing2.rotation.y = -elapsed * 1.45;
      }
      if (this.crownGlowSprite) {
        const s = 3.8 + Math.sin(elapsed * 3.2) * 0.45;
        this.crownGlowSprite.scale.set(s, s, 1);
      }
    }

    // Neon Lava + rising heat embers
    this.lavaMesh.visible = lavaVisible;
    if (lavaVisible) {
      this.lavaMesh.position.set(focusPos.x, lavaY, focusPos.z);
      this.lavaUniforms.uTime.value = elapsed;
      this.lavaEmberAccum += dt;
      if (this.lavaEmberAccum >= 0.09) {
        this.lavaEmberAccum = 0;
        const ex = focusPos.x + (Math.random() - 0.5) * 26;
        const ez = focusPos.z + (Math.random() - 0.5) * 26;
        this.spawnLavaEmber(ex, lavaY + 0.35, ez);
      }
    }

    // Outer-ring orbiting clouds (always clear of the playable tower & camera sightline!)
    const camPos = this.camera.position;
    const segX = focusPos.x - camPos.x;
    const segY = focusPos.y - camPos.y;
    const segZ = focusPos.z - camPos.z;
    const segLenSq = Math.max(0.01, segX * segX + segY * segY + segZ * segZ);

    for (const cl of this.clouds) {
      cl.angle += cl.angularSpeed * dt;
      const cx = Math.cos(cl.angle) * cl.radius;
      const cz = Math.sin(cl.angle) * cl.radius;
      const cy = cl.baseY + Math.sin(elapsed * 0.42 + cl.phase) * 0.55;
      cl.obj.position.set(cx, cy, cz);

      if (cl.isSea) {
        cl.obj.visible = true;
        continue;
      }
      // Extra sightline guard: hide if any cloud ever approaches the camera-to-climber ray
      const dx = cx - camPos.x;
      const dy = cy - camPos.y;
      const dz = cz - camPos.z;
      const proj = Math.max(0, Math.min(1, (dx * segX + dy * segY + dz * segZ) / segLenSq));
      const nearX = camPos.x + segX * proj;
      const nearY = camPos.y + segY * proj;
      const nearZ = camPos.z + segZ * proj;
      const distToRaySq =
        (cx - nearX) * (cx - nearX) +
        (cy - nearY) * (cy - nearY) +
        (cz - nearZ) * (cz - nearZ);
      cl.obj.visible = distToRaySq > 169; // > 13u away from camera-to-climber ray
    }

    // Gentle floating sky islands, fluttering pennant flags & spinning astrolabes/halos
    for (const isl of this.islands) {
      isl.obj.position.y = isl.baseY + Math.sin(elapsed * 0.55 + isl.phase) * isl.amp;
    }
    for (const fl of this.islandFlags) {
      fl.mesh.rotation.y = Math.sin(elapsed * 4.2 + fl.phase) * 0.34;
    }
    for (const sp of this.islandSpinners) {
      sp.obj.rotation.y += sp.speed * dt;
      sp.obj.rotation.z = Math.sin(elapsed * 0.7 + sp.speed) * 0.25;
    }

    // Drifting hot-air balloons
    for (const b of this.balloons) {
      b.angle += b.angularSpeed * dt;
      b.obj.position.set(
        Math.cos(b.angle) * b.radius,
        b.baseY + Math.sin(elapsed * 0.45 + b.bobPhase) * 2.2,
        Math.sin(b.angle) * b.radius,
      );
      b.obj.rotation.y = -b.angle;
      b.obj.rotation.z = Math.sin(elapsed * 0.8 + b.bobPhase) * 0.04;
    }

    // Soaring sky birds circling in flocks
    for (const bird of this.birds) {
      bird.angle += bird.speed * dt;
      bird.flapPhase += dt * 7.5;
      const bx = Math.cos(bird.angle) * bird.radius;
      const bz = Math.sin(bird.angle) * bird.radius;
      const by = bird.centerY + Math.sin(elapsed * 0.7 + bird.angle * 2) * 1.4;
      bird.root.position.set(bx, by, bz);
      bird.root.rotation.y = -bird.angle;
      const flap = Math.sin(bird.flapPhase) * 0.52;
      bird.leftWing.rotation.z = flap;
      bird.rightWing.rotation.z = -flap;
    }

    // Soft shimmering sunbeam shafts
    for (const sb of this.sunbeams) {
      const mat = sb.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = sb.baseOpacity * (0.72 + 0.28 * Math.sin(elapsed * 0.65 + sb.phase));
    }

    // Atmospheric golden dust motes around focusPos
    if (this.dustMotes) {
      this.dustMotes.position.set(focusPos.x, focusPos.y, focusPos.z);
      const posAttr = this.dustMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const count = posAttr.count;
      for (let i = 0; i < count; i++) {
        const bx = this.dustBaseOffsets[i * 3];
        const by = this.dustBaseOffsets[i * 3 + 1];
        const bz = this.dustBaseOffsets[i * 3 + 2];
        arr[i * 3] = bx + Math.sin(elapsed * 0.45 + i * 1.7) * 1.1;
        arr[i * 3 + 1] = ((by + elapsed * 0.55 + 14) % 28) - 14;
        arr[i * 3 + 2] = bz + Math.cos(elapsed * 0.38 + i * 2.1) * 1.1;
      }
      posAttr.needsUpdate = true;
    }

    // Gentle wind streaks (brisker during stormy rain clouds)
    const windMult = this.weatherCurrent.windSpeedMult;
    for (const ws of this.windStreaks) {
      ws.angle += ws.speed * windMult * dt * 0.03;
      ws.mesh.position.set(
        focusPos.x + Math.cos(ws.angle) * ws.radius,
        focusPos.y + ws.baseY + Math.sin(elapsed * 0.7 + ws.angle) * 0.8,
        focusPos.z + Math.sin(ws.angle) * ws.radius,
      );
      ws.mesh.rotation.y = -ws.angle;
    }

    // Particles (cap total active count for smooth mobile GPU frame pacing)
    while (this.particles.length > this.maxParticles) {
      const oldest = this.particles.shift();
      if (!oldest) break;
      this.particlesGroup.remove(oldest.mesh);
      if (oldest.disposeMat && oldest.mesh.material instanceof THREE.Material) {
        oldest.mesh.material.dispose();
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particlesGroup.remove(pt.mesh);
        if (pt.disposeMat && pt.mesh.material instanceof THREE.Material) {
          pt.mesh.material.dispose();
        }
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= pt.gravity * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      if (pt.spin !== 0) {
        pt.mesh.rotation.x += pt.spin * dt;
        pt.mesh.rotation.y += pt.spin * 0.8 * dt;
      }
      const s = Math.max(0.01, (pt.life / pt.maxLife) * pt.baseScale);
      pt.mesh.scale.setScalar(s);
    }

    // Expanding Shock Rings
    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const ring = this.shockRings[i];
      ring.life -= dt;
      if (ring.life <= 0) {
        this.particlesGroup.remove(ring.mesh);
        ring.mat.dispose();
        this.shockRings.splice(i, 1);
        continue;
      }
      const progress = 1 - ring.life / ring.maxLife;
      const easeOut = 1 - Math.pow(1 - progress, 2);
      const scale = ring.startScale + (ring.endScale - ring.startScale) * easeOut;
      ring.mesh.scale.setScalar(scale);
      ring.mesh.position.y += ring.riseSpeed * dt;
      ring.mat.opacity = (1 - progress) * ring.baseOpacity;
    }
  }

  private updateWeatherSystem(
    level: LevelBlueprint,
    elapsed: number,
    focusPos: THREE.Vector3 | null,
    dt: number,
    snap: boolean,
  ): void {
    const arena = getArenaTheme(level.arenaId);
    const altitudeY = focusPos ? Math.max(0, focusPos.y) : 0;
    const altitudeRatio = level.summitHeight > 0 ? Math.max(0, Math.min(1, altitudeY / level.summitHeight)) : 0;

    computeTargetWeatherState(
      this.weatherTarget,
      arena,
      level.mode,
      level.stageId,
      altitudeRatio,
      elapsed,
      this.forcedWeather,
    );

    const cur = this.weatherCurrent;
    const tgt = this.weatherTarget;
    const immediate = snap || !this.weatherInitialized;
    const alpha = immediate ? 1 : 1 - Math.exp(-2.4 * Math.min(0.05, Math.max(0, dt)));

    cur.dominantWeather = tgt.dominantWeather;
    if (immediate) {
      cur.skyTop.copy(tgt.skyTop);
      cur.skyUpper.copy(tgt.skyUpper);
      cur.skyMid.copy(tgt.skyMid);
      cur.skyHorizon.copy(tgt.skyHorizon);
      cur.skyNadir.copy(tgt.skyNadir);
      cur.horizonGlow.copy(tgt.horizonGlow);
      cur.sunColor.copy(tgt.sunColor);
      cur.sunDir.copy(tgt.sunDir);
      cur.starIntensity = tgt.starIntensity;
      cur.sunDiscIntensity = tgt.sunDiscIntensity;
      cur.fogColor.copy(tgt.fogColor);
      cur.fogDensity = tgt.fogDensity;
      cur.hemiSky.copy(tgt.hemiSky);
      cur.hemiGround.copy(tgt.hemiGround);
      cur.hemiIntensity = tgt.hemiIntensity;
      cur.sunLightColor.copy(tgt.sunLightColor);
      cur.sunLightIntensity = tgt.sunLightIntensity;
      cur.rimLightColor.copy(tgt.rimLightColor);
      cur.rimLightIntensity = tgt.rimLightIntensity;
      cur.exposure = tgt.exposure;
      cur.cloudShadow.copy(tgt.cloudShadow);
      cur.cloudBounce.copy(tgt.cloudBounce);
      cur.cloudTop.copy(tgt.cloudTop);
      cur.dustColor.copy(tgt.dustColor);
      cur.dustOpacity = tgt.dustOpacity;
      cur.beamColor.copy(tgt.beamColor);
      cur.beamOpacityScale = tgt.beamOpacityScale;
      cur.rainIntensity = tgt.rainIntensity;
      cur.starfieldOpacity = tgt.starfieldOpacity;
      cur.lightningChance = tgt.lightningChance;
      cur.windSpeedMult = tgt.windSpeedMult;
      this.weatherInitialized = true;
    } else {
      cur.skyTop.lerp(tgt.skyTop, alpha);
      cur.skyUpper.lerp(tgt.skyUpper, alpha);
      cur.skyMid.lerp(tgt.skyMid, alpha);
      cur.skyHorizon.lerp(tgt.skyHorizon, alpha);
      cur.skyNadir.lerp(tgt.skyNadir, alpha);
      cur.horizonGlow.lerp(tgt.horizonGlow, alpha);
      cur.sunColor.lerp(tgt.sunColor, alpha);
      cur.sunDir.lerp(tgt.sunDir, alpha).normalize();
      cur.starIntensity += (tgt.starIntensity - cur.starIntensity) * alpha;
      cur.sunDiscIntensity += (tgt.sunDiscIntensity - cur.sunDiscIntensity) * alpha;
      cur.fogColor.lerp(tgt.fogColor, alpha);
      cur.fogDensity += (tgt.fogDensity - cur.fogDensity) * alpha;
      cur.hemiSky.lerp(tgt.hemiSky, alpha);
      cur.hemiGround.lerp(tgt.hemiGround, alpha);
      cur.hemiIntensity += (tgt.hemiIntensity - cur.hemiIntensity) * alpha;
      cur.sunLightColor.lerp(tgt.sunLightColor, alpha);
      cur.sunLightIntensity += (tgt.sunLightIntensity - cur.sunLightIntensity) * alpha;
      cur.rimLightColor.lerp(tgt.rimLightColor, alpha);
      cur.rimLightIntensity += (tgt.rimLightIntensity - cur.rimLightIntensity) * alpha;
      cur.exposure += (tgt.exposure - cur.exposure) * alpha;
      cur.cloudShadow.lerp(tgt.cloudShadow, alpha);
      cur.cloudBounce.lerp(tgt.cloudBounce, alpha);
      cur.cloudTop.lerp(tgt.cloudTop, alpha);
      cur.dustColor.lerp(tgt.dustColor, alpha);
      cur.dustOpacity += (tgt.dustOpacity - cur.dustOpacity) * alpha;
      cur.beamColor.lerp(tgt.beamColor, alpha);
      cur.beamOpacityScale += (tgt.beamOpacityScale - cur.beamOpacityScale) * alpha;
      cur.rainIntensity += (tgt.rainIntensity - cur.rainIntensity) * alpha;
      cur.starfieldOpacity += (tgt.starfieldOpacity - cur.starfieldOpacity) * alpha;
      cur.lightningChance += (tgt.lightningChance - cur.lightningChance) * alpha;
      cur.windSpeedMult += (tgt.windSpeedMult - cur.windSpeedMult) * alpha;
    }

    // Subtle distant sheet-lightning flashes during Stormy Rain Clouds
    if (!immediate && cur.lightningChance > 0.4 && level.mode !== 'lobby') {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        const strength = 0.58 + Math.random() * 0.42;
        this.lightningFlash = strength;
        this.lightningDoublePulse = 0.13;
        this.lightningCooldown = 5.4 + Math.random() * 5.2;
        if (this.onThunderCallback) {
          this.onThunderCallback(strength);
        }
      }
      if (this.lightningDoublePulse > 0) {
        this.lightningDoublePulse -= dt;
        if (this.lightningDoublePulse <= 0) {
          this.lightningFlash = Math.max(this.lightningFlash, 0.52);
        }
      }
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.4);
    } else if (!immediate) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.5);
    }

    const flash = this.lightningFlash;

    // Apply sky dome shader uniforms
    this.skyUniforms.uTopColor.value.copy(cur.skyTop);
    this.skyUniforms.uUpperColor.value.copy(cur.skyUpper);
    this.skyUniforms.uMidColor.value.copy(cur.skyMid);
    this.skyUniforms.uHorizonColor.value.copy(cur.skyHorizon);
    this.skyUniforms.uNadirColor.value.copy(cur.skyNadir);
    this.skyUniforms.uHorizonGlow.value.copy(cur.horizonGlow);
    this.skyUniforms.uSunColor.value.copy(cur.sunColor);
    this.skyUniforms.uSunDir.value.copy(cur.sunDir);
    this.skyUniforms.uStarIntensity.value = cur.starIntensity;
    this.skyUniforms.uSunDiscIntensity.value = cur.sunDiscIntensity;
    this.skyUniforms.uLightningFlash.value = flash;

    // Apply cloud shading uniforms (with subtle distant lightning glow across cloud tops)
    this.cloudUniforms.uCloudShadow.value.copy(cur.cloudShadow);
    this.cloudUniforms.uCloudBounce.value.copy(cur.cloudBounce);
    this.cloudUniforms.uCloudTop.value.copy(cur.cloudTop);
    if (flash > 0.01) {
      this.cloudUniforms.uCloudTop.value.lerp(this.tmpLightningColor, flash * 0.45);
      this.cloudUniforms.uCloudBounce.value.lerp(this.tmpLightningColor, flash * 0.30);
    }
    this.cloudUniforms.uSunDir.value.copy(cur.sunDir);

    // Fog
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(cur.fogColor);
      if (flash > 0.01) {
        this.scene.fog.color.lerp(this.tmpLightningColor, flash * 0.16);
      }
      this.scene.fog.density = cur.fogDensity;
    }

    // 3-point stylized lighting (keep platforms, hazards & climber bright and super clear!)
    this.hemiLight.color.copy(cur.hemiSky);
    this.hemiLight.groundColor.copy(cur.hemiGround);
    this.hemiLight.intensity = cur.hemiIntensity + flash * 0.42;

    this.sunLight.color.copy(cur.sunLightColor);
    this.sunLight.intensity = cur.sunLightIntensity + flash * 0.28;

    this.rimLight.color.copy(cur.rimLightColor);
    this.rimLight.intensity = cur.rimLightIntensity + flash * 0.65;
    this.renderer.toneMappingExposure = cur.exposure;

    // Atmosphere dust motes & directional sunbeam/moonbeam shafts
    if (this.dustMotes && this.dustMotes.material instanceof THREE.PointsMaterial) {
      this.dustMotes.material.color.copy(cur.dustColor);
      this.dustMotes.material.opacity = cur.dustOpacity;
    }
    for (let i = 0; i < this.sunbeams.length; i++) {
      const sb = this.sunbeams[i];
      const mat = sb.mesh.material as THREE.MeshBasicMaterial;
      mat.color.copy(cur.beamColor);
      sb.baseOpacity = (0.075 + (i % 3) * 0.02) * cur.beamOpacityScale;
      sb.mesh.visible = sb.baseOpacity > 0.008;
    }

    // Falling rain streak particles (single draw call LineSegments wrapping around focusPos)
    if (this.rainLines) {
      const rainActive = cur.rainIntensity > 0.02 && focusPos !== null;
      this.rainLines.visible = rainActive;
      if (rainActive && focusPos) {
        const rainMat = this.rainLines.material as THREE.LineBasicMaterial;
        rainMat.opacity = cur.rainIntensity * (0.44 + flash * 0.16);
        this.rainLines.position.set(focusPos.x, focusPos.y, focusPos.z);

        const posAttr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const count = this.rainSpeeds.length;
        const stepDt = Math.min(0.05, Math.max(0, dt));
        const windX = -3.8;
        const windZ = -1.6;
        const streakScale = 0.048;

        for (let i = 0; i < count; i++) {
          const i3 = i * 3;
          const spd = this.rainSpeeds[i];
          let ox = this.rainOffsets[i3] + windX * stepDt;
          let oy = this.rainOffsets[i3 + 1] - spd * stepDt;
          let oz = this.rainOffsets[i3 + 2] + windZ * stepDt;

          if (oy < -9) oy += 30;
          if (ox < -21) ox += 42;
          else if (ox > 21) ox -= 42;
          if (oz < -21) oz += 42;
          else if (oz > 21) oz -= 42;

          this.rainOffsets[i3] = ox;
          this.rainOffsets[i3 + 1] = oy;
          this.rainOffsets[i3 + 2] = oz;

          const v6 = i * 6;
          arr[v6] = ox;
          arr[v6 + 1] = oy;
          arr[v6 + 2] = oz;
          arr[v6 + 3] = ox - windX * streakScale;
          arr[v6 + 4] = oy + spd * streakScale;
          arr[v6 + 5] = oz - windZ * streakScale;
        }
        posAttr.needsUpdate = true;
      }
    }

    // Twinkling 3D starfield particles (GPU-animated single draw call following camera)
    if (this.starfieldPoints) {
      const starsActive = cur.starfieldOpacity > 0.02;
      this.starfieldPoints.visible = starsActive;
      if (starsActive) {
        this.starfieldPoints.position.copy(this.camera.position);
        this.starfieldUniforms.uTime.value = elapsed;
        this.starfieldUniforms.uOpacity.value = cur.starfieldOpacity;
      }
    }
  }

  private getCachedParticleMat(colorHex: string, emissiveIntensity = 0.45): THREE.MeshStandardMaterial {
    const key = `${colorHex}_${emissiveIntensity.toFixed(2)}`;
    let mat = this.particleMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity,
        roughness: 0.25,
        metalness: 0.08,
      });
      this.particleMatCache.set(key, mat);
    }
    return mat;
  }

  public spawnDashRing(x: number, y: number, z: number, yaw: number, colorHex: string): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedDashRingGeo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    this.particlesGroup.add(mesh);
    this.shockRings.push({
      mesh,
      mat,
      life: 0.28,
      maxLife: 0.28,
      startScale: 0.65,
      endScale: 2.25,
      baseOpacity: 0.82,
      riseSpeed: 0,
    });
  }

  public spawnDoubleJumpRing(x: number, y: number, z: number, colorHex = '#38bdf8'): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ring.position.set(x, y + 0.12, z);
    this.particlesGroup.add(ring);
    this.shockRings.push({
      mesh: ring,
      mat: ringMat,
      life: 0.34,
      maxLife: 0.34,
      startScale: 0.6,
      endScale: 2.5,
      baseOpacity: 0.9,
      riseSpeed: -0.6,
    });

    const mat = this.getCachedParticleMat(colorHex, 0.7);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const mesh = new THREE.Mesh(this.sharedPuffGeo, mat);
      mesh.position.set(x + Math.cos(ang) * 0.32, y + 0.1, z + Math.sin(ang) * 0.32);
      this.particlesGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * 3.4,
        vy: -1.2 + Math.random() * 1.4,
        vz: Math.sin(ang) * 3.4,
        life: 0.34,
        maxLife: 0.34,
        gravity: 3.0,
        spin: 5,
        baseScale: 0.72,
      });
    }
  }

  public spawnSpringShockwave(x: number, y: number, z: number): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffca28',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ring.position.set(x, y + 0.08, z);
    this.particlesGroup.add(ring);
    this.shockRings.push({
      mesh: ring,
      mat: ringMat,
      life: 0.38,
      maxLife: 0.38,
      startScale: 0.85,
      endScale: 4.4,
      baseOpacity: 0.92,
      riseSpeed: 0.15,
    });
    this.spawnBurst(x, y + 0.25, z, '#ffca28', 10);
  }

  public spawnLavaBounceBurst(x: number, y: number, z: number): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ff6b6b',
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ring.position.set(x, y + 0.2, z);
    this.particlesGroup.add(ring);
    this.shockRings.push({
      mesh: ring,
      mat: ringMat,
      life: 0.48,
      maxLife: 0.48,
      startScale: 0.9,
      endScale: 5.2,
      baseOpacity: 0.95,
      riseSpeed: 1.8,
    });
    this.spawnBurst(x, y + 0.5, z, '#ff9800', 14);
    this.spawnBurst(x, y + 0.7, z, '#ffe066', 10);
  }

  public addDynamicStar(st: StarDef): void {
    if (this.starMeshes.has(st.id)) return;
    const mesh = this.createStarMesh(st);
    this.levelGroup.add(mesh);
    this.starMeshes.set(st.id, mesh);
    this.spawnBurst(st.x, st.y, st.z, '#ffe066', 8);
  }

  public addStarfallStar(st: StarDef, landSurfaceY: number): void {
    if (this.starMeshes.has(st.id)) return;
    const mesh = this.createStarMesh(st);
    this.levelGroup.add(mesh);
    this.starMeshes.set(st.id, mesh);

    // Sparkling golden landing ring pulsing right on the target platform!
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffe066',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const landRing = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    landRing.position.set(st.x, landSurfaceY + 0.08, st.z);
    landRing.scale.setScalar(1.35);
    this.levelGroup.add(landRing);
    this.starfallLandingRings.set(st.id, landRing);

    this.spawnBurst(st.x, st.y, st.z, '#ffe066', 6);
    this.spawnBurst(st.x, landSurfaceY + 0.2, st.z, '#ffca28', 6);
  }

  public spawnBoostPadBurst(x: number, y: number, z: number): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#10d998',
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ring.position.set(x, y + 0.14, z);
    this.particlesGroup.add(ring);
    this.shockRings.push({
      mesh: ring,
      mat: ringMat,
      life: 0.42,
      maxLife: 0.42,
      startScale: 0.75,
      endScale: 3.8,
      baseOpacity: 0.94,
      riseSpeed: 2.2,
    });
    this.spawnBurst(x, y + 0.35, z, '#ffca28', 10);
    this.spawnBurst(x, y + 0.55, z, '#10d998', 8);
  }

  public spawnStreakBurst(x: number, y: number, z: number, streak: number): void {
    const color = streak >= 8 ? '#a855f7' : streak >= 5 ? '#ff5d6c' : '#ffca28';
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ring.position.set(x, y + 0.25, z);
    this.particlesGroup.add(ring);
    this.shockRings.push({
      mesh: ring,
      mat: ringMat,
      life: 0.38,
      maxLife: 0.38,
      startScale: 0.65,
      endScale: 3.1,
      baseOpacity: 0.88,
      riseSpeed: 1.4,
    });
    this.spawnBurst(x, y + 0.6, z, color, 10);
  }

  public spawnCrateShatterBurst(x: number, y: number, z: number): void {
    // Cheerful golden shock ring + vibrant confetti burst!
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffe066',
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ring.position.set(x, y, z);
    this.particlesGroup.add(ring);
    this.shockRings.push({
      mesh: ring,
      mat: ringMat,
      life: 0.42,
      maxLife: 0.42,
      startScale: 0.7,
      endScale: 3.6,
      baseOpacity: 0.95,
      riseSpeed: 0.8,
    });

    const colors = ['#ffe066', '#ff5d6c', '#38bdf8', '#10d998', '#a855f7', '#ff9f1c'];
    const count = this.isMobileGpu ? 14 : 24;
    for (let i = 0; i < count; i++) {
      const col = colors[i % colors.length];
      const useConfetti = i % 3 !== 0;
      const mat = this.getCachedParticleMat(col, 0.7);
      const mesh = new THREE.Mesh(useConfetti ? this.sharedConfettiGeo : this.sharedParticleGeo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = 3.2 + Math.random() * 4.5;
      this.particlesGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 3.2 + Math.random() * 4.6,
        vz: Math.sin(ang) * spd,
        life: 0.65 + Math.random() * 0.35,
        maxLife: 1.0,
        gravity: 9.2,
        spin: 8.5,
        baseScale: useConfetti ? 1.25 : 0.78,
      });
    }
  }

  public spawnRainbowGateBurst(x: number, y: number, z: number, yaw: number): void {
    // Prismatic dash ring + rainbow speed-trail burst!
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ff9f1c',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.sharedDashRingGeo, ringMat);
    ring.position.set(x, y, z);
    ring.rotation.y = yaw;
    this.particlesGroup.add(ring);
    this.shockRings.push({
      mesh: ring,
      mat: ringMat,
      life: 0.45,
      maxLife: 0.45,
      startScale: 1.3,
      endScale: 3.8,
      baseOpacity: 0.92,
      riseSpeed: 0.4,
    });

    const rainbow = ['#ff4d6d', '#ff9f1c', '#ffe066', '#10d998', '#38bdf8', '#a855f7'];
    const count = this.isMobileGpu ? 14 : 24;
    for (let i = 0; i < count; i++) {
      const col = rainbow[i % rainbow.length];
      const mat = this.getCachedParticleMat(col, 0.95);
      const mesh = new THREE.Mesh(i % 2 === 0 ? this.sharedSparkGeo : this.sharedConfettiGeo, mat);
      const a = (i / count) * Math.PI * 2;
      mesh.position.set(x + Math.cos(a) * 0.9, y + Math.sin(a) * 0.9, z);
      mesh.rotation.set(Math.random() * Math.PI, yaw, Math.random() * Math.PI);
      const spd = 2.6 + Math.random() * 4.2;
      this.particlesGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd + Math.sin(yaw) * 3.5,
        vy: 1.5 + Math.random() * 3.4,
        vz: Math.sin(a) * spd + Math.cos(yaw) * 3.5,
        life: 0.55 + Math.random() * 0.25,
        maxLife: 0.8,
        gravity: 3.8,
        spin: 7.0,
        baseScale: 1.15,
      });
    }
  }

  public spawnEmoteBurst(x: number, y: number, z: number, kind: EmoteKind): void {
    const colors =
      kind === 'spin_jump'
        ? ['#ffe066', '#38bdf8', '#ffffff']
        : kind === 'wave'
          ? ['#38bdf8', '#10d998', '#ffe066']
          : ['#ff5d6c', '#ffe066', '#10d998', '#38bdf8', '#a855f7', '#ff9f1c'];
    const count = kind === 'confetti_pop' ? (this.isMobileGpu ? 16 : 26) : this.isMobileGpu ? 8 : 14;
    for (let i = 0; i < count; i++) {
      const col = colors[i % colors.length];
      const mat = this.getCachedParticleMat(col, 0.8);
      const mesh = new THREE.Mesh(
        kind === 'confetti_pop' ? this.sharedConfettiGeo : this.sharedParticleGeo,
        mat,
      );
      mesh.position.set(x, y + 1.25, z);
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const spd = (kind === 'confetti_pop' ? 2.6 : 1.8) + Math.random() * 2.4;
      this.particlesGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: (kind === 'confetti_pop' ? 3.8 : 2.2) + Math.random() * 2.8,
        vz: Math.sin(a) * spd,
        life: 0.65 + Math.random() * 0.3,
        maxLife: 0.95,
        gravity: kind === 'confetti_pop' ? 7.5 : 3.2,
        spin: 7.5,
        baseScale: kind === 'confetti_pop' ? 1.15 : 0.72,
      });
    }
    if (kind === 'spin_jump') {
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#ffe066',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
      ring.position.set(x, y + 0.18, z);
      this.particlesGroup.add(ring);
      this.shockRings.push({
        mesh: ring,
        mat: ringMat,
        life: 0.38,
        maxLife: 0.38,
        startScale: 0.65,
        endScale: 2.8,
        baseOpacity: 0.85,
        riseSpeed: 1.5,
      });
    }
  }

  public spawnGlideWisp(x: number, y: number, z: number, colorHex: string): void {
    const mat = this.getCachedParticleMat(colorHex, 0.55);
    const mesh = new THREE.Mesh(this.sharedPuffGeo, mat);
    mesh.position.set(x + (Math.random() - 0.5) * 0.65, y, z + (Math.random() - 0.5) * 0.65);
    this.particlesGroup.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 0.9,
      vy: 0.8 + Math.random() * 0.6,
      vz: (Math.random() - 0.5) * 0.9,
      life: 0.42,
      maxLife: 0.42,
      gravity: 0.4,
      spin: 2.5,
      baseScale: 0.62,
    });
  }

  private createGliderRibbon(): GliderWingRibbon {
    const segCount = this.isMobileGpu ? 12 : 20;
    const positions = new Float32Array(segCount * 2 * 3);
    const colors = new Float32Array(segCount * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < segCount - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(colors, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('color', colAttr);
    geo.setIndex(indices);

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    this.particlesGroup.add(mesh);

    const points = Array.from({ length: segCount }, () => new THREE.Vector3());
    return {
      mesh,
      geo,
      mat,
      positions,
      colors,
      points,
      activeCount: 0,
      fadeAlpha: 0,
      sampleAccum: 0,
    };
  }

  private resetGliderRibbon(ribbon: GliderWingRibbon | null): void {
    if (!ribbon) return;
    ribbon.activeCount = 0;
    ribbon.fadeAlpha = 0;
    ribbon.sampleAccum = 0;
    ribbon.mesh.visible = false;
    ribbon.mat.opacity = 0;
  }

  private disposeGliderRibbon(ribbon: GliderWingRibbon | null): void {
    if (!ribbon) return;
    this.particlesGroup.remove(ribbon.mesh);
    ribbon.geo.dispose();
    ribbon.mat.dispose();
  }

  private updateGliderRibbon(
    ribbon: GliderWingRibbon | null,
    tipPos: THREE.Vector3 | null,
    active: boolean,
    palette: string[],
    dt: number,
  ): void {
    if (!ribbon) return;
    const maxPts = ribbon.points.length;

    if (active && tipPos) {
      ribbon.fadeAlpha = Math.min(1, ribbon.fadeAlpha + dt * 8.0);
      if (ribbon.activeCount === 0) {
        for (let i = 0; i < maxPts; i++) {
          ribbon.points[i].copy(tipPos);
        }
        ribbon.activeCount = 2;
        ribbon.sampleAccum = 0;
      } else {
        ribbon.points[0].copy(tipPos);
        const sampleInterval = this.isMobileGpu ? 0.028 : 0.018;
        ribbon.sampleAccum += dt;
        if (ribbon.sampleAccum >= sampleInterval) {
          ribbon.sampleAccum = 0;
          const top = Math.min(ribbon.activeCount, maxPts - 1);
          for (let i = top; i >= 1; i--) {
            ribbon.points[i].copy(ribbon.points[i - 1]);
          }
          if (ribbon.activeCount < maxPts) {
            ribbon.activeCount++;
          }
        }
        // Subtle upward lift drift on trailing wake
        for (let i = 1; i < ribbon.activeCount; i++) {
          ribbon.points[i].y += 0.36 * dt;
        }
      }
    } else {
      if (ribbon.fadeAlpha <= 0.01 || ribbon.activeCount < 2) {
        ribbon.mesh.visible = false;
        ribbon.mat.opacity = 0;
        ribbon.activeCount = 0;
        ribbon.fadeAlpha = 0;
        return;
      }
      // Smooth fade-out & gentle upward dispersion when landing or releasing glide
      ribbon.fadeAlpha = Math.max(0, ribbon.fadeAlpha - dt * 3.1);
      for (let i = 0; i < ribbon.activeCount; i++) {
        ribbon.points[i].y += 0.52 * dt;
      }
      if (ribbon.fadeAlpha <= 0.01) {
        ribbon.mesh.visible = false;
        ribbon.mat.opacity = 0;
        ribbon.activeCount = 0;
        return;
      }
    }

    if (ribbon.activeCount < 2) {
      ribbon.mesh.visible = false;
      return;
    }

    const palLen = Math.max(1, palette.length);
    const camPos = this.camera.position;

    for (let i = 0; i < maxPts; i++) {
      const idx = Math.min(i, ribbon.activeCount - 1);
      const p = ribbon.points[idx];
      const prev = ribbon.points[Math.max(0, idx - 1)];
      const next = ribbon.points[Math.min(ribbon.activeCount - 1, idx + 1)];

      this.tmpRibbonDir.subVectors(prev, next);
      if (this.tmpRibbonDir.lengthSq() < 1e-6) {
        this.tmpRibbonDir.set(0, 1, 0);
      }

      // Billboard ribbon width perpendicular to both trail tangent and view ray
      this.tmpRibbonSide.subVectors(camPos, p).cross(this.tmpRibbonDir);
      if (this.tmpRibbonSide.lengthSq() < 1e-6) {
        this.tmpRibbonSide.set(1, 0, 0);
      } else {
        this.tmpRibbonSide.normalize();
      }

      const t = i / Math.max(1, ribbon.activeCount - 1);
      const taper = i >= ribbon.activeCount ? 0 : Math.max(0, 1 - t) * (1 - t * 0.3);
      const halfWidth = taper * 0.145 * ribbon.fadeAlpha;

      const v0 = i * 6;
      ribbon.positions[v0] = p.x + this.tmpRibbonSide.x * halfWidth;
      ribbon.positions[v0 + 1] = p.y + this.tmpRibbonSide.y * halfWidth;
      ribbon.positions[v0 + 2] = p.z + this.tmpRibbonSide.z * halfWidth;
      ribbon.positions[v0 + 3] = p.x - this.tmpRibbonSide.x * halfWidth;
      ribbon.positions[v0 + 4] = p.y - this.tmpRibbonSide.y * halfWidth;
      ribbon.positions[v0 + 5] = p.z - this.tmpRibbonSide.z * halfWidth;

      // Multi-stop gradient color along ribbon matching the equipped glider style
      const u = Math.min(1, t) * (palLen - 1);
      const cIdx0 = Math.floor(u);
      const cIdx1 = Math.min(palLen - 1, cIdx0 + 1);
      const cFrac = u - cIdx0;
      this.tmpRibbonColA.set(palette[cIdx0] ?? '#ffffff');
      this.tmpRibbonColB.set(palette[cIdx1] ?? '#7dd3fc');
      this.tmpRibbonColMix.copy(this.tmpRibbonColA).lerp(this.tmpRibbonColB, cFrac);

      ribbon.colors[v0] = this.tmpRibbonColMix.r;
      ribbon.colors[v0 + 1] = this.tmpRibbonColMix.g;
      ribbon.colors[v0 + 2] = this.tmpRibbonColMix.b;
      ribbon.colors[v0 + 3] = this.tmpRibbonColMix.r;
      ribbon.colors[v0 + 4] = this.tmpRibbonColMix.g;
      ribbon.colors[v0 + 5] = this.tmpRibbonColMix.b;
    }

    (ribbon.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (ribbon.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    ribbon.mat.opacity = 0.78 * ribbon.fadeAlpha;
    ribbon.mesh.visible = true;
  }

  public spawnGliderWingTrail(
    x: number,
    y: number,
    z: number,
    gliderId: GliderId,
    colorHex: string,
    vx = 0,
    vy = 0,
    vz = 0,
    yaw = 0,
  ): void {
    // Style geometry, motion, and emissive glow to match the equipped wing style
    let geo: THREE.BufferGeometry = this.sharedConfettiGeo;
    let emissive = 0.72;
    let baseScale = 0.78;
    let life = 0.52 + Math.random() * 0.2;
    let gravity = 0.55;
    let spin = 4.6;
    let upDrift = 0.55 + Math.random() * 0.55;

    if (gliderId === 'cloud_feather') {
      // Soft sky/white/gold puffy cloud wisps & gentle tumbling feathers
      const usePuff = Math.random() < 0.52;
      geo = usePuff ? this.sharedPuffGeo : this.sharedConfettiGeo;
      emissive = usePuff ? 0.48 : 0.72;
      baseScale = usePuff ? 0.58 : 0.92;
      gravity = 0.35;
      spin = usePuff ? 2.0 : 5.4;
      upDrift = 0.65 + Math.random() * 0.5;
    } else if (gliderId === 'aero_hang') {
      // Sleek cyan/blue aerodynamic slipstream streaks & speed motes
      const useStreak = Math.random() < 0.62;
      geo = useStreak ? this.sharedSparkGeo : this.sharedParticleGeo;
      emissive = 0.92;
      baseScale = useStreak ? 0.76 : 0.54;
      life = 0.42 + Math.random() * 0.14;
      gravity = 0.18;
      spin = useStreak ? 0 : 7.0;
      upDrift = 0.25 + Math.random() * 0.35;
    } else if (gliderId === 'starlight_wings') {
      // Cosmic violet/magenta/starry twinkling crystal shards & stardust
      const useStar = Math.random() < 0.68;
      geo = useStar ? this.sharedParticleGeo : this.sharedConfettiGeo;
      emissive = 1.05;
      baseScale = useStar ? 0.68 : 0.82;
      life = 0.56 + Math.random() * 0.22;
      gravity = 0.12;
      spin = 7.8;
      upDrift = 0.50 + Math.random() * 0.65;
    } else if (gliderId === 'phoenix_gold') {
      // Fiery gold/orange/coral rising embers & glowing flame plumes
      const useEmber = Math.random() < 0.58;
      geo = useEmber ? this.sharedParticleGeo : this.sharedConfettiGeo;
      emissive = 1.1;
      baseScale = useEmber ? 0.64 : 0.9;
      life = 0.48 + Math.random() * 0.2;
      gravity = -0.75; // Hot embers gently rise!
      spin = 6.2;
      upDrift = 0.95 + Math.random() * 0.7;
    }

    const mat = this.getCachedParticleMat(colorHex, emissive);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(
      x + (Math.random() - 0.5) * 0.14,
      y + (Math.random() - 0.5) * 0.10,
      z + (Math.random() - 0.5) * 0.14,
    );
    if (geo === this.sharedSparkGeo) {
      mesh.rotation.set(0.18, yaw, 0);
    } else {
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    }

    this.particlesGroup.add(mesh);
    this.particles.push({
      mesh,
      vx: -vx * 0.18 + (Math.random() - 0.5) * 0.85,
      vy: -vy * 0.12 + upDrift,
      vz: -vz * 0.18 + (Math.random() - 0.5) * 0.85,
      life,
      maxLife: life,
      gravity,
      spin,
      baseScale,
    });
  }

  public spawnGliderWindRing(
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitchAngle: number,
    windColor: string,
    windAccent: string,
  ): void {
    // Sleek air-resistance wind ring trailing behind/around the gliding climber
    const backX = x - Math.sin(yaw) * 0.48;
    const backZ = z - Math.cos(yaw) * 0.48;
    const col = Math.random() < 0.72 ? windColor : windAccent;
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedDashRingGeo, mat);
    mesh.position.set(backX, y, backZ);
    mesh.rotation.set(pitchAngle * 0.8 + 0.32, yaw, 0);
    this.particlesGroup.add(mesh);
    this.shockRings.push({
      mesh,
      mat,
      life: 0.42,
      maxLife: 0.42,
      startScale: 0.58,
      endScale: 2.05,
      baseOpacity: 0.56,
      riseSpeed: 0.85,
    });
  }

  public spawnGliderDeployBurst(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    gliderId: GliderId = 'cloud_feather',
  ): void {
    const palette = getGliderVfxPalette(gliderId);
    const primaryCol = palette.windColor || colorHex;
    const accentCol = palette.windAccent || colorHex;

    // Crisp outer lift-catch air ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: primaryCol,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ring.position.set(x, y + 0.62, z);
    this.particlesGroup.add(ring);
    this.shockRings.push({
      mesh: ring,
      mat: ringMat,
      life: 0.38,
      maxLife: 0.38,
      startScale: 0.55,
      endScale: 2.65,
      baseOpacity: 0.82,
      riseSpeed: -0.35,
    });

    // Secondary accent wind-swirl ring for extra mid-fall air-catch pop
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: accentCol,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerRing = new THREE.Mesh(this.sharedFlatRingGeo, innerRingMat);
    innerRing.position.set(x, y + 0.82, z);
    this.particlesGroup.add(innerRing);
    this.shockRings.push({
      mesh: innerRing,
      mat: innerRingMat,
      life: 0.30,
      maxLife: 0.30,
      startScale: 0.35,
      endScale: 1.95,
      baseOpacity: 0.68,
      riseSpeed: 0.65,
    });

    const count = this.isMobileGpu ? 8 : 12;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const col = palette.trailPalette[i % palette.trailPalette.length] ?? colorHex;
      const mat = this.getCachedParticleMat(col, 0.85);
      const geo =
        gliderId === 'starlight_wings' || gliderId === 'phoenix_gold'
          ? i % 2 === 0
            ? this.sharedParticleGeo
            : this.sharedConfettiGeo
          : this.sharedConfettiGeo;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x + Math.cos(ang) * 0.52, y + 0.74, z + Math.sin(ang) * 0.52);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.particlesGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * 2.8,
        vy: 0.9 + Math.random() * 1.15,
        vz: Math.sin(ang) * 2.8,
        life: 0.46,
        maxLife: 0.46,
        gravity: 1.4,
        spin: 6.4,
        baseScale: 0.88,
      });
    }
  }

  public spawnJumpPuff(x: number, y: number, z: number): void {
    // Crisp expanding cloud-puff ground ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ringMesh.position.set(x, y + 0.06, z);
    this.particlesGroup.add(ringMesh);
    this.shockRings.push({
      mesh: ringMesh,
      mat: ringMat,
      life: 0.28,
      maxLife: 0.28,
      startScale: 0.45,
      endScale: 1.75,
      baseOpacity: 0.72,
      riseSpeed: 0.25,
    });

    // Soft white cloud puffs
    const mat = this.getCachedParticleMat('#ffffff', 0.25);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
      const mesh = new THREE.Mesh(this.sharedPuffGeo, mat);
      mesh.position.set(x + Math.cos(ang) * 0.22, y + 0.08, z + Math.sin(ang) * 0.22);
      this.particlesGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * (1.8 + Math.random() * 1.4),
        vy: 0.9 + Math.random() * 1.2,
        vz: Math.sin(ang) * (1.8 + Math.random() * 1.4),
        life: 0.34,
        maxLife: 0.34,
        gravity: 3.5,
        spin: 2.2,
        baseScale: 0.85,
      });
    }
  }

  public spawnLandingDust(x: number, y: number, z: number, intensity = 0.6): void {
    if (intensity > 0.3) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#fff8ec',
        transparent: true,
        opacity: Math.min(0.65, 0.35 + intensity * 0.32),
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
      ringMesh.position.set(x, y + 0.03, z);
      this.particlesGroup.add(ringMesh);
      this.shockRings.push({
        mesh: ringMesh,
        mat: ringMat,
        life: 0.26,
        maxLife: 0.26,
        startScale: 0.38,
        endScale: 1.25 + intensity * 0.65,
        baseOpacity: ringMat.opacity,
        riseSpeed: 0.12,
      });
    }
    const count = Math.round(5 + intensity * 5);
    const mat = this.getCachedParticleMat('#fff6e8', 0.2);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const spd = (1.6 + Math.random() * 2.2) * (0.65 + intensity * 0.6);
      const mesh = new THREE.Mesh(this.sharedPuffGeo, mat);
      mesh.position.set(x + Math.cos(ang) * 0.2, y + 0.08, z + Math.sin(ang) * 0.2);
      this.particlesGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 0.55 + Math.random() * 0.9,
        vz: Math.sin(ang) * spd,
        life: 0.32 + Math.random() * 0.14,
        maxLife: 0.46,
        gravity: 4.0,
        spin: 2.5,
        baseScale: 0.72 + intensity * 0.35,
      });
    }
  }

  public spawnBumpImpact(x: number, y: number, z: number): void {
    // Triple golden + cyan + white impact shock rings for visceral punch!
    for (const [color, endS, dur] of [
      ['#ffe066', 3.4, 0.36],
      ['#38bdf8', 2.6, 0.28],
      ['#ffffff', 2.0, 0.20],
    ] as const) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedDashRingGeo, mat);
      mesh.position.set(x, y, z);
      mesh.lookAt(this.camera.position);
      this.particlesGroup.add(mesh);
      this.shockRings.push({
        mesh,
        mat,
        life: dur,
        maxLife: dur,
        startScale: 0.38,
        endScale: endS,
        baseOpacity: 0.94,
        riseSpeed: 0,
      });
    }

    // Crisp fast directional sparks
    const sparkMat = this.getCachedParticleMat('#ffea70', 1.0);
    const accentMat = this.getCachedParticleMat('#38bdf8', 0.95);
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.3;
      const elev = (Math.random() - 0.25) * 1.1;
      const spd = 5.8 + Math.random() * 5.2;
      const mesh = new THREE.Mesh(this.sharedSparkGeo, i % 3 === 0 ? accentMat : sparkMat);
      mesh.position.set(x, y, z);
      const vx = Math.cos(ang) * Math.cos(elev) * spd;
      const vy = 2.4 + Math.sin(elev) * spd;
      const vz = Math.sin(ang) * Math.cos(elev) * spd;
      mesh.lookAt(x + vx, y + vy, z + vz);
      this.particlesGroup.add(mesh);
      this.particles.push({
        mesh,
        vx,
        vy,
        vz,
        life: 0.36 + Math.random() * 0.18,
        maxLife: 0.54,
        gravity: 11,
        spin: 0,
        baseScale: 1.12,
      });
    }
  }

  public spawnBumperBounce(x: number, y: number, z: number, colorHex = '#ff3d7f'): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ringMesh.position.set(x, y + 0.55, z);
    this.particlesGroup.add(ringMesh);
    this.shockRings.push({
      mesh: ringMesh,
      mat: ringMat,
      life: 0.36,
      maxLife: 0.36,
      startScale: 0.6,
      endScale: 3.4,
      baseOpacity: 0.95,
      riseSpeed: 0.9,
    });
    this.spawnBurst(x, y + 0.75, z, colorHex, 12);
    this.spawnBurst(x, y + 0.85, z, '#ffe066', 6);
  }

  public spawnNearMissSpark(x: number, y: number, z: number): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ringMesh.position.set(x, y + 0.35, z);
    this.particlesGroup.add(ringMesh);
    this.shockRings.push({
      mesh: ringMesh,
      mat: ringMat,
      life: 0.34,
      maxLife: 0.34,
      startScale: 0.5,
      endScale: 2.8,
      baseOpacity: 0.9,
      riseSpeed: 1.8,
    });
    this.spawnBurst(x, y + 0.7, z, '#38bdf8', 8);
    this.spawnBurst(x, y + 0.8, z, '#ffe066', 6);
  }

  public spawnStarBurst(x: number, y: number, z: number): void {
    // Rising golden halo ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffd54f',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ringMesh.position.set(x, y, z);
    this.particlesGroup.add(ringMesh);
    this.shockRings.push({
      mesh: ringMesh,
      mat: ringMat,
      life: 0.42,
      maxLife: 0.42,
      startScale: 0.5,
      endScale: 2.5,
      baseOpacity: 0.92,
      riseSpeed: 1.6,
    });

    // Radiant golden + white star sparkles
    const goldMat = this.getCachedParticleMat('#ffca28', 0.95);
    const whiteMat = this.getCachedParticleMat('#fffde7', 0.9);
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 2.8 + Math.random() * 3.8;
      const mesh = new THREE.Mesh(this.sharedParticleGeo, i % 3 === 0 ? whiteMat : goldMat);
      mesh.position.set(x, y, z);
      this.particlesGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 3.4 + Math.random() * 3.8,
        vz: Math.sin(ang) * spd,
        life: 0.48 + Math.random() * 0.22,
        maxLife: 0.7,
        gravity: 9.5,
        spin: 7.5,
        baseScale: 1.05,
      });
    }
  }

  public spawnCheckpointBurst(x: number, y: number, z: number): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#10d998',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ringMesh.position.set(x, y + 0.15, z);
    this.particlesGroup.add(ringMesh);
    this.shockRings.push({
      mesh: ringMesh,
      mat: ringMat,
      life: 0.48,
      maxLife: 0.48,
      startScale: 0.7,
      endScale: 3.4,
      baseOpacity: 0.88,
      riseSpeed: 2.2,
    });

    this.spawnBurst(x, y + 0.9, z, '#10d998', 10);
    this.spawnConfettiBurst(x, y + 1.4, z, 18);
  }

  public spawnConfettiBurst(x: number, y: number, z: number, count = 20): void {
    const palette = ['#ff5d6c', '#ffe066', '#10d998', '#38bdf8', '#a855f7', '#ff9f1c'];
    for (let i = 0; i < count; i++) {
      const col = palette[i % palette.length];
      const mat = this.getCachedParticleMat(col, 0.55);
      const mesh = new THREE.Mesh(this.sharedConfettiGeo, mat);
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.5,
        y + Math.random() * 0.4,
        z + (Math.random() - 0.5) * 0.5,
      );
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.45;
      const spd = 2.4 + Math.random() * 4.4;
      this.particlesGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 4.5 + Math.random() * 4.8,
        vz: Math.sin(ang) * spd,
        life: 0.85 + Math.random() * 0.45,
        maxLife: 1.3,
        gravity: 7.5,
        spin: 8.5 + Math.random() * 5.0,
        baseScale: 1.15,
      });
    }
  }

  public spawnTrampolineBurst(x: number, y: number, z: number): void {
    for (const [col, endS, dur] of [
      ['#ff4d94', 4.0, 0.42],
      ['#ffe066', 3.1, 0.34],
    ] as const) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
      ringMesh.position.set(x, y + 0.16, z);
      this.particlesGroup.add(ringMesh);
      this.shockRings.push({
        mesh: ringMesh,
        mat: ringMat,
        life: dur,
        maxLife: dur,
        startScale: 0.75,
        endScale: endS,
        baseOpacity: 0.94,
        riseSpeed: 2.6,
      });
    }
    this.spawnConfettiBurst(x, y + 0.65, z, 16);
  }

  public spawnShieldPopBurst(x: number, y: number, z: number): void {
    for (const [col, endS, dur] of [
      ['#7dd3fc', 3.4, 0.36],
      ['#f9a8d4', 2.5, 0.28],
    ] as const) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(this.sharedDashRingGeo, ringMat);
      ringMesh.position.set(x, y, z);
      ringMesh.lookAt(this.camera.position);
      this.particlesGroup.add(ringMesh);
      this.shockRings.push({
        mesh: ringMesh,
        mat: ringMat,
        life: dur,
        maxLife: dur,
        startScale: 0.5,
        endScale: endS,
        baseOpacity: 0.95,
        riseSpeed: 0.4,
      });
    }
    this.spawnBurst(x, y, z, '#7dd3fc', 10);
    this.spawnBurst(x, y, z, '#f9a8d4', 8);
  }

  public spawnPowerUpCollectBurst(x: number, y: number, z: number, kind: PowerUpKind): void {
    const col = kind === 'shield_bubble' ? '#38bdf8' : '#ff5d6c';
    const ringMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ringMesh.position.set(x, y, z);
    this.particlesGroup.add(ringMesh);
    this.shockRings.push({
      mesh: ringMesh,
      mat: ringMat,
      life: 0.40,
      maxLife: 0.40,
      startScale: 0.55,
      endScale: 3.0,
      baseOpacity: 0.92,
      riseSpeed: 1.5,
    });
    if (kind === 'rainbow_fizz') {
      this.spawnConfettiBurst(x, y, z, 16);
    } else {
      this.spawnBurst(x, y, z, '#7dd3fc', 12);
      this.spawnBurst(x, y, z, '#ffffff', 6);
    }
  }

  public spawnRainbowTrailSpark(x: number, y: number, z: number, colorHex: string): void {
    const mat = this.getCachedParticleMat(colorHex, 0.95);
    const mesh = new THREE.Mesh(this.sharedParticleGeo, mat);
    mesh.position.set(
      x + (Math.random() - 0.5) * 0.28,
      y + (Math.random() - 0.5) * 0.22,
      z + (Math.random() - 0.5) * 0.28,
    );
    this.particlesGroup.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 0.9 + Math.random() * 0.9,
      vz: (Math.random() - 0.5) * 1.4,
      life: 0.34,
      maxLife: 0.34,
      gravity: 1.6,
      spin: 6.5,
      baseScale: 0.82,
    });
  }

  public spawnWindRingBurst(x: number, y: number, z: number): void {
    for (const [col, endS, dur] of [
      ['#38bdf8', 4.2, 0.42],
      ['#ffe066', 3.0, 0.32],
    ] as const) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(this.sharedDashRingGeo, ringMat);
      ringMesh.position.set(x, y, z);
      ringMesh.lookAt(this.camera.position);
      this.particlesGroup.add(ringMesh);
      this.shockRings.push({
        mesh: ringMesh,
        mat: ringMat,
        life: dur,
        maxLife: dur,
        startScale: 0.65,
        endScale: endS,
        baseOpacity: 0.92,
        riseSpeed: 0.3,
      });
    }
    this.spawnBurst(x, y, z, '#7dd3fc', 12);
    this.spawnBurst(x, y, z, '#ffe066', 8);
  }

  private spawnZipSpeedLine(x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
    if (this.particles.length >= this.maxParticles) return;
    const col = Math.random() < 0.5 ? '#ffe066' : '#38bdf8';
    const mat = this.getCachedParticleMat(col);
    const mesh = new THREE.Mesh(this.sharedSparkGeo, mat);
    const ox = (Math.random() - 0.5) * 1.1;
    const oy = (Math.random() - 0.5) * 0.7;
    const oz = (Math.random() - 0.5) * 1.1;
    mesh.position.set(x + ox, y + oy, z + oz);
    mesh.lookAt(x + ox + vx, y + oy + vy, z + oz + vz);
    mesh.scale.set(0.85, 0.85, 2.2);
    this.particlesGroup.add(mesh);
    this.particles.push({
      mesh,
      vx: -vx * 0.18,
      vy: -vy * 0.12,
      vz: -vz * 0.18,
      life: 0.28,
      maxLife: 0.28,
      gravity: 0,
      spin: 0,
      baseScale: 1.0,
    });
  }

  private spawnRisingWindPuff(x: number, y: number, z: number): void {
    if (this.particles.length >= this.maxParticles) return;
    const col = Math.random() < 0.55 ? '#e0f7ff' : '#38bdf8';
    const mat = this.getCachedParticleMat(col);
    const mesh = new THREE.Mesh(this.sharedPuffGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(0.52);
    this.particlesGroup.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 1.2,
      vy: 6.5 + Math.random() * 4.5,
      vz: (Math.random() - 0.5) * 1.2,
      life: 0.55,
      maxLife: 0.55,
      gravity: -2.2,
      spin: 4.5,
      baseScale: 0.52,
    });
  }

  public spawnGeyserLiftBurst(x: number, y: number, z: number): void {
    for (const [col, endS, dur, rise] of [
      ['#e0f7ff', 3.6, 0.44, 5.2],
      ['#38bdf8', 2.8, 0.36, 4.0],
    ] as const) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
      ring.position.set(x, y + 0.3, z);
      this.particlesGroup.add(ring);
      this.shockRings.push({
        mesh: ring,
        mat: ringMat,
        life: dur,
        maxLife: dur,
        startScale: 0.65,
        endScale: endS,
        baseOpacity: 0.9,
        riseSpeed: rise,
      });
    }
    this.spawnBurst(x, y + 0.5, z, '#e0f7ff', 10);
    this.spawnBurst(x, y + 0.8, z, '#38bdf8', 10);
  }

  public spawnPopUpPadBurst(x: number, y: number, z: number): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ff5d8f',
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ring.position.set(x, y + 0.25, z);
    this.particlesGroup.add(ring);
    this.shockRings.push({
      mesh: ring,
      mat: ringMat,
      life: 0.4,
      maxLife: 0.4,
      startScale: 0.55,
      endScale: 3.4,
      baseOpacity: 0.94,
      riseSpeed: 2.0,
    });
    this.spawnBurst(x, y + 0.45, z, '#ffe066', 10);
    this.spawnBurst(x, y + 0.5, z, '#ff5d8f', 8);
  }

  public spawnConveyorSpark(x: number, y: number, z: number): void {
    this.spawnBurst(x, y + 0.15, z, '#22d3ee', 8);
    this.spawnBurst(x, y + 0.25, z, '#e0f7ff', 6);
  }

  public spawnShockwaveDodgeBurst(x: number, y: number, z: number): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#e879f9',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ring.position.set(x, y + 0.2, z);
    this.particlesGroup.add(ring);
    this.shockRings.push({
      mesh: ring,
      mat: ringMat,
      life: 0.36,
      maxLife: 0.36,
      startScale: 0.45,
      endScale: 2.8,
      baseOpacity: 0.92,
      riseSpeed: 1.6,
    });
    this.spawnBurst(x, y + 0.35, z, '#f0abfc', 9);
    this.spawnBurst(x, y + 0.4, z, '#ffe066', 7);
  }

  public spawnComboFeverBurst(x: number, y: number, z: number): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffe066',
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.sharedFlatRingGeo, ringMat);
    ring.position.set(x, y + 0.3, z);
    this.particlesGroup.add(ring);
    this.shockRings.push({
      mesh: ring,
      mat: ringMat,
      life: 0.48,
      maxLife: 0.48,
      startScale: 0.6,
      endScale: 4.0,
      baseOpacity: 0.96,
      riseSpeed: 1.6,
    });
    this.spawnBurst(x, y + 0.7, z, '#ffe066', 14);
    this.spawnBurst(x, y + 0.8, z, '#ff9f1c', 10);
  }

  public spawnSummitFireworks(x: number, y: number, z: number): void {
    // Celebratory triple-color Summit Crown fireworks + confetti fountain!
    const offsets = [
      [0, 1.4, 0, '#ffe066'],
      [-1.8, 2.2, -1.0, '#ff5d6c'],
      [1.8, 2.4, 1.0, '#38bdf8'],
    ] as const;
    for (const [ox, oy, oz, col] of offsets) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(this.sharedDashRingGeo, ringMat);
      ringMesh.position.set(x + ox, y + oy, z + oz);
      ringMesh.lookAt(this.camera.position);
      this.particlesGroup.add(ringMesh);
      this.shockRings.push({
        mesh: ringMesh,
        mat: ringMat,
        life: 0.56,
        maxLife: 0.56,
        startScale: 0.5,
        endScale: 4.5,
        baseOpacity: 0.95,
        riseSpeed: 0.8,
      });
      this.spawnBurst(x + ox, y + oy, z + oz, col, 12);
    }
    this.spawnConfettiBurst(x, y + 1.6, z, 28);
  }

  private spawnDashTrailPuff(x: number, y: number, z: number, colorHex: string): void {
    const mat = this.getCachedParticleMat(colorHex, 0.7);
    const mesh = new THREE.Mesh(this.sharedPuffGeo, mat);
    mesh.position.set(
      x + (Math.random() - 0.5) * 0.22,
      y + (Math.random() - 0.5) * 0.18,
      z + (Math.random() - 0.5) * 0.22,
    );
    this.particlesGroup.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 0.7 + Math.random() * 0.9,
      vz: (Math.random() - 0.5) * 1.4,
      life: 0.26,
      maxLife: 0.26,
      gravity: 1.5,
      spin: 3.4,
      baseScale: 0.92,
    });

    // Crisp bright cyan plasma spark paired with the trail puff
    const sparkMat = this.getCachedParticleMat('#7ceeff', 1.1);
    const spark = new THREE.Mesh(this.sharedParticleGeo, sparkMat);
    spark.position.set(
      x + (Math.random() - 0.5) * 0.3,
      y + (Math.random() - 0.5) * 0.24,
      z + (Math.random() - 0.5) * 0.3,
    );
    this.particlesGroup.add(spark);
    this.particles.push({
      mesh: spark,
      vx: (Math.random() - 0.5) * 2.2,
      vy: 0.4 + Math.random() * 1.2,
      vz: (Math.random() - 0.5) * 2.2,
      life: 0.22,
      maxLife: 0.22,
      gravity: 2.0,
      spin: 6.5,
      baseScale: 0.58,
    });
  }

  private spawnLavaEmber(x: number, y: number, z: number): void {
    const mat = this.getCachedParticleMat('#ffae33', 1.1);
    const mesh = new THREE.Mesh(this.sharedParticleGeo, mat);
    mesh.position.set(x, y, z);
    this.particlesGroup.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 2.8 + Math.random() * 2.8,
      vz: (Math.random() - 0.5) * 1.4,
      life: 1.1 + Math.random() * 0.5,
      maxLife: 1.6,
      gravity: -0.6,
      spin: 4.5,
      baseScale: 0.65,
    });
  }

  public spawnBurst(x: number, y: number, z: number, colorHex: string, count = 10): void {
    const mat = this.getCachedParticleMat(colorHex, 0.45);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.sharedParticleGeo, mat);
      mesh.position.set(x, y, z);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 2.5 + Math.random() * 4.5;
      this.particlesGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 3.0 + Math.random() * 4.5,
        vz: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        gravity: 14,
        spin: 5.0,
        baseScale: 1.0,
      });
    }
  }

  public render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private createSkyDome(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(320, 48, 32);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uTopColor;
        uniform vec3 uUpperColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uNadirColor;
        uniform vec3 uHorizonGlow;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uStarIntensity;
        uniform float uSunDiscIntensity;
        uniform float uLightningFlash;
        varying vec3 vDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {
          vec3 dir = normalize(vDir);
          float h = dir.y;

          // Smooth 5-stop arena & weather sky gradient
          vec3 col = mix(uNadirColor, uHorizonColor, smoothstep(-0.38, 0.02, h));
          col = mix(col, uMidColor, smoothstep(0.0, 0.22, h));
          col = mix(col, uUpperColor, smoothstep(0.18, 0.52, h));
          col = mix(col, uTopColor, smoothstep(0.45, 0.88, h));

          // Arena horizon atmospheric band
          float horizonBand = exp(-abs(h - 0.01) * 9.0);
          col += uHorizonGlow * horizonBand * 0.24;

          // Radiant sun / moon halo + Mie scatter + soft directional sunbeams
          float sunDot = max(dot(dir, uSunDir), 0.0);
          float discScale = clamp(uSunDiscIntensity, 0.0, 1.0);
          col += uHorizonGlow * pow(sunDot, 4.0) * (0.12 + 0.20 * discScale);
          col += uSunColor * pow(sunDot, 22.0) * (0.10 + 0.48 * discScale);

          // Subtle radiating sunbeam streaks around sun
          vec3 sunRight = normalize(cross(vec3(0.0, 1.0, 0.0), uSunDir));
          vec3 sunUp = cross(uSunDir, sunRight);
          float ang = atan(dot(dir, sunUp), dot(dir, sunRight));
          float beams = 0.5 + 0.5 * sin(ang * 9.0 + uTime * 0.18) * cos(ang * 5.0 - uTime * 0.11);
          col += uSunColor * pow(sunDot, 6.0) * beams * 0.16 * discScale;

          // Crisp stylized solar/lunar disc (dimmed cleanly behind storm overcast)
          float disc = smoothstep(0.9945, 0.9972, sunDot) * smoothstep(0.25, 0.85, discScale);
          col = mix(col, uSunColor, disc);

          // Twinkling starfield in Starry Night Skies & cosmic arenas
          if (uStarIntensity > 0.01 && h > 0.03) {
            vec2 starUv = dir.xz / (h + 0.35) * 44.0;
            vec2 cell = floor(starUv);
            vec2 gv = fract(starUv) - 0.5;
            float rnd = hash21(cell);
            if (rnd > 0.895) {
              float d = length(gv);
              float twinkle = 0.62 + 0.38 * sin(uTime * (2.2 + rnd * 4.2) + rnd * 40.0);
              float star = smoothstep(0.17, 0.02, d) * twinkle;
              col += vec3(0.95, 0.97, 1.0) * star * uStarIntensity * smoothstep(0.03, 0.32, h);
            }
          }

          // Subtle distant sheet-lightning illumination in storm clouds
          if (uLightningFlash > 0.005) {
            float stormBand = smoothstep(-0.08, 0.35, h) * smoothstep(0.88, 0.18, h);
            col += vec3(0.78, 0.90, 1.0) * uLightningFlash * (0.14 + 0.26 * horizonBand + 0.18 * stormBand);
          }

          // Delicate high-altitude cirrus cloud wisps
          if (h > 0.05) {
            vec2 skyUv = dir.xz / (h + 0.28) * 1.45;
            float wisp = sin(skyUv.x * 2.4 + uTime * 0.03 + sin(skyUv.y * 1.9)) *
                         cos(skyUv.y * 2.8 - uTime * 0.02);
            float wispMask = smoothstep(0.48, 0.90, wisp) * smoothstep(0.05, 0.26, h) * smoothstep(0.84, 0.35, h);
            col = mix(col, mix(uHorizonGlow, vec3(1.0), 0.65), wispMask * 0.20);
          } else {
            // Soft luminous cloud-sea strata below the horizon so looking down has rich depth
            vec2 seaUv = dir.xz / (-h + 0.36) * 0.85;
            float billow1 = sin(seaUv.x * 2.1 + uTime * 0.04) * cos(seaUv.y * 1.8 - uTime * 0.03);
            float billow2 = sin((seaUv.x + seaUv.y) * 3.1 - uTime * 0.025) * 0.5;
            float seaMask = smoothstep(-0.15, 0.72, billow1 + billow2) * smoothstep(0.0, -0.24, h);
            vec3 softCloudSea = mix(uNadirColor, uHorizonGlow, smoothstep(-0.65, -0.05, h));
            col = mix(col, softCloudSea, seaMask * 0.36);
          }

          // Subtle dithering to prevent any color banding
          col += (hash21(gl_FragCoord.xy) - 0.5) / 255.0;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    return new THREE.Mesh(geo, mat);
  }

  private createLavaMesh(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(260, 260, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: this.lavaUniforms,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vec2 p = vWorldPos.xz * 0.24;
          float w1 = sin(p.x * 1.6 + uTime * 2.1) * cos(p.y * 1.5 - uTime * 1.7);
          float w2 = sin((p.x + p.y * 1.15) * 2.5 - uTime * 2.9) * 0.52;
          float w3 = cos((p.x * 1.2 - p.y * 1.4) * 3.4 + uTime * 2.4) * 0.36;
          float field = clamp(0.5 + 0.34 * w1 + 0.26 * w2 + 0.18 * w3, 0.0, 1.0);
          float ridge = 1.0 - abs(w1 + w2 * 0.55);

          // Crisp Clean-Vector stepped molten bands for rich contrast from above
          float bands = smoothstep(0.28, 0.36, field) * 0.45 + smoothstep(0.56, 0.64, field) * 0.55;

          vec3 deepCrimson = vec3(0.68, 0.06, 0.30);
          vec3 neonCoral = vec3(0.98, 0.26, 0.22);
          vec3 neonOrange = vec3(1.0, 0.54, 0.12);
          vec3 hotGold = vec3(1.0, 0.94, 0.54);

          vec3 col = mix(deepCrimson, neonCoral, smoothstep(0.0, 0.5, bands));
          col = mix(col, neonOrange, smoothstep(0.45, 1.0, bands));

          // Luminous molten energy veins
          float veins = pow(clamp(ridge, 0.0, 1.0), 5.0);
          col = mix(col, hotGold, veins * 0.85);

          // Crisp stylized glowing vector grid shimmer
          vec2 g = abs(fract(p * 0.55) - 0.5);
          float line = smoothstep(0.455, 0.492, max(g.x, g.y));
          col += vec3(1.0, 0.88, 0.50) * line * (0.26 + 0.14 * sin(uTime * 3.8));

          // Distance fade toward horizon
          float dist = length(vUv - 0.5) * 2.0;
          float alpha = smoothstep(1.0, 0.70, dist) * 0.94;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    return new THREE.Mesh(geo, mat);
  }

  private createPlatformMesh(p: PlatformDef): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(p.curX, p.curY, p.curZ);

    const baseColor = new THREE.Color(p.color);
    // Richer side contrast with a subtle deep-navy cool shift so floating platforms pop sharply in 3D
    const sideColor = baseColor.clone().multiplyScalar(0.66).lerp(new THREE.Color('#1e2942'), 0.14);
    const bevelRadius = Math.min(0.18, p.h * 0.24);

    // 1. High-poly sculpted beveled lower chassis (looks substantial when viewed from below!)
    const bodyH = p.h * 0.58;
    const bodyGeo = new RoundedBoxGeometry(p.w * 0.93, bodyH, p.d * 0.93, 4, bevelRadius * 0.85);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: sideColor,
      roughness: 0.44,
      metalness: 0.12,
      envMapIntensity: 1.15,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = -p.h * 0.21;
    body.castShadow = true;
    body.receiveShadow = true;
    grp.add(body);

    // 1b. Sculpted underside trim plate + levitation thruster core ring for true Super-3D silhouette from below
    const underGeo = new RoundedBoxGeometry(p.w * 0.76, Math.max(0.09, p.h * 0.14), p.d * 0.76, 3, 0.04);
    const underMat = new THREE.MeshStandardMaterial({
      color: sideColor.clone().multiplyScalar(0.72),
      roughness: 0.42,
      metalness: 0.22,
    });
    const under = new THREE.Mesh(underGeo, underMat);
    under.position.y = -p.h * 0.48;
    grp.add(under);

    if (p.kind !== 'lobby') {
      const thrusterRingMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.22,
        metalness: 0.65,
      });
      const ringScale = Math.min(1.5, Math.max(0.65, Math.min(p.w, p.d) * 0.22));
      const tRing = new THREE.Mesh(this.sharedThrusterRingGeo, thrusterRingMat);
      tRing.rotation.x = Math.PI / 2;
      tRing.scale.setScalar(ringScale);
      tRing.position.y = -p.h * 0.55;
      grp.add(tRing);

      const coreColor =
        p.kind === 'disappearing'
          ? '#ff2e63'
          : p.kind === 'moving'
            ? '#38bdf8'
            : p.kind === 'summit'
              ? '#ffca28'
              : p.color;
      const tCore = new THREE.Mesh(
        this.sharedThrusterCoreGeo,
        new THREE.MeshStandardMaterial({
          color: coreColor,
          emissive: coreColor,
          emissiveIntensity: 0.75,
          roughness: 0.16,
          metalness: 0.2,
        }),
      );
      tCore.scale.set(ringScale * 1.15, ringScale * 0.55, ringScale * 1.15);
      tCore.position.y = -p.h * 0.56;
      grp.add(tCore);
    }

    // 2. Crisp glossy ivory-white high-poly trim collar right beneath the top deck
    const collarH = Math.max(0.15, p.h * 0.22);
    const collarGeo = new RoundedBoxGeometry(p.w + 0.10, collarH, p.d + 0.10, 4, bevelRadius * 0.62);
    const collarMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.18,
      metalness: 0.14,
      envMapIntensity: 1.2,
    });
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.y = p.h * 0.14;
    collar.castShadow = true;
    collar.receiveShadow = true;
    grp.add(collar);

    // 3. High-poly beveled textured top deck cap with crisp specular rim + satin deck pad
    const capH = p.h * 0.35;
    const capGeo = new RoundedBoxGeometry(p.w + 0.18, capH, p.d + 0.18, 5, bevelRadius);
    const topTex = this.textures.platformTop[p.kind] ?? this.textures.platformTop.normal;
    const capMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      map: topTex,
      bumpMap: this.textures.platformBump,
      bumpScale: 0.032,
      roughnessMap: this.textures.platformRoughness,
      roughness: p.kind === 'summit' ? 0.38 : 0.70,
      metalness: p.kind === 'summit' ? 0.34 : 0.08,
      envMapIntensity: 1.15,
      emissive: p.kind === 'disappearing' ? new THREE.Color('#ff2e63') : new THREE.Color('#000000'),
      emissiveIntensity: p.kind === 'disappearing' ? 0.22 : 0,
    });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = p.h * 0.33;
    cap.castShadow = true;
    cap.receiveShadow = true;
    grp.add(cap);

    // 3b. High-poly metallic domed corner rivets for super-3D tactile trim
    if (p.kind !== 'lobby') {
      const studMat = new THREE.MeshStandardMaterial({
        color: p.kind === 'summit' ? '#ffe066' : '#f8fafc',
        roughness: 0.16,
        metalness: p.kind === 'summit' ? 0.88 : 0.42,
      });
      const sx = p.w * 0.5 - 0.26;
      const sz = p.d * 0.5 - 0.26;
      const sy = p.h * 0.5 + 0.015;
      for (const [cx, cz] of [
        [sx, sz],
        [-sx, sz],
        [sx, -sz],
        [-sx, -sz],
      ]) {
        const stud = new THREE.Mesh(this.sharedStudGeo, studMat);
        stud.position.set(cx, sy, cz);
        grp.add(stud);
        const dome = new THREE.Mesh(this.sharedStudDomeGeo, studMat);
        dome.position.set(cx, sy + 0.03, cz);
        grp.add(dome);
      }
    }

    // 4. Type-specific glowing accents & sculpted architectural details
    if (p.kind === 'moving') {
      const stripGeo = new RoundedBoxGeometry(p.w + 0.24, 0.11, p.d + 0.24, 3, 0.05);
      const stripMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 0.8,
        roughness: 0.16,
        metalness: 0.28,
      });
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.name = 'MovingGlowStrip';
      strip.position.y = p.h * 0.14;
      grp.add(strip);
    }

    if (p.kind === 'disappearing') {
      const stripGeo = new RoundedBoxGeometry(p.w + 0.24, 0.12, p.d + 0.24, 3, 0.05);
      const stripMat = new THREE.MeshStandardMaterial({
        color: '#ff477e',
        emissive: '#ff2e63',
        emissiveIntensity: 0.72,
        roughness: 0.18,
      });
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.name = 'HazardGlowStrip';
      strip.position.y = p.h * 0.14;
      grp.add(strip);
    }

    if (p.isIcy) {
      const frostGeo = new RoundedBoxGeometry(p.w + 0.18, 0.14, p.d + 0.18, 3, 0.05);
      const frostMat = new THREE.MeshStandardMaterial({
        color: '#e0f7ff',
        emissive: '#38bdf8',
        emissiveIntensity: 0.42,
        roughness: 0.08,
        metalness: 0.25,
        transparent: true,
        opacity: 0.82,
      });
      const frost = new THREE.Mesh(frostGeo, frostMat);
      frost.name = 'IcyFrostStrip';
      frost.position.y = p.h * 0.42;
      grp.add(frost);
    }

    if (p.kind === 'boost') {
      const stripGeo = new RoundedBoxGeometry(p.w + 0.24, 0.13, p.d + 0.24, 3, 0.05);
      const stripMat = new THREE.MeshStandardMaterial({
        color: '#10d998',
        emissive: '#10d998',
        emissiveIntensity: 0.85,
        roughness: 0.14,
        metalness: 0.3,
      });
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.name = 'BoostGlowStrip';
      strip.position.y = p.h * 0.14;
      grp.add(strip);

      const padRingGeo = new THREE.TorusGeometry(Math.min(p.w, p.d) * 0.34, 0.09, 14, 36);
      const padRingMat = new THREE.MeshStandardMaterial({
        color: '#10d998',
        emissive: '#34d399',
        emissiveIntensity: 0.95,
        roughness: 0.14,
        metalness: 0.35,
      });
      const padRing = new THREE.Mesh(padRingGeo, padRingMat);
      padRing.name = 'BoostPadRing';
      padRing.rotation.x = Math.PI / 2;
      padRing.position.y = p.h * 0.5 + 0.08;
      grp.add(padRing);
    }

    if (p.kind === 'conveyor') {
      const stripGeo = new RoundedBoxGeometry(p.w + 0.24, 0.13, p.d + 0.24, 3, 0.05);
      const stripMat = new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        emissive: '#06b6d4',
        emissiveIntensity: 0.9,
        roughness: 0.14,
        metalness: 0.32,
      });
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.name = 'ConveyorGlowStrip';
      strip.position.y = p.h * 0.14;
      grp.add(strip);

      // Oriented directional conveyor deck overlay with 3 animated glowing 3D chevron bars!
      const beltGrp = new THREE.Group();
      beltGrp.position.y = p.h * 0.5 + 0.03;
      const dirX = p.conveyorDirX ?? 0;
      const dirZ = p.conveyorDirZ ?? -1;
      beltGrp.rotation.y = Math.atan2(dirX, dirZ);
      grp.add(beltGrp);

      // Rotate cap top texture visually by placing a thin oriented top belt plate on top
      const plateGeo = new THREE.PlaneGeometry(p.w * 0.86, p.d * 0.86);
      const plateMat = new THREE.MeshStandardMaterial({
        map: this.textures.platformTop.conveyor,
        emissive: '#0891b2',
        emissiveIntensity: 0.35,
        roughness: 0.26,
        metalness: 0.2,
      });
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.rotation.x = -Math.PI / 2;
      plate.position.y = 0.015;
      beltGrp.add(plate);

      const chevMat = new THREE.MeshStandardMaterial({
        color: '#e0f7ff',
        emissive: '#22d3ee',
        emissiveIntensity: 1.35,
        roughness: 0.12,
        metalness: 0.25,
      });
      const armLen = Math.min(p.w, p.d) * 0.36;
      const armGeo = new THREE.BoxGeometry(armLen, 0.045, 0.13);
      for (let ci = 0; ci < 3; ci++) {
        const chev = new THREE.Group();
        chev.name = `ConveyorChevron${ci}`;
        const leftArm = new THREE.Mesh(armGeo, chevMat);
        leftArm.position.set(-armLen * 0.33, 0.03, -0.06);
        leftArm.rotation.y = -0.58;
        const rightArm = new THREE.Mesh(armGeo, chevMat);
        rightArm.position.set(armLen * 0.33, 0.03, -0.06);
        rightArm.rotation.y = 0.58;
        chev.add(leftArm, rightArm);
        beltGrp.add(chev);
      }
    }

    if (p.kind === 'seesaw') {
      // Sculpted golden-navy central fulcrum pivot cylinder + glowing golden balance stripe!
      const isZAxis = p.seesawAxis === 'z';
      const pivotSpan = (isZAxis ? p.w : p.d) + 0.52;
      const navyMat = new THREE.MeshStandardMaterial({
        color: '#1e2942',
        roughness: 0.24,
        metalness: 0.55,
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#ffaa00',
        emissiveIntensity: 0.55,
        roughness: 0.16,
        metalness: 0.82,
      });
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, pivotSpan, 20), navyMat);
      if (isZAxis) {
        axle.rotation.z = Math.PI / 2;
      } else {
        axle.rotation.x = Math.PI / 2;
      }
      axle.position.y = -p.h * 0.42;
      grp.add(axle);

      for (const sign of [-1, 1]) {
        const capOrb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), goldMat);
        if (isZAxis) {
          capOrb.position.set(sign * (pivotSpan * 0.5), -p.h * 0.42, 0);
        } else {
          capOrb.position.set(0, -p.h * 0.42, sign * (pivotSpan * 0.5));
        }
        grp.add(capOrb);
      }

      // Crisp glowing golden fulcrum balance bar across top deck center
      const stripeW = isZAxis ? p.w + 0.14 : 0.24;
      const stripeD = isZAxis ? 0.24 : p.d + 0.14;
      const topStripe = new THREE.Mesh(new RoundedBoxGeometry(stripeW, 0.08, stripeD, 2, 0.03), goldMat);
      topStripe.position.y = p.h * 0.5 + 0.03;
      grp.add(topStripe);
    }

    if (p.kind === 'checkpoint') {
      // Twin high-poly sculpted pillars with base plinths & golden capitals
      const pillarMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.2,
        metalness: 0.18,
      });
      const goldTrimMat = new THREE.MeshStandardMaterial({
        color: '#ffca28',
        roughness: 0.18,
        metalness: 0.82,
      });
      for (const sx of [-1.55, 1.55]) {
        const plinth = new THREE.Mesh(this.sharedCpPlinthGeo, goldTrimMat);
        plinth.position.set(sx, p.h * 0.5 + 0.1, 0);
        grp.add(plinth);

        const pillar = new THREE.Mesh(this.sharedCpPillarGeo, pillarMat);
        pillar.position.set(sx, p.h * 0.5 + 0.92, 0);
        pillar.castShadow = true;
        grp.add(pillar);

        const capital = new THREE.Mesh(this.sharedCpPlinthGeo, goldTrimMat);
        capital.scale.set(0.85, 0.75, 0.85);
        capital.position.set(sx, p.h * 0.5 + 1.82, 0);
        grp.add(capital);
      }

      // Main high-poly glowing checkpoint arch torus
      const ringMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 0.7,
        roughness: 0.16,
        metalness: 0.4,
      });
      const ring = new THREE.Mesh(this.sharedCpRingGeo, ringMat);
      ring.name = 'CheckpointRing';
      ring.position.y = p.h * 0.5 + 1.65;
      grp.add(ring);

      // Rotating inner holographic energy ring
      const innerMat = new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        emissive: '#38bdf8',
        emissiveIntensity: 0.9,
        roughness: 0.14,
      });
      const inner = new THREE.Mesh(this.sharedCpInnerRingGeo, innerMat);
      inner.name = 'CheckpointInnerRing';
      inner.position.y = p.h * 0.5 + 1.65;
      grp.add(inner);
    }

    if (p.kind === 'summit') {
      // Grand high-poly 3-tier royal ivory & gold podium (48 radial segments)
      const baseStepGeo = new THREE.CylinderGeometry(p.w * 0.46, p.w * 0.5, 0.28, 48);
      const baseStepMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.2,
        metalness: 0.16,
      });
      const baseStep = new THREE.Mesh(baseStepGeo, baseStepMat);
      baseStep.position.y = p.h * 0.5 + 0.14;
      baseStep.receiveShadow = true;
      grp.add(baseStep);

      const goldStepGeo = new THREE.CylinderGeometry(p.w * 0.34, p.w * 0.38, 0.24, 48);
      const goldStepMat = new THREE.MeshStandardMaterial({
        color: '#ffca28',
        emissive: '#ff9800',
        emissiveIntensity: 0.26,
        roughness: 0.15,
        metalness: 0.84,
      });
      const goldStep = new THREE.Mesh(goldStepGeo, goldStepMat);
      goldStep.position.y = p.h * 0.5 + 0.36;
      goldStep.receiveShadow = true;
      grp.add(goldStep);

      // 6 decorative golden crown pillars around the summit rim
      const miniPillarGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.72, 16);
      const miniOrbGeo = new THREE.SphereGeometry(0.16, 16, 12);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const r = p.w * 0.43;
        const px = Math.cos(a) * r;
        const pz = Math.sin(a) * r;
        const mp = new THREE.Mesh(miniPillarGeo, baseStepMat);
        mp.position.set(px, p.h * 0.5 + 0.56, pz);
        grp.add(mp);
        const orb = new THREE.Mesh(miniOrbGeo, goldStepMat);
        orb.position.set(px, p.h * 0.5 + 0.98, pz);
        grp.add(orb);
      }

      // Double counter-rotating high-poly golden aura halos
      const haloGeo = new THREE.TorusGeometry(p.w * 0.42, 0.065, 16, 56);
      const haloMat = new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#ffca28',
        emissiveIntensity: 0.95,
        roughness: 0.18,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.name = 'SummitHalo';
      halo.rotation.x = Math.PI / 2;
      halo.position.y = p.h * 0.5 + 0.54;
      grp.add(halo);

      const halo2Geo = new THREE.TorusGeometry(p.w * 0.30, 0.045, 14, 48);
      const halo2 = new THREE.Mesh(halo2Geo, haloMat);
      halo2.name = 'SummitHalo2';
      halo2.rotation.x = Math.PI / 2;
      halo2.position.y = p.h * 0.5 + 0.68;
      grp.add(halo2);
    }

    if (p.isShortcut) {
      // Sleek high-visibility golden-cyan rim halo marking risk-reward shortcut pads!
      const scRingGeo = new THREE.TorusGeometry(Math.min(p.w, p.d) * 0.46, 0.065, 12, 32);
      const scRingMat = new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#38bdf8',
        emissiveIntensity: 0.95,
        roughness: 0.14,
        metalness: 0.45,
      });
      const scRing = new THREE.Mesh(scRingGeo, scRingMat);
      scRing.rotation.x = Math.PI / 2;
      scRing.position.y = p.h * 0.5 + 0.06;
      grp.add(scRing);
    }

    return grp;
  }

  private createWindmillMesh(wm: WindmillDef): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(wm.x, wm.y, wm.z);

    // Clear all-ages visual telegraph: glowing crimson-gold sweep-zone ring right on the platform surface!
    const sweepGeo = new THREE.RingGeometry(Math.max(0.5, wm.radius - 0.18), wm.radius + 0.04, 44);
    sweepGeo.rotateX(-Math.PI / 2);
    const sweepMat = new THREE.MeshBasicMaterial({
      color: '#ff477e',
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const sweepRing = new THREE.Mesh(sweepGeo, sweepMat);
    sweepRing.name = 'WindmillSweepRing';
    sweepRing.position.y = -0.58; // Just above the platform top
    grp.add(sweepRing);

    const rotor = new THREE.Group();
    rotor.name = 'WindmillRotor';
    grp.add(rotor);

    // High-poly metallic beveled hub + domed cap
    const hubMat = new THREE.MeshStandardMaterial({
      color: '#1e2942',
      roughness: 0.22,
      metalness: 0.65,
      envMapIntensity: 1.25,
    });
    const hub = new THREE.Mesh(this.sharedWindmillHubGeo, hubMat);
    hub.castShadow = true;
    rotor.add(hub);

    const hubCap = new THREE.Mesh(this.sharedWindmillCapGeo, hubMat);
    hubCap.position.y = 0.48;
    rotor.add(hubCap);

    // High-poly glowing warning collar on hub
    const collar = new THREE.Mesh(
      this.sharedWindmillCollarGeo,
      new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#ffae00',
        emissiveIntensity: 0.85,
        roughness: 0.16,
        metalness: 0.5,
      }),
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.28;
    rotor.add(collar);

    // High-poly striped rounded bumper bar (5 bevel segments)
    const barMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.textures.windmillStripe,
      emissive: '#ff2e55',
      emissiveIntensity: 0.20,
      roughness: 0.24,
      metalness: 0.12,
    });
    const bar = new THREE.Mesh(new RoundedBoxGeometry(wm.radius * 2, 0.44, 0.48, 5, 0.16), barMat);
    bar.castShadow = true;
    rotor.add(bar);

    // High-poly glowing golden end-bumper orbs + crisp visibility rings
    const tipMat = new THREE.MeshStandardMaterial({
      color: '#ffe066',
      emissive: '#ffaa00',
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.78,
    });
    for (const sign of [-1, 1]) {
      const tip = new THREE.Mesh(this.sharedWindmillTipGeo, tipMat);
      tip.position.x = sign * wm.radius;
      tip.castShadow = true;
      rotor.add(tip);
    }

    return grp;
  }

  private createPowerUpMesh(pu: PowerUpDef): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(pu.x, pu.y, pu.z);

    if (pu.kind === 'shield_bubble') {
      // Iridescent translucent soap-bubble pickup with glowing cyan shield-star core
      const outerMat = new THREE.MeshStandardMaterial({
        color: '#a5f3fc',
        emissive: '#38bdf8',
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.48,
        roughness: 0.08,
        metalness: 0.15,
      });
      const outer = new THREE.Mesh(new THREE.SphereGeometry(0.68, 22, 16), outerMat);
      outer.name = 'PowerUpOuter';
      grp.add(outer);

      const coreMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#38bdf8',
        emissiveIntensity: 0.95,
        roughness: 0.15,
        metalness: 0.4,
      });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), coreMat);
      grp.add(core);

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#f9a8d4',
        transparent: true,
        opacity: 0.78,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.04, 10, 28), ringMat);
      ring.rotation.x = Math.PI * 0.35;
      grp.add(ring);

      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.softGlow,
          color: '#7dd3fc',
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      glow.scale.set(2.3, 2.3, 1);
      grp.add(glow);
    } else {
      // Rainbow Speed Fizz: vibrant soda-star orb with dual colorful rainbow rings!
      const coreMat = new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#ff5d6c',
        emissiveIntensity: 0.75,
        roughness: 0.16,
        metalness: 0.55,
      });
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), coreMat);
      core.name = 'PowerUpOuter';
      grp.add(core);

      const r1 = new THREE.Mesh(
        new THREE.TorusGeometry(0.64, 0.06, 12, 32),
        new THREE.MeshStandardMaterial({ color: '#ff5d6c', emissive: '#ff5d6c', emissiveIntensity: 0.9, roughness: 0.15 }),
      );
      r1.rotation.x = Math.PI * 0.35;
      grp.add(r1);

      const r2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.54, 0.055, 12, 32),
        new THREE.MeshStandardMaterial({ color: '#10d998', emissive: '#38bdf8', emissiveIntensity: 0.9, roughness: 0.15 }),
      );
      r2.rotation.y = Math.PI * 0.45;
      r2.rotation.x = -Math.PI * 0.3;
      grp.add(r2);

      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.softGlow,
          color: '#ffe066',
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      glow.scale.set(2.4, 2.4, 1);
      grp.add(glow);
    }

    return grp;
  }

  private createWindRingMesh(wr: WindRingDef): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(wr.x, wr.y, wr.z);
    grp.rotation.y = wr.yaw;

    // Translucent swirling golden-cyan aperture disc inside the Zip-Ring
    const glowGeo = new THREE.CircleGeometry(wr.radius * 0.88, 32);
    const glowMat = new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowDisc = new THREE.Mesh(glowGeo, glowMat);
    glowDisc.name = 'WindRingGlow';
    grp.add(glowDisc);

    // Outer rotating cyan energy hoop + 4 golden aerodynamic zip vanes
    const spinner = new THREE.Group();
    spinner.name = 'WindRingSpinner';
    grp.add(spinner);

    const hoopMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.95,
      roughness: 0.16,
      metalness: 0.45,
    });
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(wr.radius, 0.14, 14, 40), hoopMat);
    spinner.add(hoop);

    const vaneMat = new THREE.MeshStandardMaterial({
      color: '#ffe066',
      emissive: '#ffae00',
      emissiveIntensity: 0.85,
      roughness: 0.14,
      metalness: 0.65,
    });
    const vaneGeo = new THREE.BoxGeometry(0.24, 0.62, 0.16);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const vane = new THREE.Mesh(vaneGeo, vaneMat);
      vane.position.set(Math.cos(a) * (wr.radius + 0.18), Math.sin(a) * (wr.radius + 0.18), 0);
      vane.rotation.z = a + Math.PI * 0.5;
      spinner.add(vane);
    }

    // Counter-rotating inner golden zip-ring halo!
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(wr.radius * 0.78, 0.065, 12, 36), vaneMat);
    innerRing.name = 'ZipInnerRing';
    grp.add(innerRing);

    return grp;
  }

  private createGeyserMesh(g: JetGeyserDef): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(g.x, g.y, g.z);

    // Glowing cyan-white base vent collar
    const ventMat = new THREE.MeshStandardMaterial({
      color: '#e0f7ff',
      emissive: '#38bdf8',
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.4,
    });
    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(g.radius * 0.72, 0.12, 12, 32), ventMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.1;
    grp.add(baseRing);

    // Tall translucent swirling cyan-white updraft column
    const colGeo = new THREE.CylinderGeometry(g.radius * 0.92, g.radius * 0.68, g.height, 24, 1, true);
    const colMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const col = new THREE.Mesh(colGeo, colMat);
    col.name = 'GeyserColumn';
    col.position.y = g.height * 0.5;
    grp.add(col);

    // 3 stacked rising wind-stream rings that scroll upward continuously
    const streamRingGeo = new THREE.TorusGeometry(g.radius * 0.76, 0.075, 10, 28);
    const streamRingMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let r = 0; r < 3; r++) {
      const sr = new THREE.Mesh(streamRingGeo, streamRingMat);
      sr.name = `GeyserRing${r}`;
      sr.rotation.x = Math.PI / 2;
      sr.position.y = 0.25 + (r / 3) * (g.height - 0.5);
      grp.add(sr);
    }

    return grp;
  }

  private createPopUpPadMesh(pad: PopUpPadDef): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(pad.x, pad.y, pad.z);
    grp.rotation.y = Math.atan2(pad.dirX, pad.dirZ);

    // Grounded metallic socket base
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#1e2942',
      roughness: 0.24,
      metalness: 0.6,
    });
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(pad.radius * 0.94, pad.radius * 1.04, 0.14, 24),
      baseMat,
    );
    base.position.y = 0.07;
    grp.add(base);

    // Springy accordion coil cylinder
    const coilMat = new THREE.MeshStandardMaterial({
      color: '#ffe066',
      emissive: '#f59e0b',
      emissiveIntensity: 0.5,
      roughness: 0.22,
      metalness: 0.55,
    });
    const coil = new THREE.Mesh(
      new THREE.CylinderGeometry(pad.radius * 0.42, pad.radius * 0.48, 0.34, 16),
      coilMat,
    );
    coil.name = 'PopUpCoil';
    coil.position.y = 0.2;
    grp.add(coil);

    // Bouncy coral-pink pop-up mushroom cap with golden rim & white launch chevron!
    const capGroup = new THREE.Group();
    capGroup.name = 'PopUpCap';
    capGroup.position.y = 0.36;
    grp.add(capGroup);

    const capMat = new THREE.MeshStandardMaterial({
      color: '#ff4d8d',
      emissive: '#ff2e7a',
      emissiveIntensity: 0.52,
      roughness: 0.18,
      metalness: 0.15,
    });
    const capDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(pad.radius * 0.92, pad.radius * 0.84, 0.2, 24),
      capMat,
    );
    capDisk.castShadow = true;
    capGroup.add(capDisk);

    const rimMat = new THREE.MeshStandardMaterial({
      color: '#ffe066',
      emissive: '#ffca28',
      emissiveIntensity: 0.85,
      roughness: 0.16,
      metalness: 0.5,
    });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(pad.radius * 0.92, 0.075, 12, 28), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.06;
    capGroup.add(rim);

    // Crisp white launch arrow on top pointing across the gap (+Z in local group)
    const arrowMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.52, 4), arrowMat);
    arrowCone.rotation.x = Math.PI / 2;
    arrowCone.position.set(0, 0.12, 0.12);
    capGroup.add(arrowCone);

    return grp;
  }

  private createPendulumMesh(pd: PendulumDef): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(pd.x, pd.y, pd.z);
    grp.rotation.y = pd.yaw;

    // Stylized overhead golden-ivory arch crossbar + twin slender support pillars
    const archMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.22,
      metalness: 0.22,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#ffca28',
      emissive: '#f59e0b',
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.72,
    });
    const spanHalf = 2.15;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, spanHalf * 2 + 0.3, 16), archMat);
    beam.rotation.z = Math.PI / 2;
    grp.add(beam);

    // Side finials on overhead crossbar
    for (const sx of [-spanHalf, spanHalf]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), goldMat);
      cap.position.set(sx, 0, 0);
      grp.add(cap);
    }

    // Pivot hub
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.34, 18), goldMat);
    hub.rotation.x = Math.PI / 2;
    grp.add(hub);

    // Subtle glowing floor warning strip along the swing line (at deck height = -length - 0.56)
    const warnMat = new THREE.MeshBasicMaterial({
      color: '#ff477e',
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const warnStrip = new THREE.Mesh(new THREE.PlaneGeometry(pd.length * 1.45, 0.28), warnMat);
    warnStrip.name = 'PendulumWarnStrip';
    warnStrip.rotation.x = -Math.PI / 2;
    warnStrip.position.set(0, -pd.length - 0.56, 0);
    grp.add(warnStrip);

    // Swinging pendulum arm + coral-gold mallet bob
    const arm = new THREE.Group();
    arm.name = 'PendulumArm';
    grp.add(arm);

    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, pd.length, 14), goldMat);
    rod.position.y = -pd.length * 0.5;
    rod.castShadow = true;
    arm.add(rod);

    const bobMat = new THREE.MeshStandardMaterial({
      color: '#ff477e',
      map: this.textures.windmillStripe,
      emissive: '#ff2e63',
      emissiveIntensity: 0.38,
      roughness: 0.22,
      metalness: 0.18,
    });
    const bob = new THREE.Mesh(new THREE.SphereGeometry(pd.bobRadius, 24, 18), bobMat);
    bob.position.set(0, -pd.length, 0);
    bob.castShadow = true;
    arm.add(bob);

    const bobRing = new THREE.Mesh(new THREE.TorusGeometry(pd.bobRadius * 1.04, 0.08, 12, 28), goldMat);
    bobRing.position.set(0, -pd.length, 0);
    arm.add(bobRing);

    return grp;
  }

  private createShockwaveMesh(sw: ShockwaveEmitterDef): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(sw.x, sw.y, sw.z);

    // Sleek dark-navy pedestal collar
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#1e2942',
      roughness: 0.24,
      metalness: 0.58,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.16, 22), baseMat);
    base.position.y = 0.08;
    grp.add(base);

    // Glowing magenta-violet pulse beacon dome
    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#e879f9',
      emissive: '#d946ef',
      emissiveIntensity: 0.85,
      roughness: 0.14,
      metalness: 0.25,
    });
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      beaconMat,
    );
    beacon.name = 'ShockwaveBeacon';
    beacon.position.y = 0.14;
    grp.add(beacon);

    // Telegraph inward-contracting charge ring
    const chargeMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const chargeRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.92, 32), chargeMat);
    chargeRing.name = 'ShockwaveChargeRing';
    chargeRing.rotation.x = -Math.PI / 2;
    chargeRing.position.y = 0.1;
    chargeRing.visible = false;
    grp.add(chargeRing);

    // Expanding bright neon-magenta jumpable shockwave torus ring (unit radius, scaled by currentRadius!)
    const pulseMat = new THREE.MeshStandardMaterial({
      color: '#f0abfc',
      emissive: '#d946ef',
      emissiveIntensity: 1.8,
      roughness: 0.12,
      metalness: 0.2,
      transparent: true,
      opacity: 0.92,
    });
    const pulseRing = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.085, 14, 40), pulseMat);
    pulseRing.name = 'ShockwavePulseRing';
    pulseRing.rotation.x = Math.PI / 2;
    pulseRing.position.y = 0.28;
    pulseRing.visible = false;
    grp.add(pulseRing);

    return grp;
  }

  private createMysteryCrateMesh(crate: MysteryCrateDef): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(crate.x, crate.y, crate.z);

    // Sculpted Clean Vector royal-sky beveled mystery crate body
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#4f46e5',
      emissive: '#3730a3',
      emissiveIntensity: 0.25,
      roughness: 0.26,
      metalness: 0.14,
    });
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.06, 1.06, 1.06, 4, 0.14), bodyMat);
    body.castShadow = true;
    grp.add(body);

    // Gleaming golden trim frame bands wrapping all 3 axes!
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#ffe066',
      emissive: '#ffaa00',
      emissiveIntensity: 0.55,
      roughness: 0.16,
      metalness: 0.84,
    });
    const bandA = new THREE.Mesh(new RoundedBoxGeometry(1.14, 0.18, 1.14, 2, 0.04), goldMat);
    const bandB = new THREE.Mesh(new RoundedBoxGeometry(0.18, 1.14, 1.14, 2, 0.04), goldMat);
    const bandC = new THREE.Mesh(new RoundedBoxGeometry(1.14, 1.14, 0.18, 2, 0.04), goldMat);
    grp.add(bandA, bandB, bandC);

    // Crisp glowing white-gold mystery diamond badges on all 4 sides + top
    const badgeMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ffe066',
      emissiveIntensity: 1.1,
      roughness: 0.12,
      metalness: 0.2,
    });
    const badgeGeo = new THREE.OctahedronGeometry(0.24, 0);
    const faceOffsets: [number, number, number][] = [
      [0, 0, 0.54],
      [0, 0, -0.54],
      [0.54, 0, 0],
      [-0.54, 0, 0],
      [0, 0.54, 0],
    ];
    for (const [fx, fy, fz] of faceOffsets) {
      const badge = new THREE.Mesh(badgeGeo, badgeMat);
      badge.position.set(fx, fy, fz);
      badge.scale.set(fx !== 0 ? 0.28 : 1, fy !== 0 ? 0.28 : 1, fz !== 0 ? 0.28 : 1);
      grp.add(badge);
    }

    // Soft radiant golden glow behind the floating crate
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.softGlow,
        color: '#ffe066',
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glow.scale.set(2.6, 2.6, 1);
    grp.add(glow);

    return grp;
  }

  private createRainbowGateMesh(gate: RainbowGateDef): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(gate.x, gate.y, gate.z);
    grp.rotation.y = gate.yaw;

    // 6-band glowing Clean Vector rainbow archway!
    const bands = ['#ff4d6d', '#ff9f1c', '#ffe066', '#10d998', '#38bdf8', '#a855f7'];
    const outerR = gate.width * 0.58;
    const bandStep = 0.13;
    for (let i = 0; i < bands.length; i++) {
      const r = outerR - i * bandStep;
      const mat = new THREE.MeshStandardMaterial({
        color: bands[i],
        emissive: bands[i],
        emissiveIntensity: 0.95,
        roughness: 0.16,
        metalness: 0.22,
      });
      const arc = new THREE.Mesh(new THREE.TorusGeometry(r, 0.072, 12, 32, Math.PI), mat);
      arc.position.y = -0.35;
      grp.add(arc);
    }

    // Sculpted fluffy ivory-gold cloud pedestals anchoring both arch feet
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#e0f2fe',
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.08,
    });
    const goldCapMat = new THREE.MeshStandardMaterial({
      color: '#ffe066',
      emissive: '#ffaa00',
      emissiveIntensity: 0.6,
      roughness: 0.16,
      metalness: 0.8,
    });
    const footX = outerR - bandStep * 2.5;
    for (const sx of [-footX, footX]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.46, 18, 14), cloudMat);
      puff.scale.set(1.25, 0.78, 1.05);
      puff.position.set(sx, -0.42, 0);
      grp.add(puff);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 10, 24), goldCapMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(sx, -0.32, 0);
      grp.add(ring);
    }

    // Shimmering translucent prismatic speed-portal inside the rainbow arch
    const innerR = outerR - bands.length * bandStep + 0.06;
    const portalMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.30,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const portal = new THREE.Mesh(new THREE.CircleGeometry(Math.max(0.7, innerR), 28, 0, Math.PI), portalMat);
    portal.name = 'RainbowGatePortal';
    portal.position.y = -0.35;
    grp.add(portal);

    // Floating white-gold forward boost chevron inside arch pointing along +Z
    const chevMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const chev = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 4), chevMat);
    chev.name = 'RainbowGateChevron';
    chev.rotation.x = Math.PI / 2;
    chev.position.set(0, 0.28, 0);
    grp.add(chev);

    return grp;
  }

  private createBumperMesh(b: BumperDef): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(b.x, b.y, b.z);

    // Sculpted chrome pedestal base
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#1e2942',
      roughness: 0.24,
      metalness: 0.6,
    });
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(b.radius * 0.85, b.radius * 0.98, 0.24, 24),
      baseMat,
    );
    base.position.y = 0.12;
    base.castShadow = true;
    grp.add(base);

    // Main glossy bouncy pillar body
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.22,
      metalness: 0.15,
    });
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(b.radius * 0.78, b.radius * 0.78, b.height * 0.72, 24),
      bodyMat,
    );
    body.position.y = 0.24 + b.height * 0.36;
    body.castShadow = true;
    grp.add(body);

    // Neon glowing pinball bounce cushion torus
    const ringMat = new THREE.MeshStandardMaterial({
      color: b.color,
      emissive: b.color,
      emissiveIntensity: 0.9,
      roughness: 0.16,
      metalness: 0.25,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(b.radius * 0.86, 0.19, 16, 32), ringMat);
    ring.name = 'BumperGlowRing';
    ring.rotation.x = Math.PI / 2;
    ring.position.y = b.height * 0.52;
    ring.castShadow = true;
    grp.add(ring);

    // Bright golden domed cap on top
    const capMat = new THREE.MeshStandardMaterial({
      color: '#ffe066',
      emissive: '#ffaa00',
      emissiveIntensity: 0.45,
      roughness: 0.16,
      metalness: 0.75,
    });
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(b.radius * 0.84, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      capMat,
    );
    cap.position.y = 0.24 + b.height * 0.70;
    cap.castShadow = true;
    grp.add(cap);

    return grp;
  }

  private createStarMesh(st: StarDef): THREE.Object3D {
    const holder = new THREE.Group();
    holder.position.set(st.x, st.y, st.z);

    if (this.starTemplate) {
      const clone = this.starTemplate.clone(true);
      clone.scale.setScalar(1.12);
      clone.traverse((n) => {
        if (n instanceof THREE.Mesh && n.material instanceof THREE.MeshStandardMaterial) {
          const mat = n.material.clone();
          mat.metalness = 0.86;
          mat.roughness = 0.14;
          mat.envMapIntensity = 1.3;
          mat.emissive = new THREE.Color('#ffaa00');
          mat.emissiveIntensity = 0.42;
          this.applyVectorRimShading(mat, new THREE.Color('#fff4b8'), 0.45, 2.1);
          n.material = mat;
        }
      });
      holder.add(clone);
    } else {
      const mat = new THREE.MeshStandardMaterial({
        color: '#ffca28',
        emissive: '#ffaa00',
        emissiveIntensity: 0.45,
        metalness: 0.84,
        roughness: 0.16,
      });
      holder.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), mat));
    }

    // Soft radiant golden glow sprite behind star
    const glowMat = new THREE.SpriteMaterial({
      map: this.textures.softGlow,
      color: '#ffe066',
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(2.2, 2.2, 1);
    holder.add(glow);

    return holder;
  }

  private createCrownMesh(): THREE.Object3D {
    const holder = new THREE.Group();

    if (this.crownTemplate) {
      const clone = this.crownTemplate.clone(true);
      clone.scale.setScalar(1.34);
      clone.traverse((n) => {
        if (n instanceof THREE.Mesh && n.material instanceof THREE.MeshStandardMaterial) {
          const orig = n.material;
          const mat = orig.clone();
          mat.envMapIntensity = 1.35;
          if (orig.name.includes('Gold')) {
            mat.metalness = 0.92;
            mat.roughness = 0.12;
            mat.emissive = new THREE.Color('#ffaa00');
            mat.emissiveIntensity = 0.32;
            this.applyVectorRimShading(mat, new THREE.Color('#fff6cc'), 0.52, 2.0);
          } else {
            // Ruby / Gemstones: crisp jewel shine
            mat.metalness = 0.22;
            mat.roughness = 0.06;
            mat.emissive = mat.color.clone();
            mat.emissiveIntensity = 0.52;
          }
          n.material = mat;
        }
      });
      holder.add(clone);
    } else {
      const mat = new THREE.MeshStandardMaterial({
        color: '#ffca28',
        emissive: '#ff9800',
        emissiveIntensity: 0.35,
        metalness: 0.88,
        roughness: 0.14,
      });
      holder.add(new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.25, 20, 44), mat));
    }

    // Dual high-poly orbiting golden shimmer rings around the Summit Crown
    const auraGeo = new THREE.TorusGeometry(1.42, 0.048, 16, 48);
    const auraMat = new THREE.MeshBasicMaterial({
      color: '#ffe57f',
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.crownAuraRing = new THREE.Mesh(auraGeo, auraMat);
    holder.add(this.crownAuraRing);

    const auraGeo2 = new THREE.TorusGeometry(1.68, 0.032, 14, 48);
    const auraMat2 = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.crownAuraRing2 = new THREE.Mesh(auraGeo2, auraMat2);
    holder.add(this.crownAuraRing2);

    // Radiant golden sun-flare glow behind the crown
    const glowMat = new THREE.SpriteMaterial({
      map: this.textures.softGlow,
      color: '#ffdc70',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.crownGlowSprite = new THREE.Sprite(glowMat);
    this.crownGlowSprite.scale.set(4.0, 4.0, 1);
    holder.add(this.crownGlowSprite);

    // Subtle rising sky beacon shaft so the Summit Crown is visible from far below
    const beaconGeo = new THREE.CylinderGeometry(0.45, 0.95, 14, 24, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: '#ffe066',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.y = 6.5;
    holder.add(beacon);

    // Warm golden point light casting local glow onto summit podium
    const crownLight = new THREE.PointLight(0xffd566, 9.0, 14, 2);
    crownLight.position.set(0, 0.3, 0);
    holder.add(crownLight);

    return holder;
  }

  private applyVectorRimShading(
    mat: THREE.MeshStandardMaterial,
    rimColor = new THREE.Color('#fff5e0'),
    strength = 0.28,
    power = 2.5,
    contourStrength = 0.22,
  ): void {
    const key = `clean-vector-rim-v4-${rimColor.getHexString()}-${strength.toFixed(2)}-${power.toFixed(1)}-${contourStrength.toFixed(2)}`;
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        vec3 rimNormal = normalize(vNormal);
        vec3 rimView = normalize(vViewPosition);
        float ndotv = max(dot(rimNormal, rimView), 0.0);
        float fresnel = pow(1.0 - ndotv, ${power.toFixed(2)});
        // Crisp dark-navy vector silhouette ink contour right at grazing edge
        float edgeInk = smoothstep(0.26, 0.05, ndotv) * ${contourStrength.toFixed(3)};
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.07, 0.11, 0.22), edgeInk);
        // Directional split rim: warm golden-hour sunlight on upper-right, cool sky-blue bounce on opposite side
        float sunSide = clamp(dot(rimNormal, normalize(vec3(0.55, 0.65, 0.52))) * 0.5 + 0.5, 0.0, 1.0);
        vec3 splitRim = mix(vec3(0.45, 0.80, 1.0), vec3(${rimColor.r.toFixed(3)}, ${rimColor.g.toFixed(3)}, ${rimColor.b.toFixed(3)}), sunSide);
        gl_FragColor.rgb += splitRim * fresnel * ${strength.toFixed(3)};
        #include <dithering_fragment>
        `,
      );
    };
    mat.customProgramCacheKey = () => key;
  }

  private applyCloudGoldenShading(mat: THREE.MeshStandardMaterial): void {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCloudShadow = this.cloudUniforms.uCloudShadow;
      shader.uniforms.uCloudBounce = this.cloudUniforms.uCloudBounce;
      shader.uniforms.uCloudTop = this.cloudUniforms.uCloudTop;
      shader.uniforms.uSunDir = this.cloudUniforms.uSunDir;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `
        #include <common>
        varying vec3 vCloudWorldNormal;
        `,
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
        #include <worldpos_vertex>
        vCloudWorldNormal = normalize(mat3(modelMatrix) * normal);
        `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `
        #include <common>
        uniform vec3 uCloudShadow;
        uniform vec3 uCloudBounce;
        uniform vec3 uCloudTop;
        uniform vec3 uSunDir;
        varying vec3 vCloudWorldNormal;
        `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        vec3 wn = normalize(vCloudWorldNormal);
        float upFactor = clamp(wn.y * 0.5 + 0.5, 0.0, 1.0);
        float sunWrap = clamp(dot(wn, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0);
        vec3 shadowUnder = mix(uCloudShadow, uCloudBounce, sunWrap);
        vec3 cloudTint = mix(shadowUnder, uCloudTop, smoothstep(0.16, 0.82, upFactor));
        float rimGlow = pow(sunWrap, 3.0) * 0.16;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * cloudTint + shadowUnder * (1.0 - upFactor) * 0.12 + uCloudBounce * rimGlow, 0.88);
        #include <dithering_fragment>
        `,
      );
    };
    mat.customProgramCacheKey = () => 'arena-dynamic-cloud-v3';
  }

  private createClimberVisual(c: ClimberEntity, showLabel: boolean): ClimberVisual {
    const root = new THREE.Group();
    const modelRoot = new THREE.Group();
    root.add(modelRoot);

    // Soft radial-gradient AO contact shadow directly beneath the climber's feet
    const shadowGeo = new THREE.PlaneGeometry(1.18, 1.18);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadow,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.y = 0.025;
    root.add(contactShadow);

    // Glowing high-poly ability aura ring around climber base
    const auraGeo = new THREE.RingGeometry(0.50, 0.66, 48);
    auraGeo.rotateX(-Math.PI / 2);
    const abilityAuraMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const abilityAuraRing = new THREE.Mesh(auraGeo, abilityAuraMat);
    abilityAuraRing.position.y = 0.08;
    abilityAuraRing.visible = false;
    root.add(abilityAuraRing);

    // Radiant golden Combo Fever aura ring around climber base
    const feverGeo = new THREE.RingGeometry(0.62, 0.86, 48);
    feverGeo.rotateX(-Math.PI / 2);
    const feverAuraMat = new THREE.MeshBasicMaterial({
      color: '#ffe066',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const feverAuraRing = new THREE.Mesh(feverGeo, feverAuraMat);
    feverAuraRing.position.y = 0.12;
    feverAuraRing.visible = false;
    root.add(feverAuraRing);

    // Translucent iridescent Shield Bubble sphere around climber when power-up is active
    const bubbleGeo = new THREE.SphereGeometry(0.96, 22, 16);
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: '#a5f3fc',
      emissive: '#38bdf8',
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0.34,
      roughness: 0.06,
      metalness: 0.15,
      depthWrite: false,
    });
    const shieldBubbleMesh = new THREE.Mesh(bubbleGeo, bubbleMat);
    shieldBubbleMesh.position.y = 0.88;
    shieldBubbleMesh.visible = false;
    root.add(shieldBubbleMesh);

    let labelSprite: THREE.Sprite | null = null;
    if (showLabel && !c.isLocal) {
      labelSprite = this.createNameSprite(c.name);
      labelSprite.position.set(0, 2.42, 0);
      root.add(labelSprite);
    }

    const vis: ClimberVisual = {
      root,
      modelRoot,
      skinId: -1,
      hatId: 'none',
      hatRig: null,
      gliderId: 'none',
      gliderRig: null,
      leftWingRibbon: null,
      rightWingRibbon: null,
      defaultHeadParts: [],
      torso: null,
      head: null,
      leftArm: null,
      rightArm: null,
      leftLeg: null,
      rightLeg: null,
      leftBrow: null,
      rightBrow: null,
      leftEyeGroup: null,
      rightEyeGroup: null,
      propellerBlades: null,
      floatingHalo: null,
      scarfUpper: null,
      scarfLower: null,
      leftFlame: null,
      rightFlame: null,
      abilityAuraRing,
      abilityAuraMat,
      feverAuraRing,
      feverAuraMat,
      shieldBubbleMesh,
      wingLeft: null,
      wingRight: null,
      orbitCharm: null,
      orbitAxis: 'y',
      packGlowMats: [],
      contactShadow,
      shadowOpacity: c.grounded ? 0.56 : 0,
      labelSprite,
      torsoBaseY: 0.45,
      haloBaseY: 0.745,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      prevGrounded: c.grounded,
      prevVy: c.vy,
      prevDashTimer: c.dashTimer,
      prevYaw: c.yaw,
      bankAngle: 0,
      idlePhase: c.botWobbleSeed * 1.3,
      flailPhase: c.botWobbleSeed,
      scarfWavePhase: c.botWobbleSeed * 2.1,
      blinkTimer: 1.5 + (Math.abs(c.botWobbleSeed) % 2.5),
      dashTrailAccum: 0,
      glideTrailAccum: 0,
      gliderWingTrailAccum: 0,
      gliderWindRingAccum: 0,
      gliderTrailColorIdx: 0,
      rainbowTrailAccum: 0,
      rainbowColorIdx: 0,
      feverTrailAccum: 0,
      zipTrailAccum: 0,
      landingBounce: 0,
      skinColorHex: '#29b6f6',
      abilityAccentHex: '#38bdf8',
    };
    this.applySkinToVisual(vis, c.skinId);
    this.applyHatToVisual(vis, c.hatId);
    this.applyGliderToVisual(vis, c.gliderId);
    return vis;
  }

  private applySkinToVisual(vis: ClimberVisual, skinId: number): void {
    const idx = ((skinId % SKINS.length) + SKINS.length) % SKINS.length;
    const skin = SKINS[idx] ?? SKINS[0];
    vis.skinColorHex = skin.bodyColor;
    vis.abilityAccentHex = skin.abilityAccent;
    if (vis.abilityAuraMat) {
      vis.abilityAuraMat.color.set(skin.abilityAccent);
    }
    if (vis.skinId === idx) return;
    const prevHatId = vis.hatId;
    const prevGliderId = vis.gliderId;
    vis.skinId = idx;

    // Clear previous rig from modelRoot and instantiate the character's unique high-poly GLB
    this.clearGroup(vis.modelRoot);
    vis.hatRig = null;
    vis.hatId = 'none';
    vis.gliderRig = null;
    vis.gliderId = 'none';
    vis.defaultHeadParts = [];
    vis.packGlowMats = [];
    vis.torso = null;
    vis.head = null;
    vis.leftArm = null;
    vis.rightArm = null;
    vis.leftLeg = null;
    vis.rightLeg = null;
    vis.leftBrow = null;
    vis.rightBrow = null;
    vis.leftEyeGroup = null;
    vis.rightEyeGroup = null;
    vis.propellerBlades = null;
    vis.floatingHalo = null;
    vis.scarfUpper = null;
    vis.scarfLower = null;
    vis.leftFlame = null;
    vis.rightFlame = null;
    vis.wingLeft = null;
    vis.wingRight = null;
    vis.orbitCharm = null;
    const modelIdx = skin.modelIndex ?? idx;
    vis.orbitAxis = modelIdx === 5 ? 'z' : 'y';

    const template = this.climberTemplates[modelIdx] ?? this.climberTemplate;
    if (template) {
      const model = template.clone(true);
      const matCache = new Map<THREE.Material, THREE.Material>();

      model.traverse((node) => {
        if (node instanceof THREE.Mesh && node.material) {
          const origMat = node.material as THREE.MeshStandardMaterial;
          let cloned = matCache.get(origMat) as THREE.MeshStandardMaterial | undefined;
          if (!cloned) {
            cloned = origMat.clone();
            const name = origMat.name || '';
            cloned.envMapIntensity = 1.25;
            if (skin.armorTint && /^Mat_(Armor|Suit)_|^Mat_Glow_(Pack|Eye|Brow)$/.test(name)) {
              // Shared-model skins get their own outfit color while keeping the model's shading
              const hsl = { h: 0, s: 0, l: 0 };
              cloned.color.getHSL(hsl);
              const tintHsl = { h: 0, s: 0, l: 0 };
              new THREE.Color(skin.armorTint).getHSL(tintHsl);
              const isGlow = name.startsWith('Mat_Glow_');
              cloned.color.setHSL(tintHsl.h, tintHsl.s, isGlow ? 0.55 : Math.min(0.62, Math.max(0.22, hsl.l)));
              if (isGlow) cloned.emissive = new THREE.Color().setHSL(tintHsl.h, tintHsl.s, 0.5);
            }

            if (name === 'Mat_EyeDark') {
              cloned.roughness = 0.05;
              cloned.metalness = 0.16;
            } else if (name === 'Mat_EyeHi') {
              cloned.roughness = 0.04;
              cloned.metalness = 0.0;
              cloned.emissive = new THREE.Color('#ffffff');
              cloned.emissiveIntensity = 0.9;
            } else if (name.startsWith('Mat_Glow_')) {
              cloned.roughness = 0.08;
              cloned.metalness = 0.1;
              if (name === 'Mat_Glow_Pack') {
                cloned.emissiveIntensity = 1.4;
                vis.packGlowMats.push(cloned);
              } else {
                cloned.emissiveIntensity = Math.max(1.2, cloned.emissiveIntensity || 1.3);
              }
            } else if (name.startsWith('Mat_Glass_')) {
              cloned.roughness = 0.04;
              cloned.metalness = 0.35;
              cloned.envMapIntensity = 1.5;
              this.applyVectorRimShading(cloned, new THREE.Color('#bdf4ff'), 0.48, 2.2, 0.16);
            } else if (name.startsWith('Mat_Metal_')) {
              cloned.roughness = 0.14;
              cloned.metalness = 0.90;
              cloned.envMapIntensity = 1.4;
              this.applyVectorRimShading(cloned, new THREE.Color('#fff8d6'), 0.44, 2.0, 0.16);
            } else if (name === 'Mat_Skin') {
              cloned.roughness = 0.34;
              cloned.metalness = 0.02;
              this.applyVectorRimShading(cloned, new THREE.Color('#fff9ef'), 0.24, 2.6, 0.14);
            } else if (name.startsWith('Mat_Armor_')) {
              cloned.roughness = 0.22;
              cloned.metalness = 0.26;
              this.applyVectorRimShading(cloned, new THREE.Color('#fff6e2'), 0.42, 2.1, 0.22);
            } else if (name.startsWith('Mat_Boot_')) {
              cloned.roughness = 0.26;
              cloned.metalness = 0.18;
              this.applyVectorRimShading(cloned, new THREE.Color('#eef6ff'), 0.26, 2.4, 0.20);
            } else {
              // Satin Clean-Vector suit/cloth/hair materials
              cloned.roughness = 0.32;
              cloned.metalness = 0.06;
              this.applyVectorRimShading(cloned, new THREE.Color('#fff6e0'), 0.40, 2.1, 0.22);
            }
            matCache.set(origMat, cloned);
          }

          node.material = cloned;
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });

      vis.torso = model.getObjectByName('Torso') ?? null;
      vis.head = model.getObjectByName('Head') ?? null;
      vis.leftArm = model.getObjectByName('LeftArm') ?? null;
      vis.rightArm = model.getObjectByName('RightArm') ?? null;
      if (vis.leftArm) vis.leftArm.rotation.order = 'ZXY';
      if (vis.rightArm) vis.rightArm.rotation.order = 'ZXY';
      vis.leftLeg = model.getObjectByName('LeftLeg') ?? null;
      vis.rightLeg = model.getObjectByName('RightLeg') ?? null;
      vis.leftBrow = model.getObjectByName('LeftBrow') ?? null;
      vis.rightBrow = model.getObjectByName('RightBrow') ?? null;
      vis.leftEyeGroup = model.getObjectByName('LeftEyeGroup') ?? null;
      vis.rightEyeGroup = model.getObjectByName('RightEyeGroup') ?? null;
      vis.propellerBlades = model.getObjectByName('PropellerBlades') ?? null;
      vis.floatingHalo = model.getObjectByName('FloatingHalo') ?? null;
      vis.scarfUpper = model.getObjectByName('ScarfUpper') ?? null;
      vis.scarfLower = model.getObjectByName('ScarfLower') ?? null;
      vis.wingLeft = model.getObjectByName('WingLeft') ?? null;
      vis.wingRight = model.getObjectByName('WingRight') ?? null;
      vis.orbitCharm = model.getObjectByName('OrbitCharm') ?? null;

      // Collect character-specific top-of-head pieces that swap cleanly when wearing a custom hat
      const replaceableBySkin: Record<number, string[]> = {
        0: [],
        1: ['CrownSpikeMain', 'SideAeroSpike_-1', 'SideAeroSpike_1'],
        2: ['FloatingHalo'],
        3: ['PropStem', 'PropellerBlades'],
        4: [],
        5: ['WizardHat'],
      };
      for (const partName of replaceableBySkin[modelIdx] ?? []) {
        const obj = model.getObjectByName(partName);
        if (obj) vis.defaultHeadParts.push(obj);
      }

      vis.torsoBaseY = vis.torso ? vis.torso.position.y : 0.45;
      vis.haloBaseY = vis.floatingHalo ? vis.floatingHalo.position.y : 0.745;

      // Attach animated plasma thruster flame cones to each character's custom backpack nozzles
      const nozzleL = model.getObjectByName('PackNozzle_L');
      const nozzleR = model.getObjectByName('PackNozzle_R');
      if (nozzleL && nozzleR) {
        const flameMat = new THREE.MeshBasicMaterial({
          color: skin.abilityAccent,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        vis.leftFlame = new THREE.Mesh(this.sharedFlameGeo, flameMat);
        vis.leftFlame.position.set(0, -0.02, 0);
        vis.leftFlame.visible = false;
        nozzleL.add(vis.leftFlame);

        vis.rightFlame = new THREE.Mesh(this.sharedFlameGeo, flameMat);
        vis.rightFlame.position.set(0, -0.02, 0);
        vis.rightFlame.visible = false;
        nozzleR.add(vis.rightFlame);
      }

      vis.modelRoot.add(model);
    } else {
      const mat = new THREE.MeshStandardMaterial({ color: skin.bodyColor, roughness: 0.4 });
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.7, 14, 24), mat);
      mesh.position.y = 0.7;
      mesh.castShadow = true;
      vis.modelRoot.add(mesh);
    }

    if (prevHatId !== 'none') {
      this.applyHatToVisual(vis, prevHatId);
    }
    if (prevGliderId !== 'none') {
      this.applyGliderToVisual(vis, prevGliderId);
    }
  }

  private applyHatToVisual(vis: ClimberVisual, hatId: HatId): void {
    if (vis.hatRig && vis.hatRig.root.parent) {
      vis.hatRig.root.parent.remove(vis.hatRig.root);
    }
    vis.hatRig = null;
    vis.hatId = hatId;

    const showDefault = hatId === 'none';
    for (const part of vis.defaultHeadParts) {
      part.visible = showDefault;
    }

    if (hatId === 'none') return;

    const rig = createHatVisual(hatId);
    if (!rig) return;

    // Exact per-character head-top mount offsets (measured from climber_0..5.glb Head bounds)
    const headMountY: Record<number, number> = {
      0: 0.655,
      1: 0.64,
      2: 0.64,
      3: 0.65,
      4: 0.68,
      5: 0.60,
    };
    const headMountZ: Record<number, number> = {
      0: -0.015,
      1: -0.03,
      2: -0.015,
      3: -0.01,
      4: -0.025,
      5: 0.0,
    };

    if (vis.head) {
      const mountIdx = SKINS[vis.skinId]?.modelIndex ?? vis.skinId;
      const baseY = headMountY[mountIdx] ?? 0.64;
      const baseZ = headMountZ[mountIdx] ?? -0.01;
      // Snug fit adjustment for curved headband / cap hats
      const yOffset = hatId === 'propeller_cap' ? -0.045 : hatId === 'bunny_ears' ? -0.015 : 0;
      rig.root.position.set(0, baseY + yOffset, baseZ);
      vis.head.add(rig.root);
    } else {
      rig.root.position.set(0, 1.38, 0);
      vis.modelRoot.add(rig.root);
    }
    vis.hatRig = rig;
  }

  private applyGliderToVisual(vis: ClimberVisual, gliderId: GliderId): void {
    if (vis.gliderRig && vis.gliderRig.root.parent) {
      vis.gliderRig.root.parent.remove(vis.gliderRig.root);
    }
    vis.gliderRig = null;
    vis.gliderId = gliderId;
    vis.gliderWingTrailAccum = 0;
    vis.gliderWindRingAccum = 0;

    if (gliderId === 'none') {
      this.disposeGliderRibbon(vis.leftWingRibbon);
      this.disposeGliderRibbon(vis.rightWingRibbon);
      vis.leftWingRibbon = null;
      vis.rightWingRibbon = null;
      return;
    }

    const rig = createGliderVisual(gliderId);
    if (!rig) return;

    // Mount snugly behind the climber's torso/backpack (-Z is back)
    if (vis.torso) {
      rig.root.position.set(0, 0.30, -0.32);
      vis.torso.add(rig.root);
    } else {
      rig.root.position.set(0, 0.85, -0.32);
      vis.modelRoot.add(rig.root);
    }
    vis.gliderRig = rig;

    if (!vis.leftWingRibbon) {
      vis.leftWingRibbon = this.createGliderRibbon();
    } else {
      this.resetGliderRibbon(vis.leftWingRibbon);
    }
    if (!vis.rightWingRibbon) {
      vis.rightWingRibbon = this.createGliderRibbon();
    } else {
      this.resetGliderRibbon(vis.rightWingRibbon);
    }
  }

  private createNameSprite(name: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(30, 41, 66, 0.78)';
    ctx.beginPath();
    ctx.roundRect(12, 10, 232, 44, 18);
    ctx.fill();
    ctx.font = 'bold 26px VarelaRound, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 12), 128, 33);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.1, 0.52, 1);
    return sprite;
  }

  private populateDistantIslands(theme: ArenaTheme): void {
    this.clearGroup(this.islandsGroup);
    this.islands = [];
    this.islandFlags = [];
    this.islandSpinners = [];

    const rockMat = new THREE.MeshStandardMaterial({
      color: theme.islandRock,
      roughness: 0.72,
      metalness: 0.06,
      flatShading: theme.islandStyle === 'lava_spire',
    });
    const subRockMat = new THREE.MeshStandardMaterial({
      color: theme.islandSubRock,
      roughness: 0.78,
      metalness: 0.06,
      flatShading: theme.islandStyle === 'lava_spire',
    });
    const capMats = theme.islandCaps.map(
      (c) =>
        new THREE.MeshStandardMaterial({
          color: c,
          roughness: 0.36,
          metalness: theme.islandStyle === 'cosmic_peak' || theme.islandStyle === 'citadel' ? 0.25 : 0.06,
        }),
    );
    const pillarMat = new THREE.MeshStandardMaterial({
      color: theme.islandPillar,
      roughness: 0.28,
      metalness: 0.16,
    });
    const accentGlowMat = new THREE.MeshStandardMaterial({
      color: theme.islandAccent,
      emissive: theme.islandAccent,
      emissiveIntensity: theme.islandStyle === 'cloudlands' ? 0.22 : 0.85,
      roughness: 0.18,
      metalness: 0.55,
    });
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#9c6644',
      roughness: 0.82,
    });
    const foliageColors = ['#34d399', '#10b981', '#6ee7b7', '#fbbf24'];
    const foliageMats = foliageColors.map(
      (c) =>
        new THREE.MeshStandardMaterial({
          color: c,
          roughness: 0.46,
        }),
    );
    const flagColors = ['#ff5d6c', '#38bdf8', '#ffca28', '#a78bfa'];
    const waterfallColor =
      theme.islandStyle === 'lava_spire'
        ? '#ff5733'
        : theme.islandStyle === 'cosmic_peak'
          ? '#c084fc'
          : theme.islandStyle === 'candy'
            ? '#ffb3d9'
            : theme.islandStyle === 'storm'
              ? '#93c5fd'
              : '#bfefff';
    const waterfallMat = new THREE.MeshBasicMaterial({
      color: waterfallColor,
      transparent: true,
      opacity: theme.islandStyle === 'lava_spire' ? 0.72 : 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const islandCount = 22;
    for (let i = 0; i < islandCount; i++) {
      const grp = new THREE.Group();
      const angle = (i / islandCount) * Math.PI * 2 + (i % 2) * 0.14;
      const dist = 58 + (i % 4) * 20;
      const y = -2 + (i % 10) * 12.5;
      const rad = 4.4 + (i % 3) * 2.4;
      const depth = rad * (0.98 + (i % 2) * 0.36);

      // High-poly sculpted floating island underside (20 radial segments)
      const rockGeo = new THREE.CylinderGeometry(rad * 0.96, rad * 0.30, depth, 20);
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.y = -depth * 0.5;
      grp.add(rock);

      const subRock = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 0.48, rad * 0.14, depth * 0.58, 16),
        subRockMat,
      );
      subRock.position.set(rad * 0.12, -depth * 1.12, -rad * 0.08);
      grp.add(subRock);

      // Smooth high-poly trim collar + island deck cap (24 radial segments)
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 1.05, rad * 1.0, 0.58, 24),
        pillarMat,
      );
      collar.position.y = 0.2;
      grp.add(collar);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 1.09, rad * 1.02, 0.88, 24),
        capMats[i % capMats.length],
      );
      cap.position.y = 0.80;
      grp.add(cap);

      // Arena-specific high-poly 3D landmarks
      if (theme.islandStyle === 'cloudlands') {
        const treeCount = 1 + (i % 3);
        for (let t = 0; t < treeCount; t++) {
          const ta = t * 2.1 + i * 0.7;
          const tr = rad * (0.34 + (t % 2) * 0.22);
          const tx = Math.cos(ta) * tr;
          const tz = Math.sin(ta) * tr;
          const treeH = 1.4 + ((i + t) % 3) * 0.45;
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, treeH, 12), trunkMat);
          trunk.position.set(tx, 1.18 + treeH * 0.5, tz);
          grp.add(trunk);
          const fMat = foliageMats[(i + t) % foliageMats.length];
          const lowerCanopy = new THREE.Mesh(new THREE.ConeGeometry(1.18, 1.95, 16), fMat);
          lowerCanopy.position.set(tx, 1.18 + treeH + 0.55, tz);
          grp.add(lowerCanopy);
          const upperCanopy = new THREE.Mesh(new THREE.ConeGeometry(0.84, 1.55, 16), fMat);
          upperCanopy.position.set(tx, 1.18 + treeH + 1.45, tz);
          grp.add(upperCanopy);
        }
        if (i % 3 === 1) {
          const arch = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.45, 0.34, 14, 32, Math.PI), pillarMat);
          arch.position.y = 1.18;
          arch.rotation.y = angle;
          grp.add(arch);
        } else if (i % 3 === 2) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.4, 12), pillarMat);
          pole.position.set(0, 3.35, 0);
          grp.add(pole);
          const flagGeo = new THREE.BufferGeometry();
          flagGeo.setAttribute(
            'position',
            new THREE.BufferAttribute(new Float32Array([0, 0.48, 0, 0, -0.48, 0, 2.0, 0.05, 0]), 3),
          );
          flagGeo.computeVertexNormals();
          const flag = new THREE.Mesh(
            flagGeo,
            new THREE.MeshStandardMaterial({ color: flagColors[i % flagColors.length], roughness: 0.4, side: THREE.DoubleSide }),
          );
          flag.position.set(0.06, 5.05, 0);
          grp.add(flag);
          this.islandFlags.push({ mesh: flag, phase: i * 1.1 });
        }
      } else if (theme.islandStyle === 'citadel') {
        // Golden sunset citadel domes, colonnade arches & obelisk spires
        if (i % 2 === 0) {
          const base = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.52, rad * 0.58, 2.2, 24), pillarMat);
          base.position.y = 2.3;
          grp.add(base);
          const dome = new THREE.Mesh(
            new THREE.SphereGeometry(rad * 0.5, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
            accentGlowMat,
          );
          dome.position.y = 3.35;
          grp.add(dome);
          const finial = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.5, 16), accentGlowMat);
          finial.position.y = 3.35 + rad * 0.5 + 0.65;
          grp.add(finial);
        } else {
          for (const sx of [-rad * 0.36, rad * 0.36]) {
            const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.62, 5.2, 16), pillarMat);
            spire.position.set(sx, 3.7, 0);
            grp.add(spire);
            const tip = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 16), accentGlowMat);
            tip.position.set(sx, 6.8, 0);
            grp.add(tip);
          }
          const arch = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.42, 0.34, 14, 32, Math.PI), accentGlowMat);
          arch.position.y = 1.25;
          grp.add(arch);
        }
      } else if (theme.islandStyle === 'lava_spire') {
        // Volcanic obsidian crystal clusters & glowing magma rings
        const crystalCount = 3 + (i % 3);
        for (let c = 0; c < crystalCount; c++) {
          const ca = (c / crystalCount) * Math.PI * 2 + i;
          const cr = c === 0 ? 0 : rad * 0.42;
          const ch = c === 0 ? 5.2 : 2.6 + (c % 2) * 1.4;
          const shard = new THREE.Mesh(new THREE.ConeGeometry(c === 0 ? 1.15 : 0.68, ch, 6), c % 2 === 0 ? accentGlowMat : rockMat);
          shard.position.set(Math.cos(ca) * cr, 1.2 + ch * 0.45, Math.sin(ca) * cr);
          shard.rotation.z = c === 0 ? 0 : (c % 2 === 0 ? 0.24 : -0.24);
          grp.add(shard);
        }
        const lavaRing = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.78, 0.16, 14, 36), accentGlowMat);
        lavaRing.rotation.x = Math.PI / 2;
        lavaRing.position.y = 1.4;
        grp.add(lavaRing);
      } else if (theme.islandStyle === 'observatory') {
        // Starlight Observatory: glowing astrolabe gimbal rings & crystal telescope domes
        const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.38, rad * 0.52, 2.1, 24), pillarMat);
        pedestal.position.y = 2.2;
        grp.add(pedestal);
        const gimbal = new THREE.Group();
        gimbal.position.y = 4.6;
        const r1 = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.46, 0.14, 14, 40), accentGlowMat);
        const r2 = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.34, 0.11, 14, 36), pillarMat);
        r2.rotation.x = Math.PI / 3;
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 1), accentGlowMat);
        gimbal.add(r1, r2, core);
        grp.add(gimbal);
        this.islandSpinners.push({ obj: gimbal, speed: (i % 2 === 0 ? 1 : -1) * (0.45 + (i % 3) * 0.18) });
      } else if (theme.islandStyle === 'glacier') {
        // Frostbite Glacier: clusters of jagged ice-crystal spires & a frozen arch
        const crystalMat = new THREE.MeshStandardMaterial({
          color: '#dff6ff',
          emissive: '#7dd3fc',
          emissiveIntensity: 0.25,
          roughness: 0.08,
          metalness: 0.1,
          transparent: true,
          opacity: 0.88,
          flatShading: true,
        });
        const spireCount = 2 + (i % 3);
        for (let t = 0; t < spireCount; t++) {
          const ta = t * 2.3 + i * 0.6;
          const tr = rad * (0.2 + (t % 2) * 0.28);
          const h = 2.4 + ((i + t) % 4) * 0.9;
          const spire = new THREE.Mesh(new THREE.ConeGeometry(0.55 + (t % 2) * 0.25, h, 6), crystalMat);
          spire.position.set(Math.cos(ta) * tr, 1.2 + h * 0.5, Math.sin(ta) * tr);
          spire.rotation.z = (t % 2 === 0 ? 1 : -1) * 0.18;
          grp.add(spire);
        }
        if (i % 3 === 0) {
          const arch = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.48, 0.3, 8, 24, Math.PI), crystalMat);
          arch.position.y = 1.2;
          arch.rotation.y = angle;
          grp.add(arch);
        }
      } else if (theme.islandStyle === 'storm') {
        // Thunderstorm Skyway: iron lightning rods with crackling glowing coils
        const rodMat = new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.4, metalness: 0.8 });
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 6.2, 10), rodMat);
        rod.position.y = 4.2;
        grp.add(rod);
        const coil = new THREE.Group();
        coil.position.y = 5.2;
        for (let c = 0; c < 3; c++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55 + c * 0.22, 0.08, 8, 28), accentGlowMat);
          ring.position.y = c * 0.55;
          ring.rotation.x = Math.PI / 2;
          coil.add(ring);
        }
        const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), accentGlowMat);
        orb.position.y = 2.1;
        coil.add(orb);
        grp.add(coil);
        this.islandSpinners.push({ obj: coil, speed: (i % 2 === 0 ? 1 : -1) * 1.6 });
        if (i % 2 === 1) {
          const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(rad * 0.3, 0), rockMat);
          boulder.position.set(rad * 0.45, 1.6, -rad * 0.2);
          grp.add(boulder);
        }
      } else if (theme.islandStyle === 'candy') {
        // Candy Bounce Kingdom: giant swirl lollipops, gumdrops & candy-cane arches
        const stickMat = new THREE.MeshStandardMaterial({ color: '#fffaf5', roughness: 0.3 });
        const popCount = 1 + (i % 2);
        for (let t = 0; t < popCount; t++) {
          const ta = t * 2.6 + i * 0.9;
          const tr = rad * (0.25 + t * 0.3);
          const h = 2.6 + ((i + t) % 3) * 0.7;
          const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, h, 10), stickMat);
          stick.position.set(Math.cos(ta) * tr, 1.2 + h * 0.5, Math.sin(ta) * tr);
          grp.add(stick);
          const candy = new THREE.Group();
          candy.position.set(Math.cos(ta) * tr, 1.2 + h + 0.7, Math.sin(ta) * tr);
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.28, 28), capMats[(i + t) % capMats.length]);
          disc.rotation.x = Math.PI / 2;
          const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 8, 28), stickMat);
          swirl.position.z = 0.15;
          candy.add(disc, swirl);
          grp.add(candy);
          this.islandSpinners.push({ obj: candy, speed: (t % 2 === 0 ? 1 : -1) * 0.9 });
        }
        for (let g = 0; g < 3; g++) {
          const ga = g * 2.1 + i;
          const drop = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), capMats[(i + g + 1) % capMats.length]);
          drop.position.set(Math.cos(ga) * rad * 0.6, 1.2, Math.sin(ga) * rad * 0.6);
          grp.add(drop);
        }
        if (i % 3 === 2) {
          const cane = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.42, 0.22, 10, 28, Math.PI), accentGlowMat);
          cane.position.y = 1.2;
          cane.rotation.y = angle;
          grp.add(cane);
        }
      } else {
        // Cosmic Crown Peak: floating celestial golden sanctuaries with orbiting halos & prism crystals
        const prism = new THREE.Mesh(new THREE.OctahedronGeometry(rad * 0.38, 0), accentGlowMat);
        prism.scale.set(0.85, 1.85, 0.85);
        prism.position.y = 4.4;
        grp.add(prism);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.68, 0.18, 16, 48), accentGlowMat);
        halo.position.y = 4.4;
        halo.rotation.x = Math.PI * 0.36;
        grp.add(halo);
        this.islandSpinners.push({ obj: halo, speed: (i % 2 === 0 ? 1 : -1) * 0.55 });
        const arch = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.52, 0.24, 14, 36, Math.PI), pillarMat);
        arch.position.y = 1.25;
        grp.add(arch);
      }

      // Cascading waterfall / lava-fall / starlight-fall on every 4th island
      if (i % 4 === 0) {
        const wf = new THREE.Mesh(new THREE.PlaneGeometry(rad * 0.38, depth * 2.2), waterfallMat);
        wf.position.set(0, 0.4 - depth * 1.1, rad * 1.04);
        grp.add(wf);
      }

      grp.position.set(Math.cos(angle) * dist, y, Math.sin(angle) * dist);
      grp.rotation.y = angle * 1.3;
      this.islandsGroup.add(grp);
      this.islands.push({
        obj: grp,
        baseY: y,
        phase: i * 0.85,
        amp: 0.45 + (i % 3) * 0.2,
      });
    }
  }

  private populateSkyLife(): void {
    this.clearGroup(this.skyLifeGroup);
    this.balloons = [];
    this.birds = [];
    this.sunbeams = [];

    // 1. Cheerful high-poly stylized hot-air balloons drifting in the outer sky ring
    const balloonPalettes: [string, string][] = [
      ['#ff5d6c', '#ffe066'],
      ['#38bdf8', '#ffffff'],
      ['#10d998', '#fef08a'],
      ['#a78bfa', '#ffd6a5'],
      ['#fb923c', '#fff7ed'],
      ['#f43f5e', '#bae6fd'],
      ['#ffca28', '#38bdf8'],
    ];
    const basketMat = new THREE.MeshStandardMaterial({ color: '#b07d4f', roughness: 0.78 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 });
    const burnerMat = new THREE.MeshBasicMaterial({ color: '#ffd166' });

    for (let i = 0; i < balloonPalettes.length; i++) {
      const [c1, c2] = balloonPalettes[i];
      const grp = new THREE.Group();

      const envMat1 = new THREE.MeshStandardMaterial({ color: c1, roughness: 0.38, metalness: 0.06 });
      const envMat2 = new THREE.MeshStandardMaterial({ color: c2, roughness: 0.34, metalness: 0.08 });

      const topDome = new THREE.Mesh(new THREE.SphereGeometry(2.35, 28, 20), envMat1);
      topDome.scale.set(1, 1.18, 1);
      topDome.position.y = 2.6;
      grp.add(topDome);

      const stripeBand = new THREE.Mesh(new THREE.TorusGeometry(2.26, 0.34, 14, 32), envMat2);
      stripeBand.rotation.x = Math.PI / 2;
      stripeBand.position.y = 2.65;
      grp.add(stripeBand);

      const lowerCone = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 0.68, 1.5, 20), envMat2);
      lowerCone.position.y = 0.65;
      grp.add(lowerCone);

      const burner = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), burnerMat);
      burner.position.y = -0.2;
      grp.add(burner);

      const basket = new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.85, 1.05, 3, 0.14), basketMat);
      basket.position.y = -1.2;
      grp.add(basket);

      for (const [rx, rz] of [
        [0.42, 0.42],
        [-0.42, 0.42],
        [0.42, -0.42],
        [-0.42, -0.42],
      ]) {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 8), ropeMat);
        rope.position.set(rx, -0.45, rz);
        grp.add(rope);
      }

      const scale = 0.85 + (i % 3) * 0.25;
      grp.scale.setScalar(scale);

      const angle = (i / balloonPalettes.length) * Math.PI * 2 + 0.4;
      const radius = 56 + (i % 3) * 18;
      const baseY = 12 + i * 14;
      grp.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
      this.skyLifeGroup.add(grp);
      this.balloons.push({
        obj: grp,
        baseY,
        radius,
        angle,
        angularSpeed: (i % 2 === 0 ? 1 : -1) * (0.018 + (i % 3) * 0.006),
        bobPhase: i * 1.4,
      });
    }

    // 2. Soaring stylized sky birds in 3 circling flocks
    const birdMat = new THREE.MeshStandardMaterial({
      color: '#fffdf7',
      emissive: '#fff4d6',
      emissiveIntensity: 0.2,
      roughness: 0.4,
      side: THREE.DoubleSide,
    });
    const wingGeo = new THREE.PlaneGeometry(0.85, 0.28);

    for (let f = 0; f < 3; f++) {
      const flockRadius = 34 + f * 14;
      const flockY = 16 + f * 22;
      const flockSpeed = (f % 2 === 0 ? 1 : -1) * (0.14 + f * 0.03);
      for (let b = 0; b < 4; b++) {
        const root = new THREE.Group();
        const leftWing = new THREE.Group();
        const rightWing = new THREE.Group();

        const lw = new THREE.Mesh(wingGeo, birdMat);
        lw.rotation.x = -Math.PI / 2;
        lw.position.x = 0.42;
        leftWing.add(lw);

        const rw = new THREE.Mesh(wingGeo, birdMat);
        rw.rotation.x = -Math.PI / 2;
        rw.position.x = -0.42;
        rightWing.add(rw);

        root.add(leftWing);
        root.add(rightWing);
        root.scale.setScalar(0.95 + (b % 2) * 0.25);

        this.skyLifeGroup.add(root);
        this.birds.push({
          root,
          leftWing,
          rightWing,
          centerY: flockY + (b - 1.5) * 1.1,
          radius: flockRadius + (b % 2) * 2.5,
          angle: f * 2.1 + b * 0.22,
          speed: flockSpeed,
          flapPhase: b * 1.5 + f,
        });
      }
    }

    // 3. Subtle volumetric sunbeam shafts angled across the distant sky
    const beamGeo = new THREE.PlaneGeometry(9.5, 115);
    for (let i = 0; i < 6; i++) {
      const beamMat = new THREE.MeshBasicMaterial({
        map: this.textures.softGlow,
        color: '#ffe5a3',
        transparent: true,
        opacity: 0.085,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      const ang = -0.9 + i * 0.34;
      const r = 76 + (i % 2) * 18;
      beam.position.set(Math.cos(ang) * r, 36 + (i % 3) * 12, Math.sin(ang) * r - 24);
      beam.rotation.set(0.22, ang * 0.4, -0.42);
      this.skyLifeGroup.add(beam);
      this.sunbeams.push({
        mesh: beam,
        baseOpacity: 0.075 + (i % 3) * 0.02,
        phase: i * 1.3,
      });
    }
  }

  private createAtmosphereParticles(): void {
    this.clearGroup(this.atmosphereGroup);
    this.windStreaks = [];

    // 1. Floating sunlit/starlight dust motes
    const moteCount = this.isMobileGpu ? 70 : 120;
    const positions = new Float32Array(moteCount * 3);
    this.dustBaseOffsets = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const bx = (Math.random() - 0.5) * 34;
      const by = (Math.random() - 0.5) * 28;
      const bz = (Math.random() - 0.5) * 34;
      positions[i * 3] = bx;
      positions[i * 3 + 1] = by;
      positions[i * 3 + 2] = bz;
      this.dustBaseOffsets[i * 3] = bx;
      this.dustBaseOffsets[i * 3 + 1] = by;
      this.dustBaseOffsets[i * 3 + 2] = bz;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const moteMat = new THREE.PointsMaterial({
      map: this.textures.softGlow,
      color: '#ffe9a8',
      size: 0.48,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustMotes = new THREE.Points(moteGeo, moteMat);
    this.atmosphereGroup.add(this.dustMotes);

    // 2. Soft drifting translucent wind streaks
    const streakGeo = new THREE.PlaneGeometry(5.5, 0.14);
    const streakMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const streakCount = this.isMobileGpu ? 6 : 10;
    for (let i = 0; i < streakCount; i++) {
      const mesh = new THREE.Mesh(streakGeo, streakMat);
      this.atmosphereGroup.add(mesh);
      this.windStreaks.push({
        mesh,
        speed: 3.5 + (i % 4) * 1.4,
        baseY: -4 + (i % 5) * 4.5,
        radius: 16 + (i % 3) * 8,
        angle: (i / streakCount) * Math.PI * 2,
      });
    }

    // 3. Falling stylized rain streak particles (single draw call LineSegments)
    const rainCount = this.isMobileGpu ? 150 : 280;
    const rainVerts = new Float32Array(rainCount * 6);
    this.rainOffsets = new Float32Array(rainCount * 3);
    this.rainSpeeds = new Float32Array(rainCount);
    for (let i = 0; i < rainCount; i++) {
      const ox = (Math.random() - 0.5) * 42;
      const oy = -9 + Math.random() * 30;
      const oz = (Math.random() - 0.5) * 42;
      const spd = 23 + Math.random() * 11;
      this.rainOffsets[i * 3] = ox;
      this.rainOffsets[i * 3 + 1] = oy;
      this.rainOffsets[i * 3 + 2] = oz;
      this.rainSpeeds[i] = spd;

      const v6 = i * 6;
      rainVerts[v6] = ox;
      rainVerts[v6 + 1] = oy;
      rainVerts[v6 + 2] = oz;
      rainVerts[v6 + 3] = ox + 0.18;
      rainVerts[v6 + 4] = oy + spd * 0.048;
      rainVerts[v6 + 5] = oz + 0.08;
    }
    const rainGeo = new THREE.BufferGeometry();
    const rainPosAttr = new THREE.BufferAttribute(rainVerts, 3);
    rainPosAttr.setUsage(THREE.DynamicDrawUsage);
    rainGeo.setAttribute('position', rainPosAttr);
    const rainMat = new THREE.LineBasicMaterial({
      color: '#d4e9ff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.atmosphereGroup.add(this.rainLines);

    // 4. Twinkling 3D starfield particles for Starry Night Skies (single GPU-animated draw call)
    const starCount = this.isMobileGpu ? 130 : 230;
    const starPos = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const starPhases = new Float32Array(starCount);
    const starColors = new Float32Array(starCount * 3);
    const starPalette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#cde6ff'),
      new THREE.Color('#fff2c6'),
      new THREE.Color('#dfd0ff'),
    ];
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const elev = -0.04 + Math.random() * 0.92; // Upper dome down to just below horizon
      const phi = Math.acos(Math.max(-0.2, Math.min(1, elev)));
      const radius = 155 + Math.random() * 80;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
      starPos[i * 3 + 1] = Math.cos(phi) * radius;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
      starSizes[i] = (this.isMobileGpu ? 5.2 : 6.5) + Math.random() * 7.0;
      starPhases[i] = Math.random() * Math.PI * 2;
      const c = starPalette[i % starPalette.length];
      starColors[i * 3] = c.r;
      starColors[i * 3 + 1] = c.g;
      starColors[i * 3 + 2] = c.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.starfieldUniforms,
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 aColor;
        uniform float uTime;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vColor = aColor;
          vTwinkle = 0.55 + 0.45 * sin(uTime * (1.8 + fract(aPhase) * 3.0) + aPhase * 9.0);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (0.85 + 0.35 * vTwinkle);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;
          // Crisp star core + soft halo cross shimmer
          float core = smoothstep(0.5, 0.04, d);
          float spark = smoothstep(0.14, 0.0, abs(uv.x)) * smoothstep(0.48, 0.0, abs(uv.y))
                      + smoothstep(0.14, 0.0, abs(uv.y)) * smoothstep(0.48, 0.0, abs(uv.x));
          float alpha = clamp(core * 0.85 + spark * 0.38, 0.0, 1.0) * vTwinkle * uOpacity;
          gl_FragColor = vec4(vColor, alpha);
        }
      `,
    });
    this.starfieldPoints = new THREE.Points(starGeo, starMat);
    this.starfieldPoints.visible = false;
    this.starfieldPoints.frustumCulled = false;
    this.atmosphereGroup.add(this.starfieldPoints);
  }

  private populateClouds(): void {
    this.clearGroup(this.cloudsGroup);
    this.clouds = [];

    const arenaCloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.90,
      metalness: 0.0,
    });
    this.applyCloudGoldenShading(arenaCloudMat);

    // Shared high-poly fallback lobe geometry
    const fallbackLobeGeo = new THREE.SphereGeometry(1, 24, 18);

    const spawnCloud = (
      radius: number,
      angle: number,
      y: number,
      sx: number,
      sy: number,
      sz: number,
      angularSpeed: number,
      phase: number,
      isSea = false,
    ) => {
      let cloud: THREE.Object3D;
      if (this.cloudTemplate) {
        cloud = this.cloudTemplate.clone(true);
        cloud.traverse((n) => {
          if (n instanceof THREE.Mesh) {
            n.material = arenaCloudMat;
            n.castShadow = false;
            n.receiveShadow = false;
          }
        });
      } else {
        const grp = new THREE.Group();
        const lobes = [
          [0, 0, 0, 1.5],
          [-1.3, -0.25, 0.2, 1.15],
          [1.35, -0.2, -0.15, 1.2],
          [0.35, 0.45, 0.35, 1.05],
          [-0.45, 0.35, -0.35, 0.95],
        ];
        for (const [lx, ly, lz, lr] of lobes) {
          const lobe = new THREE.Mesh(fallbackLobeGeo, arenaCloudMat);
          lobe.scale.setScalar(lr);
          lobe.position.set(lx, ly, lz);
          grp.add(lobe);
        }
        cloud = grp;
      }
      cloud.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      cloud.scale.set(sx, sy, sz);
      cloud.rotation.y = angle + Math.PI * 0.5;
      this.cloudsGroup.add(cloud);
      this.clouds.push({ obj: cloud, radius, angle, angularSpeed, baseY: y, phase, isSea });
    };

    // Outer-ring orbiting clouds (radius 54..108, heights 4..128m) — completely clear of tower & camera!
    for (let i = 0; i < 46; i++) {
      const angle = (i / 46) * Math.PI * 2;
      const radius = 54 + (i % 5) * 13.5;
      const y = 4 + (i % 12) * 10.5 + (i % 3) * 1.4;
      const sx = 1.9 + (i % 4) * 0.78;
      const sy = sx * (0.76 + (i % 3) * 0.12);
      const sz = sx * (0.86 + (i % 2) * 0.2);
      const angularSpeed = (i % 2 === 0 ? 1 : -1) * (0.008 + (i % 4) * 0.003);
      spawnCloud(radius, angle, y, sx, sy, sz, angularSpeed, i * 0.73, false);
    }

    // Expansive lower cloud-sea layer far below the sky tower
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2;
      const radius = 32 + (i % 3) * 26;
      const y = -20 - (i % 3) * 5;
      const sx = 5.0 + (i % 3) * 1.7;
      spawnCloud(radius, angle, y, sx, sx * 0.5, sx * 0.9, 0.006, i * 1.15, true);
    }
  }

  private enableShadows(root: THREE.Object3D, cast: boolean, receive: boolean): void {
    root.traverse((n) => {
      if (n instanceof THREE.Mesh) {
        n.castShadow = cast;
        n.receiveShadow = receive;
      }
    });
  }

  private clearGroup(grp: THREE.Group): void {
    while (grp.children.length > 0) {
      grp.remove(grp.children[0]);
    }
  }
}
