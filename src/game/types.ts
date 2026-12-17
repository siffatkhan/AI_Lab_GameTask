export type GamePhase = 'menu' | 'playing' | 'paused' | 'gameover';

export type VehicleCategory = 'car' | 'bike';

export type CameraMode = 'chase' | 'bumper' | 'cockpit';

export type WeatherPhase = 'twilight' | 'midnight_rain' | 'sunrise';

export type VehiclePresetId =
  | 'apex_gt'
  | 'vanguard_rs'
  | 'cobalt_aero'
  | 'obsidian_v8'
  | 'razor_sbk'
  | 'volt_motox';

export interface VehiclePreset {
  id: VehiclePresetId;
  category: VehicleCategory;
  name: string;
  classLabel: string;
  subtitle: string;
  primaryColor: number;
  accentColor: number;
  hexSwatch: string;
  topSpeedKmh: number;
  accelMultiplier: number;
  brakePower: number;
  laneAgility: number;
  halfWidth: number;
  halfLength: number;
  maxLeanRad: number;
}

export const VEHICLE_PRESETS: Record<VehiclePresetId, VehiclePreset> = {
  apex_gt: {
    id: 'apex_gt',
    category: 'car',
    name: 'Apex GT',
    classLabel: 'Supercar',
    subtitle: 'Balanced wedge supercar with high top-end stability',
    primaryColor: 0xd93829,
    accentColor: 0xf59e0b,
    hexSwatch: '#d93829',
    topSpeedKmh: 255,
    accelMultiplier: 1.0,
    brakePower: 1.0,
    laneAgility: 1.0,
    halfWidth: 0.84,
    halfLength: 2.02,
    maxLeanRad: 0.14,
  },
  vanguard_rs: {
    id: 'vanguard_rs',
    category: 'car',
    name: 'Vanguard RS',
    classLabel: 'Rally Hatch',
    subtitle: 'Wide-body hatch built for rapid lane snaps and braking',
    primaryColor: 0xeab308,
    accentColor: 0x1e293b,
    hexSwatch: '#eab308',
    topSpeedKmh: 235,
    accelMultiplier: 1.14,
    brakePower: 1.28,
    laneAgility: 1.22,
    halfWidth: 0.82,
    halfLength: 1.88,
    maxLeanRad: 0.16,
  },
  cobalt_aero: {
    id: 'cobalt_aero',
    category: 'car',
    name: 'Cobalt Aero',
    classLabel: 'Prototype',
    subtitle: 'Long-tail endurance racer with maximum velocity cap',
    primaryColor: 0x2563eb,
    accentColor: 0x38bdf8,
    hexSwatch: '#2563eb',
    topSpeedKmh: 280,
    accelMultiplier: 0.95,
    brakePower: 0.96,
    laneAgility: 0.96,
    halfWidth: 0.86,
    halfLength: 2.15,
    maxLeanRad: 0.11,
  },
  obsidian_v8: {
    id: 'obsidian_v8',
    category: 'car',
    name: 'Obsidian V8',
    classLabel: 'Muscle Coupe',
    subtitle: 'Supercharged V8 torque for explosive mid-range surge',
    primaryColor: 0x334155,
    accentColor: 0xf97316,
    hexSwatch: '#f97316',
    topSpeedKmh: 248,
    accelMultiplier: 1.24,
    brakePower: 0.92,
    laneAgility: 0.94,
    halfWidth: 0.88,
    halfLength: 2.08,
    maxLeanRad: 0.15,
  },
  razor_sbk: {
    id: 'razor_sbk',
    category: 'bike',
    name: 'Razor 1000R',
    classLabel: 'Superbike',
    subtitle: 'Slim profile squeezes tighter gaps with deep lean angles',
    primaryColor: 0xe11d48,
    accentColor: 0xf8fafc,
    hexSwatch: '#e11d48',
    topSpeedKmh: 270,
    accelMultiplier: 1.18,
    brakePower: 1.15,
    laneAgility: 1.38,
    halfWidth: 0.44,
    halfLength: 1.28,
    maxLeanRad: 0.44,
  },
  volt_motox: {
    id: 'volt_motox',
    category: 'bike',
    name: 'Volt Moto-X',
    classLabel: 'Streetfighter',
    subtitle: 'Instant electric-hybrid launch and razor-sharp handling',
    primaryColor: 0x10b981,
    accentColor: 0xfacc15,
    hexSwatch: '#10b981',
    topSpeedKmh: 242,
    accelMultiplier: 1.32,
    brakePower: 1.32,
    laneAgility: 1.48,
    halfWidth: 0.44,
    halfLength: 1.22,
    maxLeanRad: 0.42,
  },
};

export type PickupKind = 'nitro' | 'distance' | 'repair' | 'phase';

export type UpgradeTrackId = 'engine' | 'brakes' | 'nitro';

export interface UpgradeTrackDef {
  id: UpgradeTrackId;
  name: string;
  description: string;
  maxLevel: number;
  costs: number[];
}

export const UPGRADE_DEFS: Record<UpgradeTrackId, UpgradeTrackDef> = {
  engine: {
    id: 'engine',
    name: 'Engine Tuning',
    description: '+10 km/h top speed & +6% acceleration per level',
    maxLevel: 4,
    costs: [120, 260, 450, 720],
  },
  brakes: {
    id: 'brakes',
    name: 'Carbon Brakes',
    description: '+14% stopping power & sharper lane control per level',
    maxLevel: 4,
    costs: [100, 220, 380, 620],
  },
  nitro: {
    id: 'nitro',
    name: 'Nitro & Draft Cells',
    description: '+0.8s turbo duration & faster slipstream charge per level',
    maxLevel: 4,
    costs: [110, 240, 420, 680],
  },
};

export interface CosmeticOption {
  id: string;
  name: string;
  color: number | null; // null = Stock vehicle color
  hex: string;
  cost: number;
}

export const PAINT_OPTIONS: CosmeticOption[] = [
  { id: 'stock', name: 'Factory Stock', color: null, hex: '#94a3b8', cost: 0 },
  { id: 'pearl_white', name: 'Pearl Glacier', color: 0xf1f5f9, hex: '#f1f5f9', cost: 150 },
  { id: 'midnight_black', name: 'Stealth Carbon', color: 0x111827, hex: '#111827', cost: 200 },
  { id: 'sunset_gold', name: 'Solar Gold', color: 0xf59e0b, hex: '#f59e0b', cost: 250 },
  { id: 'electric_cyan', name: 'Electric Cyan', color: 0x06b6d4, hex: '#06b6d4', cost: 300 },
  { id: 'crimson_chrome', name: 'Crimson Rosso', color: 0xdc2626, hex: '#dc2626', cost: 320 },
  { id: 'emerald_jade', name: 'Jade Emerald', color: 0x059669, hex: '#059669', cost: 350 },
];

export const RIM_OPTIONS: CosmeticOption[] = [
  { id: 'alloy', name: 'Brushed Alloy', color: 0xcbd5e1, hex: '#cbd5e1', cost: 0 },
  { id: 'graphite', name: 'Matte Graphite', color: 0x334155, hex: '#334155', cost: 100 },
  { id: 'bronze_gold', name: 'Forged Gold', color: 0xfbbf24, hex: '#fbbf24', cost: 180 },
  { id: 'crimson_lip', name: 'Racing Red', color: 0xef4444, hex: '#ef4444', cost: 220 },
  { id: 'ice_cyan', name: 'Frost Cyan', color: 0x38bdf8, hex: '#38bdf8', cost: 240 },
];

export const UNDERGLOW_OPTIONS: CosmeticOption[] = [
  { id: 'stock', name: 'Accent Match', color: null, hex: '#f59e0b', cost: 0 },
  { id: 'cyan', name: 'Arctic Cyan', color: 0x38bdf8, hex: '#38bdf8', cost: 120 },
  { id: 'emerald', name: 'Emerald Pulse', color: 0x34d399, hex: '#34d399', cost: 160 },
  { id: 'crimson', name: 'Inferno Red', color: 0xef4444, hex: '#ef4444', cost: 180 },
  { id: 'violet', name: 'Ultraviolet', color: 0xa855f7, hex: '#a855f7', cost: 240 },
];

export interface LiverySelection {
  paintId: string;
  rimId: string;
  underglowId: string;
}

export interface GarageSaveData {
  credits: number;
  upgrades: Record<UpgradeTrackId, number>;
  unlockedPaints: string[];
  unlockedRims: string[];
  unlockedUnderglows: string[];
  equippedLivery: LiverySelection;
}

export interface GhostSample {
  t: number;
  x: number;
  d: number;
}

export interface RunRecord {
  id: string;
  vehicleId: VehiclePresetId;
  vehicleName: string;
  category: VehicleCategory;
  distanceMeters: number;
  bonusMeters: number;
  topSpeedKmh: number;
  nearMissCount: number;
  bonusesCollected: number;
  creditsEarned: number;
  timestamp: number;
}

export interface SessionStats {
  runsCount: number;
  sessionBestDistance: number;
  sessionTopSpeedKmh: number;
  sessionTotalDistance: number;
  sessionTotalBonuses: number;
  sessionTotalNearMisses: number;
  allTimeBestDistance: number;
  allTimeTopSpeedKmh: number;
  recentRuns: RunRecord[];
}

export interface HudSnapshot {
  phase: GamePhase;
  vehicleId: VehiclePresetId;
  cameraMode: CameraMode;
  weatherPhase: WeatherPhase;
  distanceMeters: number;
  bonusDistanceMeters: number;
  bestDistanceMeters: number;
  speedKmh: number;
  topSpeedThisRunKmh: number;
  maxSpeedCapKmh: number;
  cleanStreakSeconds: number;
  speedBonusRatio: number;
  nitroTimer: number;
  phaseShiftTimer: number;
  phaseShiftMaxDuration: number;
  draftCharge: number; // 0..1
  isAirborne: boolean;
  integrity: number;
  maxIntegrity: number;
  isBraking: boolean;
  nearMissCount: number;
  bonusesCollected: number;
  airtimeJumps: number;
  creditsEarnedThisRun: number;
  gearNumber: number;
  lastEventLabel: string | null;
  lastEventType: 'near-miss' | 'impact' | 'milestone' | 'bonus' | null;
  districtName: string;
  currentLane: number;
  isNewBest: boolean;
  hasGhostActive: boolean;
}
