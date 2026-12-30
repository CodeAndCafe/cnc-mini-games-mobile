import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  BAUCUA_FACES,
  BAUCUA_FACE_META,
  type BauCuaEventId,
  type BauCuaFace,
  type BauCuaPhase,
} from './baucuaTypes';

export interface BauCuaDiceStageProps {
  dice: [BauCuaFace, BauCuaFace, BauCuaFace];
  phase: BauCuaPhase;
  round: number;
  event: BauCuaEventId;
  luckyMascot: BauCuaFace | null;
  isTriple: boolean;
  canPeekOrReveal: boolean;
  onPeekProgress?: (pct: number) => void;
  onReveal: () => void;
}

/**
 * Maps each Bau Cua face on our 6-sided CSS 3D cube so the target face rotates
 * cleanly toward the camera (front face = bau, right = cua, back = tom, left = ca, top = ga, bottom = nai).
 */
const FACE_CAMERA_ROTATION: Record<BauCuaFace, { rx: number; ry: number }> = {
  bau: { rx: -10, ry: 8 },
  cua: { rx: -10, ry: -82 },
  tom: { rx: -10, ry: 188 },
  ca: { rx: -10, ry: 98 },
  ga: { rx: -98, ry: 8 },
  nai: { rx: 82, ry: 8 },
};

const CUBE_FACE_CLASS: Record<BauCuaFace, string> = {
  bau: 'bc-cube-face--front',
  cua: 'bc-cube-face--right',
  tom: 'bc-cube-face--back',
  ca: 'bc-cube-face--left',
  ga: 'bc-cube-face--top',
  nai: 'bc-cube-face--bottom',
};

const PEEK_MAX_DRAG_PX = 148;
const PEEK_AUTO_OPEN_PCT = 0.55;

export function BauCuaDiceStage({
  dice,
  phase,
  round,
  event,
  luckyMascot,
  isTriple,
  canPeekOrReveal,
  onPeekProgress,
  onReveal,
}: BauCuaDiceStageProps) {
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [launchingOff, setLaunchingOff] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; lastTickPct: number } | null>(null);
  const revealedRef = useRef(false);

  useEffect(() => {
    setDragOffset({ x: 0, y: 0 });
    setDragging(false);
    setLaunchingOff(false);
    dragStartRef.current = null;
    revealedRef.current = phase === 'revealed' || phase === 'finished';
  }, [round, phase]);

  const triggerRevealLaunch = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    setDragging(false);
    setLaunchingOff(true);
    onReveal();
  }, [onReveal]);

  const handleBowlPointerDown = useCallback(
    (ev: ReactPointerEvent<HTMLDivElement>) => {
      if (!canPeekOrReveal || (phase !== 'peeking' && phase !== 'shaking')) return;
      ev.preventDefault();
      try {
        ev.currentTarget.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore capture issues in synthetic tests
      }
      dragStartRef.current = { x: ev.clientX, y: ev.clientY, lastTickPct: 0 };
      setDragging(true);
    },
    [canPeekOrReveal, phase],
  );

  const handleBowlPointerMove = useCallback(
    (ev: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragStartRef.current || revealedRef.current) return;
      const dx = ev.clientX - dragStartRef.current.x;
      const dy = ev.clientY - dragStartRef.current.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(PEEK_MAX_DRAG_PX, dist);
      const scale = dist > 0 ? clamped / dist : 0;
      const ox = dx * scale;
      const oy = dy * scale;
      setDragOffset({ x: ox, y: oy });

      const pct = Math.min(1, clamped / PEEK_MAX_DRAG_PX);
      if (pct - dragStartRef.current.lastTickPct >= 0.16) {
        dragStartRef.current.lastTickPct = pct;
        onPeekProgress?.(pct);
      }
      if (pct >= PEEK_AUTO_OPEN_PCT) {
        dragStartRef.current = null;
        triggerRevealLaunch();
      }
    },
    [onPeekProgress, triggerRevealLaunch],
  );

  const handleBowlPointerUp = useCallback(() => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    setDragging(false);
    if (!revealedRef.current) {
      setDragOffset({ x: 0, y: 0 });
    }
  }, []);

  const bowlCovered = phase === 'shaking' || phase === 'peeking';
  const bowlOff = phase === 'revealed' || phase === 'finished' || launchingOff;
  const peekPct = Math.min(1, Math.hypot(dragOffset.x, dragOffset.y) / PEEK_MAX_DRAG_PX);
  const bowlTiltDeg = Math.max(-24, Math.min(24, dragOffset.x * 0.16));

  const bowlStyle =
    bowlCovered && dragging
      ? {
          transform: `translate3d(${dragOffset.x.toFixed(1)}px, ${dragOffset.y.toFixed(1)}px, 0) rotate(${bowlTiltDeg.toFixed(1)}deg) scale(${(1 - peekPct * 0.05).toFixed(3)})`,
          transition: 'none',
        }
      : undefined;

  return (
    <div
      className={`bc-dice-stage ${phase === 'shaking' ? 'bc-dice-stage--shaking' : ''} ${isTriple && phase === 'revealed' ? 'bc-dice-stage--triple' : ''}`}
    >
      {luckyMascot && (
        <div className="bc-lucky-pill" title="Linh Vật May Mắn vòng này (+1x thưởng)">
          <img
            src={BAUCUA_FACE_META[luckyMascot].imagePath}
            alt={BAUCUA_FACE_META[luckyMascot].labelVi}
            className="bc-lucky-pill-img"
          />
          <span className="bc-lucky-pill-text">
            Linh vật x2: {BAUCUA_FACE_META[luckyMascot].labelVi}
          </span>
        </div>
      )}

      <div className="bc-plate-arena">
        <img
          src="./minigames/baucua/prop-plate.webp"
          alt="Đĩa sứ Bầu Cua"
          className="bc-plate-img"
          draggable={false}
        />

        <div className="bc-cubes-cluster">
          {dice.map((face, idx) => {
            const rot = FACE_CAMERA_ROTATION[face];
            const isGoldenDie = event === 'golden_die' && idx === 2;
            const spinExtra = (round % 2) * 360;
            const cubeTransform =
              phase === 'shaking'
                ? `rotateX(${rot.rx + 540}deg) rotateY(${rot.ry + 720}deg)`
                : `rotateX(${rot.rx + spinExtra}deg) rotateY(${rot.ry + spinExtra}deg)`;
            return (
              <div
                key={`die-${idx}`}
                className={`bc-cube-scene bc-cube-scene--${idx} ${isGoldenDie ? 'bc-cube-scene--golden' : ''}`}
              >
                <div className="bc-cube" style={{ transform: cubeTransform }}>
                  {BAUCUA_FACES.map((sideFace) => (
                    <div
                      key={sideFace}
                      className={`bc-cube-face ${CUBE_FACE_CLASS[sideFace]} ${isGoldenDie ? 'bc-cube-face--golden' : ''}`}
                    >
                      <img
                        src={BAUCUA_FACE_META[sideFace].imagePath}
                        alt={BAUCUA_FACE_META[sideFace].labelVi}
                        className="bc-cube-face-img"
                        draggable={false}
                      />
                    </div>
                  ))}
                </div>
                {isGoldenDie && <span className="bc-golden-die-tag">x2</span>}
              </div>
            );
          })}
        </div>

        {/* Interactive 3D Ceramic Bowl for Shaking & Nan Bat Drag-to-Peek */}
        <div
          className={[
            'bc-bowl-wrap',
            phase === 'betting' ? 'bc-bowl-wrap--idle' : '',
            phase === 'shaking' ? 'bc-bowl-wrap--shaking' : '',
            phase === 'peeking' ? 'bc-bowl-wrap--peeking' : '',
            bowlOff ? 'bc-bowl-wrap--open' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          style={bowlStyle}
          data-testid="baucua-bowl"
          onPointerDown={handleBowlPointerDown}
          onPointerMove={handleBowlPointerMove}
          onPointerUp={handleBowlPointerUp}
          onPointerCancel={handleBowlPointerUp}
        >
          <img
            src="./minigames/baucua/prop-bowl.webp"
            alt="Bát úp Bầu Cua"
            className="bc-bowl-img"
            draggable={false}
          />
          {phase === 'peeking' && canPeekOrReveal && (
            <div className="bc-nan-bat-hint">
              <span>Kéo bát để Nặn Bát ({Math.round(peekPct * 100)}%)</span>
            </div>
          )}
        </div>
      </div>

      {phase === 'revealed' && (
        <div className="bc-result-strip">
          {dice.map((f, idx) => (
            <span
              key={`res-${idx}`}
              className={`bc-result-chip ${event === 'golden_die' && idx === 2 ? 'bc-result-chip--gold' : ''}`}
            >
              {BAUCUA_FACE_META[f].labelVi}
              {event === 'golden_die' && idx === 2 ? ' x2' : ''}
            </span>
          ))}
          {isTriple && <span className="bc-triple-banner">TAM BẢO!</span>}
        </div>
      )}
    </div>
  );
}
