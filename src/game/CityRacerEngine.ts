import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ProceduralAudioEngine } from './audio';
import {
  createAmbulance,
  createCityBuilding,
  createCityBus,
  createConcreteBarrier,
  createDeliveryTruck,
  createGhostVehicle,
  createHighwayGantry,
  createLaunchRamp,
  createPlayerVehicle,
  createPoliceCruiser,
  createRoadPickup,
  createRoadworkCluster,
  createStreetLamp,
  createTrafficSedan,
  createUrbanTree,
  PlayerVehicleHandle,
} from './models';
import { loadBestGhost, saveBestGhost } from './records';
import { createProceduralTexturePack, ProceduralTexturePack } from './textures';
import {
  CameraMode,
  GamePhase,
  GarageSaveData,
  GhostSample,
  HudSnapshot,
  PickupKind,
  RunRecord,
  VEHICLE_PRESETS,
  VehiclePreset,
  VehiclePresetId,
  WeatherPhase,
} from './types';

export const LANE_CENTERS = [-4.8, -1.6, 1.6, 4.8] as const;
const CHUNK_LENGTH = 36;
const CHUNK_COUNT = 9;
const ROAD_WIDTH = 14;
const SIDEWALK_WIDTH = 6;
const BASE_CRUISE_SPEED_MS = 18;
const MIN_BRAKE_SPEED_MS = 9.5;
const MAX_INTEGRITY = 3;
const STORAGE_BEST_KEY = 'metro_sprint_best_distance_m';

interface CityChunk {
  group: THREE.Group;
  z: number;
  leftBuilding: THREE.Group | null;
  rightBuilding: THREE.Group | null;
}

interface EntityActor {
  id: number;
  kind: 'sedan' | 'truck' | 'bus' | 'police' | 'ambulance' | 'barrier' | 'roadwork';
  group: THREE.Group;
  wheels: THREE.Object3D[];
  lane: number;
  targetLane: number;
  x: number;
  z: number;
  speedMs: number;
  halfWidth: number;
  halfLength: number;
  height: number;
  nearMissed: boolean;
  phasedThrough: boolean;
  hitCooldown: number;
  sirenPlayed: boolean;
  isLaneChanger: boolean;
  laneChangeTimer: number;
  laneChangePhase: 'idle' | 'signaling' | 'shifting' | 'done';
  leftBlinkerMat?: THREE.MeshStandardMaterial;
  rightBlinkerMat?: THREE.MeshStandardMaterial;
  sirenLeftMat?: THREE.MeshStandardMaterial;
  sirenRightMat?: THREE.MeshStandardMaterial;
  beaconMat?: THREE.MeshStandardMaterial;
}

interface RampActor {
  id: number;
  group: THREE.Group;
  stripMat: THREE.MeshStandardMaterial;
  lane: number;
  x: number;
  z: number;
  halfWidth: number;
  halfLength: number;
  triggered: boolean;
}

interface RoadPickupActor {
  id: number;
  kind: PickupKind;
  group: THREE.Group;
  coreMesh: THREE.Group;
  ringMesh: THREE.Mesh;
  lane: number;
  x: number;
  z: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface SpeedStreak {
  mesh: THREE.Mesh;
  z: number;
  speedMul: number;
}

const _camTarget = new THREE.Vector3();
const _cHorizon = new THREE.Color();
const _cMid = new THREE.Color();
const _cZenith = new THREE.Color();
const _cSun = new THREE.Color();
const _cFog = new THREE.Color();

// Weather palette targets
const WEATHER_PALETTES: Record<
  WeatherPhase,
  {
    horizon: THREE.Color;
    mid: THREE.Color;
    zenith: THREE.Color;
    sun: THREE.Color;
    fog: THREE.Color;
    sunLightColor: THREE.Color;
    sunIntensity: number;
    hemiIntensity: number;
    roadRoughness: number;
    roadMetalness: number;
    rainTarget: number;
  }
> = {
  twilight: {
    horizon: new THREE.Color(0x3d2647),
    mid: new THREE.Color(0x141f3d),
    zenith: new THREE.Color(0x090e1c),
    sun: new THREE.Color(0x8c4738),
    fog: new THREE.Color(0x0c1324),
    sunLightColor: new THREE.Color(0xffdfb8),
    sunIntensity: 1.95,
    hemiIntensity: 0.9,
    roadRoughness: 0.78,
    roadMetalness: 0.16,
    rainTarget: 0,
  },
  midnight_rain: {
    horizon: new THREE.Color(0x101c33),
    mid: new THREE.Color(0x080f1f),
    zenith: new THREE.Color(0x03060d),
    sun: new THREE.Color(0x1e3a5f),
    fog: new THREE.Color(0x070d1a),
    sunLightColor: new THREE.Color(0x93c5fd),
    sunIntensity: 1.25,
    hemiIntensity: 0.65,
    roadRoughness: 0.24,
    roadMetalness: 0.48,
    rainTarget: 1,
  },
  sunrise: {
    horizon: new THREE.Color(0x7c3e2e),
    mid: new THREE.Color(0x283459),
    zenith: new THREE.Color(0x0f1b38),
    sun: new THREE.Color(0xf59e0b),
    fog: new THREE.Color(0x1d1c2e),
    sunLightColor: new THREE.Color(0xfef08a),
    sunIntensity: 2.35,
    hemiIntensity: 1.1,
    roadRoughness: 0.64,
    roadMetalness: 0.2,
    rainTarget: 0,
  },
};

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getDistrictName(distanceMeters: number): string {
  if (distanceMeters < 600) return 'Financial District';
  if (distanceMeters < 1400) return 'Midtown Boulevard';
  if (distanceMeters < 2400) return 'Harbor Expressway';
  if (distanceMeters < 3600) return 'Northgate Viaduct';
  return 'Metro Ring Road';
}

function getWeatherForDistance(distanceMeters: number): WeatherPhase {
  const cycle = distanceMeters % 2100;
  if (cycle < 550) return 'twilight';
  if (cycle < 1350) return 'midnight_rain';
  return 'sunrise';
}

export class CityRacerEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTexturePack;
  private audio: ProceduralAudioEngine;
  private isSoftwareGl: boolean;

  // Dynamic environment references
  private skyMat!: THREE.ShaderMaterial;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private roadMat!: THREE.MeshStandardMaterial;
  private fogExp!: THREE.FogExp2;
  private rainLines!: THREE.LineSegments;
  private rainMat!: THREE.LineBasicMaterial;
  private rainAmount = 0;
  private currentWeather: WeatherPhase = 'twilight';

  private chunks: CityChunk[] = [];
  private buildingPool: THREE.Group[] = [];
  private entities: EntityActor[] = [];
  private ramps: RampActor[] = [];
  private pickups: RoadPickupActor[] = [];
  private sparks: SparkParticle[] = [];
  private speedStreaks: SpeedStreak[] = [];
  private playerHandle: PlayerVehicleHandle;
  private preset: VehiclePreset = VEHICLE_PRESETS.apex_gt;
  private garageData: GarageSaveData;

  // Best-run Ghost
  private ghostMesh: THREE.Group | null = null;
  private ghostPlaybackSamples: GhostSample[] = [];
  private ghostRecordingSamples: GhostSample[] = [];
  private ghostRecordTimer = 0;

  // Game state
  private phase: GamePhase = 'menu';
  private cameraMode: CameraMode = 'chase';
  private distanceMeters = 0;
  private bonusDistanceMeters = 0;
  private bestDistanceMeters = 0;
  private isNewBest = false;
  private playerSpeedMs = BASE_CRUISE_SPEED_MS;
  private topSpeedThisRunKmh = Math.round(BASE_CRUISE_SPEED_MS * 3.6);
  private cleanStreakSeconds = 0;
  private nitroTimer = 0;
  private phaseShiftTimer = 0;
  private phaseShiftMaxDuration = 7.5;
  private draftCharge = 0;
  private integrity = MAX_INTEGRITY;
  private invulnTimer = 0;
  private nearMissCount = 0;
  private bonusesCollected = 0;
  private airtimeJumps = 0;
  private currentGear = 1;
  private runElapsedSeconds = 0;

  // Vertical jump & lane kinematics
  private targetLane = 1;
  private playerX: number = LANE_CENTERS[1];
  private playerY = 0;
  private playerVy = 0;
  private isAirborne = false;
  private lateralVel = 0;
  private isBraking = false;
  private cameraShake = 0;

  // Event banner timer
  private eventLabel: string | null = null;
  private eventType: HudSnapshot['lastEventType'] = null;
  private eventTimer = 0;
  private lastMilestone = 0;

  // Spawner state
  private nextSpawnDistance = 28;
  private nextPickupDistance = 65;
  private nextRampDistance = 120;
  private entityIdCounter = 1;
  private buildingSeedCounter = 1;
  private sprayTimer = 0;

  // Loop & lifecycle
  private frameId = 0;
  private lastTimeMs = 0;
  private elapsedSeconds = 0;
  private lastHudEmitMs = 0;
  private disposed = false;
  private contextLost = false;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onRunComplete: (record: RunRecord) => void;
  private onContextIssue: (lost: boolean) => void;

  private sparkGeo = new THREE.BoxGeometry(0.12, 0.12, 0.24);
  private sparkMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  private bonusSparkMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  private sprayMat = new THREE.MeshBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.45,
  });

  constructor(
    container: HTMLElement,
    audio: ProceduralAudioEngine,
    initialGarage: GarageSaveData,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onRunComplete: (record: RunRecord) => void,
    onContextIssue: (lost: boolean) => void
  ) {
    this.container = container;
    this.audio = audio;
    this.garageData = initialGarage;
    this.onHudUpdate = onHudUpdate;
    this.onRunComplete = onRunComplete;
    this.onContextIssue = onContextIssue;

    try {
      const saved = localStorage.getItem(STORAGE_BEST_KEY);
      if (saved) this.bestDistanceMeters = Math.max(0, parseInt(saved, 10) || 0);
    } catch {
      // Ignore storage errors
    }

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    this.fogExp = new THREE.FogExp2(0x0c1324, 0.0066);
    this.scene.fog = this.fogExp;

    const aspect = (container.clientWidth || 1280) / (container.clientHeight || 720);
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.2, 380);
    this.camera.position.set(0, 3.6, 7.8);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffdfb8, 1.95);
    this.sunLight.position.set(22, 36, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.72);
    rimLight.position.set(-24, 16, -35);
    this.scene.add(rimLight);

    this.textures = createProceduralTexturePack(this.renderer.capabilities.getMaxAnisotropy());
    this.buildSkyDome();
    this.buildRainSystem();
    this.buildProceduralCityChunks();
    this.buildSpeedStreaks();

    this.playerHandle = createPlayerVehicle(
      this.preset,
      this.textures,
      this.garageData.equippedLivery
    );
    this.playerHandle.group.position.set(this.playerX, 0, 0);
    this.scene.add(this.playerHandle.group);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);

    this.emitHud(true);
    this.lastTimeMs = performance.now();
    this.startLoop();
  }

  private buildSkyDome(): void {
    const skyGeo = new THREE.SphereGeometry(290, 24, 16);
    const p = WEATHER_PALETTES.twilight;
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uHorizon: { value: p.horizon.clone() },
        uMid: { value: p.mid.clone() },
        uZenith: { value: p.zenith.clone() },
        uSun: { value: p.sun.clone() },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        uniform vec3 uHorizon;
        uniform vec3 uMid;
        uniform vec3 uZenith;
        uniform vec3 uSun;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = max(0.0, dir.y);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
          col = mix(col, uZenith, smoothstep(0.2, 0.72, h));
          float sunBand = exp(-abs(h - 0.035) * 24.0) * max(0.0, -dir.z);
          col += uSun * sunBand * 0.55;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));
  }

  private buildRainSystem(): void {
    const count = 320;
    const positions = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 34;
      const y = Math.random() * 18;
      const z = -Math.random() * 65 + 10;
      positions[i * 6 + 0] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x - 0.08;
      positions[i * 6 + 4] = y - 1.15;
      positions[i * 6 + 5] = z + 0.45;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0,
    });
    this.rainLines = new THREE.LineSegments(geo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
  }

  private buildProceduralCityChunks(): void {
    for (let i = 0; i < 24; i++) {
      this.buildingPool.push(createCityBuilding(i + 1, this.textures));
    }

    const roadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, CHUNK_LENGTH);
    roadGeo.rotateX(-Math.PI / 2);
    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.roadMap,
      roughnessMap: this.textures.roadRoughnessMap,
      roughness: 0.78,
      metalness: 0.16,
    });

    const sidewalkGeo = new THREE.BoxGeometry(SIDEWALK_WIDTH, 0.24, CHUNK_LENGTH);
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.sidewalkMap,
      roughness: 0.88,
      metalness: 0.06,
    });

    const groundStripGeo = new THREE.PlaneGeometry(60, CHUNK_LENGTH);
    groundStripGeo.rotateX(-Math.PI / 2);
    const groundStripMat = new THREE.MeshStandardMaterial({
      color: 0x0c111d,
      roughness: 0.95,
    });

    for (let i = 0; i < CHUNK_COUNT; i++) {
      const group = new THREE.Group();
      const zPos = CHUNK_LENGTH / 2 - i * CHUNK_LENGTH;

      const road = new THREE.Mesh(roadGeo, this.roadMat);
      road.receiveShadow = true;
      group.add(road);

      const leftSw = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      leftSw.position.set(-(ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2), 0.12, 0);
      leftSw.receiveShadow = true;
      group.add(leftSw);

      const rightSw = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      rightSw.position.set(ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2, 0.12, 0);
      rightSw.receiveShadow = true;
      group.add(rightSw);

      const leftGround = new THREE.Mesh(groundStripGeo, groundStripMat);
      leftGround.position.set(-(ROAD_WIDTH / 2 + SIDEWALK_WIDTH + 30), 0.02, 0);
      group.add(leftGround);

      const rightGround = new THREE.Mesh(groundStripGeo, groundStripMat);
      rightGround.position.set(ROAD_WIDTH / 2 + SIDEWALK_WIDTH + 30, 0.02, 0);
      group.add(rightGround);

      const lampL = createStreetLamp(-1, this.textures);
      lampL.position.set(-(ROAD_WIDTH / 2 + 0.7), 0.24, -CHUNK_LENGTH * 0.25);
      group.add(lampL);

      const lampR = createStreetLamp(1, this.textures);
      lampR.position.set(ROAD_WIDTH / 2 + 0.7, 0.24, CHUNK_LENGTH * 0.25);
      group.add(lampR);

      if (i % 2 === 0) {
        const treeL = createUrbanTree(i + 1);
        treeL.position.set(-(ROAD_WIDTH / 2 + 3.2), 0.24, CHUNK_LENGTH * 0.2);
        group.add(treeL);

        const treeR = createUrbanTree(i + 2);
        treeR.position.set(ROAD_WIDTH / 2 + 3.2, 0.24, -CHUNK_LENGTH * 0.2);
        group.add(treeR);
      }

      if (i % 4 === 2) {
        const gantry = createHighwayGantry(this.textures);
        group.add(gantry);
      }

      const chunk: CityChunk = {
        group,
        z: zPos,
        leftBuilding: null,
        rightBuilding: null,
      };
      this.assignChunkBuildings(chunk);

      group.position.z = zPos;
      this.scene.add(group);
      this.chunks.push(chunk);
    }
  }

  private assignChunkBuildings(chunk: CityChunk): void {
    if (chunk.leftBuilding) chunk.group.remove(chunk.leftBuilding);
    if (chunk.rightBuilding) chunk.group.remove(chunk.rightBuilding);

    const leftIdx = (this.buildingSeedCounter * 7 + 3) % this.buildingPool.length;
    const rightIdx = (this.buildingSeedCounter * 11 + 5) % this.buildingPool.length;
    this.buildingSeedCounter++;

    const leftB = this.buildingPool[leftIdx].clone();
    leftB.position.set(-(ROAD_WIDTH / 2 + SIDEWALK_WIDTH + 7.5), 0.02, 0);
    chunk.group.add(leftB);
    chunk.leftBuilding = leftB;

    const rightB = this.buildingPool[rightIdx].clone();
    rightB.position.set(ROAD_WIDTH / 2 + SIDEWALK_WIDTH + 7.5, 0.02, 0);
    chunk.group.add(rightB);
    chunk.rightBuilding = rightB;
  }

  private buildSpeedStreaks(): void {
    const geo = new THREE.BoxGeometry(0.035, 0.035, 3.8);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0,
    });
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      const side = i % 2 === 0 ? -1 : 1;
      mesh.position.set(
        side * (6.2 + Math.random() * 4.5),
        0.9 + Math.random() * 3.4,
        -Math.random() * 90
      );
      this.scene.add(mesh);
      this.speedStreaks.push({
        mesh,
        z: mesh.position.z,
        speedMul: 1.25 + Math.random() * 0.6,
      });
    }
  }

  // Upgrade multipliers
  private getEffectiveTopSpeedKmh(): number {
    return this.preset.topSpeedKmh + this.garageData.upgrades.engine * 10;
  }

  private getEffectiveAccelMultiplier(): number {
    return this.preset.accelMultiplier * (1 + this.garageData.upgrades.engine * 0.06);
  }

  private getEffectiveBrakePower(): number {
    return this.preset.brakePower * (1 + this.garageData.upgrades.brakes * 0.14);
  }

  private getEffectiveLaneAgility(): number {
    return this.preset.laneAgility * (1 + this.garageData.upgrades.brakes * 0.05);
  }

  private getEffectiveNitroDuration(): number {
    return 3.8 + this.garageData.upgrades.nitro * 0.8;
  }

  private getEffectivePhaseDuration(): number {
    return 7.5 + this.garageData.upgrades.nitro * 0.5;
  }

  private rebuildPlayerMesh(): void {
    const oldPos = this.playerHandle.group.position.clone();
    this.scene.remove(this.playerHandle.group);
    this.playerHandle.dispose();

    this.playerHandle = createPlayerVehicle(
      this.preset,
      this.textures,
      this.garageData.equippedLivery
    );
    this.playerHandle.group.position.copy(oldPos);
    this.scene.add(this.playerHandle.group);
    this.applyCameraVisibility();
  }

  public setGarageData(data: GarageSaveData): void {
    const liveryChanged =
      data.equippedLivery.paintId !== this.garageData.equippedLivery.paintId ||
      data.equippedLivery.rimId !== this.garageData.equippedLivery.rimId ||
      data.equippedLivery.underglowId !== this.garageData.equippedLivery.underglowId;

    this.garageData = data;
    if (liveryChanged) {
      this.rebuildPlayerMesh();
    }
    this.emitHud(true);
  }

  public setVehiclePreset(presetId: VehiclePresetId): void {
    const nextPreset = VEHICLE_PRESETS[presetId];
    if (!nextPreset || nextPreset.id === this.preset.id) return;
    this.preset = nextPreset;
    this.rebuildPlayerMesh();
    this.emitHud(true);
  }

  public cycleCameraMode(): void {
    const order: CameraMode[] = ['chase', 'bumper', 'cockpit'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.applyCameraVisibility();
    this.emitHud(true);
  }

  private applyCameraVisibility(): void {
    const inRun = this.phase === 'playing' || this.phase === 'paused';
    const isBumper = inRun && this.cameraMode === 'bumper';
    const isCockpit = inRun && this.cameraMode === 'cockpit';

    this.playerHandle.group.visible = !isBumper;
    for (const m of this.playerHandle.cockpitHideMeshes) {
      m.visible = !isCockpit;
    }
  }

  public startRun(): void {
    this.audio.unlock();
    this.clearAllEntities();

    this.phase = 'playing';
    this.distanceMeters = 0;
    this.bonusDistanceMeters = 0;
    this.isNewBest = false;
    this.playerSpeedMs = BASE_CRUISE_SPEED_MS;
    this.topSpeedThisRunKmh = Math.round(BASE_CRUISE_SPEED_MS * 3.6);
    this.cleanStreakSeconds = 0;
    this.nitroTimer = 0;
    this.phaseShiftTimer = 0;
    this.phaseShiftMaxDuration = this.getEffectivePhaseDuration();
    this.draftCharge = 0;
    this.integrity = MAX_INTEGRITY;
    this.invulnTimer = 0;
    this.nearMissCount = 0;
    this.bonusesCollected = 0;
    this.airtimeJumps = 0;
    this.currentGear = 1;
    this.runElapsedSeconds = 0;
    this.targetLane = 1;
    this.playerX = LANE_CENTERS[1];
    this.playerY = 0;
    this.playerVy = 0;
    this.isAirborne = false;
    this.lateralVel = 0;
    this.isBraking = false;
    this.cameraShake = 0;
    this.eventLabel = null;
    this.eventType = null;
    this.eventTimer = 0;
    this.lastMilestone = 0;
    this.nextSpawnDistance = 24;
    this.nextPickupDistance = 48;
    this.nextRampDistance = 115;

    // Ghost setup
    this.ghostPlaybackSamples = loadBestGhost();
    this.ghostRecordingSamples = [{ t: 0, x: this.playerX, d: 0 }];
    this.ghostRecordTimer = 0;
    if (this.ghostMesh) {
      this.scene.remove(this.ghostMesh);
      this.ghostMesh = null;
    }
    if (this.ghostPlaybackSamples.length > 1) {
      this.ghostMesh = createGhostVehicle(this.preset.category);
      this.scene.add(this.ghostMesh);
    }

    this.playerHandle.group.position.set(this.playerX, 0, 0);
    this.playerHandle.group.rotation.set(0, 0, 0);
    this.playerHandle.leanGroup.rotation.set(0, 0, 0);
    this.applyCameraVisibility();

    this.spawnWaveAtZ(-95);
    this.spawnWaveAtZ(-145);
    this.spawnWaveAtZ(-195);

    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.isBraking = false;
      this.audio.updateEngine(0, false, false, this.preset.category);
      this.emitHud(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTimeMs = performance.now();
      this.emitHud(true);
    }
  }

  public returnToMenu(): void {
    this.clearAllEntities();
    this.phase = 'menu';
    this.isBraking = false;
    this.nitroTimer = 0;
    this.phaseShiftTimer = 0;
    this.draftCharge = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.isAirborne = false;
    this.playerSpeedMs = BASE_CRUISE_SPEED_MS;
    this.playerHandle.group.position.set(this.playerX, 0, 0);
    this.playerHandle.group.rotation.set(0, 0, 0);
    this.playerHandle.leanGroup.rotation.set(0, 0, 0);
    this.playerHandle.phaseAuraGroup.visible = false;
    this.playerHandle.underglowMat.color.setHex(this.playerHandle.baseUnderglowColor);
    this.applyCameraVisibility();
    for (const f of this.playerHandle.nitroFlames) f.visible = false;
    this.audio.updateEngine(0, false, false, this.preset.category);
    this.emitHud(true);
  }

  public switchLane(delta: -1 | 1): void {
    if (this.phase !== 'playing') return;
    const next = Math.max(0, Math.min(LANE_CENTERS.length - 1, this.targetLane + delta));
    if (next !== this.targetLane) {
      this.targetLane = next;
      this.audio.playLaneSwitch(this.preset.category === 'bike');

      // Slingshot release if player switches out of a charged slipstream draft!
      if (this.draftCharge >= 0.45 && !this.isBraking) {
        this.triggerDraftSlingshot();
      }
    }
  }

  private triggerDraftSlingshot(): void {
    const boostSec = 1.4 + this.draftCharge * 1.4;
    this.nitroTimer = Math.max(this.nitroTimer, boostSec);
    this.playerSpeedMs = Math.min(
      this.getEffectiveTopSpeedKmh() / 3.6 + 9.5,
      this.playerSpeedMs + 7.5
    );
    this.cleanStreakSeconds += 2.4;
    this.draftCharge = 0;
    this.audio.playDraftSlingshot();
    this.emitSparks(this.playerX, 0, true);
    this.triggerEventBanner('Slipstream Slingshot · Free Boost', 'bonus');
  }

  public setBraking(braking: boolean): void {
    if (this.phase !== 'playing') {
      this.isBraking = false;
      return;
    }
    this.isBraking = braking;
  }

  public syncExternalBest(bestMeters: number): void {
    this.bestDistanceMeters = Math.max(0, bestMeters);
    this.ghostPlaybackSamples = loadBestGhost();
    this.emitHud(true);
  }

  private clearAllEntities(): void {
    for (const ent of this.entities) this.scene.remove(ent.group);
    this.entities = [];
    for (const r of this.ramps) this.scene.remove(r.group);
    this.ramps = [];
    for (const p of this.pickups) this.scene.remove(p.group);
    this.pickups = [];
    if (this.ghostMesh) {
      this.scene.remove(this.ghostMesh);
      this.ghostMesh = null;
    }
  }

  private isLaneOccupiedNearZ(lane: number, z: number, minGap: number): boolean {
    for (const e of this.entities) {
      if (e.lane === lane || e.targetLane === lane) {
        if (Math.abs(e.z - z) < minGap + e.halfLength) return true;
      }
    }
    for (const r of this.ramps) {
      if (r.lane === lane && Math.abs(r.z - z) < minGap + r.halfLength) return true;
    }
    return false;
  }

  private spawnWaveAtZ(spawnZ: number): void {
    const diff = Math.min(1, this.distanceMeters / 2600);
    const roll = Math.random();
    let spawnCount = 1;
    if (roll < 0.28 + diff * 0.4) spawnCount = 2;
    if (roll < 0.08 + diff * 0.28) spawnCount = 3;

    const blockedByNeighbor = new Set<number>();
    for (const e of this.entities) {
      if (Math.abs(e.z - spawnZ) < 16) {
        blockedByNeighbor.add(e.lane);
        blockedByNeighbor.add(e.targetLane);
      }
    }

    const allLanes = [0, 1, 2, 3];
    for (let i = allLanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [allLanes[i], allLanes[j]] = [allLanes[j], allLanes[i]];
    }

    const candidateEscape = allLanes.find((l) => !blockedByNeighbor.has(l)) ?? allLanes[0];
    const spawnableLanes = allLanes.filter((l) => l !== candidateEscape);

    let spawned = 0;
    for (const lane of spawnableLanes) {
      if (spawned >= spawnCount) break;
      if (this.isLaneOccupiedNearZ(lane, spawnZ, 18)) continue;
      this.spawnEntityInLane(lane, spawnZ, diff);
      spawned++;
    }
  }

  private spawnEntityInLane(lane: number, z: number, diff: number): void {
    const typeRoll = Math.random();
    let kind: EntityActor['kind'];
    if (typeRoll < 0.21) {
      kind = Math.random() < 0.55 ? 'barrier' : 'roadwork';
    } else if (typeRoll < 0.62) {
      kind = 'sedan';
    } else if (typeRoll < 0.78) {
      kind = 'truck';
    } else if (typeRoll < 0.88) {
      kind = 'bus';
    } else {
      kind = Math.random() < 0.6 ? 'police' : 'ambulance';
    }

    const id = this.entityIdCounter++;
    const x = LANE_CENTERS[lane];

    if (kind === 'barrier' || kind === 'roadwork') {
      const handle =
        kind === 'barrier'
          ? createConcreteBarrier(this.textures)
          : createRoadworkCluster(this.textures);
      handle.group.position.set(x, 0, z);
      this.scene.add(handle.group);
      this.entities.push({
        id,
        kind,
        group: handle.group,
        wheels: [],
        lane,
        targetLane: lane,
        x,
        z,
        speedMs: 0,
        halfWidth: handle.halfWidth,
        halfLength: handle.halfLength,
        height: 1.35,
        nearMissed: false,
        phasedThrough: false,
        hitCooldown: 0,
        sirenPlayed: true,
        isLaneChanger: false,
        laneChangeTimer: 0,
        laneChangePhase: 'done',
        beaconMat: handle.beaconMat,
      });
      return;
    }

    let handle;
    let speedMs = 14;
    let isLaneChanger = false;

    if (kind === 'police') {
      handle = createPoliceCruiser(this.textures);
      speedMs = 19 + Math.random() * 6;
      isLaneChanger = true;
    } else if (kind === 'ambulance') {
      handle = createAmbulance(this.textures);
      speedMs = 17 + Math.random() * 5;
      isLaneChanger = true;
    } else if (kind === 'sedan') {
      handle = createTrafficSedan(id, this.textures);
      speedMs = 13 + Math.random() * (8 + diff * 5);
      isLaneChanger = Math.random() < 0.22 + diff * 0.18;
    } else if (kind === 'truck') {
      handle = createDeliveryTruck(id, this.textures);
      speedMs = 10 + Math.random() * 5;
    } else {
      handle = createCityBus(this.textures);
      speedMs = 9 + Math.random() * 4;
    }

    handle.group.position.set(x, 0, z);
    this.scene.add(handle.group);

    this.entities.push({
      id,
      kind,
      group: handle.group,
      wheels: handle.wheels,
      lane,
      targetLane: lane,
      x,
      z,
      speedMs,
      halfWidth: handle.halfWidth,
      halfLength: handle.halfLength,
      height: handle.height,
      nearMissed: false,
      phasedThrough: false,
      hitCooldown: 0,
      sirenPlayed: false,
      isLaneChanger,
      laneChangeTimer: 0,
      laneChangePhase: 'idle',
      leftBlinkerMat: handle.leftBlinkerMat,
      rightBlinkerMat: handle.rightBlinkerMat,
      sirenLeftMat: handle.sirenLeftMat,
      sirenRightMat: handle.sirenRightMat,
    });
  }

  private spawnBonusPickup(spawnZ: number): void {
    const candidateLanes = [0, 1, 2, 3].filter(
      (lane) => !this.isLaneOccupiedNearZ(lane, spawnZ, 13)
    );
    if (candidateLanes.length === 0) return;

    const lane = candidateLanes[Math.floor(Math.random() * candidateLanes.length)];
    let kind: PickupKind;
    const roll = Math.random();
    if (this.integrity < MAX_INTEGRITY && roll < 0.24) {
      kind = 'repair';
    } else if (roll < 0.56) {
      kind = 'phase';
    } else if (roll < 0.82) {
      kind = 'nitro';
    } else {
      kind = 'distance';
    }

    const handle = createRoadPickup(kind);
    const x = LANE_CENTERS[lane];
    handle.group.position.set(x, 0, spawnZ);
    this.scene.add(handle.group);

    this.pickups.push({
      id: this.entityIdCounter++,
      kind,
      group: handle.group,
      coreMesh: handle.coreMesh,
      ringMesh: handle.ringMesh,
      lane,
      x,
      z: spawnZ,
    });
  }

  private spawnLaunchRamp(spawnZ: number): void {
    const candidateLanes = [0, 1, 2, 3].filter(
      (lane) => !this.isLaneOccupiedNearZ(lane, spawnZ, 16)
    );
    if (candidateLanes.length === 0) return;

    const lane = candidateLanes[Math.floor(Math.random() * candidateLanes.length)];
    const handle = createLaunchRamp(this.textures);
    const x = LANE_CENTERS[lane];
    handle.group.position.set(x, 0, spawnZ);
    this.scene.add(handle.group);

    this.ramps.push({
      id: this.entityIdCounter++,
      group: handle.group,
      stripMat: handle.stripMat,
      lane,
      x,
      z: spawnZ,
      halfWidth: handle.halfWidth,
      halfLength: handle.halfLength,
      triggered: false,
    });
  }

  private emitSparks(x: number, z: number, isBonus = false, y = 0.75): void {
    const mat = isBonus ? this.bonusSparkMat : this.sparkMat;
    for (let i = 0; i < (isBonus ? 14 : 18); i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 1.2, y, z - 0.6);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vx: (Math.random() - 0.5) * 13,
        vy: 3 + Math.random() * 6.5,
        vz: (Math.random() - 0.5) * 9 + 5,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.25,
      });
    }
  }

  private emitWaterSpray(x: number): void {
    const mesh = new THREE.Mesh(this.sparkGeo, this.sprayMat);
    mesh.position.set(x + (Math.random() - 0.5) * 1.4, 0.14, 1.9);
    this.scene.add(mesh);
    this.sparks.push({
      mesh,
      vx: (Math.random() - 0.5) * 3.5,
      vy: 1.5 + Math.random() * 2.2,
      vz: 8 + Math.random() * 5,
      life: 0,
      maxLife: 0.25,
    });
  }

  private triggerEventBanner(label: string, type: HudSnapshot['lastEventType']): void {
    this.eventLabel = label;
    this.eventType = type;
    this.eventTimer = 1.55;
  }

  private updateWeatherAndLighting(dt: number): void {
    const nextWeather =
      this.phase === 'menu' ? 'twilight' : getWeatherForDistance(this.distanceMeters);
    if (nextWeather !== this.currentWeather) {
      this.currentWeather = nextWeather;
      if (this.phase === 'playing') {
        const weatherLabel =
          nextWeather === 'midnight_rain'
            ? 'Midnight Rain · Slick Asphalt'
            : nextWeather === 'sunrise'
            ? 'Sunrise Horizon · Clear Skies'
            : 'Evening Twilight';
        this.triggerEventBanner(weatherLabel, 'milestone');
      }
    }

    const target = WEATHER_PALETTES[this.currentWeather];
    const rate = 0.85;

    _cHorizon.copy(this.skyMat.uniforms.uHorizon.value as THREE.Color).lerp(target.horizon, 1 - Math.exp(-rate * dt));
    _cMid.copy(this.skyMat.uniforms.uMid.value as THREE.Color).lerp(target.mid, 1 - Math.exp(-rate * dt));
    _cZenith.copy(this.skyMat.uniforms.uZenith.value as THREE.Color).lerp(target.zenith, 1 - Math.exp(-rate * dt));
    _cSun.copy(this.skyMat.uniforms.uSun.value as THREE.Color).lerp(target.sun, 1 - Math.exp(-rate * dt));
    _cFog.copy(this.fogExp.color).lerp(target.fog, 1 - Math.exp(-rate * dt));

    (this.skyMat.uniforms.uHorizon.value as THREE.Color).copy(_cHorizon);
    (this.skyMat.uniforms.uMid.value as THREE.Color).copy(_cMid);
    (this.skyMat.uniforms.uZenith.value as THREE.Color).copy(_cZenith);
    (this.skyMat.uniforms.uSun.value as THREE.Color).copy(_cSun);
    this.fogExp.color.copy(_cFog);

    this.sunLight.color.lerp(target.sunLightColor, 1 - Math.exp(-rate * dt));
    this.sunLight.intensity = THREE.MathUtils.damp(this.sunLight.intensity, target.sunIntensity, rate, dt);
    this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, target.hemiIntensity, rate, dt);
    this.roadMat.roughness = THREE.MathUtils.damp(this.roadMat.roughness, target.roadRoughness, rate, dt);
    this.roadMat.metalness = THREE.MathUtils.damp(this.roadMat.metalness, target.roadMetalness, rate, dt);
    this.rainAmount = THREE.MathUtils.damp(this.rainAmount, target.rainTarget, rate, dt);

    // Animate falling rain streaks
    this.rainMat.opacity = this.rainAmount * 0.42;
    this.rainLines.visible = this.rainAmount > 0.03;
    if (this.rainLines.visible) {
      const pos = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const fallSpeed = 28;
      const zSpeed = this.phase === 'playing' ? this.playerSpeedMs * 0.75 : 10;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= fallSpeed * dt;
        arr[i + 4] -= fallSpeed * dt;
        arr[i + 2] += zSpeed * dt;
        arr[i + 5] += zSpeed * dt;
        if (arr[i + 1] < 0 || arr[i + 2] > 12) {
          const nx = this.playerX + (Math.random() - 0.5) * 34;
          const ny = 14 + Math.random() * 5;
          const nz = -Math.random() * 62 + 6;
          arr[i + 0] = nx;
          arr[i + 1] = ny;
          arr[i + 2] = nz;
          arr[i + 3] = nx - 0.08;
          arr[i + 4] = ny - 1.15;
          arr[i + 5] = nz + 0.45;
        }
      }
      pos.needsUpdate = true;
    }
  }

  private updateGhostRival(dt: number): void {
    // Record current run
    this.ghostRecordTimer += dt;
    if (this.ghostRecordTimer >= 0.25) {
      this.ghostRecordTimer = 0;
      this.ghostRecordingSamples.push({
        t: Number(this.runElapsedSeconds.toFixed(2)),
        x: Number(this.playerX.toFixed(2)),
        d: Math.floor(this.distanceMeters),
      });
    }

    if (!this.ghostMesh || this.ghostPlaybackSamples.length < 2) return;

    const samples = this.ghostPlaybackSamples;
    const t = this.runElapsedSeconds;
    const last = samples[samples.length - 1];
    if (t >= last.t) {
      this.ghostMesh.visible = false;
      return;
    }

    let idx = 0;
    while (idx < samples.length - 2 && samples[idx + 1].t < t) {
      idx++;
    }
    const a = samples[idx];
    const b = samples[idx + 1];
    const span = Math.max(0.001, b.t - a.t);
    const alpha = THREE.MathUtils.clamp((t - a.t) / span, 0, 1);
    const ghostX = THREE.MathUtils.lerp(a.x, b.x, alpha);
    const ghostD = THREE.MathUtils.lerp(a.d, b.d, alpha);

    const relZ = -(ghostD - this.distanceMeters);
    this.ghostMesh.visible = relZ > -180 && relZ < 30;
    this.ghostMesh.position.set(ghostX, 0, relZ);
  }

  private stepSimulation(dt: number): void {
    this.elapsedSeconds += dt;
    this.updateWeatherAndLighting(dt);

    if (this.eventTimer > 0) {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) {
        this.eventLabel = null;
        this.eventType = null;
      }
    }

    if (this.phase === 'menu') {
      const previewSpeed = 14;
      this.scrollCity(previewSpeed, dt);
      this.spinWheels(
        this.playerHandle.wheels,
        previewSpeed,
        dt,
        this.playerHandle.wheelRadius
      );
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 48, 5, dt);
      this.camera.updateProjectionMatrix();

      const orbitAngle = Math.sin(this.elapsedSeconds * 0.45) * 0.55 - 0.42;
      const radius = this.preset.category === 'bike' ? 4.4 : 5.4;
      const camX = this.playerX + Math.sin(orbitAngle) * radius;
      const camZ = -Math.cos(orbitAngle) * radius;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camX, 6, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 1.95, 6, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camZ, 6, dt);
      _camTarget.set(this.playerX, 0.85, 0);
      this.camera.lookAt(_camTarget);
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    this.runElapsedSeconds += dt;

    // 1. Speed, Auto Accel, Nitro Overdrive, Phase Shift & Braking
    if (this.nitroTimer > 0) {
      this.nitroTimer = Math.max(0, this.nitroTimer - dt);
    }
    if (this.phaseShiftTimer > 0) {
      this.phaseShiftTimer = Math.max(0, this.phaseShiftTimer - dt);
    }
    const nitroActive = this.nitroTimer > 0;
    const phaseActive = this.phaseShiftTimer > 0;
    const baseMaxMs = this.getEffectiveTopSpeedKmh() / 3.6;
    const effectiveMaxMs = baseMaxMs + (nitroActive ? 9.5 : 0);

    if (this.isBraking && !this.isAirborne) {
      this.nitroTimer = 0;
      this.playerSpeedMs = Math.max(
        MIN_BRAKE_SPEED_MS,
        this.playerSpeedMs - 40 * this.getEffectiveBrakePower() * dt
      );
      this.cleanStreakSeconds = Math.max(0, this.cleanStreakSeconds - dt * 1.4);
      this.playerHandle.brakeLightMat.emissiveIntensity = 5.6;
    } else {
      this.cleanStreakSeconds += dt;
      const rampFactor =
        1 - Math.exp(-this.cleanStreakSeconds * 0.06 * this.getEffectiveAccelMultiplier());
      const targetCleanSpeed =
        BASE_CRUISE_SPEED_MS + (effectiveMaxMs - BASE_CRUISE_SPEED_MS) * rampFactor;

      if (nitroActive) {
        this.playerSpeedMs = THREE.MathUtils.damp(this.playerSpeedMs, effectiveMaxMs, 3.2, dt);
      } else if (this.playerSpeedMs < targetCleanSpeed) {
        const accelRate = (7.8 + rampFactor * 5.2) * this.getEffectiveAccelMultiplier();
        this.playerSpeedMs = Math.min(targetCleanSpeed, this.playerSpeedMs + accelRate * dt);
      } else {
        this.playerSpeedMs = THREE.MathUtils.damp(this.playerSpeedMs, targetCleanSpeed, 2.5, dt);
      }
      this.playerHandle.brakeLightMat.emissiveIntensity = 1.35;
    }

    for (const flame of this.playerHandle.nitroFlames) {
      flame.visible = nitroActive && !this.isBraking;
      if (flame.visible) {
        flame.scale.set(1, 1, 0.75 + Math.random() * 0.55);
      }
    }

    const currentKmh = Math.round(this.playerSpeedMs * 3.6);
    if (currentKmh > this.topSpeedThisRunKmh) {
      this.topSpeedThisRunKmh = currentKmh;
    }

    const speedRatio = THREE.MathUtils.clamp(
      (this.playerSpeedMs - MIN_BRAKE_SPEED_MS) / (baseMaxMs - MIN_BRAKE_SPEED_MS),
      0,
      1.15
    );

    this.playerHandle.phaseAuraGroup.visible = phaseActive && this.cameraMode !== 'bumper';
    if (phaseActive) {
      const warningPulse =
        this.phaseShiftTimer < 1.8
          ? Math.floor(this.elapsedSeconds * 12) % 2 === 0
            ? 0.36
            : 0.06
          : 0.22 + Math.sin(this.elapsedSeconds * 8) * 0.06;
      this.playerHandle.phaseAuraMat.opacity = warningPulse;
      this.playerHandle.underglowMat.color.setHex(0xc084fc);
      this.playerHandle.underglowMat.opacity = 0.38;
    } else {
      this.playerHandle.underglowMat.color.setHex(this.playerHandle.baseUnderglowColor);
      this.playerHandle.underglowMat.opacity =
        0.1 + Math.min(1, speedRatio) * 0.22 + (nitroActive ? 0.16 : 0);
    }

    // 2. Distance Traveled & Wet Spray
    this.distanceMeters += this.playerSpeedMs * dt;
    if (this.distanceMeters > this.bestDistanceMeters) {
      this.bestDistanceMeters = Math.floor(this.distanceMeters);
      this.isNewBest = true;
    }

    if (this.rainAmount > 0.35 && !this.isAirborne) {
      this.sprayTimer += dt;
      if (this.sprayTimer > 0.06) {
        this.sprayTimer = 0;
        this.emitWaterSpray(this.playerX);
      }
    }

    const milestoneStep = Math.floor(this.distanceMeters / 500) * 500;
    if (milestoneStep >= 500 && milestoneStep > this.lastMilestone) {
      this.lastMilestone = milestoneStep;
      if (this.eventTimer <= 0.1) {
        this.triggerEventBanner(
          `${milestoneStep.toLocaleString()} m · ${getDistrictName(this.distanceMeters)}`,
          'milestone'
        );
      }
    }

    // 3. Lane Switching, Vertical Jump Arc & Lean Kinematics
    const desiredX = LANE_CENTERS[this.targetLane];
    const prevX = this.playerX;
    this.playerX = THREE.MathUtils.damp(
      this.playerX,
      desiredX,
      13.5 * this.getEffectiveLaneAgility(),
      dt
    );
    this.lateralVel = (this.playerX - prevX) / Math.max(dt, 0.0001);

    if (this.isAirborne) {
      this.playerVy -= 27.5 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVy = 0;
        this.isAirborne = false;
        this.cameraShake = 0.25;
        this.audio.playLandingThud();
        this.emitSparks(this.playerX, 0, true, 0.15);
      }
    }

    const carGroup = this.playerHandle.group;
    const leanGroup = this.playerHandle.leanGroup;
    carGroup.position.x = this.playerX;
    carGroup.position.y = this.playerY;

    const targetYaw = THREE.MathUtils.clamp(-this.lateralVel * 0.022, -0.24, 0.24);
    const leanScale = this.preset.category === 'bike' ? 0.038 : 0.014;
    const targetRoll = THREE.MathUtils.clamp(
      this.lateralVel * leanScale,
      -this.preset.maxLeanRad,
      this.preset.maxLeanRad
    );
    const targetPitch = this.isAirborne
      ? THREE.MathUtils.clamp(this.playerVy * 0.025, -0.28, 0.34)
      : this.isBraking
      ? -0.036
      : nitroActive
      ? 0.026
      : 0.012 * Math.min(1, speedRatio);

    carGroup.rotation.y = THREE.MathUtils.damp(carGroup.rotation.y, targetYaw, 14, dt);
    leanGroup.rotation.z = THREE.MathUtils.damp(leanGroup.rotation.z, targetRoll, 13, dt);
    leanGroup.rotation.x = THREE.MathUtils.damp(leanGroup.rotation.x, targetPitch, 10, dt);

    for (const pivot of this.playerHandle.frontSteerPivots) {
      pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, targetYaw * 1.4, 16, dt);
    }
    this.spinWheels(
      this.playerHandle.wheels,
      this.playerSpeedMs,
      dt,
      this.playerHandle.wheelRadius
    );

    if (this.invulnTimer > 0) {
      this.invulnTimer -= dt;
      if (this.cameraMode !== 'bumper') {
        carGroup.visible = Math.floor(this.invulnTimer * 16) % 2 === 0;
        if (this.invulnTimer <= 0) carGroup.visible = true;
      }
    }

    // 4. Scroll City, Speed Streaks & Ghost Rival
    this.scrollCity(this.playerSpeedMs, dt);
    this.updateSpeedStreaks(speedRatio, dt);
    this.updateGhostRival(dt);

    // 5. Spawn Traffic, Pickups & Launch Ramps
    if (this.distanceMeters >= this.nextSpawnDistance) {
      this.spawnWaveAtZ(-210);
      const diff = Math.min(1, this.distanceMeters / 2500);
      const spacing = THREE.MathUtils.lerp(42, 24, diff) + Math.random() * 14;
      this.nextSpawnDistance = this.distanceMeters + spacing;
    }

    if (this.distanceMeters >= this.nextPickupDistance) {
      this.spawnBonusPickup(-205);
      this.nextPickupDistance = this.distanceMeters + 60 + Math.random() * 34;
    }

    if (this.distanceMeters >= this.nextRampDistance) {
      this.spawnLaunchRamp(-212);
      this.nextRampDistance = this.distanceMeters + 135 + Math.random() * 75;
    }

    // 6. Update Launch Ramps
    for (let i = this.ramps.length - 1; i >= 0; i--) {
      const r = this.ramps[i];
      r.z += this.playerSpeedMs * dt;
      r.group.position.z = r.z;
      r.stripMat.emissiveIntensity = 1.6 + Math.sin(this.elapsedSeconds * 8 + r.id) * 0.8;

      if (r.z > 24) {
        this.scene.remove(r.group);
        this.ramps.splice(i, 1);
        continue;
      }

      if (
        !r.triggered &&
        !this.isAirborne &&
        Math.abs(r.z) < r.halfLength + 0.6 &&
        Math.abs(r.x - this.playerX) < r.halfWidth + 0.35
      ) {
        r.triggered = true;
        this.isAirborne = true;
        this.playerVy = 14.2;
        this.playerY = 0.35;
        this.airtimeJumps++;
        this.cleanStreakSeconds += 2.0;
        this.distanceMeters += 80;
        this.bonusDistanceMeters += 80;
        this.audio.playRampLaunch();
        this.triggerEventBanner('Ramp Launch · +80 m Airtime', 'bonus');
      }
    }

    // 7. Update Road Bonus Pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.z += this.playerSpeedMs * dt;
      p.group.position.z = p.z;
      p.coreMesh.rotation.y += dt * 2.8;
      p.coreMesh.position.y = 1.05 + Math.sin(this.elapsedSeconds * 4 + p.id) * 0.14;
      p.ringMesh.rotation.x += dt * 2.2;
      p.ringMesh.rotation.y += dt * 1.6;

      if (p.z > 24) {
        this.scene.remove(p.group);
        this.pickups.splice(i, 1);
        continue;
      }

      const dz = Math.abs(p.z);
      const dx = Math.abs(p.x - this.playerX);
      if (dz < this.preset.halfLength + 0.9 && dx < this.preset.halfWidth + 0.85 && this.playerY < 2.2) {
        this.collectPickup(p);
        this.scene.remove(p.group);
        this.pickups.splice(i, 1);
      }
    }

    // 8. Update Traffic, Emergency Cruisers, Slipstream Drafting & Collisions
    const playerHalfW = this.preset.halfWidth;
    const playerHalfL = this.preset.halfLength;
    let isDraftingNow = false;

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      if (e.hitCooldown > 0) e.hitCooldown -= dt;

      const relSpeed = this.playerSpeedMs - e.speedMs;
      e.z += relSpeed * dt;
      e.group.position.z = e.z;

      if (e.wheels.length > 0) {
        this.spinWheels(e.wheels, e.speedMs, dt, e.kind === 'sedan' || e.kind === 'police' ? 0.34 : 0.44);
      }

      if (e.beaconMat) {
        e.beaconMat.emissiveIntensity =
          0.8 + Math.abs(Math.sin(this.elapsedSeconds * 7 + e.id)) * 2.4;
      }

      // Flashing police/ambulance lightbar + siren blip
      if (e.sirenLeftMat && e.sirenRightMat) {
        const flashPhase = Math.floor(this.elapsedSeconds * 11 + e.id) % 2 === 0;
        e.sirenLeftMat.emissiveIntensity = flashPhase ? 4.2 : 0.2;
        e.sirenRightMat.emissiveIntensity = flashPhase ? 0.2 : 4.2;

        if (!e.sirenPlayed && e.z > -72 && e.z < -25) {
          e.sirenPlayed = true;
          this.audio.playSirenBlip();
        }
      }

      if (e.isLaneChanger && e.laneChangePhase !== 'done') {
        this.updateTrafficLaneChange(e, dt);
      }

      if (e.z > 28 || e.z < -260) {
        this.scene.remove(e.group);
        this.entities.splice(i, 1);
        continue;
      }

      // Slipstream draft check behind moving traffic
      if (
        e.speedMs > 0 &&
        !this.isAirborne &&
        !this.isBraking &&
        e.z < -(playerHalfL + e.halfLength + 0.4) &&
        e.z > -18.5 &&
        Math.abs(e.x - this.playerX) < 1.15
      ) {
        isDraftingNow = true;
      }

      const dz = Math.abs(e.z);
      const dx = Math.abs(e.x - this.playerX);
      const overlapZ = playerHalfL + e.halfLength - 0.16;
      const overlapX = playerHalfW + e.halfWidth - 0.12;
      const clearedByJump = this.playerY >= e.height - 0.15;

      if (dz < overlapZ && dx < overlapX && !clearedByJump) {
        if (phaseActive) {
          if (!e.phasedThrough) {
            e.phasedThrough = true;
            this.distanceMeters += 25;
            this.bonusDistanceMeters += 25;
            this.cleanStreakSeconds += 0.9;
            this.audio.playPhasePass();
            this.emitSparks(this.playerX, e.z, true, 0.85);
            this.triggerEventBanner('Phase Pass · +25 m', 'bonus');
          }
        } else if (this.invulnTimer <= 0 && e.hitCooldown <= 0) {
          this.handleImpact(e);
        }
      } else if (
        !e.nearMissed &&
        !phaseActive &&
        e.z > -1.2 &&
        e.z < 3.6 &&
        dx < overlapX + 1.05 &&
        this.playerSpeedMs > 24 &&
        this.invulnTimer <= 0
      ) {
        e.nearMissed = true;
        this.nearMissCount++;
        this.cleanStreakSeconds += 1.4;
        this.audio.playNearMiss();
        this.triggerEventBanner('Near Miss · Speed Surge', 'near-miss');
      }
    }

    // Slipstream draft charge & auto-trigger at 100%
    if (isDraftingNow) {
      const chargeRate = 0.56 + this.garageData.upgrades.nitro * 0.12;
      this.draftCharge = Math.min(1, this.draftCharge + chargeRate * dt);
      if (this.draftCharge >= 1) {
        this.triggerDraftSlingshot();
      }
    } else {
      this.draftCharge = Math.max(0, this.draftCharge - 0.34 * dt);
    }

    // 9. Update Sparks & Spray
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy -= 18 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y = Math.max(0.05, s.mesh.position.y + s.vy * dt);
      s.mesh.position.z += s.vz * dt;
      s.mesh.scale.setScalar(1 - s.life / s.maxLife);
    }

    // 10. Camera Modes (Chase / Bumper / Cockpit)
    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraShake > 0) {
      shakeX = (Math.random() - 0.5) * this.cameraShake;
      shakeY = (Math.random() - 0.5) * this.cameraShake * 0.7;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.8);
    }

    const isBike = this.preset.category === 'bike';
    let baseFov = 58;

    if (this.cameraMode === 'bumper') {
      baseFov = 68;
      this.camera.position.set(
        this.playerX + shakeX,
        this.playerY + 0.72 + shakeY,
        -1.55
      );
      _camTarget.set(this.playerX, this.playerY + 0.68, -28);
      this.camera.lookAt(_camTarget);
    } else if (this.cameraMode === 'cockpit') {
      baseFov = 64;
      const eyeY = isBike ? 1.44 : 1.18;
      const eyeZ = isBike ? -0.18 : 0.16;
      this.camera.position.set(
        this.playerX + shakeX * 0.4,
        this.playerY + eyeY + shakeY * 0.4,
        eyeZ
      );
      _camTarget.set(
        this.playerX + this.lateralVel * 0.12,
        this.playerY + (isBike ? 1.25 : 1.05) + this.playerVy * 0.04,
        -26
      );
      this.camera.lookAt(_camTarget);
    } else {
      const desiredCamX = this.playerX * 0.78;
      const desiredCamY =
        (isBike ? 2.85 : 3.55) + this.playerY * 0.65 - Math.min(1, speedRatio) * 0.3;
      const desiredCamZ = (isBike ? 5.9 : 7.6) + Math.min(1, speedRatio) * 0.6;

      this.camera.position.x =
        THREE.MathUtils.damp(this.camera.position.x, desiredCamX, 9, dt) + shakeX;
      this.camera.position.y =
        THREE.MathUtils.damp(this.camera.position.y, desiredCamY, 9, dt) + shakeY;
      this.camera.position.z =
        THREE.MathUtils.damp(this.camera.position.z, desiredCamZ, 9, dt);

      _camTarget.set(this.playerX * 0.85, (isBike ? 1.05 : 1.25) + this.playerY * 0.4, -16);
      this.camera.lookAt(_camTarget);
    }

    const targetFov =
      baseFov +
      Math.min(1, speedRatio) * 14 +
      (nitroActive ? 6 : 0) -
      (this.isBraking ? 3 : 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    // 11. Audio Update
    this.currentGear = this.audio.updateEngine(
      speedRatio,
      true,
      this.isBraking,
      this.preset.category,
      nitroActive,
      this.rainAmount,
      this.isAirborne
    );
  }

  private collectPickup(p: RoadPickupActor): void {
    this.bonusesCollected++;
    this.audio.playPickup(p.kind);
    this.emitSparks(p.x, p.z, true);

    if (p.kind === 'nitro') {
      this.nitroTimer = this.getEffectiveNitroDuration();
      this.cleanStreakSeconds += 4.5;
      this.playerSpeedMs = Math.min(
        this.getEffectiveTopSpeedKmh() / 3.6 + 9.5,
        this.playerSpeedMs + 10.5
      );
      this.triggerEventBanner('Turbo Surge · Overdrive Active', 'bonus');
    } else if (p.kind === 'phase') {
      const dur = this.getEffectivePhaseDuration();
      this.phaseShiftTimer = dur;
      this.phaseShiftMaxDuration = dur;
      this.cleanStreakSeconds += 2.5;
      this.playerSpeedMs = Math.min(
        this.getEffectiveTopSpeedKmh() / 3.6 + 6.5,
        this.playerSpeedMs + 5.0
      );
      this.triggerEventBanner(
        `Phase Shield · Ghost Traffic (${dur.toFixed(1)}s)`,
        'bonus'
      );
    } else if (p.kind === 'distance') {
      this.distanceMeters += 150;
      this.bonusDistanceMeters += 150;
      this.cleanStreakSeconds += 1.5;
      if (this.distanceMeters > this.bestDistanceMeters) {
        this.bestDistanceMeters = Math.floor(this.distanceMeters);
        this.isNewBest = true;
      }
      this.triggerEventBanner('Distance Bonus · +150 m', 'bonus');
    } else {
      if (this.integrity < MAX_INTEGRITY) {
        this.integrity++;
        this.triggerEventBanner('Hull Repaired · +1 Integrity', 'bonus');
      } else {
        this.distanceMeters += 100;
        this.bonusDistanceMeters += 100;
        this.triggerEventBanner('Full Hull · +100 m Bonus', 'bonus');
      }
    }
    this.emitHud(true);
  }

  private updateTrafficLaneChange(e: EntityActor, dt: number): void {
    const triggerZ = e.kind === 'police' || e.kind === 'ambulance' ? -105 : -90;
    if (e.laneChangePhase === 'idle' && e.z > triggerZ && e.z < -36) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      const cand = e.lane + dir;
      if (cand >= 0 && cand <= 3 && !this.isLaneOccupiedNearZ(cand, e.z, 18)) {
        e.targetLane = cand;
        e.laneChangePhase = 'signaling';
        e.laneChangeTimer = e.kind === 'police' || e.kind === 'ambulance' ? 0.55 : 0.85;
      } else {
        e.laneChangePhase = 'done';
      }
      return;
    }

    if (e.laneChangePhase === 'signaling') {
      e.laneChangeTimer -= dt;
      const blinkOn = Math.floor(e.laneChangeTimer * 10) % 2 === 0;
      const goingLeft = e.targetLane < e.lane;
      if (e.leftBlinkerMat) e.leftBlinkerMat.emissiveIntensity = goingLeft && blinkOn ? 3.5 : 0;
      if (e.rightBlinkerMat) e.rightBlinkerMat.emissiveIntensity = !goingLeft && blinkOn ? 3.5 : 0;

      if (e.laneChangeTimer <= 0) {
        if (this.isLaneOccupiedNearZ(e.targetLane, e.z, 14)) {
          e.targetLane = e.lane;
          e.laneChangePhase = 'done';
          if (e.leftBlinkerMat) e.leftBlinkerMat.emissiveIntensity = 0;
          if (e.rightBlinkerMat) e.rightBlinkerMat.emissiveIntensity = 0;
        } else {
          e.laneChangePhase = 'shifting';
        }
      }
      return;
    }

    if (e.laneChangePhase === 'shifting') {
      const destX = LANE_CENTERS[e.targetLane];
      const prevX = e.x;
      const shiftDamp = e.kind === 'police' || e.kind === 'ambulance' ? 7.5 : 5.5;
      e.x = THREE.MathUtils.damp(e.x, destX, shiftDamp, dt);
      e.group.position.x = e.x;
      const latVel = (e.x - prevX) / Math.max(dt, 0.0001);
      e.group.rotation.y = THREE.MathUtils.clamp(-latVel * 0.025, -0.18, 0.18);

      const blinkOn = Math.floor(this.elapsedSeconds * 10) % 2 === 0;
      const goingLeft = e.targetLane < e.lane;
      if (e.leftBlinkerMat) e.leftBlinkerMat.emissiveIntensity = goingLeft && blinkOn ? 3.5 : 0;
      if (e.rightBlinkerMat) e.rightBlinkerMat.emissiveIntensity = !goingLeft && blinkOn ? 3.5 : 0;

      if (Math.abs(e.x - destX) < 0.05) {
        e.x = destX;
        e.group.position.x = destX;
        e.group.rotation.y = 0;
        e.lane = e.targetLane;
        e.laneChangePhase = 'done';
        if (e.leftBlinkerMat) e.leftBlinkerMat.emissiveIntensity = 0;
        if (e.rightBlinkerMat) e.rightBlinkerMat.emissiveIntensity = 0;
      }
    }
  }

  private computeRunCredits(): number {
    return (
      Math.floor(this.distanceMeters / 22) +
      this.nearMissCount * 12 +
      this.bonusesCollected * 20 +
      this.airtimeJumps * 25
    );
  }

  private handleImpact(e: EntityActor): void {
    e.hitCooldown = 1.5;
    this.integrity = Math.max(0, this.integrity - 1);
    this.cleanStreakSeconds = 0;
    this.nitroTimer = 0;
    this.draftCharge = 0;
    this.playerSpeedMs = Math.min(this.playerSpeedMs, 13.5);
    this.invulnTimer = 1.25;
    this.cameraShake = 0.75;

    this.audio.playImpact();
    this.emitSparks(this.playerX, e.z, false);

    if (this.integrity <= 0) {
      this.phase = 'gameover';
      this.isBraking = false;
      this.phaseShiftTimer = 0;
      this.playerHandle.phaseAuraGroup.visible = false;
      this.playerHandle.underglowMat.color.setHex(this.playerHandle.baseUnderglowColor);
      this.applyCameraVisibility();
      for (const f of this.playerHandle.nitroFlames) f.visible = false;
      this.audio.updateEngine(0, false, false, this.preset.category);

      const finalDist = Math.floor(this.distanceMeters);
      if (this.isNewBest && this.ghostRecordingSamples.length > 2) {
        this.ghostRecordingSamples.push({
          t: Number(this.runElapsedSeconds.toFixed(2)),
          x: Number(this.playerX.toFixed(2)),
          d: finalDist,
        });
        saveBestGhost(this.ghostRecordingSamples);
      }

      try {
        localStorage.setItem(STORAGE_BEST_KEY, String(this.bestDistanceMeters));
      } catch {
        // Ignore storage errors
      }

      this.onRunComplete({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        vehicleId: this.preset.id,
        vehicleName: this.preset.name,
        category: this.preset.category,
        distanceMeters: finalDist,
        bonusMeters: this.bonusDistanceMeters,
        topSpeedKmh: this.topSpeedThisRunKmh,
        nearMissCount: this.nearMissCount,
        bonusesCollected: this.bonusesCollected,
        creditsEarned: this.computeRunCredits(),
        timestamp: Date.now(),
      });
      this.emitHud(true);
    } else {
      this.triggerEventBanner('Impact · Speed Streak Lost', 'impact');
      this.emitHud(true);
    }
  }

  private scrollCity(speedMs: number, dt: number): void {
    const totalSpan = CHUNK_COUNT * CHUNK_LENGTH;
    for (const chunk of this.chunks) {
      chunk.z += speedMs * dt;
      if (chunk.z > CHUNK_LENGTH + 12) {
        chunk.z -= totalSpan;
        this.assignChunkBuildings(chunk);
      }
      chunk.group.position.z = chunk.z;
    }
  }

  private updateSpeedStreaks(speedRatio: number, dt: number): void {
    const activeOpacity = speedRatio > 0.3 ? Math.min(0.65, (speedRatio - 0.3) * 0.55) : 0;
    for (const s of this.speedStreaks) {
      const mat = s.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = activeOpacity;
      s.z += this.playerSpeedMs * s.speedMul * dt;
      if (s.z > 12) {
        s.z = -95 - Math.random() * 25;
      }
      s.mesh.position.z = s.z;
    }
  }

  private spinWheels(
    wheels: THREE.Object3D[],
    speedMs: number,
    dt: number,
    radius: number
  ): void {
    const deltaAngle = (speedMs * dt) / radius;
    for (const w of wheels) {
      w.rotation.x -= deltaAngle;
    }
  }

  private emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmitMs < 65) return;
    this.lastHudEmitMs = now;

    const effectiveCapKmh = this.getEffectiveTopSpeedKmh();
    const maxSpeedMs = effectiveCapKmh / 3.6;
    const speedBonusRatio = THREE.MathUtils.clamp(
      (this.playerSpeedMs - BASE_CRUISE_SPEED_MS) / (maxSpeedMs - BASE_CRUISE_SPEED_MS),
      0,
      1
    );

    this.onHudUpdate({
      phase: this.phase,
      vehicleId: this.preset.id,
      cameraMode: this.cameraMode,
      weatherPhase: this.currentWeather,
      distanceMeters: Math.floor(this.distanceMeters),
      bonusDistanceMeters: this.bonusDistanceMeters,
      bestDistanceMeters: Math.max(this.bestDistanceMeters, Math.floor(this.distanceMeters)),
      speedKmh: Math.round(this.playerSpeedMs * 3.6),
      topSpeedThisRunKmh: this.topSpeedThisRunKmh,
      maxSpeedCapKmh: effectiveCapKmh,
      cleanStreakSeconds: this.cleanStreakSeconds,
      speedBonusRatio,
      nitroTimer: this.nitroTimer,
      phaseShiftTimer: this.phaseShiftTimer,
      phaseShiftMaxDuration: this.phaseShiftMaxDuration,
      draftCharge: this.draftCharge,
      isAirborne: this.isAirborne,
      integrity: this.integrity,
      maxIntegrity: MAX_INTEGRITY,
      isBraking: this.isBraking,
      nearMissCount: this.nearMissCount,
      bonusesCollected: this.bonusesCollected,
      airtimeJumps: this.airtimeJumps,
      creditsEarnedThisRun: this.computeRunCredits(),
      gearNumber: this.currentGear,
      lastEventLabel: this.eventLabel,
      lastEventType: this.eventType,
      districtName: getDistrictName(this.distanceMeters),
      currentLane: this.targetLane,
      isNewBest: this.isNewBest,
      hasGhostActive: this.ghostPlaybackSamples.length > 1,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const rawDt = (now - this.lastTimeMs) / 1000;
      this.lastTimeMs = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (!this.contextLost) {
        this.stepSimulation(dt);
        this.renderer.render(this.scene, this.camera);
        if (this.phase === 'playing') {
          this.emitHud(false);
        }
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.frameId = requestAnimationFrame(tick);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
  };

  private handleContextLost = (ev: Event): void => {
    ev.preventDefault();
    this.contextLost = true;
    this.onContextIssue(true);
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.onContextIssue(false);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.playerHandle.dispose();
    this.textures.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.bonusSparkMat.dispose();
    this.sprayMat.dispose();
    this.rainLines.geometry.dispose();
    this.rainMat.dispose();
    this.skyMat.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
