import { ArenaId, GameMode, HighScores } from '../types/game';

const SCORES_KEY = 'alas_canasta_highscores_v1';
const PREFS_KEY = 'alas_canasta_prefs_v1';

const DEFAULT_SCORES: HighScores = {
  arcade: 0,
  survival: 0,
  bestStreak: 0,
  totalBaskets: 0,
  totalSwishes: 0,
  totalCriticals: 0,
};

export interface PlayerPrefs {
  arenaId: ArenaId;
  mode: GameMode;
  muted: boolean;
}

const DEFAULT_PREFS: PlayerPrefs = {
  arenaId: 'shiganshina',
  mode: 'ARCADE',
  muted: false,
};

export function loadHighScores(): HighScores {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return { ...DEFAULT_SCORES };
    const parsed = JSON.parse(raw) as Partial<HighScores>;
    return { ...DEFAULT_SCORES, ...parsed };
  } catch {
    return { ...DEFAULT_SCORES };
  }
}

export function saveHighScores(scores: HighScores): void {
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(scores));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPrefs(): PlayerPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<PlayerPrefs>;
    return { ...DEFAULT_PREFS, ...parsed };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(prefs: PlayerPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
