export type GameMode = 'ARCADE' | 'SURVIVAL';

export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type ArenaId = 'shiganshina' | 'forest' | 'night_wall';

export interface ArenaConfig {
  id: ArenaId;
  name: string;
  location: string;
  description: string;
  imageUrl: string;
  windBase: number; // horizontal acceleration factor
  windLabel: string;
  accentHex: string;
  titanName: string;
}

export interface HighScores {
  arcade: number;
  survival: number;
  bestStreak: number;
  totalBaskets: number;
  totalSwishes: number;
  totalCriticals: number;
}

export interface ShotResultEvent {
  scored: boolean;
  points: number;
  isSwish: boolean;
  isCritical: boolean;
  isBank: boolean;
  streak: number;
  bonusTime: number;
}

export interface HudSnapshot {
  score: number;
  timeLeft: number;
  lives: number;
  streak: number;
  wave: number;
  wind: number;
  odmReady: boolean;
  titanActive: boolean;
}
