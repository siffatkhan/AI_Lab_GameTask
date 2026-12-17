import * as THREE from 'three';
import { ProceduralTexturePack } from './textures';
import {
  LiverySelection,
  PAINT_OPTIONS,
  PickupKind,
  RIM_OPTIONS,
  UNDERGLOW_OPTIONS,
  VehicleCategory,
  VehiclePreset,
} from './types';

export interface PlayerVehicleHandle {
  group: THREE.Group;
  leanGroup: THREE.Group;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  brakeLightMat: THREE.MeshStandardMaterial;
  underglowMat: THREE.MeshBasicMaterial;
  baseUnderglowColor: number;
  phaseAuraGroup: THREE.Group;
  phaseAuraMat: THREE.MeshBasicMaterial;
  nitroFlames: THREE.Mesh[];
  cockpitHideMeshes: THREE.Object3D[];
  wheelRadius: number;
  dispose: () => void;
}

export interface TrafficVehicleHandle {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  leftBlinkerMat?: THREE.MeshStandardMaterial;
  rightBlinkerMat?: THREE.MeshStandardMaterial;
  sirenLeftMat?: THREE.MeshStandardMaterial;
  sirenRightMat?: THREE.MeshStandardMaterial;
  halfWidth: number;
  halfLength: number;
  height: number;
}

export interface ObstacleHandle {
  group: THREE.Group;
  beaconMat?: THREE.MeshStandardMaterial;
  halfWidth: number;
  halfLength: number;
}

export interface RampHandle {
  group: THREE.Group;
  stripMat: THREE.MeshStandardMaterial;
  halfWidth: number;
  halfLength: number;
}

export interface PickupHandle {
  group: THREE.Group;
  coreMesh: THREE.Group;
  ringMesh: THREE.Mesh;
}

function resolveLiveryColors(
  preset: VehiclePreset,
  livery?: LiverySelection
): { paintColor: number; rimColor: number; underglowColor: number } {
  const paintOpt = livery
    ? PAINT_OPTIONS.find((p) => p.id === livery.paintId)
    : undefined;
  const rimOpt = livery ? RIM_OPTIONS.find((r) => r.id === livery.rimId) : undefined;
  const glowOpt = livery
    ? UNDERGLOW_OPTIONS.find((u) => u.id === livery.underglowId)
    : undefined;

  return {
    paintColor: paintOpt?.color ?? preset.primaryColor,
    rimColor: rimOpt?.color ?? (preset.category === 'bike' ? preset.accentColor : 0xcbd5e1),
    underglowColor: glowOpt?.color ?? preset.accentColor,
  };
}

function buildWheelAssembly(
  radius: number,
  width: number,
  rimColor = 0xcbd5e1,
  spokeStyle: 'alloy' | 'moto' = 'alloy'
): THREE.Group {
  const wheelGroup = new THREE.Group();

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x12151b,
    roughness: 0.88,
    metalness: 0.05,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheelGroup.add(tire);

  const rimScale = spokeStyle === 'moto' ? 0.68 : 0.62;
  const rimGeo = new THREE.CylinderGeometry(
    radius * rimScale,
    radius * rimScale,
    width + 0.02,
    14
  );
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.24,
    metalness: 0.88,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheelGroup.add(rim);

  const hubGeo = new THREE.CylinderGeometry(radius * 0.25, radius * 0.25, width + 0.04, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.9,
  });
  const hub = new THREE.Mesh(hubGeo, hubMat);
  wheelGroup.add(hub);

  return wheelGroup;
}

function addContactShadow(
  parent: THREE.Group,
  shadowTex: THREE.Texture,
  width: number,
  length: number
) {
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
  });
  const plane = new THREE.Mesh(geo, mat);
  plane.position.y = 0.02;
  parent.add(plane);
}

function createHeadlightBeams(
  parent: THREE.Group,
  xPositions: number[],
  disposables: Array<{ dispose: () => void }>
) {
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.5,
    roughness: 0.12,
  });
  const headGeo = new THREE.BoxGeometry(xPositions.length === 1 ? 0.26 : 0.34, 0.11, 0.1);
  const beamGeo = new THREE.ConeGeometry(1.65, 10.0, 16, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.085,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(headMat, headGeo, beamGeo, beamMat);

  for (const hx of xPositions) {
    const hl = new THREE.Mesh(headGeo, headMat);
    hl.position.set(
      hx,
      xPositions.length === 1 ? 0.88 : 0.56,
      xPositions.length === 1 ? -1.16 : -2.14
    );
    parent.add(hl);

    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(hx, 0.16, -6.9);
    beam.scale.set(1, 0.12, 1);
    parent.add(beam);
  }
}

function createNitroFlames(
  parent: THREE.Group,
  positions: Array<[number, number, number]>,
  disposables: Array<{ dispose: () => void }>
): THREE.Mesh[] {
  const flameGeo = new THREE.ConeGeometry(0.11, 0.88, 10);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });
  disposables.push(flameGeo, flameMat);

  const flames: THREE.Mesh[] = [];
  for (const [fx, fy, fz] of positions) {
    const f = new THREE.Mesh(flameGeo, flameMat);
    f.position.set(fx, fy, fz);
    f.visible = false;
    parent.add(f);
    flames.push(f);
  }
  return flames;
}

function extrudeProfile(
  pts: Array<[number, number]>,
  width: number,
  bevelSize = 0.05
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: width,
    bevelEnabled: true,
    bevelThickness: bevelSize * 1.2,
    bevelSize,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createCarVehicle(
  preset: VehiclePreset,
  textures: ProceduralTexturePack,
  livery?: LiverySelection
): PlayerVehicleHandle {
  const group = new THREE.Group();
  const leanGroup = new THREE.Group();
  group.add(leanGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const cockpitHideMeshes: THREE.Object3D[] = [];
  addContactShadow(group, textures.contactShadowMap, 2.6, 5.0);

  const { paintColor, rimColor, underglowColor } = resolveLiveryColors(preset, livery);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    metalness: preset.id === 'obsidian_v8' ? 0.48 : 0.74,
    roughness: preset.id === 'obsidian_v8' ? 0.36 : 0.18,
    clearcoat: preset.id === 'obsidian_v8' ? 0.45 : 1.0,
    clearcoatRoughness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: preset.accentColor,
    roughness: 0.3,
    metalness: 0.55,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x141720,
    roughness: 0.65,
    metalness: 0.25,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x09101d,
    roughness: 0.05,
    metalness: 0.15,
    clearcoat: 1.0,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.95,
    roughness: 0.14,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
    roughness: 0.18,
  });
  disposables.push(bodyMat, accentMat, carbonMat, glassMat, chromeMat, brakeLightMat);

  let exhaustCoords: Array<[number, number, number]> = [
    [-0.52, 0.26, 2.25],
    [0.52, 0.26, 2.25],
  ];

  if (preset.id === 'vanguard_rs') {
    const bodyGeo = extrudeProfile(
      [
        [-1.92, 0.24],
        [1.92, 0.24],
        [1.96, 0.6],
        [1.58, 0.88],
        [0.82, 0.94],
        [0.35, 1.38],
        [-1.25, 1.38],
        [-1.82, 0.92],
        [-1.96, 0.42],
      ],
      1.76
    );
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    leanGroup.add(body);
    disposables.push(bodyGeo);

    const canopyGeo = new THREE.BoxGeometry(1.52, 0.42, 2.1);
    const canopy = new THREE.Mesh(canopyGeo, glassMat);
    canopy.position.set(0, 1.18, 0.25);
    leanGroup.add(canopy);
    cockpitHideMeshes.push(canopy);
    disposables.push(canopyGeo);

    const scoopGeo = new THREE.BoxGeometry(0.48, 0.14, 0.55);
    const scoop = new THREE.Mesh(scoopGeo, accentMat);
    scoop.position.set(0, 1.46, 0.1);
    leanGroup.add(scoop);
    cockpitHideMeshes.push(scoop);

    const wingGeo = new THREE.BoxGeometry(1.82, 0.08, 0.42);
    const wing = new THREE.Mesh(wingGeo, accentMat);
    wing.position.set(0, 1.44, 1.68);
    wing.rotation.x = 0.12;
    leanGroup.add(wing);

    const podGeo = new THREE.BoxGeometry(1.05, 0.18, 0.2);
    const pod = new THREE.Mesh(podGeo, carbonMat);
    pod.position.set(0, 0.62, -2.02);
    leanGroup.add(pod);
    disposables.push(scoopGeo, wingGeo, podGeo);

    const stripeGeo = new THREE.BoxGeometry(1.86, 0.1, 2.6);
    const stripe = new THREE.Mesh(stripeGeo, accentMat);
    stripe.position.set(0, 0.55, 0.1);
    leanGroup.add(stripe);
    disposables.push(stripeGeo);

    const tailGeo = new THREE.BoxGeometry(1.56, 0.14, 0.08);
    const tail = new THREE.Mesh(tailGeo, brakeLightMat);
    tail.position.set(0, 0.78, 1.98);
    leanGroup.add(tail);
    disposables.push(tailGeo);

    exhaustCoords = [
      [-0.55, 0.28, 2.02],
      [0.55, 0.28, 2.02],
    ];
  } else if (preset.id === 'cobalt_aero') {
    const bodyGeo = extrudeProfile(
      [
        [-2.24, 0.18],
        [2.22, 0.18],
        [2.28, 0.44],
        [1.82, 0.66],
        [0.95, 0.72],
        [0.32, 1.08],
        [-0.65, 1.08],
        [-1.48, 0.74],
        [-2.25, 0.68],
      ],
      1.82
    );
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    leanGroup.add(body);
    disposables.push(bodyGeo);

    const canopyGeo = new THREE.BoxGeometry(1.22, 0.34, 1.68);
    const canopy = new THREE.Mesh(canopyGeo, glassMat);
    canopy.position.set(0, 0.96, 0.05);
    leanGroup.add(canopy);
    cockpitHideMeshes.push(canopy);

    const finGeo = new THREE.BoxGeometry(0.08, 0.42, 1.35);
    const fin = new THREE.Mesh(finGeo, accentMat);
    fin.position.set(0, 1.06, 1.35);
    leanGroup.add(fin);

    const splitterGeo = new THREE.BoxGeometry(2.02, 0.08, 0.56);
    const splitter = new THREE.Mesh(splitterGeo, carbonMat);
    splitter.position.set(0, 0.18, -2.12);
    leanGroup.add(splitter);

    const wingGeo = new THREE.BoxGeometry(1.98, 0.06, 0.42);
    const wing = new THREE.Mesh(wingGeo, carbonMat);
    wing.position.set(0, 1.08, 2.15);
    leanGroup.add(wing);

    const tailGeo = new THREE.BoxGeometry(1.74, 0.09, 0.08);
    const tail = new THREE.Mesh(tailGeo, brakeLightMat);
    tail.position.set(0, 0.54, 2.3);
    leanGroup.add(tail);

    disposables.push(canopyGeo, finGeo, splitterGeo, wingGeo, tailGeo);
    exhaustCoords = [
      [-0.36, 0.28, 2.32],
      [0.36, 0.28, 2.32],
    ];
  } else if (preset.id === 'obsidian_v8') {
    const bodyGeo = extrudeProfile(
      [
        [-2.14, 0.24],
        [2.12, 0.24],
        [2.16, 0.66],
        [1.7, 0.88],
        [0.62, 0.94],
        [0.12, 1.28],
        [-1.08, 1.28],
        [-1.88, 0.94],
        [-2.16, 0.84],
      ],
      1.84
    );
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    leanGroup.add(body);
    disposables.push(bodyGeo);

    const canopyGeo = new THREE.BoxGeometry(1.5, 0.36, 1.75);
    const canopy = new THREE.Mesh(canopyGeo, glassMat);
    canopy.position.set(0, 1.12, 0.38);
    leanGroup.add(canopy);
    cockpitHideMeshes.push(canopy);

    const blowerBaseGeo = new THREE.BoxGeometry(0.46, 0.22, 0.66);
    const blowerBase = new THREE.Mesh(blowerBaseGeo, chromeMat);
    blowerBase.position.set(0, 0.98, -1.05);
    leanGroup.add(blowerBase);

    const intakeGeo = new THREE.BoxGeometry(0.42, 0.14, 0.24);
    const intake = new THREE.Mesh(intakeGeo, accentMat);
    intake.position.set(0, 1.12, -1.22);
    leanGroup.add(intake);

    const stripeGeo = new THREE.BoxGeometry(0.2, 0.03, 3.9);
    for (const sx of [-0.26, 0.26]) {
      const s = new THREE.Mesh(stripeGeo, accentMat);
      s.position.set(sx, 0.95, 0.05);
      leanGroup.add(s);
    }

    const duckGeo = new THREE.BoxGeometry(1.86, 0.18, 0.22);
    const duck = new THREE.Mesh(duckGeo, accentMat);
    duck.position.set(0, 0.98, 2.08);
    duck.rotation.x = -0.35;
    leanGroup.add(duck);

    const tailGeo = new THREE.BoxGeometry(1.66, 0.14, 0.08);
    const tail = new THREE.Mesh(tailGeo, brakeLightMat);
    tail.position.set(0, 0.68, 2.18);
    leanGroup.add(tail);

    disposables.push(canopyGeo, blowerBaseGeo, intakeGeo, stripeGeo, duckGeo, tailGeo);
    exhaustCoords = [
      [-0.64, 0.24, 2.22],
      [0.64, 0.24, 2.22],
    ];
  } else {
    const bodyGeo = extrudeProfile(
      [
        [-2.15, 0.22],
        [2.1, 0.22],
        [2.15, 0.52],
        [1.75, 0.78],
        [0.85, 0.88],
        [0.28, 1.24],
        [-0.82, 1.24],
        [-1.68, 0.92],
        [-2.18, 0.84],
        [-2.22, 0.34],
      ],
      1.74
    );
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    leanGroup.add(body);
    disposables.push(bodyGeo);

    const stripeGeo = new THREE.BoxGeometry(0.32, 0.03, 3.85);
    const stripe = new THREE.Mesh(stripeGeo, accentMat);
    stripe.position.set(0, 0.9, -0.05);
    leanGroup.add(stripe);

    const canopyGeo = new THREE.BoxGeometry(1.44, 0.38, 1.82);
    const canopy = new THREE.Mesh(canopyGeo, glassMat);
    canopy.position.set(0, 1.07, 0.18);
    leanGroup.add(canopy);
    cockpitHideMeshes.push(canopy);

    const splitterGeo = new THREE.BoxGeometry(1.9, 0.1, 0.45);
    const splitter = new THREE.Mesh(splitterGeo, carbonMat);
    splitter.position.set(0, 0.2, -2.02);
    leanGroup.add(splitter);

    const wingGeo = new THREE.BoxGeometry(1.88, 0.07, 0.36);
    const wing = new THREE.Mesh(wingGeo, carbonMat);
    wing.position.set(0, 1.12, 1.98);
    wing.rotation.x = 0.08;
    leanGroup.add(wing);

    const pylonGeo = new THREE.BoxGeometry(0.08, 0.26, 0.22);
    for (const sx of [-0.52, 0.52]) {
      const pylon = new THREE.Mesh(pylonGeo, carbonMat);
      pylon.position.set(sx, 0.96, 1.96);
      leanGroup.add(pylon);
    }

    const tailGeo = new THREE.BoxGeometry(1.56, 0.11, 0.08);
    const tail = new THREE.Mesh(tailGeo, brakeLightMat);
    tail.position.set(0, 0.68, 2.22);
    leanGroup.add(tail);

    disposables.push(stripeGeo, canopyGeo, splitterGeo, wingGeo, pylonGeo, tailGeo);
    exhaustCoords = [
      [-0.54, 0.26, 2.2],
      [-0.38, 0.26, 2.2],
      [0.38, 0.26, 2.2],
      [0.54, 0.26, 2.2],
    ];
  }

  const exhaustGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.22, 12);
  exhaustGeo.rotateX(Math.PI / 2);
  disposables.push(exhaustGeo);
  for (const [ex, ey, ez] of exhaustCoords) {
    const pipe = new THREE.Mesh(exhaustGeo, chromeMat);
    pipe.position.set(ex, ey, ez);
    leanGroup.add(pipe);
  }

  const flamePositions: Array<[number, number, number]> = exhaustCoords.map(([ex, ey, ez]) => [
    ex,
    ey,
    ez + 0.45,
  ]);
  const nitroFlames = createNitroFlames(leanGroup, flamePositions, disposables);

  createHeadlightBeams(leanGroup, [-0.62, 0.62], disposables);

  const underGeo = new THREE.PlaneGeometry(1.6, 3.8);
  underGeo.rotateX(-Math.PI / 2);
  const underglowMat = new THREE.MeshBasicMaterial({
    color: underglowColor,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const under = new THREE.Mesh(underGeo, underglowMat);
  under.position.y = 0.03;
  group.add(under);
  disposables.push(underGeo, underglowMat);

  const phaseAuraGroup = new THREE.Group();
  phaseAuraGroup.visible = false;
  const phaseAuraMat = new THREE.MeshBasicMaterial({
    color: 0xc084fc,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const phaseWireMat = new THREE.MeshBasicMaterial({
    color: 0xe9d5ff,
    wireframe: true,
    transparent: true,
    opacity: 0.32,
  });
  const phaseShellGeo = new THREE.BoxGeometry(2.14, 1.32, 4.65);
  const phaseShell = new THREE.Mesh(phaseShellGeo, phaseAuraMat);
  phaseShell.position.y = 0.82;
  const phaseWire = new THREE.Mesh(phaseShellGeo, phaseWireMat);
  phaseWire.position.y = 0.82;
  phaseWire.scale.set(1.03, 1.04, 1.02);
  phaseAuraGroup.add(phaseShell, phaseWire);
  leanGroup.add(phaseAuraGroup);
  cockpitHideMeshes.push(phaseShell, phaseWire);
  disposables.push(phaseShellGeo, phaseAuraMat, phaseWireMat);

  const wheelRadius = 0.36;
  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const wheelCoords: Array<{ x: number; z: number; front: boolean }> = [
    { x: -0.92, z: -1.36, front: true },
    { x: 0.92, z: -1.36, front: true },
    { x: -0.94, z: 1.32, front: false },
    { x: 0.94, z: 1.32, front: false },
  ];
  for (const wc of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wheelRadius, wc.z);
    const wheel = buildWheelAssembly(wheelRadius, 0.28, rimColor, 'alloy');
    pivot.add(wheel);
    leanGroup.add(pivot);
    wheels.push(wheel);
    if (wc.front) frontSteerPivots.push(pivot);
  }

  return {
    group,
    leanGroup,
    wheels,
    frontSteerPivots,
    brakeLightMat,
    underglowMat,
    baseUnderglowColor: underglowColor,
    phaseAuraGroup,
    phaseAuraMat,
    nitroFlames,
    cockpitHideMeshes,
    wheelRadius,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

function createMotorcycleVehicle(
  preset: VehiclePreset,
  textures: ProceduralTexturePack,
  livery?: LiverySelection
): PlayerVehicleHandle {
  const group = new THREE.Group();
  const leanGroup = new THREE.Group();
  group.add(leanGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const cockpitHideMeshes: THREE.Object3D[] = [];
  addContactShadow(group, textures.contactShadowMap, 1.35, 3.2);

  const isSuperbike = preset.id === 'razor_sbk';
  const { paintColor, rimColor, underglowColor } = resolveLiveryColors(preset, livery);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    metalness: 0.72,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: preset.accentColor,
    roughness: 0.3,
    metalness: 0.5,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.78,
  });
  const riderSuitMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.72,
    metalness: 0.15,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: preset.accentColor,
    roughness: 0.14,
    metalness: 0.5,
    clearcoat: 1.0,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x090d16,
    roughness: 0.05,
    metalness: 0.3,
    clearcoat: 1.0,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.6,
  });
  disposables.push(
    bodyMat,
    accentMat,
    frameMat,
    riderSuitMat,
    helmetMat,
    visorMat,
    brakeLightMat
  );

  const wheelRadius = 0.33;
  const frontZ = -0.92;
  const rearZ = 0.92;

  const engineGeo = new THREE.BoxGeometry(0.36, 0.38, 0.62);
  const engine = new THREE.Mesh(engineGeo, frameMat);
  engine.position.set(0, 0.48, 0.02);
  engine.castShadow = true;
  leanGroup.add(engine);

  const swingGeo = new THREE.BoxGeometry(0.24, 0.1, 0.82);
  const swing = new THREE.Mesh(swingGeo, frameMat);
  swing.position.set(0, 0.36, 0.52);
  leanGroup.add(swing);

  const tankGeo = new THREE.BoxGeometry(isSuperbike ? 0.38 : 0.4, 0.28, 0.68);
  const tank = new THREE.Mesh(tankGeo, bodyMat);
  tank.position.set(0, 0.82, -0.15);
  tank.castShadow = true;
  leanGroup.add(tank);

  const tailGeo = new THREE.BoxGeometry(0.28, 0.16, 0.78);
  const tail = new THREE.Mesh(tailGeo, bodyMat);
  tail.position.set(0, 0.88, 0.58);
  tail.rotation.x = -0.16;
  leanGroup.add(tail);

  const forkGeo = new THREE.CylinderGeometry(0.038, 0.035, 0.74, 10);
  for (const fx of [-0.11, 0.11]) {
    const fork = new THREE.Mesh(forkGeo, accentMat);
    fork.position.set(fx, 0.62, -0.68);
    fork.rotation.x = 0.42;
    leanGroup.add(fork);
  }

  const barGeo = new THREE.CylinderGeometry(0.022, 0.022, isSuperbike ? 0.56 : 0.72, 8);
  barGeo.rotateZ(Math.PI / 2);
  const bar = new THREE.Mesh(barGeo, frameMat);
  bar.position.set(0, isSuperbike ? 0.92 : 1.02, -0.48);
  leanGroup.add(bar);

  if (isSuperbike) {
    const cowlGeo = new THREE.BoxGeometry(0.42, 0.36, 0.58);
    const cowl = new THREE.Mesh(cowlGeo, bodyMat);
    cowl.position.set(0, 0.84, -0.68);
    cowl.rotation.x = 0.25;
    cowl.castShadow = true;
    leanGroup.add(cowl);

    const screenGeo = new THREE.BoxGeometry(0.32, 0.22, 0.34);
    const screen = new THREE.Mesh(screenGeo, visorMat);
    screen.position.set(0, 1.05, -0.58);
    screen.rotation.x = 0.62;
    leanGroup.add(screen);
    disposables.push(cowlGeo, screenGeo);
  } else {
    const shroudGeo = new THREE.BoxGeometry(0.38, 0.22, 0.24);
    const shroud = new THREE.Mesh(shroudGeo, accentMat);
    shroud.position.set(0, 0.88, -0.78);
    leanGroup.add(shroud);
    disposables.push(shroudGeo);
  }

  const torsoGeo = new THREE.BoxGeometry(0.38, 0.52, 0.26);
  const torso = new THREE.Mesh(torsoGeo, riderSuitMat);
  torso.position.set(0, isSuperbike ? 1.16 : 1.24, 0.14);
  torso.rotation.x = isSuperbike ? -0.72 : -0.34;
  torso.castShadow = true;
  leanGroup.add(torso);
  cockpitHideMeshes.push(torso);

  const helmetGeo = new THREE.SphereGeometry(0.17, 16, 14);
  const helmet = new THREE.Mesh(helmetGeo, helmetMat);
  helmet.position.set(0, isSuperbike ? 1.36 : 1.54, isSuperbike ? -0.14 : 0.04);
  helmet.castShadow = true;
  leanGroup.add(helmet);
  cockpitHideMeshes.push(helmet);

  const visorBandGeo = new THREE.BoxGeometry(0.24, 0.09, 0.14);
  const visor = new THREE.Mesh(visorBandGeo, visorMat);
  visor.position.set(0, isSuperbike ? 1.35 : 1.53, isSuperbike ? -0.26 : -0.08);
  leanGroup.add(visor);
  cockpitHideMeshes.push(visor);

  const rearLightGeo = new THREE.BoxGeometry(0.2, 0.08, 0.06);
  const rearLight = new THREE.Mesh(rearLightGeo, brakeLightMat);
  rearLight.position.set(0, 0.92, 0.98);
  leanGroup.add(rearLight);

  const pipeGeo = new THREE.CylinderGeometry(0.055, 0.068, 0.52, 10);
  pipeGeo.rotateX(Math.PI / 2);
  const pipe = new THREE.Mesh(pipeGeo, frameMat);
  pipe.position.set(0.2, 0.44, 0.68);
  pipe.rotation.x = -0.22;
  leanGroup.add(pipe);

  disposables.push(
    engineGeo,
    swingGeo,
    tankGeo,
    tailGeo,
    forkGeo,
    barGeo,
    torsoGeo,
    helmetGeo,
    visorBandGeo,
    rearLightGeo,
    pipeGeo
  );

  const nitroFlames = createNitroFlames(leanGroup, [[0.2, 0.48, 1.18]], disposables);
  createHeadlightBeams(leanGroup, [0], disposables);

  const underGeo = new THREE.PlaneGeometry(0.7, 2.2);
  underGeo.rotateX(-Math.PI / 2);
  const underglowMat = new THREE.MeshBasicMaterial({
    color: underglowColor,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const under = new THREE.Mesh(underGeo, underglowMat);
  under.position.y = 0.03;
  group.add(under);
  disposables.push(underGeo, underglowMat);

  const phaseAuraGroup = new THREE.Group();
  phaseAuraGroup.visible = false;
  const phaseAuraMat = new THREE.MeshBasicMaterial({
    color: 0xc084fc,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const phaseWireMat = new THREE.MeshBasicMaterial({
    color: 0xe9d5ff,
    wireframe: true,
    transparent: true,
    opacity: 0.34,
  });
  const phaseShellGeo = new THREE.BoxGeometry(1.12, 1.56, 2.72);
  const phaseShell = new THREE.Mesh(phaseShellGeo, phaseAuraMat);
  phaseShell.position.y = 0.88;
  const phaseWire = new THREE.Mesh(phaseShellGeo, phaseWireMat);
  phaseWire.position.y = 0.88;
  phaseWire.scale.set(1.04, 1.04, 1.03);
  phaseAuraGroup.add(phaseShell, phaseWire);
  leanGroup.add(phaseAuraGroup);
  cockpitHideMeshes.push(phaseShell, phaseWire);
  disposables.push(phaseShellGeo, phaseAuraMat, phaseWireMat);

  const frontPivot = new THREE.Group();
  frontPivot.position.set(0, wheelRadius, frontZ);
  const frontWheel = buildWheelAssembly(wheelRadius, 0.16, rimColor, 'moto');
  frontPivot.add(frontWheel);
  leanGroup.add(frontPivot);

  const rearWheel = buildWheelAssembly(wheelRadius, 0.21, rimColor, 'moto');
  rearWheel.position.set(0, wheelRadius, rearZ);
  leanGroup.add(rearWheel);

  return {
    group,
    leanGroup,
    wheels: [frontWheel, rearWheel],
    frontSteerPivots: [frontPivot],
    brakeLightMat,
    underglowMat,
    baseUnderglowColor: underglowColor,
    phaseAuraGroup,
    phaseAuraMat,
    nitroFlames,
    cockpitHideMeshes,
    wheelRadius,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function createPlayerVehicle(
  preset: VehiclePreset,
  textures: ProceduralTexturePack,
  livery?: LiverySelection
): PlayerVehicleHandle {
  if (preset.category === 'bike') {
    return createMotorcycleVehicle(preset, textures, livery);
  }
  return createCarVehicle(preset, textures, livery);
}

export function createGhostVehicle(category: VehicleCategory): THREE.Group {
  const group = new THREE.Group();
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    wireframe: true,
    transparent: true,
    opacity: 0.28,
  });

  if (category === 'bike') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.9, 2.1), ghostMat);
    body.position.y = 0.68;
    const rider = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.65, 0.65), wireMat);
    rider.position.set(0, 1.25, 0.05);
    group.add(body, rider);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 4.1), ghostMat);
    body.position.y = 0.54;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.48, 2.0), wireMat);
    cabin.position.set(0, 1.04, 0.18);
    group.add(body, cabin);
  }
  return group;
}

export function createLaunchRamp(textures: ProceduralTexturePack): RampHandle {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 2.8, 7.6);

  // Wedge slope profile: player approaches from +Z toward -Z, so slope rises from +Z (y=0) up to -Z (y=1.45)
  const shape = new THREE.Shape();
  shape.moveTo(-3.4, 0);
  shape.lineTo(3.4, 0);
  shape.lineTo(3.4, 1.42);
  shape.closePath();

  const wedgeGeo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: 2.38,
    bevelEnabled: false,
  });
  wedgeGeo.translate(0, 0, -1.19);
  wedgeGeo.rotateY(Math.PI / 2);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.72,
    roughness: 0.38,
  });
  const wedge = new THREE.Mesh(wedgeGeo, steelMat);
  wedge.castShadow = true;
  wedge.receiveShadow = true;
  group.add(wedge);

  // Side safety rails
  const railMat = new THREE.MeshStandardMaterial({
    map: textures.hazardChevronMap,
    roughness: 0.4,
  });
  for (const rx of [-1.22, 1.22]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.25, 6.8), railMat);
    rail.position.set(rx, 0.72, 0);
    rail.rotation.x = 0.205;
    group.add(rail);
  }

  // Glowing cyan launch guide strips on the ramp surface
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.2,
  });
  for (const sx of [-0.62, 0.62]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 6.95), stripMat);
    strip.position.set(sx, 0.72, 0);
    strip.rotation.x = 0.206;
    group.add(strip);
  }

  return {
    group,
    stripMat,
    halfWidth: 1.24,
    halfLength: 3.4,
  };
}

export function createPoliceCruiser(textures: ProceduralTexturePack): TrafficVehicleHandle {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 2.4, 4.7);

  const blackMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.22,
    metalness: 0.55,
    clearcoat: 0.85,
  });
  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.24,
    metalness: 0.35,
    clearcoat: 0.85,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.08,
    metalness: 0.25,
  });

  // Lower front/rear black + middle white doors
  const frontRear = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.56, 4.28), blackMat);
  frontRear.position.y = 0.56;
  frontRear.castShadow = true;
  group.add(frontRear);

  const doors = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.54, 1.85), whiteMat);
  doors.position.set(0, 0.57, 0.05);
  group.add(doors);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 2.2), whiteMat);
  cabin.position.set(0, 1.06, 0.12);
  cabin.castShadow = true;
  group.add(cabin);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.38, 1.95), glassMat);
  glass.position.set(0, 1.05, 0.12);
  group.add(glass);

  // Heavy front pushbar
  const pushbar = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.34, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.35 })
  );
  pushbar.position.set(0, 0.48, -2.22);
  group.add(pushbar);

  // Dual flashing red / blue LED roof lightbar
  const sirenLeftMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 3.0,
  });
  const sirenRightMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x3b82f6,
    emissiveIntensity: 3.0,
  });
  const barL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.26), sirenLeftMat);
  barL.position.set(-0.3, 1.4, 0.1);
  const barR = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.26), sirenRightMat);
  barR.position.set(0.3, 1.4, 0.1);
  group.add(barL, barR);

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.8,
  });
  for (const tx of [-0.66, 0.66]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.06), tailMat);
    tl.position.set(tx, 0.64, 2.15);
    group.add(tl);
  }

  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of [
    [-0.92, -1.32],
    [0.92, -1.32],
    [-0.92, 1.32],
    [0.92, 1.32],
  ]) {
    const w = buildWheelAssembly(0.34, 0.24, 0x1e293b);
    w.position.set(wx, 0.34, wz);
    group.add(w);
    wheels.push(w);
  }

  return {
    group,
    wheels,
    sirenLeftMat,
    sirenRightMat,
    halfWidth: 0.95,
    halfLength: 2.18,
    height: 1.48,
  };
}

export function createAmbulance(textures: ProceduralTexturePack): TrafficVehicleHandle {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 2.6, 5.8);

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.3,
    metalness: 0.15,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.35,
  });

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.38, 1.65), whiteMat);
  cab.position.set(0, 1.12, -1.85);
  cab.castShadow = true;
  group.add(cab);

  const box = new THREE.Mesh(new THREE.BoxGeometry(2.18, 1.88, 3.65), whiteMat);
  box.position.set(0, 1.48, 0.85);
  box.castShadow = true;
  group.add(box);

  // Crimson emergency stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.26, 3.68), redMat);
  stripe.position.set(0, 1.15, 0.85);
  group.add(stripe);

  const sirenLeftMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 3.0,
  });
  const sirenRightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xf8fafc,
    emissiveIntensity: 3.0,
  });
  const barL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.26), sirenLeftMat);
  barL.position.set(-0.4, 2.5, -0.8);
  const barR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.26), sirenRightMat);
  barR.position.set(0.4, 2.5, -0.8);
  group.add(barL, barR);

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.8,
  });
  for (const tx of [-0.84, 0.84]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.06), tailMat);
    tl.position.set(tx, 0.9, 2.7);
    group.add(tl);
  }

  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of [
    [-1.02, -1.75],
    [1.02, -1.75],
    [-1.02, 1.65],
    [1.02, 1.65],
  ]) {
    const w = buildWheelAssembly(0.4, 0.28);
    w.position.set(wx, 0.4, wz);
    group.add(w);
    wheels.push(w);
  }

  return {
    group,
    wheels,
    sirenLeftMat,
    sirenRightMat,
    halfWidth: 1.1,
    halfLength: 2.75,
    height: 2.58,
  };
}

const SEDAN_COLORS = [0x94a3b8, 0xfbbf24, 0x3b82f6, 0x10b981, 0xe2e8f0, 0xef4444];

export function createTrafficSedan(
  colorIndex: number,
  textures: ProceduralTexturePack
): TrafficVehicleHandle {
  const group = new THREE.Group();
  const color = SEDAN_COLORS[colorIndex % SEDAN_COLORS.length];
  addContactShadow(group, textures.contactShadowMap, 2.4, 4.7);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.26,
    metalness: 0.48,
    clearcoat: 0.8,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.75,
    metalness: 0.15,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    metalness: 0.2,
  });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.56, 4.25), bodyMat);
  lower.position.y = 0.56;
  lower.castShadow = true;
  lower.receiveShadow = true;
  group.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 2.2), bodyMat);
  cabin.position.set(0, 1.06, 0.12);
  cabin.castShadow = true;
  group.add(cabin);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.38, 1.95), glassMat);
  glass.position.set(0, 1.05, 0.12);
  group.add(glass);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 0.22), trimMat);
  frontBumper.position.set(0, 0.34, -2.14);
  group.add(frontBumper);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 0.22), trimMat);
  rearBumper.position.set(0, 0.34, 2.14);
  group.add(rearBumper);

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.6,
  });
  for (const tx of [-0.66, 0.66]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.06), tailMat);
    tl.position.set(tx, 0.64, 2.13);
    group.add(tl);
  }

  const leftBlinkerMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
  });
  const rightBlinkerMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
  });
  const bl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), leftBlinkerMat);
  bl.position.set(-0.88, 0.64, 2.14);
  group.add(bl);
  const br = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), rightBlinkerMat);
  br.position.set(0.88, 0.64, 2.14);
  group.add(br);

  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of [
    [-0.92, -1.32],
    [0.92, -1.32],
    [-0.92, 1.32],
    [0.92, 1.32],
  ]) {
    const w = buildWheelAssembly(0.34, 0.24);
    w.position.set(wx, 0.34, wz);
    group.add(w);
    wheels.push(w);
  }

  return {
    group,
    wheels,
    leftBlinkerMat,
    rightBlinkerMat,
    halfWidth: 0.94,
    halfLength: 2.15,
    height: 1.35,
  };
}

export function createDeliveryTruck(
  colorIndex: number,
  textures: ProceduralTexturePack
): TrafficVehicleHandle {
  const group = new THREE.Group();
  const cargoColors = [0xe2e8f0, 0xf1f5f9, 0xfef3c7, 0xdbeafe];
  const cabColors = [0x1e3a8a, 0x334155, 0x991b1b, 0x0f766e];

  addContactShadow(group, textures.contactShadowMap, 2.8, 6.8);

  const cabMat = new THREE.MeshStandardMaterial({
    color: cabColors[colorIndex % cabColors.length],
    roughness: 0.35,
    metalness: 0.35,
  });
  const cargoMat = new THREE.MeshStandardMaterial({
    color: cargoColors[colorIndex % cargoColors.length],
    roughness: 0.55,
    metalness: 0.1,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.8,
  });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.28, 6.0), chassisMat);
  frame.position.y = 0.45;
  group.add(frame);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.55, 1.65), cabMat);
  cab.position.set(0, 1.32, -2.05);
  cab.castShadow = true;
  group.add(cab);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(1.92, 0.65, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.2 })
  );
  windshield.position.set(0, 1.56, -2.84);
  group.add(windshield);

  const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.26, 2.15, 4.25), cargoMat);
  cargo.position.set(0, 1.72, 0.98);
  cargo.castShadow = true;
  cargo.receiveShadow = true;
  group.add(cargo);

  const fairing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.42, 0.8), cabMat);
  fairing.position.set(0, 2.3, -1.65);
  fairing.rotation.x = 0.32;
  group.add(fairing);

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.6,
  });
  for (const tx of [-0.9, 0.9]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), tailMat);
    tl.position.set(tx, 0.72, 3.12);
    group.add(tl);
  }
  const topMarkerMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
  });
  for (const mx of [-0.85, 0, 0.85]) {
    const ml = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.06), topMarkerMat);
    ml.position.set(mx, 2.68, 3.11);
    group.add(ml);
  }

  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of [
    [-1.06, -1.95],
    [1.06, -1.95],
    [-1.06, 1.85],
    [1.06, 1.85],
  ]) {
    const w = buildWheelAssembly(0.44, 0.32);
    w.position.set(wx, 0.44, wz);
    group.add(w);
    wheels.push(w);
  }

  return {
    group,
    wheels,
    halfWidth: 1.14,
    halfLength: 3.1,
    height: 2.8,
  };
}

export function createCityBus(textures: ProceduralTexturePack): TrafficVehicleHandle {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 2.9, 9.2);

  const busBodyMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.35,
    metalness: 0.25,
  });
  const lowerTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.45,
  });
  const windowBandMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.3,
  });

  const shell = new THREE.Mesh(new THREE.BoxGeometry(2.34, 2.35, 8.4), busBodyMat);
  shell.position.y = 1.62;
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.6, 8.44), lowerTrimMat);
  skirt.position.y = 0.76;
  group.add(skirt);

  const winBand = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.85, 8.1), windowBandMat);
  winBand.position.y = 1.92;
  group.add(winBand);

  const podMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7 });
  for (const pz of [-2.0, 1.5]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 1.9), podMat);
    pod.position.set(0, 2.91, pz);
    group.add(pod);
  }

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.6,
  });
  for (const tx of [-0.9, 0.9]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.06), tailMat);
    tl.position.set(tx, 0.95, 4.22);
    group.add(tl);
  }

  const wheels: THREE.Object3D[] = [];
  for (const [wx, wz] of [
    [-1.12, -2.85],
    [1.12, -2.85],
    [-1.12, 1.85],
    [1.12, 1.85],
    [-1.12, 2.95],
    [1.12, 2.95],
  ]) {
    const w = buildWheelAssembly(0.45, 0.32);
    w.position.set(wx, 0.45, wz);
    group.add(w);
    wheels.push(w);
  }

  return {
    group,
    wheels,
    halfWidth: 1.18,
    halfLength: 4.25,
    height: 3.05,
  };
}

export function createConcreteBarrier(textures: ProceduralTexturePack): ObstacleHandle {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 2.8, 1.4);

  const shape = new THREE.Shape();
  shape.moveTo(-0.42, 0);
  shape.lineTo(0.42, 0);
  shape.lineTo(0.32, 0.28);
  shape.lineTo(0.16, 0.95);
  shape.lineTo(-0.16, 0.95);
  shape.lineTo(-0.32, 0.28);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: 2.3,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -1.15);
  geo.rotateY(Math.PI / 2);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.9,
    metalness: 0.05,
  });
  const barrier = new THREE.Mesh(geo, concreteMat);
  barrier.castShadow = true;
  barrier.receiveShadow = true;
  group.add(barrier);

  const boardGeo = new THREE.BoxGeometry(2.2, 0.34, 0.14);
  const boardMat = new THREE.MeshStandardMaterial({
    map: textures.hazardChevronMap,
    roughness: 0.45,
  });
  const board = new THREE.Mesh(boardGeo, boardMat);
  board.position.set(0, 1.14, 0);
  board.castShadow = true;
  group.add(board);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.8,
  });
  for (const bx of [-0.85, 0.85]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.18, 10), beaconMat);
    post.position.set(bx, 1.4, 0);
    group.add(post);
  }

  return {
    group,
    beaconMat,
    halfWidth: 1.15,
    halfLength: 0.48,
  };
}

export function createRoadworkCluster(textures: ProceduralTexturePack): ObstacleHandle {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 2.5, 1.7);

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.7,
  });
  const boardMat = new THREE.MeshStandardMaterial({
    map: textures.hazardChevronMap,
    roughness: 0.4,
  });

  for (const lx of [-0.85, 0.85]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 0.65), metalMat);
    leg.position.set(lx, 0.475, 0);
    leg.castShadow = true;
    group.add(leg);
  }

  const plank = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.36, 0.12), boardMat);
  plank.position.set(0, 0.82, 0);
  plank.castShadow = true;
  group.add(plank);

  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.45,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe2e8f0,
    emissiveIntensity: 0.25,
    roughness: 0.3,
  });
  for (const [cx, cz] of [
    [-0.95, 0.48],
    [0.95, 0.48],
    [0, -0.45],
  ]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.62, 12), coneMat);
    cone.position.set(cx, 0.31, cz);
    cone.castShadow = true;
    group.add(cone);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.14, 12), collarMat);
    collar.position.set(cx, 0.36, cz);
    group.add(collar);
  }

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.8,
  });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), beaconMat);
  lamp.position.set(0, 1.08, 0);
  group.add(lamp);

  return {
    group,
    beaconMat,
    halfWidth: 1.08,
    halfLength: 0.65,
  };
}

export function createRoadPickup(kind: PickupKind): PickupHandle {
  const group = new THREE.Group();
  const coreMesh = new THREE.Group();
  coreMesh.position.y = 1.05;
  group.add(coreMesh);

  const colorMap: Record<PickupKind, number> = {
    nitro: 0x38bdf8,
    distance: 0xfbbf24,
    repair: 0x34d399,
    phase: 0xc084fc,
  };
  const col = colorMap[kind];

  const coreMat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: 1.9,
    roughness: 0.15,
    metalness: 0.6,
  });

  if (kind === 'nitro') {
    const boltA = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), coreMat);
    boltA.scale.set(0.75, 1.35, 0.75);
    coreMesh.add(boltA);
  } else if (kind === 'distance') {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), coreMat);
    coreMesh.add(gem);
  } else if (kind === 'phase') {
    const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), coreMat);
    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(0.54, 0.06, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xe9d5ff })
    );
    orbit.rotation.x = Math.PI / 3;
    coreMesh.add(sphere, orbit);
  } else {
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.22), coreMat);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.22), coreMat);
    coreMesh.add(barH, barV);
  }

  const ringMat = new THREE.MeshBasicMaterial({
    color: col,
    transparent: true,
    opacity: 0.85,
  });
  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.055, 8, 28), ringMat);
  ringMesh.position.y = 1.05;
  group.add(ringMesh);

  const groundRing = new THREE.Mesh(
    new THREE.RingGeometry(0.72, 0.96, 24),
    new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    })
  );
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.04;
  group.add(groundRing);

  return { group, coreMesh, ringMesh };
}

export function createStreetLamp(
  side: -1 | 1,
  textures: ProceduralTexturePack
): THREE.Group {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.8,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.5, 10), poleMat);
  base.position.y = 0.25;
  group.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.4, 10), poleMat);
  pole.position.y = 3.2;
  group.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.1), poleMat);
  arm.position.set(-side * 0.95, 6.3, 0);
  arm.rotation.z = -side * 0.08;
  group.add(arm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.32), poleMat);
  head.position.set(-side * 1.95, 6.22, 0);
  group.add(head);

  const bulb = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.24),
    new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
  );
  bulb.rotation.x = Math.PI / 2;
  bulb.position.set(-side * 1.95, 6.15, 0);
  group.add(bulb);

  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 6.8),
    new THREE.MeshBasicMaterial({
      map: textures.lightPoolMap,
      transparent: true,
      depthWrite: false,
    })
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(-side * 1.85, -0.21, 0);
  group.add(pool);

  return group;
}

export function createUrbanTree(seed: number): THREE.Group {
  const group = new THREE.Group();
  const planterMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.9 });
  const leafPalette = [0x14532d, 0x166534, 0x15803d];
  const leafMat = new THREE.MeshStandardMaterial({
    color: leafPalette[seed % leafPalette.length],
    roughness: 0.78,
  });

  const planter = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.36, 1.5), planterMat);
  planter.position.y = 0.18;
  group.add(planter);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.9, 8), trunkMat);
  trunk.position.y = 1.25;
  group.add(trunk);

  const crownMain = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), leafMat);
  crownMain.position.y = 2.7;
  crownMain.castShadow = true;
  group.add(crownMain);

  const crownTop = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), leafMat);
  crownTop.position.set(0.2, 3.55, -0.15);
  group.add(crownTop);

  return group;
}

export function createHighwayGantry(textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.8,
    roughness: 0.35,
  });

  for (const px of [-8.2, 8.2]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 7.2, 10), steelMat);
    pillar.position.set(px, 3.6, 0);
    pillar.castShadow = true;
    group.add(pillar);
  }

  const truss = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.48, 0.48), steelMat);
  truss.position.set(0, 7.1, 0);
  group.add(truss);

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 2.2, 0.18),
    new THREE.MeshStandardMaterial({
      map: textures.gantrySignMap,
      emissiveMap: textures.gantrySignMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.42,
      roughness: 0.4,
    })
  );
  sign.position.set(0, 6.65, 0.28);
  group.add(sign);

  return group;
}

export function createCityBuilding(
  seed: number,
  textures: ProceduralTexturePack
): THREE.Group {
  const group = new THREE.Group();
  const facade = textures.buildingFacades[seed % textures.buildingFacades.length];

  const width = 10.5 + ((seed * 37) % 10);
  const depth = 11.5 + ((seed * 53) % 11);
  const height = 20 + ((seed * 71) % 36);

  const towerMat = new THREE.MeshStandardMaterial({
    map: facade.map,
    emissiveMap: facade.emissiveMap,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.05,
    roughness: 0.5,
    metalness: 0.25,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1b212c,
    roughness: 0.72,
    metalness: 0.28,
  });

  const podiumH = 4.4;
  const podium = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.9, podiumH, depth + 0.9),
    trimMat
  );
  podium.position.y = podiumH / 2;
  podium.receiveShadow = true;
  group.add(podium);

  const awningColor = [0xf59e0b, 0x38bdf8, 0x34d399][seed % 3];
  const storefrontStrip = new THREE.Mesh(
    new THREE.BoxGeometry(width + 1.0, 0.28, depth + 1.0),
    new THREE.MeshBasicMaterial({ color: awningColor })
  );
  storefrontStrip.position.y = 3.85;
  group.add(storefrontStrip);

  const tower = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), towerMat);
  tower.position.y = podiumH + height / 2;
  tower.castShadow = true;
  tower.receiveShadow = true;
  group.add(tower);

  const parapet = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.35, 0.75, depth + 0.35),
    trimMat
  );
  parapet.position.y = podiumH + height + 0.38;
  group.add(parapet);

  if (seed % 2 === 0) {
    const penthouse = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.52, 3.4, depth * 0.52),
      trimMat
    );
    penthouse.position.y = podiumH + height + 2.1;
    group.add(penthouse);

    if (height > 36) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 5.2, 6), trimMat);
      mast.position.y = podiumH + height + 5.6;
      group.add(mast);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      beacon.position.y = podiumH + height + 8.3;
      group.add(beacon);
    }
  }

  return group;
}
