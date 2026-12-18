import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Heart,
  Pause,
  Play,
  RotateCcw,
  Target,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { BasketballCanvas } from './components/BasketballCanvas';
import {
  OfflineIndicator,
  PWAInstallButton,
} from './components/PWAInstallButton';
import { ARENAS, CREST_EMBLEM_URL } from './constants/arenas';
import {
  ArenaId,
  GameMode,
  GameState,
  HighScores,
  HudSnapshot,
  ShotResultEvent,
} from './types/game';
import { soundEngine } from './utils/sound';
import {
  loadHighScores,
  loadPrefs,
  saveHighScores,
  savePrefs,
} from './utils/storage';

type MenuTab = 'play' | 'arenas' | 'rules' | 'records';

export default function App() {
  const initialPrefs = useRef(loadPrefs());
  const [selectedArenaId, setSelectedArenaId] = useState<ArenaId>(
    initialPrefs.current.arenaId
  );
  const [mode, setMode] = useState<GameMode>(initialPrefs.current.mode);
  const [muted, setMuted] = useState<boolean>(initialPrefs.current.muted);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [activeTab, setActiveTab] = useState<MenuTab>('play');
  const [runId, setRunId] = useState<number>(1);
  const [highScores, setHighScores] = useState<HighScores>(() =>
    loadHighScores()
  );
  const highScoresRef = useRef<HighScores>(highScores);
  highScoresRef.current = highScores;

  const [hud, setHud] = useState<HudSnapshot>({
    score: 0,
    timeLeft: 60,
    lives: 3,
    streak: 0,
    wave: 1,
    wind: 0,
    odmReady: true,
    titanActive: false,
  });

  const [lastShotNotice, setLastShotNotice] = useState<string>('');
  const [finalStats, setFinalStats] = useState<{
    score: number;
    bestStreak: number;
    swishes: number;
    criticals: number;
    shotsTaken: number;
    shotsMade: number;
    wave: number;
    isNewRecord: boolean;
  } | null>(null);

  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const arena =
    ARENAS.find((a) => a.id === selectedArenaId) ?? ARENAS[0];

  useEffect(() => {
    soundEngine.setMuted(muted);
    savePrefs({ arenaId: selectedArenaId, mode, muted });
  }, [selectedArenaId, mode, muted]);

  const handleStartGame = useCallback(() => {
    setFinalStats(null);
    setLastShotNotice('');
    setRunId((n) => n + 1);
    setGameState('PLAYING');
  }, []);

  const handleRestart = useCallback(() => {
    setFinalStats(null);
    setLastShotNotice('');
    setRunId((n) => n + 1);
    setGameState('PLAYING');
  }, []);

  const handleReturnToMenu = useCallback((tab: MenuTab = 'play') => {
    setActiveTab(tab);
    setGameState('TITLE_MENU');
  }, []);

  const handleTogglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev === 'PLAYING') return 'PAUSED';
      if (prev === 'PAUSED') return 'PLAYING';
      return prev;
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (gameState === 'PLAYING' || gameState === 'PAUSED') {
          handleTogglePause();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gameState, handleTogglePause]);

  const handleShotResult = useCallback((event: ShotResultEvent) => {
    if (!event.scored) {
      setLastShotNotice('Tiro fallado');
      return;
    }
    if (event.isCritical) {
      setLastShotNotice(`Impacto crítico · +${event.points} pts`);
    } else if (event.isSwish) {
      setLastShotNotice(`Tiro limpio · +${event.points} pts`);
    } else if (event.isBank) {
      setLastShotNotice(`Con tablero · +${event.points} pts`);
    } else {
      setLastShotNotice(`Canasta · +${event.points} pts`);
    }
  }, []);

  const handleGameOver = useCallback(
    (stats: {
      score: number;
      bestStreak: number;
      swishes: number;
      criticals: number;
      shotsTaken: number;
      shotsMade: number;
      wave: number;
    }) => {
      const prev = highScoresRef.current;
      const prevModeBest = mode === 'ARCADE' ? prev.arcade : prev.survival;
      const isNewRecord = stats.score > prevModeBest;

      const updated: HighScores = {
        arcade:
          mode === 'ARCADE'
            ? Math.max(prev.arcade, stats.score)
            : prev.arcade,
        survival:
          mode === 'SURVIVAL'
            ? Math.max(prev.survival, stats.score)
            : prev.survival,
        bestStreak: Math.max(prev.bestStreak, stats.bestStreak),
        totalBaskets: prev.totalBaskets + stats.shotsMade,
        totalSwishes: prev.totalSwishes + stats.swishes,
        totalCriticals: prev.totalCriticals + stats.criticals,
      };
      saveHighScores(updated);
      setHighScores(updated);
      setFinalStats({ ...stats, isNewRecord });
      setGameState('GAME_OVER');
    },
    [mode]
  );

  const handleImageError = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  const renderNavAction = (tab: MenuTab, label: string) => {
    const isActive = gameState === 'TITLE_MENU' && activeTab === tab;
    return (
      <button
        type="button"
        onClick={() => handleReturnToMenu(tab)}
        className={`whitespace-nowrap shrink-0 text-sm font-medium transition-colors pb-1 border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7D5B] ${
          isActive
            ? 'text-[#F1EDE4] border-[#2E7D5B]'
            : 'text-[#A0A7B4] border-transparent hover:text-[#F1EDE4]'
        }`}
      >
        {label}
      </button>
    );
  };

  const windDirectionLabel =
    Math.abs(hud.wind) < 6
      ? 'Calma'
      : hud.wind > 0
      ? `Favor +${hud.wind}`
      : `Contra ${hud.wind}`;

  return (
    <div className="min-h-screen bg-[#0E1015] text-[#F1EDE4] flex flex-col">
      {/* Top Bar: strict 3-zone contract (hidden on small mobile screens during active play for max viewport) */}
      <header
        className={`${
          gameState === 'TITLE_MENU' ? 'block' : 'hidden sm:block'
        } border-b border-white/10 bg-[#12151C]`}
      >
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => handleReturnToMenu('play')}
            className="font-display text-xl font-bold tracking-wide text-[#F1EDE4] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7D5B]"
          >
            Alas de la Canasta
          </button>

          {/* Zone 2: 4 concise single-line navigation links */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-7"
          >
            {renderNavAction('play', 'Campo')}
            {renderNavAction('arenas', 'Escenarios')}
            {renderNavAction('rules', 'Reglas')}
            {renderNavAction('records', 'Récords')}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {gameState === 'TITLE_MENU' ? (
              <button
                type="button"
                onClick={handleStartGame}
                className="px-5 py-2.5 text-sm font-semibold bg-[#2E7D5B] hover:bg-[#25664A] text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
              >
                Iniciar Partida
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRestart}
                className="px-5 py-2.5 text-sm font-semibold bg-[#252A34] hover:bg-[#313845] border border-white/15 text-[#F1EDE4] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7D5B]"
              >
                Reiniciar
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      {gameState === 'TITLE_MENU' ? (
        <main className="flex-1 max-w-[1280px] w-full mx-auto px-6 py-8 md:py-10 flex flex-col gap-10">
          {/* Mobile secondary nav */}
          <div className="flex md:hidden items-center justify-between gap-4 border-b border-white/10 pb-3 overflow-x-auto">
            {renderNavAction('play', 'Campo')}
            {renderNavAction('arenas', 'Escenarios')}
            {renderNavAction('rules', 'Reglas')}
            {renderNavAction('records', 'Récords')}
          </div>

          {activeTab === 'play' && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Left Column: Mission Brief & Mode Selector */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-8 bg-[#161922] border border-white/10 rounded-xl p-7">
                <div className="flex flex-col gap-5">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-lg overflow-hidden border border-white/15 bg-[#1F2430] shrink-0 flex items-center justify-center">
                      {!failedImages['crest'] ? (
                        <img
                          src={CREST_EMBLEM_URL}
                          alt="Emblema de Alas de la Canasta"
                          referrerPolicy="no-referrer"
                          onError={() => handleImageError('crest')}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Trophy className="w-6 h-6 text-[#2E7D5B]" />
                      )}
                    </div>
                    <div className="text-xs font-medium text-[#A0A7B4]">
                      <span>{arena.name}</span>
                      <span className="mx-2" aria-hidden="true">·</span>
                      <span>{arena.location}</span>
                    </div>
                  </div>

                  <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#F1EDE4] leading-[1.08] [text-wrap:balance]">
                    Domina el aro sobre las murallas
                  </h1>

                  <p className="text-[15px] leading-relaxed text-[#B6BCC8]">
                    Apunta con cables de maniobra, corrige tu trayectoria en pleno
                    vuelo con propulsión ODM y supera el bloqueo del Titán para
                    golpear el punto crítico del tablero.
                  </p>
                </div>

                <div className="flex flex-col gap-6 pt-4 border-t border-white/10">
                  <div className="flex flex-col gap-2.5">
                    <span className="text-xs font-medium text-[#A0A7B4]">
                      Modo de juego
                    </span>
                    <div className="grid grid-cols-2 gap-2 p-1 bg-[#0E1015] border border-white/10 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setMode('ARCADE')}
                        className={`px-3 py-2.5 text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          mode === 'ARCADE'
                            ? 'bg-[#2E7D5B] text-white'
                            : 'text-[#A0A7B4] hover:text-[#F1EDE4]'
                        }`}
                      >
                        Asalto 60s
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode('SURVIVAL')}
                        className={`px-3 py-2.5 text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          mode === 'SURVIVAL'
                            ? 'bg-[#D63A2F] text-white'
                            : 'text-[#A0A7B4] hover:text-[#F1EDE4]'
                        }`}
                      >
                        Supervivencia
                      </button>
                    </div>
                    <p className="text-xs text-[#A0A7B4]">
                      {mode === 'ARCADE'
                        ? 'Consigue la máxima puntuación en 60 segundos. Los tiros limpios añaden tiempo extra.'
                        : 'Tres vidas disponibles. Cada fallo resta una vida mientras las oleadas de titanes escalan.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleStartGame}
                      className="flex-1 min-w-[160px] px-6 py-3.5 text-base font-semibold bg-[#2E7D5B] hover:bg-[#25664A] text-white rounded-lg transition-colors flex items-center justify-center gap-2.5 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Iniciar Partida
                    </button>
                    <PWAInstallButton />
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
                      className="px-4 py-3.5 bg-[#1F2430] hover:bg-[#2A303E] border border-white/10 rounded-lg text-[#F1EDE4] transition-colors cursor-pointer"
                    >
                      {muted ? (
                        <VolumeX className="w-5 h-5" />
                      ) : (
                        <Volume2 className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column: Featured Arena Visual */}
              <div className="lg:col-span-7 relative rounded-xl overflow-hidden border border-white/10 bg-[#161922] min-h-[340px] flex flex-col justify-end">
                {!failedImages[arena.id] ? (
                  <img
                    src={arena.imageUrl}
                    alt={arena.name}
                    referrerPolicy="no-referrer"
                    onError={() => handleImageError(arena.id)}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#1C212C] to-[#0E1015] flex items-center justify-center">
                    <Target className="w-16 h-16 text-[#2E7D5B]/50" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0E1015] via-[#0E1015]/45 to-transparent" />

                <div className="relative p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="flex flex-col gap-1.5 max-w-lg">
                    <span className="text-xs font-medium text-[#D0D5DF]">
                      Escenario activo · {arena.windLabel}
                    </span>
                    <h2 className="font-display text-2xl font-bold text-white">
                      {arena.name}
                    </h2>
                    <p className="text-sm text-[#D0D5DF] leading-relaxed">
                      {arena.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('arenas')}
                    className="px-4 py-2 text-sm font-medium bg-[#161922]/90 hover:bg-[#232834] border border-white/15 text-[#F1EDE4] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Cambiar Escenario
                  </button>
                </div>
              </div>
            </section>
          )}

          {activeTab === 'arenas' && (
            <section className="flex flex-col gap-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-bold text-[#F1EDE4]">
                    Escenarios de Muralla
                  </h1>
                  <p className="text-sm text-[#A0A7B4] mt-1">
                    Cada sector presenta condiciones de viento únicas y un
                    titán vigilando el aro.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleStartGame}
                  className="px-5 py-2.5 text-sm font-semibold bg-[#2E7D5B] hover:bg-[#25664A] text-white rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
                >
                  Jugar en {arena.name}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
                {ARENAS.map((item) => {
                  const isSelected = item.id === selectedArenaId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedArenaId(item.id)}
                      className={`text-left rounded-xl overflow-hidden border transition-colors flex flex-col bg-[#161922] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7D5B] ${
                        isSelected
                          ? 'border-[#2E7D5B]'
                          : 'border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="relative aspect-video w-full bg-[#0E1015] overflow-hidden">
                        {!failedImages[item.id] ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            onError={() => handleImageError(item.id)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#A0A7B4]">
                            {item.name}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-[#161922] via-transparent to-transparent" />
                      </div>
                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div className="flex flex-col gap-1.5">
                          <div className="text-xs text-[#A0A7B4]">
                            <span>{item.location}</span>
                            <span className="mx-2" aria-hidden="true">·</span>
                            <span>{item.windLabel}</span>
                          </div>
                          <h3 className="font-display text-xl font-bold text-[#F1EDE4]">
                            {item.name}
                          </h3>
                          <p className="text-sm text-[#B6BCC8] leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                        <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs font-medium">
                          <span className="text-[#A0A7B4]">
                            Defensor: {item.titanName}
                          </span>
                          <span
                            className={
                              isSelected ? 'text-[#34D399]' : 'text-[#A0A7B4]'
                            }
                          >
                            {isSelected ? 'Seleccionado' : 'Elegir'}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {activeTab === 'rules' && (
            <section className="flex flex-col gap-6">
              <div>
                <h1 className="font-display text-3xl font-bold text-[#F1EDE4]">
                  Manual de Tiro y Maniobras
                </h1>
                <p className="text-sm text-[#A0A7B4] mt-1">
                  Domina el sistema de cables y maximiza tu puntuación en cada
                  oleada.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-[#161922] border border-white/10 rounded-xl p-6 flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#34D399]">
                    01. Tiro con Cables
                  </span>
                  <h2 className="font-display text-xl font-bold text-[#F1EDE4]">
                    Apunta y suelta
                  </h2>
                  <p className="text-sm text-[#B6BCC8] leading-relaxed">
                    Haz clic y arrastra hacia atrás desde cualquier punto de la
                    cancha para tensar los cables ODM. La línea punteada muestra
                    la parábola real incluyendo la fuerza del viento.
                  </p>
                </div>

                <div className="bg-[#161922] border border-white/10 rounded-xl p-6 flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#38BDF8]">
                    02. Propulsión en el Aire
                  </span>
                  <h2 className="font-display text-xl font-bold text-[#F1EDE4]">
                    Impulso ODM
                  </h2>
                  <p className="text-sm text-[#B6BCC8] leading-relaxed">
                    Cada lanzamiento incluye una carga de gas. Mientras el balón
                    está en el aire, haz clic o pulsa la barra espaciadora para
                    engancharte y redirigir el balón directo al aro.
                  </p>
                </div>

                <div className="bg-[#161922] border border-white/10 rounded-xl p-6 flex flex-col gap-2">
                  <span className="text-xs font-medium text-[#FACC15]">
                    03. Punto Crítico y Titanes
                  </span>
                  <h2 className="font-display text-xl font-bold text-[#F1EDE4]">
                    Golpe en el tablero
                  </h2>
                  <p className="text-sm text-[#B6BCC8] leading-relaxed">
                    A partir de la oleada 2, un Titán bloqueará el aro con su
                    mano. Rebota el balón en la zona verde luminosa del tablero
                    antes de encestar para lograr un Impacto Crítico (+4 extra).
                  </p>
                </div>
              </div>
            </section>
          )}

          {activeTab === 'records' && (
            <section className="flex flex-col gap-6">
              <div>
                <h1 className="font-display text-3xl font-bold text-[#F1EDE4]">
                  Registro de Mejores Marcas
                </h1>
                <p className="text-sm text-[#A0A7B4] mt-1">
                  Estadísticas guardadas localmente en este dispositivo.
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 gap-5">
                <div className="bg-[#161922] border border-white/10 rounded-xl p-6 flex flex-col gap-1">
                  <span className="text-xs text-[#A0A7B4]">
                    Récord Asalto 60s
                  </span>
                  <span className="font-mono tabular-nums text-3xl font-bold text-[#F1EDE4]">
                    {highScores.arcade} pts
                  </span>
                </div>
                <div className="bg-[#161922] border border-white/10 rounded-xl p-6 flex flex-col gap-1">
                  <span className="text-xs text-[#A0A7B4]">
                    Récord Supervivencia
                  </span>
                  <span className="font-mono tabular-nums text-3xl font-bold text-[#F1EDE4]">
                    {highScores.survival} pts
                  </span>
                </div>
                <div className="bg-[#161922] border border-white/10 rounded-xl p-6 flex flex-col gap-1">
                  <span className="text-xs text-[#A0A7B4]">Mejor Racha</span>
                  <span className="font-mono tabular-nums text-3xl font-bold text-[#FACC15]">
                    x{highScores.bestStreak}
                  </span>
                </div>
                <div className="bg-[#161922] border border-white/10 rounded-xl p-6 flex flex-col gap-1">
                  <span className="text-xs text-[#A0A7B4]">
                    Canastas Totales
                  </span>
                  <span className="font-mono tabular-nums text-3xl font-bold text-[#F1EDE4]">
                    {highScores.totalBaskets}
                  </span>
                </div>
                <div className="bg-[#161922] border border-white/10 rounded-xl p-6 flex flex-col gap-1">
                  <span className="text-xs text-[#A0A7B4]">Tiros Limpios</span>
                  <span className="font-mono tabular-nums text-3xl font-bold text-[#34D399]">
                    {highScores.totalSwishes}
                  </span>
                </div>
                <div className="bg-[#161922] border border-white/10 rounded-xl p-6 flex flex-col gap-1">
                  <span className="text-xs text-[#A0A7B4]">
                    Impactos Críticos
                  </span>
                  <span className="font-mono tabular-nums text-3xl font-bold text-[#FACC15]">
                    {highScores.totalCriticals}
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* Bottom Summary Strip below main content (4-column KPI strip) */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-white/10">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-[#A0A7B4]">Récord Asalto</span>
              <span className="font-mono tabular-nums text-xl font-bold text-[#F1EDE4]">
                {highScores.arcade} pts
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-[#A0A7B4]">
                Récord Supervivencia
              </span>
              <span className="font-mono tabular-nums text-xl font-bold text-[#F1EDE4]">
                {highScores.survival} pts
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-[#A0A7B4]">Racha Máxima</span>
              <span className="font-mono tabular-nums text-xl font-bold text-[#FACC15]">
                x{highScores.bestStreak}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-[#A0A7B4]">Tiros Limpios</span>
              <span className="font-mono tabular-nums text-xl font-bold text-[#34D399]">
                {highScores.totalSwishes}
              </span>
            </div>
          </section>
        </main>
      ) : (
        /* Active Play View */
        <main className="flex-1 max-w-[1280px] w-full mx-auto px-2 sm:px-6 py-2 sm:py-4 flex flex-col justify-center sm:justify-start gap-2.5 sm:gap-3">
          {/* Unobtrusive Single-Row HUD above the Canvas */}
          <div className="bg-[#161922] border border-white/10 rounded-xl px-3 sm:px-5 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center flex-wrap gap-5 sm:gap-7">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#FACC15]" />
                <span className="text-xs text-[#A0A7B4]">Puntos</span>
                <span className="font-mono tabular-nums text-xl font-bold text-[#F1EDE4]">
                  {hud.score}
                </span>
              </div>

              {mode === 'ARCADE' ? (
                <div className="flex items-center gap-2">
                  <Timer
                    className={`w-4 h-4 ${
                      hud.timeLeft <= 10 ? 'text-[#EF4444]' : 'text-[#A0A7B4]'
                    }`}
                  />
                  <span className="text-xs text-[#A0A7B4]">Tiempo</span>
                  <span
                    className={`font-mono tabular-nums text-xl font-bold ${
                      hud.timeLeft <= 10 ? 'text-[#EF4444]' : 'text-[#F1EDE4]'
                    }`}
                  >
                    {hud.timeLeft}s
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-[#EF4444]" />
                  <span className="text-xs text-[#A0A7B4]">Vidas</span>
                  <span className="font-mono tabular-nums text-xl font-bold text-[#F1EDE4]">
                    {hud.lives}/3
                  </span>
                </div>
              )}

              <div className="hidden sm:flex items-center gap-2 text-xs text-[#A0A7B4]">
                <span>Oleada</span>
                <span className="font-mono tabular-nums text-sm font-bold text-[#F1EDE4]">
                  {hud.wave}
                </span>
                <span aria-hidden="true">·</span>
                <span>Racha</span>
                <span className="font-mono tabular-nums text-sm font-bold text-[#34D399]">
                  x{hud.streak}
                </span>
              </div>

              <div className="hidden md:flex items-center gap-1.5 text-xs text-[#A0A7B4]">
                <Wind className="w-3.5 h-3.5" />
                <span className="font-mono tabular-nums">
                  {windDirectionLabel}
                </span>
              </div>

              <div className="hidden sm:flex items-center gap-1.5 text-xs">
                <Zap
                  className={`w-3.5 h-3.5 ${
                    hud.odmReady ? 'text-[#38BDF8]' : 'text-[#64748B]'
                  }`}
                />
                <span
                  className={
                    hud.odmReady ? 'text-[#38BDF8] font-medium' : 'text-[#64748B]'
                  }
                >
                  {hud.odmReady ? 'Impulso ODM listo' : 'Recargando ODM'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              {lastShotNotice && (
                <span className="hidden lg:inline text-xs text-[#D0D5DF] mr-2">
                  {lastShotNotice}
                </span>
              )}
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
                className="p-2 rounded-lg bg-[#1F2430] hover:bg-[#2A303E] border border-white/10 text-[#F1EDE4] transition-colors cursor-pointer"
              >
                {muted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={handleTogglePause}
                aria-label={gameState === 'PAUSED' ? 'Reanudar' : 'Pausar'}
                className="px-3 py-2 rounded-lg bg-[#1F2430] hover:bg-[#2A303E] border border-white/10 text-[#F1EDE4] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {gameState === 'PAUSED' ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Reanudar
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Pausar
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Interactive 16:9 Game Canvas Container */}
          <div className="relative w-full aspect-video max-h-[calc(100vh-165px)] mx-auto rounded-lg sm:rounded-xl overflow-hidden border border-white/15 bg-[#12151B]">
            <BasketballCanvas
              gameState={gameState}
              mode={mode}
              arena={arena}
              runId={runId}
              onHudUpdate={setHud}
              onShotResult={handleShotResult}
              onGameOver={handleGameOver}
            />
          </div>

          {/* Mobile Thumb Control & Telemetry Strip */}
          <div className="flex sm:hidden items-center justify-between gap-3 bg-[#161922] border border-white/10 rounded-xl px-3 py-2.5">
            <div className="flex flex-col gap-0.5 text-xs text-[#A0A7B4]">
              <div className="flex items-center gap-2">
                <span>Oleada {hud.wave}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#34D399] font-semibold">
                  Racha x{hud.streak}
                </span>
              </div>
              <span className="font-mono tabular-nums text-[11px]">
                Viento: {windDirectionLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('aot-odm-boost'))}
              disabled={!hud.odmReady}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
                hud.odmReady
                  ? 'bg-[#2E7D5B] active:bg-[#25664A] text-white'
                  : 'bg-[#1F2430] text-[#64748B] border border-white/10'
              }`}
            >
              <Zap className="w-4 h-4" />
              Impulso ODM
            </button>
          </div>

          {/* Pause Overlay (viewport-level so it never clips on mobile) */}
          {gameState === 'PAUSED' && (
            <div className="fixed inset-0 z-40 bg-[#0E1015]/85 flex items-center justify-center p-5">
              <div className="w-full max-w-sm bg-[#161922] border border-white/15 rounded-xl p-6 sm:p-7 flex flex-col gap-5 text-center">
                <div className="flex flex-col gap-1">
                  <h2 className="font-display text-3xl font-bold text-[#F1EDE4]">
                    Partida en Pausa
                  </h2>
                  <p className="text-sm text-[#A0A7B4]">
                    {arena.name} ·{' '}
                    {mode === 'ARCADE' ? 'Asalto 60s' : 'Supervivencia'}
                  </p>
                </div>
                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="w-full py-3 px-4 bg-[#2E7D5B] hover:bg-[#25664A] text-white font-semibold text-sm rounded-lg transition-colors cursor-pointer"
                  >
                    Reanudar
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="w-full py-3 px-4 bg-[#1F2430] hover:bg-[#2A303E] border border-white/10 text-[#F1EDE4] font-semibold text-sm rounded-lg transition-colors cursor-pointer"
                  >
                    Reiniciar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReturnToMenu('play')}
                    className="w-full py-2.5 px-4 text-[#A0A7B4] hover:text-[#F1EDE4] text-sm font-medium transition-colors cursor-pointer"
                  >
                    Volver al Menú
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Game Over Modal (viewport-level so it never clips on mobile) */}
          {gameState === 'GAME_OVER' && finalStats && (
            <div className="fixed inset-0 z-40 bg-[#0E1015]/88 flex items-center justify-center p-4 sm:p-6">
              <div className="w-full max-w-md bg-[#161922] border border-white/15 rounded-xl p-6 sm:p-7 flex flex-col gap-6">
                  <div className="flex flex-col gap-1 text-center">
                    {finalStats.isNewRecord && (
                      <span className="text-xs font-semibold text-[#FACC15]">
                        Nuevo récord personal
                      </span>
                    )}
                    <h2 className="font-display text-3xl font-bold text-[#F1EDE4]">
                      Fin de la Expedición
                    </h2>
                    <p className="text-sm text-[#A0A7B4]">
                      {arena.name} · Oleada {finalStats.wave}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 bg-[#0E1015] border border-white/10 rounded-lg p-4">
                    <div className="flex flex-col">
                      <span className="text-xs text-[#A0A7B4]">Puntuación</span>
                      <span className="font-mono tabular-nums text-2xl font-bold text-[#F1EDE4]">
                        {finalStats.score}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs text-[#A0A7B4]">Mejor Racha</span>
                      <span className="font-mono tabular-nums text-2xl font-bold text-[#FACC15]">
                        x{finalStats.bestStreak}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs text-[#A0A7B4]">Tiros Limpios</span>
                      <span className="font-mono tabular-nums text-lg font-bold text-[#34D399]">
                        {finalStats.swishes}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs text-[#A0A7B4]">Críticos / Precisión</span>
                      <span className="font-mono tabular-nums text-lg font-bold text-[#F1EDE4]">
                        {finalStats.criticals} ·{' '}
                        {finalStats.shotsTaken > 0
                          ? Math.round(
                              (finalStats.shotsMade / finalStats.shotsTaken) *
                                100
                            )
                          : 0}
                        %
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="flex-1 py-3 px-5 bg-[#2E7D5B] hover:bg-[#25664A] text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Jugar de Nuevo
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReturnToMenu('play')}
                      className="py-3 px-5 bg-[#1F2430] hover:bg-[#2A303E] border border-white/10 text-[#F1EDE4] font-semibold text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Menú Principal
                    </button>
                  </div>
                </div>
              </div>
          )}
        </main>
      )}
      <OfflineIndicator />
    </div>
  );
}
