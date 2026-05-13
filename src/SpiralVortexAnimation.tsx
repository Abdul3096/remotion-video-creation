import React from 'react';
import { useCurrentFrame, interpolate } from 'remotion';

// ─── Constants ───────────────────────────────────────────────────────────────
const WIDTH = 3840;
const HEIGHT = 2160;
const CX = WIDTH / 2;
const CY = HEIGHT / 2;
const TOTAL_FRAMES = 600;
const FPS = 30;

// ─── Deterministic pseudo-random (seeded, no Math.random) ────────────────────
function seededRand(seed: number): number {
  const x = Math.sin(seed + 1) * 43758.5453123;
  return x - Math.floor(x);
}

// ─── Particle definition ──────────────────────────────────────────────────────
interface Particle {
  id: number;
  // spiral lane parameters
  baseRadius: number;      // initial radial distance from centre
  angleOffset: number;     // starting angle on the spiral
  spiralTightness: number; // how fast the arm tightens per radian
  speed: number;           // angular velocity multiplier
  layer: number;           // depth layer 0–3 (affects scale, opacity, blur)
  size: number;            // base rendered radius in px
  glowIntensity: number;   // 0–1 glow strength
  hueShift: number;        // slight hue variation around teal
  trailLength: number;     // number of ghost copies behind the particle
}

function buildParticles(count: number): Particle[] {
  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const r0 = seededRand(i * 7 + 0);
    const r1 = seededRand(i * 7 + 1);
    const r2 = seededRand(i * 7 + 2);
    const r3 = seededRand(i * 7 + 3);
    const r4 = seededRand(i * 7 + 4);
    const r5 = seededRand(i * 7 + 5);
    const r6 = seededRand(i * 7 + 6);

    const layer = Math.floor(r0 * 4); // 0, 1, 2, 3

    particles.push({
      id: i,
      baseRadius: 80 + r1 * 1700,          // 80–1780 px from centre (4K space)
      angleOffset: r2 * Math.PI * 2,
      spiralTightness: 0.12 + r3 * 0.22,   // 0.12–0.34
      speed: 0.4 + r4 * 1.2,               // angular velocity factor
      layer,
      size: 2 + r5 * (layer === 0 ? 18 : layer === 1 ? 12 : layer === 2 ? 8 : 5),
      glowIntensity: 0.5 + r6 * 0.5,
      hueShift: (seededRand(i * 13 + 9) - 0.5) * 40, // ±20 deg from teal (180)
      trailLength: layer < 2 ? 6 : 3,
    });
  }
  return particles;
}

const PARTICLES = buildParticles(320);

// ─── Background radial gradient layers ───────────────────────────────────────
const BG_LAYERS = [
  // deep space base
  { cx: 0.5, cy: 0.5, r: 1.4, from: '#000810', to: 'transparent' },
  // volumetric core glow
  { cx: 0.5, cy: 0.5, r: 0.55, from: '#001a1a', to: 'transparent' },
  // subtle teal pulse zone
  { cx: 0.5, cy: 0.5, r: 0.28, from: '#00302e', to: 'transparent' },
];

// ─── Vignette ring count ──────────────────────────────────────────────────────
const VIGNETTE_RINGS = 6;

// ─── Spiral arm ghost rings (static depth rings) ─────────────────────────────
const DEPTH_RINGS = [320, 680, 1040, 1380, 1680];

// ─── Component ───────────────────────────────────────────────────────────────
export const SpiralVortexAnimation: React.FC = () => {
  const frame = useCurrentFrame();

  // Global progress 0→1
  const progress = frame / TOTAL_FRAMES;

  // ── Camera drift: slow sinusoidal pan + gentle scale breathe ──────────────
  const driftX = interpolate(frame, [0, TOTAL_FRAMES], [0, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const driftY = Math.sin(progress * Math.PI * 2) * 28;
  const cameraScale = interpolate(
    Math.sin(progress * Math.PI * 2),
    [-1, 1],
    [0.978, 1.022],
  );

  // ── Global fade-in / fade-out ──────────────────────────────────────────────
  const masterOpacity = interpolate(frame, [0, 30, TOTAL_FRAMES - 40, TOTAL_FRAMES], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // ── Volumetric core pulse: breathing brightness ────────────────────────────
  const corePulse = interpolate(
    Math.sin(progress * Math.PI * 4),
    [-1, 1],
    [0.55, 1.0],
  );

  // ── Vortex rotation angle (whole-field slow spin) ─────────────────────────
  const globalSpin = (frame / FPS) * 0.18; // 0.18 rad/s

  return (
    <div
      style={{
        width: WIDTH,
        height: HEIGHT,
        overflow: 'hidden',
        position: 'relative',
        opacity: masterOpacity,
        backgroundColor: '#000608',
      }}
    >
      <svg
        width={WIDTH}
        height={HEIGHT}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        style={{ position: 'absolute', top: 0, left: 0 }}
      >
        <defs>
          {/* ── Radial background layers ── */}
          {BG_LAYERS.map((bg, i) => (
            <radialGradient
              key={`bg-grad-${i}`}
              id={`bgGrad${i}`}
              cx={bg.cx}
              cy={bg.cy}
              r={bg.r}
              gradientUnits="objectBoundingBox"
            >
              <stop offset="0%" stopColor={bg.from} stopOpacity="1" />
              <stop offset="100%" stopColor={bg.to} stopOpacity="0" />
            </radialGradient>
          ))}

          {/* ── Volumetric core gradient (animated) ── */}
          <radialGradient id="coreGrad" cx="50%" cy="50%" r="30%">
            <stop
              offset="0%"
              stopColor={`rgba(0,255,220,${0.08 * corePulse})`}
            />
            <stop offset="40%" stopColor={`rgba(0,180,160,${0.04 * corePulse})`} />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>

          {/* ── Per-layer glow filters ── */}
          {[0, 1, 2, 3].map((layer) => {
            const blur = [14, 8, 5, 3][layer];
            return (
              <filter
                key={`glow-${layer}`}
                id={`glow${layer}`}
                x="-150%"
                y="-150%"
                width="400%"
                height="400%"
              >
                <feGaussianBlur stdDeviation={blur} result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            );
          })}

          {/* ── Trail glow (softer, wider) ── */}
          <filter id="trailGlow" x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="22" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* ── Vignette gradient ── */}
          <radialGradient id="vignette" cx="50%" cy="50%" r="70%">
            <stop offset="0%" stopColor="rgba(0,0,0,0)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.82)" />
          </radialGradient>

          {/* ── Depth ring gradient ── */}
          <radialGradient id="depthRing" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(0,200,180,0)" />
            <stop offset="85%" stopColor="rgba(0,200,180,0.03)" />
            <stop offset="100%" stopColor="rgba(0,200,180,0)" />
          </radialGradient>
        </defs>

        {/* ── Camera group: drift + scale ── */}
        <g
          transform={`translate(${CX + driftX}, ${CY + driftY}) scale(${cameraScale}) translate(${-CX}, ${-CY})`}
        >
          {/* ── Background fill ── */}
          <rect width={WIDTH} height={HEIGHT} fill="#000608" />

          {/* ── Background radial layers ── */}
          {BG_LAYERS.map((_bg, i) => (
            <rect
              key={`bg-${i}`}
              width={WIDTH}
              height={HEIGHT}
              fill={`url(#bgGrad${i})`}
            />
          ))}

          {/* ── Volumetric core ── */}
          <rect width={WIDTH} height={HEIGHT} fill="url(#coreGrad)" />

          {/* ── Depth rings (layered distance cues) ── */}
          {DEPTH_RINGS.map((r, i) => {
            const ringOpacity = interpolate(
              Math.sin(progress * Math.PI * 2 + i * 0.7),
              [-1, 1],
              [0.018, 0.055],
            );
            return (
              <circle
                key={`depth-ring-${i}`}
                cx={CX}
                cy={CY}
                r={r}
                fill="none"
                stroke="rgba(0,220,200,1)"
                strokeWidth={1.5}
                opacity={ringOpacity}
              />
            );
          })}

          {/* ── Spiral vortex rotation group ── */}
          <g transform={`rotate(${(globalSpin * 180) / Math.PI}, ${CX}, ${CY})`}>
            {/* ── Trail layer (rendered first, behind particles) ── */}
            {PARTICLES.map((p) => {
              const layerScale = [1.0, 0.85, 0.68, 0.52][p.layer];
              const layerOpacityBase = [0.28, 0.22, 0.16, 0.11][p.layer];

              return Array.from({ length: p.trailLength }, (_, t) => {
                // Each trail ghost is t+1 frames in the past
                const pastFrame = Math.max(0, frame - (t + 1) * 2);
                const pastProgress = pastFrame / TOTAL_FRAMES;
                const pastAngle =
                  p.angleOffset +
                  pastProgress * Math.PI * 2 * 3 * p.speed +
                  p.spiralTightness * (p.baseRadius / 200);

                const trailRadius =
                  p.baseRadius *
                  (0.92 + 0.08 * Math.sin(pastProgress * Math.PI * 2 + p.id));

                const tx = CX + Math.cos(pastAngle) * trailRadius * layerScale;
                const ty = CY + Math.sin(pastAngle) * trailRadius * layerScale;

                const trailOpacity =
                  layerOpacityBase *
                  (1 - (t + 1) / (p.trailLength + 1)) *
                  p.glowIntensity;

                const hue = 180 + p.hueShift;
                const trailSize = p.size * layerScale * (1 - t * 0.12);

                return (
                  <circle
                    key={`trail-${p.id}-${t}`}
                    cx={tx}
                    cy={ty}
                    r={trailSize}
                    fill={`hsla(${hue},100%,65%,${trailOpacity})`}
                    filter="url(#trailGlow)"
                  />
                );
              });
            })}

            {/* ── Main particles ── */}
            {PARTICLES.map((p) => {
              const layerScale = [1.0, 0.85, 0.68, 0.52][p.layer];
              const layerOpacityBase = [0.92, 0.78, 0.62, 0.48][p.layer];

              // Angle advances linearly with frame (deterministic)
              const angle =
                p.angleOffset +
                progress * Math.PI * 2 * 3 * p.speed +
                p.spiralTightness * (p.baseRadius / 200);

              // Radius pulses gently for depth illusion
              const radiusPulse =
                0.92 + 0.08 * Math.sin(progress * Math.PI * 2 + p.id * 0.7);
              const radius = p.baseRadius * radiusPulse * layerScale;

              const px = CX + Math.cos(angle) * radius;
              const py = CY + Math.sin(angle) * radius;

              // Opacity: fade near core and near edge for depth
              const normRadius = p.baseRadius / 1780;
              const edgeFade = interpolate(normRadius, [0, 0.08, 0.88, 1.0], [0, 1, 1, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });

              const opacity = layerOpacityBase * p.glowIntensity * edgeFade;

              const hue = 180 + p.hueShift;
              const particleSize = p.size * layerScale;
              const filterRef = `url(#glow${p.layer})`;

              return (
                <circle
                  key={`particle-${p.id}`}
                  cx={px}
                  cy={py}
                  r={particleSize}
                  fill={`hsla(${hue},100%,72%,${opacity})`}
                  filter={filterRef}
                />
              );
            })}
          </g>

          {/* ── Vignette overlay ── */}
          <rect width={WIDTH} height={HEIGHT} fill="url(#vignette)" />

          {/* ── Concentric vignette rings for layered depth ── */}
          {Array.from({ length: VIGNETTE_RINGS }, (_, i) => {
            const r = 220 + i * 290;
            const ringOpacity = interpolate(
              Math.sin(progress * Math.PI * 2 * 0.5 + i * 0.55),
              [-1, 1],
              [0.012, 0.038],
            );
            return (
              <circle
                key={`vig-ring-${i}`}
                cx={CX}
                cy={CY}
                r={r}
                fill="none"
                stroke="rgba(0,240,220,1)"
                strokeWidth={i < 2 ? 2.5 : 1.5}
                opacity={ringOpacity}
              />
            );
          })}
        </g>
      </svg>
    </div>
  );
};
