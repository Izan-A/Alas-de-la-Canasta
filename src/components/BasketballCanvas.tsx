import React, { useEffect, useRef } from 'react';
import {
  ArenaConfig,
  GameMode,
  GameState,
  HudSnapshot,
  ShotResultEvent,
} from '../types/game';
import { soundEngine } from '../utils/sound';

interface BasketballCanvasProps {
  gameState: GameState;
  mode: GameMode;
  arena: ArenaConfig;
  runId: number;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onShotResult: (event: ShotResultEvent) => void;
  onGameOver: (finalStats: {
    score: number;
    bestStreak: number;
    swishes: number;
    criticals: number;
    shotsTaken: number;
    shotsMade: number;
    wave: number;
  }) => void;
}

const VIEW_W = 1280;
const VIEW_H = 720;
const FLOOR_Y = 642;
const GRAVITY = 1080;
const BALL_RADIUS = 22;
const MAX_PULL = 175;
const LAUNCH_POWER_SCALE = 7.45;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'steam' | 'spark' | 'ember' | 'lightning';
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface LightningBolt {
  points: Array<{ x: number; y: number }>;
  life: number;
  maxLife: number;
  color: string;
}

export const BasketballCanvas: React.FC<BasketballCanvasProps> = ({
  gameState,
  mode,
  arena,
  runId,
  onHudUpdate,
  onShotResult,
  onGameOver,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const bgLoadedRef = useRef<boolean>(false);
  const bgCacheRef = useRef<HTMLCanvasElement | null>(null);
  const needsDrawRef = useRef<boolean>(true);

  // Keep latest props in refs for the animation loop
  const gameStateRef = useRef<GameState>(gameState);
  const modeRef = useRef<GameMode>(mode);
  const arenaRef = useRef<ArenaConfig>(arena);
  const callbacksRef = useRef({ onHudUpdate, onShotResult, onGameOver });

  gameStateRef.current = gameState;
  modeRef.current = mode;
  arenaRef.current = arena;
  callbacksRef.current = { onHudUpdate, onShotResult, onGameOver };

  // Mutable simulation state inside ref
  const simRef = useRef({
    score: 0,
    timeLeft: 60,
    lives: 3,
    streak: 0,
    bestStreak: 0,
    swishes: 0,
    criticals: 0,
    shotsTaken: 0,
    shotsMade: 0,
    wave: 1,

    // Ball state
    phase: 'READY' as 'READY' | 'AIMING' | 'FLYING' | 'SCORED_DELAY',
    ballX: 250,
    ballY: 500,
    ballVx: 0,
    ballVy: 0,
    ballAngle: 0,
    ballSpin: 0,
    spawnX: 250,
    spawnY: 500,

    // Aiming state
    dragStartX: 0,
    dragStartY: 0,
    dragCurrX: 0,
    dragCurrY: 0,
    lastTickPower: 0,

    // Shot modifiers & flags
    odmReady: true,
    odmFlashTimer: 0,
    odmAnchorX: 970,
    odmAnchorY: 165,
    touchedRim: false,
    touchedBackboard: false,
    touchedCritical: false,
    shotScored: false,
    flightTimer: 0,
    postScoreTimer: 0,
    floorRestTimer: 0,
    wind: 0,

    // Hoop state
    rimBaseX: 965,
    rimBaseY: 292,
    rimX: 965,
    rimY: 292,
    rimWidth: 98,
    netSwing: 0,
    netImpulse: 0,

    // Titan blocker state
    titanActive: false,
    titanClock: 0,
    titanHandX: 882,
    titanHandY: 280,
    titanHandR: 28,
    titanHitCooldown: 0,

    // VFX
    shakeTime: 0,
    shakeMag: 0,
    speedLineTimer: 0,
    particles: [] as Particle[],
    texts: [] as FloatingText[],
    bolts: [] as LightningBolt[],
    hudSyncTimer: 0,
    gameOverTriggered: false,
  });

  // Pre-bake static background + atmospheric scrim + floor onto offscreen canvas
  useEffect(() => {
    const buildBgCache = (img: HTMLImageElement | null) => {
      const offscreen = document.createElement('canvas');
      offscreen.width = VIEW_W;
      offscreen.height = VIEW_H;
      const octx = offscreen.getContext('2d');
      if (!octx) return;

      if (img) {
        const scale = Math.max(VIEW_W / img.width, VIEW_H / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        octx.drawImage(img, (VIEW_W - w) / 2, (VIEW_H - h) / 2, w, h);
      } else {
        const grad = octx.createLinearGradient(0, 0, 0, VIEW_H);
        grad.addColorStop(0, '#161922');
        grad.addColorStop(1, '#262B36');
        octx.fillStyle = grad;
        octx.fillRect(0, 0, VIEW_W, VIEW_H);
      }

      const scrim = octx.createLinearGradient(0, 0, 0, VIEW_H);
      scrim.addColorStop(0, 'rgba(12, 14, 19, 0.34)');
      scrim.addColorStop(0.65, 'rgba(12, 14, 19, 0.42)');
      scrim.addColorStop(1, 'rgba(10, 12, 16, 0.85)');
      octx.fillStyle = scrim;
      octx.fillRect(0, 0, VIEW_W, VIEW_H);

      // Bake static stone parapet base
      const floorGrad = octx.createLinearGradient(0, FLOOR_Y, 0, VIEW_H);
      floorGrad.addColorStop(0, '#303642');
      floorGrad.addColorStop(0.25, '#20242D');
      floorGrad.addColorStop(1, '#12151B');
      octx.fillStyle = floorGrad;
      octx.fillRect(0, FLOOR_Y, VIEW_W, VIEW_H - FLOOR_Y);

      octx.fillStyle = '#4B5364';
      octx.fillRect(0, FLOOR_Y, VIEW_W, 5);

      octx.strokeStyle = 'rgba(10, 12, 16, 0.55)';
      octx.lineWidth = 2;
      for (let x = 60; x < VIEW_W; x += 120) {
        octx.beginPath();
        octx.moveTo(x, FLOOR_Y + 5);
        octx.lineTo(x - 16, VIEW_H);
        octx.stroke();
      }

      bgCacheRef.current = offscreen;
      needsDrawRef.current = true;
    };

    bgLoadedRef.current = false;
    buildBgCache(null);
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      bgImageRef.current = img;
      bgLoadedRef.current = true;
      buildBgCache(img);
    };
    img.onerror = () => {
      bgLoadedRef.current = false;
    };
    img.src = arena.imageUrl;
  }, [arena.imageUrl]);

  useEffect(() => {
    needsDrawRef.current = true;
  }, [gameState, runId]);

  // Reset simulation whenever runId, mode, or arena changes for a fresh match
  useEffect(() => {
    const s = simRef.current;
    s.score = 0;
    s.timeLeft = 60;
    s.lives = 3;
    s.streak = 0;
    s.bestStreak = 0;
    s.swishes = 0;
    s.criticals = 0;
    s.shotsTaken = 0;
    s.shotsMade = 0;
    s.wave = 1;

    s.phase = 'READY';
    s.spawnX = 240;
    s.spawnY = 505;
    s.ballX = s.spawnX;
    s.ballY = s.spawnY;
    s.ballVx = 0;
    s.ballVy = 0;
    s.ballAngle = 0;
    s.ballSpin = 0;

    s.odmReady = true;
    s.odmFlashTimer = 0;
    s.touchedRim = false;
    s.touchedBackboard = false;
    s.touchedCritical = false;
    s.shotScored = false;
    s.flightTimer = 0;
    s.postScoreTimer = 0;
    s.floorRestTimer = 0;
    s.wind = arenaRef.current.windBase;

    s.rimX = s.rimBaseX;
    s.rimY = s.rimBaseY;
    s.netSwing = 0;
    s.netImpulse = 0;

    s.titanActive = false;
    s.titanClock = 0;
    s.titanHandX = s.rimBaseX - 86;
    s.titanHandY = 260;
    s.titanHitCooldown = 0;

    s.shakeTime = 0;
    s.shakeMag = 0;
    s.speedLineTimer = 0;
    s.particles = [];
    s.texts = [];
    s.bolts = [];
    s.gameOverTriggered = false;

    callbacksRef.current.onHudUpdate({
      score: 0,
      timeLeft: 60,
      lives: 3,
      streak: 0,
      wave: 1,
      wind: s.wind,
      odmReady: true,
      titanActive: false,
    });
  }, [runId, mode, arena.id]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const pushHud = () => {
      const s = simRef.current;
      callbacksRef.current.onHudUpdate({
        score: s.score,
        timeLeft: Math.max(0, Math.ceil(s.timeLeft)),
        lives: s.lives,
        streak: s.streak,
        wave: s.wave,
        wind: Math.round(s.wind),
        odmReady: s.odmReady,
        titanActive: s.titanActive,
      });
    };

    const MAX_PARTICLES = 45;
    const spawnSteam = (x: number, y: number, count: number, spread = 90) => {
      const s = simRef.current;
      if (s.particles.length >= MAX_PARTICLES) return;
      const n = Math.min(count, MAX_PARTICLES - s.particles.length);
      for (let i = 0; i < n; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 25 + Math.random() * spread;
        s.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35,
          life: 0.45 + Math.random() * 0.4,
          maxLife: 0.85,
          size: 5 + Math.random() * 10,
          color: 'rgba(235, 240, 245, 0.72)',
          kind: 'steam',
        });
      }
    };

    const spawnSparks = (
      x: number,
      y: number,
      count: number,
      color: string,
      speedMult = 1
    ) => {
      const s = simRef.current;
      if (s.particles.length >= MAX_PARTICLES) return;
      const n = Math.min(count, MAX_PARTICLES - s.particles.length);
      for (let i = 0; i < n; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (90 + Math.random() * 240) * speedMult;
        s.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
          size: 2.5 + Math.random() * 3.5,
          color,
          kind: 'spark',
        });
      }
    };

    const spawnLightning = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      color = '#FACC15'
    ) => {
      const s = simRef.current;
      const pts: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
      const segments = 6;
      for (let i = 1; i < segments; i++) {
        const t = i / segments;
        pts.push({
          x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * 46,
          y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * 46,
        });
      }
      pts.push({ x: x2, y: y2 });
      s.bolts.push({ points: pts, life: 0.28, maxLife: 0.28, color });
    };

    const addFloatingText = (
      x: number,
      y: number,
      text: string,
      color: string,
      subtext?: string,
      scale = 1
    ) => {
      simRef.current.texts.push({
        x,
        y,
        vy: -58,
        text,
        subtext,
        color,
        life: 1.15,
        maxLife: 1.15,
        scale,
      });
    };

    const triggerShake = (mag: number, duration: number) => {
      if (prefersReducedMotion) return;
      simRef.current.shakeMag = Math.max(simRef.current.shakeMag, mag);
      simRef.current.shakeTime = Math.max(simRef.current.shakeTime, duration);
    };

    const resetForNextShot = (missedShot: boolean) => {
      const s = simRef.current;
      if (missedShot && !s.shotScored) {
        s.streak = 0;
        if (modeRef.current === 'SURVIVAL') {
          s.lives -= 1;
          addFloatingText(
            s.ballX,
            Math.min(s.ballY - 30, FLOOR_Y - 50),
            'TIRO FALLADO',
            '#EF4444',
            `${s.lives} vidas restantes`
          );
          if (s.lives <= 0 && !s.gameOverTriggered) {
            s.gameOverTriggered = true;
            soundEngine.playGameOver();
            pushHud();
            callbacksRef.current.onGameOver({
              score: s.score,
              bestStreak: s.bestStreak,
              swishes: s.swishes,
              criticals: s.criticals,
              shotsTaken: s.shotsTaken,
              shotsMade: s.shotsMade,
              wave: s.wave,
            });
            return;
          }
        }
      }

      // Advance wave based on score
      const nextWave = Math.floor(s.score / 8) + 1;
      if (nextWave > s.wave) {
        s.wave = nextWave;
        addFloatingText(
          VIEW_W / 2,
          210,
          `OLEADA ${s.wave}`,
          '#EAB308',
          s.wave >= 2 ? '¡Titán defensor en el aro!' : undefined,
          1.25
        );
      }

      s.titanActive = s.wave >= 2;

      // Dynamic spawn position based on wave
      const xShift = s.wave === 1 ? 0 : ((s.shotsTaken % 3) - 1) * 58;
      s.spawnX = Math.max(150, Math.min(350, 240 + xShift));
      s.spawnY = 502 - (s.wave > 2 ? (s.shotsTaken % 2) * 32 : 0);

      // Update wind slightly per shot in higher waves
      const windVariance =
        s.wave >= 3 ? Math.round((Math.random() - 0.5) * 45) : 0;
      s.wind = arenaRef.current.windBase + windVariance;

      s.phase = 'READY';
      s.ballX = s.spawnX;
      s.ballY = s.spawnY;
      s.ballVx = 0;
      s.ballVy = 0;
      s.ballSpin = 0;
      s.odmReady = true;
      s.touchedRim = false;
      s.touchedBackboard = false;
      s.touchedCritical = false;
      s.shotScored = false;
      s.flightTimer = 0;
      s.postScoreTimer = 0;
      s.floorRestTimer = 0;
      pushHud();
    };

    const activateOdmBoost = () => {
      const s = simRef.current;
      if (
        gameStateRef.current !== 'PLAYING' ||
        s.phase !== 'FLYING' ||
        !s.odmReady ||
        s.shotScored
      ) {
        return;
      }
      s.odmReady = false;
      s.odmFlashTimer = 0.24;
      s.odmAnchorX = s.rimX + 18;
      s.odmAnchorY = s.rimY - 125;

      // Redirect ball toward optimal entry above the rim
      const targetX = s.rimX - 4;
      const targetY = s.rimY - 62;
      const dx = targetX - s.ballX;
      const dy = targetY - s.ballY;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = Math.max(540, Math.min(820, dist * 2.15));

      s.ballVx = (dx / dist) * speed;
      s.ballVy = (dy / dist) * speed - 95;
      s.ballSpin = 11;

      soundEngine.playOdmDash();
      spawnSteam(s.ballX, s.ballY, 14, 130);
      spawnSparks(s.ballX, s.ballY, 10, '#38BDF8', 1.1);
      addFloatingText(s.ballX, s.ballY - 35, '¡IMPULSO ODM!', '#38BDF8');
      pushHud();
    };

    // Coordinate conversion helper
    const toCanvasCoords = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * VIEW_W,
        y: ((clientY - rect.top) / rect.height) * VIEW_H,
      };
    };

    let isTouchDevice = false;

    const getAimVelocity = () => {
      const s = simRef.current;
      const touchBoost = isTouchDevice ? 1.38 : 1;
      const dx = (s.dragStartX - s.dragCurrX) * touchBoost;
      const dy = (s.dragStartY - s.dragCurrY) * touchBoost;
      const dist = Math.hypot(dx, dy);
      if (dist < 14) return null;
      const clamped = Math.min(dist, MAX_PULL);
      const scale = (clamped / dist) * LAUNCH_POWER_SCALE;
      return {
        vx: dx * scale,
        vy: dy * scale,
        powerPct: Math.round((clamped / MAX_PULL) * 100),
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      if (gameStateRef.current !== 'PLAYING') return;
      isTouchDevice = e.pointerType === 'touch';
      const s = simRef.current;
      const pt = toCanvasCoords(e.clientX, e.clientY);

      if (s.phase === 'FLYING' && s.odmReady && !s.shotScored) {
        activateOdmBoost();
        return;
      }

      if (s.phase !== 'READY') return;
      canvas.setPointerCapture(e.pointerId);
      s.phase = 'AIMING';
      s.dragStartX = pt.x;
      s.dragStartY = pt.y;
      s.dragCurrX = pt.x;
      s.dragCurrY = pt.y;
      s.lastTickPower = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      const s = simRef.current;
      if (s.phase !== 'AIMING') return;
      const pt = toCanvasCoords(e.clientX, e.clientY);
      s.dragCurrX = pt.x;
      s.dragCurrY = pt.y;

      const aim = getAimVelocity();
      if (aim) {
        const bucket = Math.floor(aim.powerPct / 15);
        if (bucket !== s.lastTickPower) {
          s.lastTickPower = bucket;
          soundEngine.playTensionTick();
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const s = simRef.current;
      if (s.phase !== 'AIMING') return;
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }

      const aim = getAimVelocity();
      if (!aim) {
        s.phase = 'READY';
        return;
      }

      s.phase = 'FLYING';
      s.ballVx = aim.vx;
      s.ballVy = aim.vy;
      s.ballSpin = (aim.vx / 220) * 6;
      s.shotsTaken += 1;
      s.flightTimer = 0;

      soundEngine.playOdmLaunch();
      spawnSteam(s.ballX - 10, s.ballY + 8, 8, 75);
      pushHud();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        if (
          gameStateRef.current === 'PLAYING' &&
          simRef.current.phase === 'FLYING'
        ) {
          e.preventDefault();
          activateOdmBoost();
        }
      }
    };

    const onExternalOdm = () => {
      activateOdmBoost();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('aot-odm-boost', onExternalOdm);

    // Circle-to-circle bounce helper
    const collideCircle = (
      cx: number,
      cy: number,
      cr: number,
      restitution: number,
      onHit: (impactSpeed: number) => void
    ) => {
      const s = simRef.current;
      const dx = s.ballX - cx;
      const dy = s.ballY - cy;
      const dist = Math.hypot(dx, dy);
      const minDist = BALL_RADIUS + cr;
      if (dist < minDist && dist > 0.0001) {
        const nx = dx / dist;
        const ny = dy / dist;
        // Separate ball
        const overlap = minDist - dist;
        s.ballX += nx * overlap;
        s.ballY += ny * overlap;

        const vn = s.ballVx * nx + s.ballVy * ny;
        if (vn < 0) {
          const impact = -vn;
          s.ballVx -= (1 + restitution) * vn * nx;
          s.ballVy -= (1 + restitution) * vn * ny;
          s.ballSpin = (s.ballVx * ny - s.ballVy * nx) * 0.025;
          onHit(impact);
        }
      }
    };

    // Main step physics
    const stepPhysics = (dt: number) => {
      const s = simRef.current;

      // Update timer in Arcade mode
      if (modeRef.current === 'ARCADE' && !s.gameOverTriggered) {
        s.timeLeft -= dt;
        if (s.timeLeft <= 0) {
          s.timeLeft = 0;
          s.gameOverTriggered = true;
          soundEngine.playGameOver();
          pushHud();
          callbacksRef.current.onGameOver({
            score: s.score,
            bestStreak: s.bestStreak,
            swishes: s.swishes,
            criticals: s.criticals,
            shotsTaken: s.shotsTaken,
            shotsMade: s.shotsMade,
            wave: s.wave,
          });
          return;
        }
      }

      // Hoop movement in Wave 3+
      if (s.wave >= 3) {
        s.titanClock += dt;
        const ampY = Math.min(48, (s.wave - 2) * 16);
        s.rimY = s.rimBaseY + Math.sin(s.titanClock * 1.45) * ampY;
      } else {
        s.titanClock += dt;
        s.rimY = s.rimBaseY;
      }

      // Titan hand blocker movement in Wave 2+
      if (s.titanActive) {
        const speed = 1.65 + Math.min(1.4, (s.wave - 2) * 0.25);
        s.titanHandX = s.rimX - 88;
        s.titanHandY = s.rimY - 35 + Math.sin(s.titanClock * speed) * 95;
      }

      if (s.titanHitCooldown > 0) s.titanHitCooldown -= dt;
      if (s.odmFlashTimer > 0) s.odmFlashTimer -= dt;
      if (s.speedLineTimer > 0) s.speedLineTimer -= dt;
      if (s.shakeTime > 0) {
        s.shakeTime -= dt;
        if (s.shakeTime <= 0) s.shakeMag = 0;
      }

      // Ambient steam from colossal titan behind wall (throttled for mobile perf)
      if (s.particles.length < 28 && Math.random() < 0.08) {
        s.particles.push({
          x: 910 + Math.random() * 240,
          y: 260 + Math.random() * 80,
          vx: (Math.random() - 0.5) * 20 + s.wind * 0.25,
          vy: -35 - Math.random() * 35,
          life: 1.2,
          maxLife: 1.2,
          size: 16 + Math.random() * 16,
          color: 'rgba(226, 232, 240, 0.14)',
          kind: 'steam',
        });
      }

      // Net spring physics
      s.netSwing += s.netImpulse * dt;
      s.netImpulse += (-s.netSwing * 48 - s.netImpulse * 5.2) * dt;

      // Update particles & texts
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'spark') p.vy += 420 * dt;
        p.life -= dt;
        if (p.life <= 0) s.particles.splice(i, 1);
      }

      for (let i = s.texts.length - 1; i >= 0; i--) {
        const t = s.texts[i];
        t.y += t.vy * dt;
        t.vy *= 0.96;
        t.life -= dt;
        if (t.life <= 0) s.texts.splice(i, 1);
      }

      for (let i = s.bolts.length - 1; i >= 0; i--) {
        s.bolts[i].life -= dt;
        if (s.bolts[i].life <= 0) s.bolts.splice(i, 1);
      }

      // Ball physics when flying or post-score delay
      if (s.phase === 'FLYING' || s.phase === 'SCORED_DELAY') {
        s.flightTimer += dt;
        const subSteps = 4;
        const subDt = dt / subSteps;

        const rimLeftX = s.rimX - s.rimWidth / 2;
        const rimRightX = s.rimX + s.rimWidth / 2;
        const boardX = rimRightX + 14;
        const boardTop = s.rimY - 122;
        const boardBottom = s.rimY + 20;

        for (let step = 0; step < subSteps; step++) {
          const prevY = s.ballY;

          s.ballVx += s.wind * subDt;
          s.ballVy += GRAVITY * subDt;
          s.ballX += s.ballVx * subDt;
          s.ballY += s.ballVy * subDt;
          s.ballAngle += s.ballSpin * subDt;

          // Backboard collision (front face & thickness)
          if (
            s.ballX + BALL_RADIUS > boardX &&
            s.ballX - BALL_RADIUS < boardX + 14 &&
            s.ballY + BALL_RADIUS > boardTop &&
            s.ballY - BALL_RADIUS < boardBottom
          ) {
            if (s.ballVx > 0 && s.ballX < boardX + 7) {
              s.ballX = boardX - BALL_RADIUS;
              s.ballVx = -s.ballVx * 0.72;
              s.touchedBackboard = true;
              soundEngine.playBackboardHit();

              // Check Critical Weak-Spot ("Nuca" / Critical target)
              if (
                s.ballY >= s.rimY - 68 &&
                s.ballY <= s.rimY - 22 &&
                !s.touchedCritical
              ) {
                s.touchedCritical = true;
                spawnSparks(boardX, s.ballY, 16, '#FACC15', 1.25);
                spawnLightning(boardX, s.ballY, s.rimX, s.rimY - 40, '#FACC15');
              } else {
                spawnSparks(boardX, s.ballY, 5, '#E2E8F0', 0.6);
              }
            } else if (s.ballVx < 0 && s.ballX > boardX + 7) {
              s.ballX = boardX + 14 + BALL_RADIUS;
              s.ballVx = -s.ballVx * 0.65;
            }
          }

          // Rim edge colliders
          collideCircle(rimLeftX, s.rimY, 7, 0.68, (impact) => {
            s.touchedRim = true;
            if (impact > 90) {
              soundEngine.playRimHit(impact / 420);
              spawnSparks(rimLeftX, s.rimY, 4, '#F97316', 0.65);
            }
          });

          collideCircle(rimRightX, s.rimY, 7, 0.68, (impact) => {
            s.touchedRim = true;
            if (impact > 90) {
              soundEngine.playRimHit(impact / 420);
              spawnSparks(rimRightX, s.rimY, 4, '#F97316', 0.65);
            }
          });

          // Titan Hand blocker collision
          if (s.titanActive && !s.shotScored) {
            collideCircle(
              s.titanHandX,
              s.titanHandY,
              s.titanHandR,
              0.82,
              (impact) => {
                if (s.titanHitCooldown <= 0 && impact > 60) {
                  s.titanHitCooldown = 0.25;
                  s.touchedRim = true;
                  soundEngine.playTitanBlock();
                  triggerShake(8, 0.22);
                  spawnSteam(s.titanHandX, s.titanHandY, 14, 140);
                  addFloatingText(
                    s.titanHandX,
                    s.titanHandY - 38,
                    '¡BLOQUEO TITÁN!',
                    '#EF4444'
                  );
                }
              }
            );
          }

          // Score sensor
          if (
            !s.shotScored &&
            s.ballVy > 0 &&
            prevY <= s.rimY + 8 &&
            s.ballY > s.rimY + 8 &&
            s.ballX > rimLeftX + 10 &&
            s.ballX < rimRightX - 10
          ) {
            s.shotScored = true;
            s.phase = 'SCORED_DELAY';
            s.postScoreTimer = 0.72;
            s.netImpulse = Math.max(18, Math.min(48, s.ballVx * 0.18 + 26));

            const isSwish = !s.touchedRim && !s.touchedBackboard;
            const isCritical = s.touchedCritical;
            const isBank = s.touchedBackboard && !isCritical;

            s.streak += 1;
            if (s.streak > s.bestStreak) s.bestStreak = s.streak;
            s.shotsMade += 1;
            if (isSwish) s.swishes += 1;
            if (isCritical) s.criticals += 1;

            const basePts = 2;
            const swishBonus = isSwish ? 2 : 0;
            const critBonus = isCritical ? 4 : 0;
            const streakBonus = s.streak >= 3 ? Math.min(4, s.streak - 2) : 0;
            const points = basePts + swishBonus + critBonus + streakBonus;
            s.score += points;

            let bonusTime = 0;
            if (modeRef.current === 'ARCADE') {
              if (isCritical) bonusTime = 3;
              else if (isSwish) bonusTime = 2;
              else if (s.streak >= 3) bonusTime = 1;
              s.timeLeft += bonusTime;
            }

            soundEngine.playSwish(s.streak, isCritical || s.streak >= 3);

            if (isCritical) {
              triggerShake(11, 0.28);
              s.speedLineTimer = 0.55;
              spawnLightning(s.rimX - 140, 40, s.rimX, s.rimY, '#FACC15');
              spawnLightning(s.rimX + 120, 60, s.rimX, s.rimY, '#FACC15');
              spawnSparks(s.rimX, s.rimY, 26, '#FACC15', 1.4);
              addFloatingText(
                s.rimX,
                s.rimY - 58,
                `+${points} ¡GOLPE CRÍTICO!`,
                '#FACC15',
                bonusTime > 0 ? `+${bonusTime}s` : 'Punto débil destruido',
                1.2
              );
            } else if (isSwish) {
              s.speedLineTimer = s.streak >= 2 ? 0.38 : 0.2;
              spawnSparks(s.rimX, s.rimY + 12, 18, '#34D399', 1.1);
              addFloatingText(
                s.rimX,
                s.rimY - 52,
                `+${points} ¡TIRO LIMPIO!`,
                '#34D399',
                bonusTime > 0
                  ? `Racha x${s.streak} · +${bonusTime}s`
                  : `Racha x${s.streak}`,
                1.1
              );
            } else {
              spawnSparks(s.rimX, s.rimY + 10, 10, '#F1EDE4', 0.8);
              addFloatingText(
                s.rimX,
                s.rimY - 46,
                `+${points} ${isBank ? '¡TABLERO!' : 'CANASTA'}`,
                '#F1EDE4',
                s.streak > 1 ? `Racha x${s.streak}` : undefined,
                1.0
              );
            }

            callbacksRef.current.onShotResult({
              scored: true,
              points,
              isSwish,
              isCritical,
              isBank,
              streak: s.streak,
              bonusTime,
            });
            pushHud();
          }

          // Floor collision
          if (s.ballY + BALL_RADIUS >= FLOOR_Y) {
            s.ballY = FLOOR_Y - BALL_RADIUS;
            if (Math.abs(s.ballVy) > 95) {
              s.ballVy = -s.ballVy * 0.62;
              s.ballVx *= 0.84;
              s.ballSpin = s.ballVx * 0.03;
            } else {
              s.ballVy = 0;
              s.ballVx *= 0.88;
            }
          }

          // Hoop pole post collision (far right support)
          const poleX = boardX + 36;
          if (
            s.ballX + BALL_RADIUS > poleX &&
            s.ballX - BALL_RADIUS < poleX + 20 &&
            s.ballY > s.rimY - 20
          ) {
            s.ballX = poleX - BALL_RADIUS;
            s.ballVx = -Math.abs(s.ballVx) * 0.58;
          }
        }

        // Check reset conditions
        if (s.phase === 'SCORED_DELAY') {
          s.postScoreTimer -= dt;
          if (s.postScoreTimer <= 0) {
            resetForNextShot(false);
          }
        } else {
          // Missed shot reset checks
          const outOfBounds =
            s.ballX < -80 || s.ballX > VIEW_W + 80 || s.ballY > VIEW_H + 80;
          const onFloorSlow =
            s.ballY + BALL_RADIUS >= FLOOR_Y - 2 &&
            Math.hypot(s.ballVx, s.ballVy) < 120;
          if (onFloorSlow) {
            s.floorRestTimer += dt;
          } else {
            s.floorRestTimer = 0;
          }

          if (outOfBounds || s.floorRestTimer > 0.42 || s.flightTimer > 4.6) {
            callbacksRef.current.onShotResult({
              scored: false,
              points: 0,
              isSwish: false,
              isCritical: false,
              isBank: false,
              streak: 0,
              bonusTime: 0,
            });
            resetForNextShot(true);
          }
        }
      }

      s.hudSyncTimer += dt;
      if (s.hudSyncTimer >= 0.25) {
        s.hudSyncTimer = 0;
        pushHud();
      }
    };

    // Draw helpers
    const isCoarseMobile =
      window.matchMedia('(pointer: coarse)').matches ||
      window.innerWidth < 768;

    const drawScene = () => {
      const s = simRef.current;
      // Cap DPR: 1 on mobile (1280x720 already gives ~3x supersampling on 400px screens), max 1.5 on desktop
      const dpr = isCoarseMobile
        ? 1
        : Math.min(window.devicePixelRatio || 1, 1.5);
      const targetW = Math.round(VIEW_W * dpr);
      const targetH = Math.round(VIEW_H * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Apply camera shake
      if (s.shakeTime > 0 && !prefersReducedMotion) {
        const sx = (Math.random() - 0.5) * s.shakeMag * 2;
        const sy = (Math.random() - 0.5) * s.shakeMag * 2;
        ctx.translate(sx, sy);
      }

      // 1. Pre-baked Background + Scrim + Static Stone Parapet Floor
      if (bgCacheRef.current) {
        ctx.drawImage(bgCacheRef.current, 0, 0);
      } else {
        ctx.fillStyle = '#161922';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }

      // 2. Titan Silhouette peering over the wall behind the hoop
      drawTitanSilhouette(ctx, s.rimX, s.rimY, s.ballX, s.ballY, s.titanActive, s.titanHandX, s.titanHandY, s.titanHandR, s.titanClock);

      // 3. Dynamic Launch Zone marker on parapet
      drawLaunchZoneMarker(ctx, s.spawnX);

      // 4. Hoop Structure & Backboard
      drawHoopStructure(ctx, s.rimX, s.rimY, s.rimWidth, s.netSwing, s.touchedCritical);

      // 5. Scout Player Silhouette at launch point
      drawScoutPlayer(ctx, s.spawnX, FLOOR_Y, s.phase === 'AIMING');

      // 6. Aiming ODM Cables & Trajectory Preview
      if (s.phase === 'AIMING') {
        const aim = getAimVelocity();
        if (aim) {
          drawAimPreview(
            ctx,
            s.ballX,
            s.ballY,
            aim.vx,
            aim.vy,
            s.wind,
            aim.powerPct,
            s.spawnX
          );
        }
      }

      // 7. Mid-air ODM grapple lines flash
      if (s.odmFlashTimer > 0) {
        const alpha = Math.min(1, s.odmFlashTimer / 0.24);
        ctx.save();
        ctx.strokeStyle = `rgba(226, 232, 240, ${alpha})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(s.odmAnchorX - 18, s.odmAnchorY);
        ctx.lineTo(s.ballX - 8, s.ballY);
        ctx.moveTo(s.odmAnchorX + 18, s.odmAnchorY + 14);
        ctx.lineTo(s.ballX + 8, s.ballY);
        ctx.stroke();
        ctx.restore();
      }

      // 8. Basketball (with streak fire/lightning aura if streak >= 2)
      drawBasketball(ctx, s.ballX, s.ballY, s.ballAngle, s.streak, s.phase === 'FLYING');

      // 9. Foreground Rim Lip (gives illusion of ball passing INSIDE the rim)
      drawRimFront(ctx, s.rimX, s.rimY, s.rimWidth);

      // 10. Particles & Lightning Bolts
      for (const p of s.particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const b of s.bolts) {
        const alpha = Math.max(0, b.life / b.maxLife);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Outer glow stroke (fast, zero shadowBlur)
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = alpha * 0.35;
        ctx.lineWidth = 9;
        ctx.beginPath();
        b.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();

        // Crisp core bolt
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }

      // 11. Anime speed lines around frame edges on high impact
      if (s.speedLineTimer > 0 && !prefersReducedMotion) {
        drawAnimeSpeedLines(ctx, Math.min(1, s.speedLineTimer / 0.35));
      }

      // 12. Floating Combat/Score Texts
      for (const t of s.texts) {
        const alpha = Math.min(1, (t.life / t.maxLife) * 1.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.font = `700 ${Math.round(28 * t.scale)}px "Oswald", sans-serif`;
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(10, 12, 16, 0.92)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);

        if (t.subtext) {
          ctx.font = `600 14px "Plus Jakarta Sans", sans-serif`;
          ctx.lineWidth = 3.5;
          ctx.strokeText(t.subtext, t.x, t.y + 22);
          ctx.fillStyle = '#E6DFD3';
          ctx.fillText(t.subtext, t.x, t.y + 22);
        }
        ctx.restore();
      }

      // 13. Subtle prompt hint on Ready state before first shot
      if (
        gameStateRef.current === 'PLAYING' &&
        s.phase === 'READY' &&
        s.shotsTaken === 0
      ) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = 'rgba(241, 237, 228, 0.86)';
        ctx.fillText(
          'Arrastra hacia atrás para apuntar · Suelta para lanzar · Clic o Espacio en el aire para impulso ODM',
          VIEW_W / 2,
          FLOOR_Y + 46
        );
        ctx.restore();
      }

      ctx.restore();
    };

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.033);

      if (gameStateRef.current === 'PLAYING') {
        stepPhysics(dt);
        drawScene();
        needsDrawRef.current = false;
      } else if (needsDrawRef.current) {
        drawScene();
        needsDrawRef.current = false;
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('aot-odm-boost', onExternalOdm);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block touch-none select-none cursor-crosshair"
      aria-label="Campo de juego de baloncesto estilo Attack on Titan"
    />
  );
};

function drawLaunchZoneMarker(ctx: CanvasRenderingContext2D, spawnX: number) {
  ctx.save();
  ctx.strokeStyle = 'rgba(46, 125, 91, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(spawnX, FLOOR_Y + 12, 54, 7, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawTitanSilhouette(
  ctx: CanvasRenderingContext2D,
  rimX: number,
  rimY: number,
  ballX: number,
  ballY: number,
  titanActive: boolean,
  handX: number,
  handY: number,
  handR: number,
  clock: number
) {
  ctx.save();
  const tx = rimX + 105;
  const ty = 245 + Math.sin(clock * 0.9) * 5;

  // Massive shoulders & head peeking above the stone parapet
  ctx.fillStyle = titanActive ? 'rgba(58, 28, 26, 0.88)' : 'rgba(30, 32, 40, 0.62)';
  ctx.strokeStyle = titanActive ? 'rgba(214, 58, 47, 0.55)' : 'rgba(15, 18, 24, 0.7)';
  ctx.lineWidth = 3;

  // Shoulders
  ctx.beginPath();
  ctx.moveTo(tx - 165, FLOOR_Y);
  ctx.quadraticCurveTo(tx - 150, ty + 65, tx - 55, ty + 48);
  ctx.lineTo(tx + 55, ty + 48);
  ctx.quadraticCurveTo(tx + 150, ty + 65, tx + 175, FLOOR_Y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.beginPath();
  ctx.ellipse(tx, ty, 52, 64, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Muscle striation lines (Colossal aesthetic)
  ctx.strokeStyle = titanActive ? 'rgba(185, 65, 55, 0.35)' : 'rgba(70, 75, 90, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tx - 30, ty + 18);
  ctx.quadraticCurveTo(tx, ty + 35, tx + 30, ty + 18);
  ctx.moveTo(tx - 24, ty + 36);
  ctx.lineTo(tx + 24, ty + 36);
  ctx.stroke();

  // Glowing eyes tracking the basketball (fast layered glow without shadowBlur)
  const lookAngle = Math.atan2(ballY - (ty - 10), ballX - tx);
  const lx = Math.cos(lookAngle) * 4;
  const ly = Math.sin(lookAngle) * 3;
  if (titanActive) {
    ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
    ctx.beginPath();
    ctx.ellipse(tx - 20 + lx, ty - 12 + ly, 13, 8, -0.15, 0, Math.PI * 2);
    ctx.ellipse(tx + 18 + lx, ty - 12 + ly, 13, 8, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = titanActive ? '#FACC15' : 'rgba(234, 179, 8, 0.55)';
  ctx.beginPath();
  ctx.ellipse(tx - 20 + lx, ty - 12 + ly, 7, 4, -0.15, 0, Math.PI * 2);
  ctx.ellipse(tx + 18 + lx, ty - 12 + ly, 7, 4, 0.15, 0, Math.PI * 2);
  ctx.fill();

  // Active Titan Forearm & Hand Blocker
  if (titanActive) {
    // Forearm coming up from behind the wall
    ctx.strokeStyle = '#7F1D1D';
    ctx.lineWidth = 34;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(handX + 28, FLOOR_Y + 10);
    ctx.lineTo(handX, handY + 14);
    ctx.stroke();

    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.moveTo(handX + 28, FLOOR_Y + 10);
    ctx.lineTo(handX, handY + 14);
    ctx.stroke();

    // Giant Titan Fist / Palm collider
    ctx.fillStyle = '#991B1B';
    ctx.strokeStyle = '#FCA5A5';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(handX, handY, handR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Knuckle/finger anime lines
    ctx.strokeStyle = '#450A0A';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(handX - 12, handY + i * 9);
      ctx.lineTo(handX + 8, handY + i * 9);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawHoopStructure(
  ctx: CanvasRenderingContext2D,
  rimX: number,
  rimY: number,
  rimWidth: number,
  netSwing: number,
  critHit: boolean
) {
  ctx.save();
  const rimLeft = rimX - rimWidth / 2;
  const rimRight = rimX + rimWidth / 2;
  const boardX = rimRight + 14;
  const poleX = boardX + 36;

  // Steel fortress support stanchion
  ctx.fillStyle = '#1E232D';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2;
  ctx.fillRect(poleX, rimY - 30, 20, FLOOR_Y - (rimY - 30));
  ctx.strokeRect(poleX, rimY - 30, 20, FLOOR_Y - (rimY - 30));

  // Cross-brace arm to backboard
  ctx.beginPath();
  ctx.moveTo(poleX, rimY - 60);
  ctx.lineTo(boardX + 10, rimY - 60);
  ctx.moveTo(poleX, rimY - 12);
  ctx.lineTo(boardX + 10, rimY - 12);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Backboard (reinforced oak & steel frame)
  const boardTop = rimY - 122;
  const boardHeight = 142;
  ctx.fillStyle = '#272320';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 3;
  ctx.fillRect(boardX, boardTop, 14, boardHeight);
  ctx.strokeRect(boardX, boardTop, 14, boardHeight);

  // Critical Weak-Spot Target ("Punto Crítico") on backboard face (fast glow)
  ctx.fillStyle = critHit
    ? 'rgba(250, 204, 21, 0.35)'
    : 'rgba(52, 211, 153, 0.25)';
  ctx.fillRect(boardX - 7, rimY - 70, 14, 50);
  ctx.fillStyle = critHit ? '#FACC15' : '#2E7D5B';
  ctx.fillRect(boardX - 3, rimY - 66, 6, 42);

  // Rim bracket
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(rimRight, rimY - 4, 16, 10);

  // Back rim bar
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(rimLeft, rimY);
  ctx.lineTo(rimRight, rimY);
  ctx.stroke();

  // Deformable anime rope net
  const netHeight = 64;
  const cols = 6;
  ctx.strokeStyle = 'rgba(241, 237, 228, 0.82)';
  ctx.lineWidth = 2;

  const topPts: Array<{ x: number; y: number }> = [];
  const midPts: Array<{ x: number; y: number }> = [];
  const botPts: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= cols; i++) {
    const t = i / cols;
    const tx = rimLeft + t * rimWidth;
    const mx = rimLeft + 10 + t * (rimWidth - 20) + netSwing * 0.45;
    const bx = rimLeft + 20 + t * (rimWidth - 40) + netSwing;
    topPts.push({ x: tx, y: rimY + 3 });
    midPts.push({ x: mx, y: rimY + netHeight * 0.5 });
    botPts.push({ x: bx, y: rimY + netHeight });
  }

  for (let i = 0; i <= cols; i++) {
    ctx.beginPath();
    ctx.moveTo(topPts[i].x, topPts[i].y);
    ctx.lineTo(midPts[i].x, midPts[i].y);
    ctx.lineTo(botPts[i].x, botPts[i].y);
    ctx.stroke();
  }

  // Cross-hatch net diamond mesh
  for (let i = 0; i < cols; i++) {
    ctx.beginPath();
    ctx.moveTo(topPts[i].x, topPts[i].y);
    ctx.lineTo(midPts[i + 1].x, midPts[i + 1].y);
    ctx.lineTo(botPts[i].x, botPts[i].y);
    ctx.moveTo(topPts[i + 1].x, topPts[i + 1].y);
    ctx.lineTo(midPts[i].x, midPts[i].y);
    ctx.lineTo(botPts[i + 1].x, botPts[i + 1].y);
    ctx.stroke();
  }

  ctx.restore();
}

function drawRimFront(
  ctx: CanvasRenderingContext2D,
  rimX: number,
  rimY: number,
  rimWidth: number
) {
  ctx.save();
  const rimLeft = rimX - rimWidth / 2;
  const rimRight = rimX + rimWidth / 2;
  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(rimLeft, rimY);
  ctx.lineTo(rimRight, rimY);
  ctx.stroke();

  // Metallic rim highlights
  ctx.fillStyle = '#FCA5A5';
  ctx.beginPath();
  ctx.arc(rimLeft, rimY, 3.5, 0, Math.PI * 2);
  ctx.arc(rimRight, rimY, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawScoutPlayer(
  ctx: CanvasRenderingContext2D,
  spawnX: number,
  floorY: number,
  isAiming: boolean
) {
  ctx.save();
  const px = spawnX - 42;
  const py = floorY;
  const lean = isAiming ? -0.14 : 0.04;

  ctx.translate(px, py);
  ctx.rotate(lean);

  // Boots & legs
  ctx.strokeStyle = '#1E242E';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -4);
  ctx.lineTo(-4, -52);
  ctx.moveTo(14, -4);
  ctx.lineTo(6, -52);
  ctx.stroke();

  // ODM hip gear box (metallic steel cylinder)
  ctx.fillStyle = '#64748B';
  ctx.fillRect(-16, -64, 24, 14);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-16, -64, 24, 14);

  // Survey Corps Olive Cloak & Torso
  ctx.fillStyle = '#234E3C';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-18, -54);
  ctx.lineTo(-10, -104);
  ctx.lineTo(14, -104);
  ctx.lineTo(18, -58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Flowing cloak tail
  ctx.fillStyle = '#1C3F30';
  ctx.beginPath();
  ctx.moveTo(-10, -102);
  ctx.quadraticCurveTo(-36, -86, -40, -56);
  ctx.lineTo(-16, -60);
  ctx.closePath();
  ctx.fill();

  // Head
  ctx.fillStyle = '#E6C7A8';
  ctx.beginPath();
  ctx.arc(2, -118, 12, 0, Math.PI * 2);
  ctx.fill();

  // Dark anime hair silhouette
  ctx.fillStyle = '#181A20';
  ctx.beginPath();
  ctx.arc(0, -121, 13, Math.PI * 0.9, Math.PI * 2.15);
  ctx.lineTo(12, -114);
  ctx.lineTo(-12, -114);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawAimPreview(
  ctx: CanvasRenderingContext2D,
  ballX: number,
  ballY: number,
  vx: number,
  vy: number,
  wind: number,
  powerPct: number,
  spawnX: number
) {
  ctx.save();

  // Twin ODM steel grapple tension cables from parapet anchors to ball
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(spawnX - 50, FLOOR_Y - 62);
  ctx.lineTo(ballX, ballY);
  ctx.moveTo(spawnX + 32, FLOOR_Y - 12);
  ctx.lineTo(ballX, ballY);
  ctx.stroke();

  // Parabolic dotted arc preview
  const steps = 16;
  const stepDt = 0.048;
  for (let i = 1; i <= steps; i++) {
    const t = i * stepDt;
    const px = ballX + vx * t + 0.5 * wind * t * t;
    const py = ballY + vy * t + 0.5 * GRAVITY * t * t;
    if (py > FLOOR_Y) break;

    const alpha = 1 - i / (steps + 2);
    ctx.fillStyle =
      powerPct > 85
        ? `rgba(234, 179, 8, ${alpha})`
        : `rgba(241, 237, 228, ${alpha})`;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.2, 5.2 - i * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }

  // Power readout near ball
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillStyle = powerPct > 85 ? '#FACC15' : '#F1EDE4';
  ctx.textAlign = 'center';
  ctx.fillText(`${powerPct}%`, ballX, ballY + 42);

  ctx.restore();
}

function drawBasketball(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  streak: number,
  inFlight: boolean
) {
  ctx.save();
  ctx.translate(x, y);

  // Streak fire/lightning aura when on a 2+ streak (fast layered ring)
  if (streak >= 2 && inFlight) {
    ctx.fillStyle =
      streak >= 4 ? 'rgba(250, 204, 21, 0.26)' : 'rgba(239, 68, 68, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, BALL_RADIUS + 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle =
      streak >= 4 ? 'rgba(250, 204, 21, 0.45)' : 'rgba(239, 68, 68, 0.38)';
    ctx.beginPath();
    ctx.arc(0, 0, BALL_RADIUS + 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.rotate(angle);

  // Ball base gradient (cel-shaded anime leather)
  const grad = ctx.createRadialGradient(-6, -7, 3, 0, 0, BALL_RADIUS);
  grad.addColorStop(0, '#FB923C');
  grad.addColorStop(0.65, '#EA580C');
  grad.addColorStop(1, '#9A3412');

  ctx.fillStyle = grad;
  ctx.strokeStyle = '#111318';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Basketball seam lines
  ctx.strokeStyle = '#1C1917';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-BALL_RADIUS + 1, 0);
  ctx.lineTo(BALL_RADIUS - 1, 0);
  ctx.moveTo(0, -BALL_RADIUS + 1);
  ctx.lineTo(0, BALL_RADIUS - 1);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-BALL_RADIUS * 0.78, 0, BALL_RADIUS * 0.65, -0.88, 0.88);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(BALL_RADIUS * 0.78, 0, BALL_RADIUS * 0.65, Math.PI - 0.88, Math.PI + 0.88);
  ctx.stroke();

  // Crisp anime cel highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.ellipse(-7, -8, 6, 3.5, -0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawAnimeSpeedLines(ctx: CanvasRenderingContext2D, intensity: number) {
  ctx.save();
  ctx.strokeStyle = `rgba(241, 237, 228, ${0.28 * intensity})`;
  ctx.lineWidth = 2;
  const cx = VIEW_W * 0.68;
  const cy = VIEW_H * 0.42;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r1 = 420 + (i % 3) * 55;
    const r2 = 760;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }
  ctx.restore();
}
