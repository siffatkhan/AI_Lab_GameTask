import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bike,
  Camera,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  History,
  Lock,
  OctagonAlert,
  Paintbrush,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sun,
  Sunset,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { ProceduralAudioEngine } from './game/audio';
import { CityRacerEngine } from './game/CityRacerEngine';
import {
  clearAllRecords,
  loadGarageData,
  loadInitialSessionStats,
  recordCompletedRun,
  saveGarageData,
} from './game/records';
import {
  CameraMode,
  CosmeticOption,
  GarageSaveData,
  HudSnapshot,
  PAINT_OPTIONS,
  RIM_OPTIONS,
  RunRecord,
  SessionStats,
  UNDERGLOW_OPTIONS,
  UPGRADE_DEFS,
  UpgradeTrackId,
  VEHICLE_PRESETS,
  VehicleCategory,
  VehiclePresetId,
  WeatherPhase,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu',
  vehicleId: 'apex_gt',
  cameraMode: 'chase',
  weatherPhase: 'twilight',
  distanceMeters: 0,
  bonusDistanceMeters: 0,
  bestDistanceMeters: 0,
  speedKmh: 65,
  topSpeedThisRunKmh: 65,
  maxSpeedCapKmh: 255,
  cleanStreakSeconds: 0,
  speedBonusRatio: 0,
  nitroTimer: 0,
  phaseShiftTimer: 0,
  phaseShiftMaxDuration: 7.5,
  draftCharge: 0,
  isAirborne: false,
  integrity: 3,
  maxIntegrity: 3,
  isBraking: false,
  nearMissCount: 0,
  bonusesCollected: 0,
  airtimeJumps: 0,
  creditsEarnedThisRun: 0,
  gearNumber: 1,
  lastEventLabel: null,
  lastEventType: null,
  districtName: 'Financial District',
  currentLane: 1,
  isNewBest: false,
  hasGhostActive: false,
};

type CategoryFilter = 'all' | VehicleCategory;
type DockMode = 'vehicles' | 'upgrades' | 'liveries';

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  bumper: 'Bumper',
  cockpit: 'Cockpit',
};

const WEATHER_LABELS: Record<WeatherPhase, string> = {
  twilight: 'Twilight',
  midnight_rain: 'Midnight Rain',
  sunrise: 'Sunrise',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CityRacerEngine | null>(null);
  const audioRef = useRef<ProceduralAudioEngine | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const [garage, setGarage] = useState<GarageSaveData>(() => loadGarageData());
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedPreset, setSelectedPreset] = useState<VehiclePresetId>('apex_gt');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [dockMode, setDockMode] = useState<DockMode>('vehicles');
  const [muted, setMuted] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [sessionStats, setSessionStats] = useState<SessionStats>(() =>
    loadInitialSessionStats()
  );

  const handleRunComplete = useCallback((run: RunRecord) => {
    setSessionStats((prev) => recordCompletedRun(prev, run));
    if (run.creditsEarned > 0) {
      setGarage((prev) => {
        const next: GarageSaveData = {
          ...prev,
          credits: prev.credits + run.creditsEarned,
        };
        saveGarageData(next);
        engineRef.current?.setGarageData(next);
        return next;
      });
    }
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new ProceduralAudioEngine();
    audioRef.current = audio;

    const initialGarage = loadGarageData();
    const engine = new CityRacerEngine(
      container,
      audio,
      initialGarage,
      (snapshot) => setHud(snapshot),
      handleRunComplete,
      (lost) => setContextLost(lost)
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
  }, [handleRunComplete]);

  const updateGarageState = useCallback((updater: (prev: GarageSaveData) => GarageSaveData) => {
    setGarage((prev) => {
      const next = updater(prev);
      saveGarageData(next);
      engineRef.current?.setGarageData(next);
      return next;
    });
  }, []);

  const handleBuyUpgrade = useCallback(
    (track: UpgradeTrackId) => {
      const def = UPGRADE_DEFS[track];
      updateGarageState((prev) => {
        const currentLvl = prev.upgrades[track];
        if (currentLvl >= def.maxLevel) return prev;
        const cost = def.costs[currentLvl];
        if (prev.credits < cost) return prev;
        return {
          ...prev,
          credits: prev.credits - cost,
          upgrades: {
            ...prev.upgrades,
            [track]: currentLvl + 1,
          },
        };
      });
    },
    [updateGarageState]
  );

  const handleSelectOrBuyCosmetic = useCallback(
    (slot: 'paint' | 'rim' | 'underglow', opt: CosmeticOption) => {
      updateGarageState((prev) => {
        const unlockedList =
          slot === 'paint'
            ? prev.unlockedPaints
            : slot === 'rim'
            ? prev.unlockedRims
            : prev.unlockedUnderglows;
        const isUnlocked = unlockedList.includes(opt.id);

        if (!isUnlocked) {
          if (prev.credits < opt.cost) return prev;
          return {
            ...prev,
            credits: prev.credits - opt.cost,
            unlockedPaints:
              slot === 'paint' ? [...prev.unlockedPaints, opt.id] : prev.unlockedPaints,
            unlockedRims: slot === 'rim' ? [...prev.unlockedRims, opt.id] : prev.unlockedRims,
            unlockedUnderglows:
              slot === 'underglow'
                ? [...prev.unlockedUnderglows, opt.id]
                : prev.unlockedUnderglows,
            equippedLivery: {
              ...prev.equippedLivery,
              paintId: slot === 'paint' ? opt.id : prev.equippedLivery.paintId,
              rimId: slot === 'rim' ? opt.id : prev.equippedLivery.rimId,
              underglowId: slot === 'underglow' ? opt.id : prev.equippedLivery.underglowId,
            },
          };
        }

        return {
          ...prev,
          equippedLivery: {
            ...prev.equippedLivery,
            paintId: slot === 'paint' ? opt.id : prev.equippedLivery.paintId,
            rimId: slot === 'rim' ? opt.id : prev.equippedLivery.rimId,
            underglowId: slot === 'underglow' ? opt.id : prev.equippedLivery.underglowId,
          },
        };
      });
    },
    [updateGarageState]
  );

  const handleSelectPreset = useCallback((id: VehiclePresetId) => {
    setSelectedPreset(id);
    engineRef.current?.setVehiclePreset(id);
  }, []);

  const handleStart = useCallback(() => {
    setRecordsOpen(false);
    engineRef.current?.startRun();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleReturnMenu = useCallback(() => {
    engineRef.current?.returnToMenu();
  }, []);

  const handleCycleCamera = useCallback(() => {
    engineRef.current?.cycleCameraMode();
  }, []);

  const handleToggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.unlock();
    const nextMuted = audio.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleClearRecords = useCallback(() => {
    const cleared = clearAllRecords();
    setSessionStats(cleared);
    engineRef.current?.syncExternalBest(0);
  }, []);

  const visiblePresets = useMemo(() => {
    const all = Object.values(VEHICLE_PRESETS);
    if (categoryFilter === 'all') return all;
    return all.filter((v) => v.category === categoryFilter);
  }, [categoryFilter]);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
        return;
      }

      if ((e.key === 'c' || e.key === 'C') && hud.phase === 'playing') {
        if (!e.repeat) {
          e.preventDefault();
          engine.cycleCameraMode();
        }
        return;
      }

      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (recordsOpen) {
          setRecordsOpen(false);
          return;
        }
        if (hud.phase === 'playing' || hud.phase === 'paused') {
          e.preventDefault();
          engine.togglePause();
        }
        return;
      }

      if (hud.phase === 'menu' || hud.phase === 'gameover') {
        if (!recordsOpen && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          engine.startRun();
        }
        return;
      }

      if (hud.phase !== 'playing') return;

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        if (!e.repeat) {
          e.preventDefault();
          engine.switchLane(-1);
        }
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        if (!e.repeat) {
          e.preventDefault();
          engine.switchLane(1);
        }
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S' || e.key === ' ') {
        e.preventDefault();
        engine.setBraking(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S' || e.key === ' ') {
        engine.setBraking(false);
      }
    };

    const onBlur = () => {
      engineRef.current?.setBraking(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [hud.phase, recordsOpen, handleToggleMute]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hud.phase !== 'playing') return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY, moved: false };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start || start.moved || hud.phase !== 'playing') return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) >= 28) {
      start.moved = true;
      engineRef.current?.switchLane(dx < 0 ? -1 : 1);
    }
  };

  const handleCanvasPointerUp = () => {
    swipeStartRef.current = null;
  };

  const activePreset = VEHICLE_PRESETS[selectedPreset];
  const effectiveTopSpeed = activePreset.topSpeedKmh + garage.upgrades.engine * 10;
  const effectiveAccel = activePreset.accelMultiplier * (1 + garage.upgrades.engine * 0.06);
  const effectiveAgility = activePreset.laneAgility * (1 + garage.upgrades.brakes * 0.05);
  const speedPct = Math.round(hud.speedBonusRatio * 100);
  const nitroActive = hud.nitroTimer > 0;
  const phaseActive = hud.phaseShiftTimer > 0;
  const phasePct =
    hud.phaseShiftMaxDuration > 0
      ? Math.max(0, Math.min(100, (hud.phaseShiftTimer / hud.phaseShiftMaxDuration) * 100))
      : 0;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090d16] text-slate-100">
      <div
        ref={mountRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        className="w-full h-full game-canvas-container"
      />

      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#090d16]/95 p-6">
          <div className="max-w-md rounded-xl border border-white/12 bg-[#111827] p-6 text-center">
            <h2 className="font-display text-xl font-bold text-white">
              Graphics Context Interrupted
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Your browser paused the 3D viewport. Reload the page if rendering does not resume automatically.
            </p>
          </div>
        </div>
      )}

      {/* Menu Top Bar */}
      {hud.phase === 'menu' && (
        <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-4 p-4 sm:px-8 sm:py-5">
          <div className="pointer-events-auto flex items-baseline gap-3">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white whitespace-nowrap">
              Metro Sprint
            </h1>
            <span className="hidden sm:inline text-xs text-slate-400">
              {sessionStats.allTimeBestDistance > 0
                ? `Best ${sessionStats.allTimeBestDistance.toLocaleString()} m`
                : 'Urban Traffic Racer'}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-2.5">
            <div className="flex h-11 items-center gap-1.5 rounded-lg border border-amber-400/30 bg-[#0b101b]/90 px-3.5 text-sm font-semibold text-amber-300 font-mono-tabular whitespace-nowrap">
              <span>{garage.credits.toLocaleString()} CR</span>
            </div>
            <button
              type="button"
              onClick={() => setRecordsOpen(true)}
              className="flex h-11 items-center gap-2 rounded-lg border border-white/12 bg-[#0b101b]/90 px-4 text-sm font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <History className="h-4 w-4 text-amber-400" />
              <span className="hidden sm:inline">Records</span>
              {sessionStats.runsCount > 0 && (
                <span className="font-mono-tabular text-xs text-amber-300">
                  ({sessionStats.runsCount})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-11 min-w-[44px] items-center justify-center rounded-lg border border-white/12 bg-[#0b101b]/90 px-3 text-slate-200 transition-colors hover:border-white/25 hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </header>
      )}

      {/* Menu Bottom Garage & Tuning Dock */}
      {hud.phase === 'menu' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center p-3 sm:p-5">
          <div className="pointer-events-auto w-full max-w-4xl rounded-2xl border border-white/12 bg-[#0b101b]/92 p-4 sm:p-5 shadow-2xl">
            {/* Top Mode Tabs + Category Filter */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-lg bg-slate-900/90 p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => setDockMode('vehicles')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    dockMode === 'vehicles'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Car className="h-3.5 w-3.5" />
                  <span>Vehicles</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDockMode('upgrades')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    dockMode === 'upgrades'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Upgrades</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDockMode('liveries')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    dockMode === 'liveries'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Paintbrush className="h-3.5 w-3.5" />
                  <span>Liveries</span>
                </button>
              </div>

              {dockMode === 'vehicles' ? (
                <div className="flex items-center gap-1 rounded-lg bg-slate-900/90 p-1 border border-white/10">
                  {(
                    [
                      { id: 'all', label: 'All (6)' },
                      { id: 'car', label: 'Cars (4)' },
                      { id: 'bike', label: 'Bikes (2)' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCategoryFilter(tab.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        categoryFilter === tab.id
                          ? 'bg-slate-700 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400">
                  Earn CR from distance, near misses, ramps, and pickups
                </div>
              )}
            </div>

            {/* Panel 1: Vehicle Roster */}
            {dockMode === 'vehicles' && (
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {visiblePresets.map((p) => {
                  const active = selectedPreset === p.id;
                  const cap = p.topSpeedKmh + garage.upgrades.engine * 10;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPreset(p.id)}
                      className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-amber-400/12 text-white'
                          : 'border-white/10 bg-slate-900/65 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 w-full">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold truncate">
                          {p.category === 'bike' ? (
                            <Bike className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          ) : (
                            <Car className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <span className="truncate">{p.name}</span>
                        </span>
                        <span
                          className="h-2.5 w-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: p.hexSwatch }}
                        />
                      </div>
                      <div className="mt-2 flex items-baseline justify-between gap-1 text-[11px]">
                        <span className="text-slate-400 truncate">{p.classLabel}</span>
                        <span className="font-mono-tabular font-semibold text-amber-300 shrink-0">
                          {cap}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Panel 2: Performance Upgrades */}
            {dockMode === 'upgrades' && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(Object.keys(UPGRADE_DEFS) as UpgradeTrackId[]).map((trackId) => {
                  const def = UPGRADE_DEFS[trackId];
                  const level = garage.upgrades[trackId];
                  const maxed = level >= def.maxLevel;
                  const nextCost = maxed ? 0 : def.costs[level];
                  const canAfford = !maxed && garage.credits >= nextCost;
                  return (
                    <div
                      key={trackId}
                      className="flex flex-col justify-between rounded-xl border border-white/10 bg-slate-900/65 p-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">{def.name}</span>
                          <span className="font-mono-tabular text-[11px] text-amber-300">
                            Lv {level}/{def.maxLevel}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400 leading-snug">
                          {def.description}
                        </p>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {Array.from({ length: def.maxLevel }).map((_, i) => (
                            <span
                              key={i}
                              className={`h-1.5 w-4 rounded-xs ${
                                i < level ? 'bg-amber-400' : 'bg-slate-700'
                              }`}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={maxed || !canAfford}
                          onClick={() => handleBuyUpgrade(trackId)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold font-mono-tabular transition-colors whitespace-nowrap ${
                            maxed
                              ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                              : canAfford
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {maxed ? 'Maxed' : `Upgrade · ${nextCost} CR`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Panel 3: Custom Liveries (Paint, Rims, Underglow) */}
            {dockMode === 'liveries' && (
              <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    slot: 'paint' as const,
                    title: 'Body Paint',
                    options: PAINT_OPTIONS,
                    unlocked: garage.unlockedPaints,
                    equipped: garage.equippedLivery.paintId,
                  },
                  {
                    slot: 'rim' as const,
                    title: 'Wheel Rims',
                    options: RIM_OPTIONS,
                    unlocked: garage.unlockedRims,
                    equipped: garage.equippedLivery.rimId,
                  },
                  {
                    slot: 'underglow' as const,
                    title: 'Underglow',
                    options: UNDERGLOW_OPTIONS,
                    unlocked: garage.unlockedUnderglows,
                    equipped: garage.equippedLivery.underglowId,
                  },
                ].map((group) => (
                  <div
                    key={group.slot}
                    className="rounded-xl border border-white/10 bg-slate-900/65 p-3"
                  >
                    <div className="text-xs font-semibold text-white mb-2">{group.title}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {group.options.map((opt) => {
                        const owned = group.unlocked.includes(opt.id);
                        const equipped = group.equipped === opt.id;
                        const affordable = garage.credits >= opt.cost;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={!owned && !affordable}
                            onClick={() => handleSelectOrBuyCosmetic(group.slot, opt)}
                            title={owned ? opt.name : `${opt.name} (${opt.cost} CR)`}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                              equipped
                                ? 'border-amber-400 bg-amber-400/15 text-white cursor-pointer'
                                : owned
                                ? 'border-white/15 bg-slate-800/80 text-slate-200 hover:border-white/30 cursor-pointer'
                                : affordable
                                ? 'border-sky-400/35 bg-slate-800/60 text-sky-200 hover:border-sky-400 cursor-pointer'
                                : 'border-white/5 bg-slate-900/40 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-xs border border-white/25 shrink-0"
                              style={{ backgroundColor: opt.hex }}
                            />
                            <span className="truncate max-w-[78px]">{opt.name}</span>
                            {equipped ? (
                              <Check className="h-3 w-3 text-amber-400 shrink-0" />
                            ) : !owned ? (
                              <span className="inline-flex items-center gap-0.5 font-mono-tabular text-[10px]">
                                <Lock className="h-2.5 w-2.5" />
                                {opt.cost}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Selected Vehicle Specs + Start CTA */}
            <div className="mt-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-t border-white/10 pt-3.5">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <span>{activePreset.name}</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-xs font-normal text-slate-300 truncate">
                    {activePreset.subtitle}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-3 max-w-md text-[11px] text-slate-400">
                  <div>
                    <div className="flex justify-between">
                      <span>Top Speed</span>
                      <span className="font-mono-tabular text-slate-200">
                        {effectiveTopSpeed} km/h
                      </span>
                    </div>
                    <div className="mt-1 h-1 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${Math.min(100, Math.round((effectiveTopSpeed / 320) * 100))}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span>Accel</span>
                      <span className="font-mono-tabular text-slate-200">
                        {Math.round(effectiveAccel * 100)}%
                      </span>
                    </div>
                    <div className="mt-1 h-1 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-sky-400"
                        style={{ width: `${Math.min(100, Math.round((effectiveAccel / 1.65) * 100))}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span>Handling</span>
                      <span className="font-mono-tabular text-slate-200">
                        {Math.round(effectiveAgility * 100)}%
                      </span>
                    </div>
                    <div className="mt-1 h-1 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400"
                        style={{ width: `${Math.min(100, Math.round((effectiveAgility / 1.75) * 100))}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="hidden lg:block text-right text-[11px] text-slate-400">
                  <div>A / D Lanes · Space Brake · C Camera</div>
                  <div>Ramps Jump · Draft Boost · Violet Orbs Phase Traffic</div>
                </div>
                <button
                  type="button"
                  onClick={handleStart}
                  className="flex h-12 items-center justify-center gap-2 rounded-xl bg-amber-400 px-7 font-display text-base font-bold text-slate-950 transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-amber-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Start Driving</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Gameplay & Pause Top Bar HUD */}
      {hud.phase !== 'menu' && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-4 p-4 sm:p-6">
          <div className="pointer-events-auto rounded-xl border border-white/12 bg-[#0b101b]/90 px-4 py-3 shadow-lg">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white tabular-nums">
                {hud.distanceMeters.toLocaleString()}
              </span>
              <span className="text-xs font-semibold tracking-wider text-amber-400">m</span>
              {hud.bonusDistanceMeters > 0 && (
                <span className="font-mono-tabular text-xs text-amber-300">
                  (+{hud.bonusDistanceMeters}m)
                </span>
              )}
            </div>

            <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
              <span>Best {hud.bestDistanceMeters.toLocaleString()} m</span>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[120px] sm:max-w-none">{hud.districtName}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-slate-300">
                {hud.weatherPhase === 'midnight_rain' ? (
                  <CloudRain className="h-3.5 w-3.5 text-sky-400" />
                ) : hud.weatherPhase === 'sunrise' ? (
                  <Sun className="h-3.5 w-3.5 text-amber-300" />
                ) : (
                  <Sunset className="h-3.5 w-3.5 text-purple-300" />
                )}
                <span className="hidden sm:inline">{WEATHER_LABELS[hud.weatherPhase]}</span>
              </span>
            </div>

            <div className="mt-3 flex items-center gap-2.5">
              <span className="text-xs font-medium text-slate-300">Hull</span>
              <div
                className="flex items-center gap-1.5"
                aria-label={`Hull integrity ${hud.integrity} of ${hud.maxIntegrity}`}
              >
                {Array.from({ length: hud.maxIntegrity }).map((_, idx) => {
                  const active = idx < hud.integrity;
                  const barColor = !active
                    ? 'bg-slate-700/70'
                    : hud.integrity === 1
                    ? 'bg-red-500'
                    : hud.integrity === 2
                    ? 'bg-amber-400'
                    : 'bg-emerald-400';
                  return (
                    <span
                      key={idx}
                      className={`h-2 w-7 rounded-sm transition-colors duration-150 ${barColor}`}
                    />
                  );
                })}
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-slate-200">
                {hud.integrity}/{hud.maxIntegrity}
              </span>
            </div>
          </div>

          {hud.lastEventLabel && (
            <div
              className={`hidden sm:flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold tracking-wide shadow-md ${
                hud.lastEventType === 'impact'
                  ? 'border-red-500/45 bg-[#1f1014]/94 text-red-200'
                  : hud.lastEventType === 'bonus'
                  ? 'border-sky-400/50 bg-[#0b1929]/94 text-sky-200'
                  : hud.lastEventType === 'near-miss'
                  ? 'border-amber-400/45 bg-[#1a150b]/94 text-amber-200'
                  : 'border-emerald-400/40 bg-[#0d1c17]/94 text-emerald-200'
              }`}
            >
              <span>{hud.lastEventLabel}</span>
            </div>
          )}

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={handleCycleCamera}
              title="Switch camera view (C)"
              className="flex h-11 items-center gap-1.5 rounded-lg border border-white/12 bg-[#0b101b]/90 px-3.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="h-4 w-4 text-sky-300" />
              <span>{CAMERA_LABELS[hud.cameraMode]}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-11 min-w-[44px] items-center justify-center rounded-lg border border-white/12 bg-[#0b101b]/90 px-3 text-slate-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleTogglePause}
              className="flex h-11 items-center gap-2 rounded-lg border border-white/12 bg-[#0b101b]/90 px-4 text-sm font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {hud.phase === 'paused' ? (
                <>
                  <Play className="h-4 w-4" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="h-4 w-4" />
                  <span>Pause</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Active Gameplay Bottom HUD */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-3 p-4 sm:p-6">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                engineRef.current?.switchLane(-1);
              }}
              aria-label="Switch lane left"
              className="flex h-12 w-12 sm:h-12 sm:w-14 items-center justify-center rounded-xl border border-white/15 bg-[#0b101b]/90 text-slate-100 transition-transform active:scale-95 hover:border-white/30 cursor-pointer"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                engineRef.current?.switchLane(1);
              }}
              aria-label="Switch lane right"
              className="flex h-12 w-12 sm:h-12 sm:w-14 items-center justify-center rounded-xl border border-white/15 bg-[#0b101b]/90 text-slate-100 transition-transform active:scale-95 hover:border-white/30 cursor-pointer"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>

          {/* Center Speedometer + Phase Shift Timer + Slipstream Draft Meter */}
          <div className="pointer-events-auto flex flex-col items-center gap-2">
            {phaseActive && (
              <div
                className={`flex items-center gap-3 rounded-xl border px-4 py-2 text-xs font-semibold shadow-lg ${
                  hud.phaseShiftTimer <= 2.0
                    ? 'border-amber-400/60 bg-[#1f150b]/94 text-amber-200'
                    : 'border-purple-400/55 bg-[#160e26]/94 text-purple-200'
                }`}
              >
                <Shield
                  className={`h-4 w-4 shrink-0 ${
                    hud.phaseShiftTimer <= 2.0 ? 'text-amber-300' : 'text-purple-300'
                  }`}
                />
                <div className="flex flex-col gap-1 min-w-[160px]">
                  <div className="flex items-center justify-between gap-3">
                    <span>Phase Shift · Ghost Cars</span>
                    <span className="font-mono-tabular text-sm font-bold text-white">
                      {hud.phaseShiftTimer.toFixed(1)}s
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                    <div
                      className={`h-full transition-all duration-75 ${
                        hud.phaseShiftTimer <= 2.0 ? 'bg-amber-400' : 'bg-purple-400'
                      }`}
                      style={{ width: `${phasePct}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {hud.draftCharge > 0.05 && (
              <div className="flex items-center gap-2.5 rounded-lg border border-sky-400/45 bg-[#0b1929]/92 px-3.5 py-1.5 text-xs font-semibold text-sky-200 shadow-md">
                <Wind className="h-3.5 w-3.5 text-sky-300" />
                <span>
                  {hud.draftCharge >= 0.45 ? 'Slingshot Ready · Switch Lane' : 'Drafting'}
                </span>
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-sky-400 transition-all duration-75"
                    style={{ width: `${Math.round(hud.draftCharge * 100)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col items-center rounded-xl border border-white/12 bg-[#0b101b]/90 px-5 py-3 shadow-lg min-w-[225px] sm:min-w-[300px]">
              <div className="flex w-full items-baseline justify-between gap-4">
                <div className="flex items-baseline gap-1.5">
                  <span
                    className={`font-display text-3xl sm:text-4xl font-bold tabular-nums ${
                      hud.isBraking
                        ? 'text-red-400'
                        : phaseActive
                        ? 'text-purple-300'
                        : nitroActive
                        ? 'text-sky-300'
                        : 'text-white'
                    }`}
                  >
                    {hud.speedKmh}
                  </span>
                  <span className="text-xs font-medium text-slate-400">km/h</span>
                  <span className="ml-1 font-mono-tabular text-xs font-semibold text-slate-400">
                    G{hud.gearNumber}
                  </span>
                </div>

                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold ${
                    hud.isAirborne
                      ? 'text-emerald-300'
                      : hud.isBraking
                      ? 'text-red-400'
                      : phaseActive
                      ? 'text-purple-300'
                      : nitroActive
                      ? 'text-sky-300'
                      : 'text-amber-400'
                  }`}
                >
                  {phaseActive ? (
                    <Shield className="h-3.5 w-3.5" />
                  ) : (
                    nitroActive && <Zap className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {hud.isAirborne
                      ? 'Airborne'
                      : hud.isBraking
                      ? 'Braking'
                      : phaseActive
                      ? `Ghost ${hud.phaseShiftTimer.toFixed(1)}s`
                      : nitroActive
                      ? 'Turbo Overdrive'
                      : 'Auto Speedup'}
                  </span>
                </span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all duration-100 ${
                    hud.isBraking
                      ? 'bg-red-500'
                      : nitroActive
                      ? 'bg-sky-400'
                      : 'bg-amber-400'
                  }`}
                  style={{ width: `${Math.max(8, nitroActive ? 100 : speedPct)}%` }}
                />
              </div>

              <div className="mt-2.5 flex w-full items-center justify-between gap-3 text-xs text-slate-400">
                <div className="flex items-center gap-1" aria-label={`Lane ${hud.currentLane + 1} of 4`}>
                  {[0, 1, 2, 3].map((laneIdx) => (
                    <span
                      key={laneIdx}
                      className={`h-1.5 w-4 rounded-xs transition-colors ${
                        hud.currentLane === laneIdx ? 'bg-amber-400' : 'bg-slate-700'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-mono-tabular">
                  {hud.nearMissCount} dodge · {hud.bonusesCollected} bonus
                  {hud.hasGhostActive ? ' · Ghost On' : ''}
                </span>
              </div>
            </div>
          </div>

          <div className="pointer-events-auto">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                engineRef.current?.setBraking(true);
              }}
              onPointerUp={() => engineRef.current?.setBraking(false)}
              onPointerLeave={() => engineRef.current?.setBraking(false)}
              onPointerCancel={() => engineRef.current?.setBraking(false)}
              className={`flex h-12 items-center gap-2 rounded-xl border px-4 sm:px-5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hud.isBraking
                  ? 'border-red-400 bg-red-600 text-white'
                  : 'border-red-500/40 bg-[#1a1014]/90 text-red-200 hover:border-red-400/70'
              }`}
            >
              <OctagonAlert className="h-4 w-4" />
              <span>Hold Brake</span>
            </button>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#090d16]/72 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#0b101b]/95 p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Run Paused</h2>
            <p className="mt-1.5 text-sm text-slate-400 tabular-nums">
              {hud.distanceMeters.toLocaleString()} m · {VEHICLE_PRESETS[hud.vehicleId].name}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 font-display text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={handleStart}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-900/80 px-5 text-sm font-semibold text-slate-200 hover:border-white/30 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart Run</span>
              </button>
              <button
                type="button"
                onClick={handleReturnMenu}
                className="flex h-11 w-full items-center justify-center rounded-xl text-sm font-medium text-slate-400 hover:text-white cursor-pointer"
              >
                Garage & Upgrades
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Summary Overlay */}
      {hud.phase === 'gameover' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#090d16]/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/12 bg-[#0b101b]/95 p-6 sm:p-7 shadow-2xl">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Run Complete
                </h2>
                <div className="mt-0.5 text-xs text-slate-400">
                  {VEHICLE_PRESETS[hud.vehicleId].name} · {hud.districtName}
                </div>
              </div>
              {hud.isNewBest && (
                <span className="text-xs font-semibold text-amber-400">
                  New Best · Ghost Updated
                </span>
              )}
            </div>

            <div className="mt-4 rounded-xl border border-white/10 bg-slate-900/60 p-4 flex items-baseline justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-slate-400">Total Distance Traveled</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-display text-4xl font-bold text-white tabular-nums">
                    {hud.distanceMeters.toLocaleString()}
                  </span>
                  <span className="text-sm font-semibold text-amber-400">meters</span>
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono-tabular text-sm font-bold text-amber-300">
                  +{hud.creditsEarnedThisRun} CR Earned
                </div>
                {hud.bonusDistanceMeters > 0 && (
                  <div className="mt-0.5 font-mono-tabular text-xs text-sky-300">
                    +{hud.bonusDistanceMeters} m bonus
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2.5 text-center">
              <div className="rounded-xl border border-white/10 bg-slate-900/45 p-3">
                <div className="text-[11px] text-slate-400">Top Speed</div>
                <div className="mt-1 font-mono-tabular text-sm font-bold text-white">
                  {hud.topSpeedThisRunKmh} km/h
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/45 p-3">
                <div className="text-[11px] text-slate-400">Near Miss</div>
                <div className="mt-1 font-mono-tabular text-sm font-bold text-white">
                  {hud.nearMissCount}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/45 p-3">
                <div className="text-[11px] text-slate-400">Ramps & Bonus</div>
                <div className="mt-1 font-mono-tabular text-sm font-bold text-sky-300">
                  {hud.bonusesCollected + hud.airtimeJumps}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/45 p-3">
                <div className="text-[11px] text-slate-400">Session Best</div>
                <div className="mt-1 font-mono-tabular text-sm font-bold text-amber-300">
                  {sessionStats.sessionBestDistance.toLocaleString()} m
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleStart}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 font-display text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Drive Again</span>
              </button>
              <button
                type="button"
                onClick={() => setRecordsOpen(true)}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-900/80 px-4 text-sm font-semibold text-slate-200 hover:border-white/30 cursor-pointer whitespace-nowrap"
              >
                <History className="h-4 w-4 text-amber-400" />
                <span>Records</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDockMode('upgrades');
                  handleReturnMenu();
                }}
                className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-900/80 px-4 text-sm font-semibold text-slate-200 hover:border-white/30 cursor-pointer whitespace-nowrap"
              >
                <Wrench className="h-4 w-4 text-amber-400" />
                <span>Upgrades</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Session & All-Time Records Modal */}
      {recordsOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#090d16]/80 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-white/12 bg-[#0b101b] p-6 shadow-2xl max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">
                  Session & Career Records
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Live session totals, credits earned, and recent runs
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecordsOpen(false)}
                aria-label="Close records"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/12 text-slate-300 hover:border-white/25 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-white/10 bg-slate-900/55 p-3">
                <div className="text-xs text-slate-400">Session Runs</div>
                <div className="mt-1 font-mono-tabular text-lg font-bold text-white">
                  {sessionStats.runsCount}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/55 p-3">
                <div className="text-xs text-slate-400">Session Best</div>
                <div className="mt-1 font-mono-tabular text-lg font-bold text-amber-300">
                  {sessionStats.sessionBestDistance.toLocaleString()} m
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/55 p-3">
                <div className="text-xs text-slate-400">Session Top Speed</div>
                <div className="mt-1 font-mono-tabular text-lg font-bold text-sky-300">
                  {sessionStats.sessionTopSpeedKmh} km/h
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/55 p-3">
                <div className="text-xs text-slate-400">All-Time Best</div>
                <div className="mt-1 font-mono-tabular text-lg font-bold text-emerald-300">
                  {sessionStats.allTimeBestDistance.toLocaleString()} m
                </div>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-400 px-1">
              <span>
                Session Total:{' '}
                <strong className="font-mono-tabular text-slate-200">
                  {sessionStats.sessionTotalDistance.toLocaleString()} m
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Dodges:{' '}
                <strong className="font-mono-tabular text-slate-200">
                  {sessionStats.sessionTotalNearMisses}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Bonuses:{' '}
                <strong className="font-mono-tabular text-slate-200">
                  {sessionStats.sessionTotalBonuses}
                </strong>
              </span>
            </div>

            <div className="mt-4 flex-1 overflow-y-auto rounded-xl border border-white/10 bg-slate-900/35">
              {sessionStats.recentRuns.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-400">
                  No completed runs recorded yet. Hit Start Driving to log your first run.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-slate-900/80 text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Vehicle</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Distance</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Top Speed</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Dodges</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Credits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {sessionStats.recentRuns.map((r) => (
                      <tr key={r.id} className="hover:bg-white/[0.03]">
                        <td className="px-4 py-2.5 font-medium text-slate-200">
                          <span className="inline-flex items-center gap-1.5">
                            {r.category === 'bike' ? (
                              <Bike className="h-3.5 w-3.5 text-slate-400" />
                            ) : (
                              <Car className="h-3.5 w-3.5 text-slate-400" />
                            )}
                            <span>{r.vehicleName}</span>
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-tabular font-semibold text-amber-300">
                          {r.distanceMeters.toLocaleString()} m
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-tabular text-slate-200">
                          {r.topSpeedKmh} km/h
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-tabular text-slate-300">
                          {r.nearMissCount}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-tabular text-emerald-300">
                          +{r.creditsEarned ?? 0} CR
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleClearRecords}
                className="flex h-10 items-center gap-1.5 rounded-lg border border-red-500/30 px-3.5 text-xs font-medium text-red-300 hover:bg-red-500/10 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Reset Records</span>
              </button>
              <button
                type="button"
                onClick={() => setRecordsOpen(false)}
                className="flex h-10 items-center justify-center rounded-lg bg-slate-800 px-5 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
