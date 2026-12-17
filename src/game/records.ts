import { GarageSaveData, GhostSample, RunRecord, SessionStats } from './types';

const STORAGE_ALLTIME_BEST_KEY = 'metro_sprint_best_distance_m';
const STORAGE_ALLTIME_SPEED_KEY = 'metro_sprint_best_speed_kmh';
const STORAGE_HISTORY_KEY = 'metro_sprint_run_history_v1';
const STORAGE_GARAGE_KEY = 'metro_sprint_garage_v1';
const STORAGE_GHOST_KEY = 'metro_sprint_best_ghost_v1';
const MAX_STORED_RUNS = 20;

export function createDefaultGarageData(): GarageSaveData {
  return {
    credits: 180, // Starter credits so players can immediately customize or upgrade
    upgrades: {
      engine: 0,
      brakes: 0,
      nitro: 0,
    },
    unlockedPaints: ['stock'],
    unlockedRims: ['alloy'],
    unlockedUnderglows: ['stock'],
    equippedLivery: {
      paintId: 'stock',
      rimId: 'alloy',
      underglowId: 'stock',
    },
  };
}

export function loadGarageData(): GarageSaveData {
  const def = createDefaultGarageData();
  try {
    const raw = localStorage.getItem(STORAGE_GARAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<GarageSaveData>;
    return {
      credits: typeof parsed.credits === 'number' ? Math.max(0, parsed.credits) : def.credits,
      upgrades: {
        engine: parsed.upgrades?.engine ?? 0,
        brakes: parsed.upgrades?.brakes ?? 0,
        nitro: parsed.upgrades?.nitro ?? 0,
      },
      unlockedPaints: Array.isArray(parsed.unlockedPaints)
        ? parsed.unlockedPaints
        : def.unlockedPaints,
      unlockedRims: Array.isArray(parsed.unlockedRims)
        ? parsed.unlockedRims
        : def.unlockedRims,
      unlockedUnderglows: Array.isArray(parsed.unlockedUnderglows)
        ? parsed.unlockedUnderglows
        : def.unlockedUnderglows,
      equippedLivery: {
        paintId: parsed.equippedLivery?.paintId ?? 'stock',
        rimId: parsed.equippedLivery?.rimId ?? 'alloy',
        underglowId: parsed.equippedLivery?.underglowId ?? 'stock',
      },
    };
  } catch {
    return def;
  }
}

export function saveGarageData(data: GarageSaveData): void {
  try {
    localStorage.setItem(STORAGE_GARAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors
  }
}

export function loadBestGhost(): GhostSample[] {
  try {
    const raw = localStorage.getItem(STORAGE_GHOST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBestGhost(samples: GhostSample[]): void {
  try {
    localStorage.setItem(STORAGE_GHOST_KEY, JSON.stringify(samples));
  } catch {
    // Ignore storage errors
  }
}

export function loadInitialSessionStats(): SessionStats {
  let allTimeBestDistance = 0;
  let allTimeTopSpeedKmh = 0;
  let recentRuns: RunRecord[] = [];

  try {
    allTimeBestDistance = Math.max(
      0,
      parseInt(localStorage.getItem(STORAGE_ALLTIME_BEST_KEY) || '0', 10) || 0
    );
    allTimeTopSpeedKmh = Math.max(
      0,
      parseInt(localStorage.getItem(STORAGE_ALLTIME_SPEED_KEY) || '0', 10) || 0
    );
    const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        recentRuns = parsed.slice(0, MAX_STORED_RUNS);
      }
    }
  } catch {
    // Ignore storage errors
  }

  return {
    runsCount: 0,
    sessionBestDistance: 0,
    sessionTopSpeedKmh: 0,
    sessionTotalDistance: 0,
    sessionTotalBonuses: 0,
    sessionTotalNearMisses: 0,
    allTimeBestDistance,
    allTimeTopSpeedKmh,
    recentRuns,
  };
}

export function recordCompletedRun(
  prev: SessionStats,
  run: RunRecord
): SessionStats {
  const nextAllTimeBest = Math.max(prev.allTimeBestDistance, run.distanceMeters);
  const nextAllTimeSpeed = Math.max(prev.allTimeTopSpeedKmh, run.topSpeedKmh);
  const nextRecentRuns = [run, ...prev.recentRuns].slice(0, MAX_STORED_RUNS);

  try {
    localStorage.setItem(STORAGE_ALLTIME_BEST_KEY, String(nextAllTimeBest));
    localStorage.setItem(STORAGE_ALLTIME_SPEED_KEY, String(nextAllTimeSpeed));
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(nextRecentRuns));
  } catch {
    // Ignore storage errors
  }

  return {
    runsCount: prev.runsCount + 1,
    sessionBestDistance: Math.max(prev.sessionBestDistance, run.distanceMeters),
    sessionTopSpeedKmh: Math.max(prev.sessionTopSpeedKmh, run.topSpeedKmh),
    sessionTotalDistance: prev.sessionTotalDistance + run.distanceMeters,
    sessionTotalBonuses: prev.sessionTotalBonuses + run.bonusesCollected,
    sessionTotalNearMisses: prev.sessionTotalNearMisses + run.nearMissCount,
    allTimeBestDistance: nextAllTimeBest,
    allTimeTopSpeedKmh: nextAllTimeSpeed,
    recentRuns: nextRecentRuns,
  };
}

export function clearAllRecords(): SessionStats {
  try {
    localStorage.removeItem(STORAGE_ALLTIME_BEST_KEY);
    localStorage.removeItem(STORAGE_ALLTIME_SPEED_KEY);
    localStorage.removeItem(STORAGE_HISTORY_KEY);
    localStorage.removeItem(STORAGE_GHOST_KEY);
  } catch {
    // Ignore storage errors
  }
  return {
    runsCount: 0,
    sessionBestDistance: 0,
    sessionTopSpeedKmh: 0,
    sessionTotalDistance: 0,
    sessionTotalBonuses: 0,
    sessionTotalNearMisses: 0,
    allTimeBestDistance: 0,
    allTimeTopSpeedKmh: 0,
    recentRuns: [],
  };
}
