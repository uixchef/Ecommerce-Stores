import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import {
  MAX_BODY_H,
  MAX_BODY_W,
  MIN_BODY_H,
  MIN_BODY_W,
  MorphCard,
  SVG_H,
  SVG_W,
  type MorphState,
  type Variant,
} from './MorphCard'

/**
 * 3-card circular carousel of skeleton store templates.
 *
 * Stage transitions per card:
 *   SHRINK : front-center → back-left   (morphs LARGE → SMALL while sliding)
 *   BEHIND : back-left    → back-right  (sweeps behind, stays SMALL, dips
 *                                        in y/scale)
 *   GROW   : back-right   → front-center (morphs SMALL → LARGE while sliding)
 *
 * The card never swaps SVG snapshots. Inner cells (rendered as motion.rect
 * elements inside MorphCard) interpolate their dimensions between the
 * LARGE and SMALL layouts as part of the same tween that drives the slide,
 * so the visible morph (e.g. grid4's small cells compressing 78 → 48,
 * big cells stretching 130 → 140) reads as one continuous container
 * reshaping itself rather than two static images crossfading.
 */

// Slot positions are computed from the actual body widths so the front
// (LARGE) and back (SMALL) cards sit with a consistent overlap.
//
// SLOT_OVERLAP is the number of pixels each back card's body overlaps
// with the front card's body on the x axis. Positive value = overlap
// (negative gap). Used to be 36; user wants the visible overlap to
// read as a tight 12px collapse.
const SLOT_OVERLAP = 12
const BACK_X = MAX_BODY_W / 2 + MIN_BODY_W / 2 - SLOT_OVERLAP

// Subtle outer-scale dip during BEHIND so the back card feels like it
// passes "deeper" behind the foreground cards. The card's inner content
// is already at the SMALL layout, so this is the only scaling applied.
//
// Both magnitudes are kept small so BEHIND reads as a gentle horizontal
// pass-through rather than a dramatic dive. The previous larger values
// (ARC_Y=56, scale=0.82) made the BEHIND card visually dominant — the
// eye locked onto it as "the main motion" and read its arrival as the
// reference moment, making it appear to come "later" than the SHRINK
// card even when both end at the same instant.
const BEHIND_SCALE = 0.9
const ARC_Y = 28

// Vertical lift applied to the front-center card so its bottom edge
// sits FRONT_BOTTOM_GAP pixels ABOVE the bottom edge of the two back
// cards.
//
// All wrappers share the same vertical anchor and the body is
// top-anchored inside the SVG canvas, so when both cards are at y=0:
//   LARGE bottom (in SVG coords) = SHADOW_PAD_Y + MAX_BODY_H = 56 + 240 = 296
//   SMALL bottom (in SVG coords) = SHADOW_PAD_Y + MIN_BODY_H = 56 + 220 = 276
// The LARGE card's bottom is therefore (MAX_BODY_H - MIN_BODY_H) =
// 20px BELOW the SMALL card's bottom by default. To raise the LARGE
// bottom to FRONT_BOTTOM_GAP above the SMALL bottom we must shift it
// up by that 20px height differential PLUS the desired gap.
const FRONT_BOTTOM_GAP = 24
const FRONT_Y_LIFT = MAX_BODY_H - MIN_BODY_H + FRONT_BOTTOM_GAP // = 44

const STAGE = {
  SHRINK: 0,
  BEHIND: 1,
  GROW: 2,
} as const

type StageKey = (typeof STAGE)[keyof typeof STAGE]

// Per-stage outer keyframes. All three stages now use 3-keyframe x
// arrays where the last two entries are identical — the card slides
// from start → destination over the first ARRIVE fraction of the
// tween, then HOLDS at the destination for the remaining (1 - ARRIVE).
//
// This gives every card a true settled period at the end of its
// motion. The BEHIND card (which travels 2x the horizontal distance
// of SHRINK / GROW) thus reaches its destination at the same moment
// as the others, with zero terminal velocity, instead of still
// rushing into position when the other two have already settled.
// Per-slot baseline y. front-center is lifted by FRONT_Y_LIFT;
// back-left and back-right share the same lower baseline (y = 0).
// SHRINK animates from front-center → back-left, so y goes from
// -FRONT_Y_LIFT down to 0. GROW does the reverse.
const STAGE_KEYS = {
  [STAGE.SHRINK]: {
    x: [0, -BACK_X, -BACK_X],
    y: [-FRONT_Y_LIFT, 0, 0],
    scale: [1, 1],
    zIndex: [3, 1],
  },
  [STAGE.BEHIND]: {
    x: [-BACK_X, BACK_X, BACK_X],
    y: [0, ARC_Y, 0],
    scale: [1, BEHIND_SCALE, 1],
    zIndex: [0, 0],
  },
  [STAGE.GROW]: {
    x: [BACK_X, 0, 0],
    y: [0, -FRONT_Y_LIFT, -FRONT_Y_LIFT],
    scale: [1, 1],
    zIndex: [1, 3],
  },
} satisfies Record<StageKey, unknown>

// Where the card's inner content morphs to by the END of each stage.
// SHRINK ends at small (back-left), BEHIND ends at small (back-right),
// GROW ends at large (front-center).
const MORPH_END: Record<StageKey, MorphState> = {
  [STAGE.SHRINK]: 'small',
  [STAGE.BEHIND]: 'small',
  [STAGE.GROW]: 'large',
}

// Initial settled state matches frame 0 of the source recording:
//   back-left = HERO (about to do BEHIND, currently at small layout),
//   front-center = SQUARE (about to do SHRINK, currently at large layout),
//   back-right = GRID4 (about to do GROW, currently at small layout).
const CARDS: Array<{ variant: Variant; firstStage: StageKey }> = [
  { variant: 'hero', firstStage: STAGE.BEHIND },
  { variant: 'square', firstStage: STAGE.SHRINK },
  { variant: 'grid4', firstStage: STAGE.GROW },
]

const NEXT_STAGE: Record<StageKey, StageKey> = {
  [STAGE.SHRINK]: STAGE.BEHIND,
  [STAGE.BEHIND]: STAGE.GROW,
  [STAGE.GROW]: STAGE.SHRINK,
}

const PREV_STAGE: Record<StageKey, StageKey> = {
  [STAGE.SHRINK]: STAGE.GROW,
  [STAGE.BEHIND]: STAGE.SHRINK,
  [STAGE.GROW]: STAGE.BEHIND,
}

const stageAtTick = (firstStage: StageKey, tick: number): StageKey => {
  let s: StageKey = firstStage
  for (let i = 1; i < tick; i++) s = NEXT_STAGE[s]
  return s
}

const initialFor = (firstStage: StageKey) => {
  const k = STAGE_KEYS[firstStage]
  return { x: k.x[0], y: k.y[0], scale: k.scale[0], zIndex: k.zIndex[0] }
}

// Stage timing — slow enough that the inner cell morph reads clearly.
// Timing tuned for a calm, subtle loop:
//   TICK_MS  - cadence between tick advances (one full tween + breathing
//              room before the next starts)
//   TWEEN_S  - duration of each tween. Should be < TICK_MS / 1000 so
//              cards visibly settle at front-center for a beat before
//              shifting again.
//   EASE     - cubic-bezier matching M3 "emphasized" — slow start,
//              gentle finish. Reads as deliberate rather than snappy.
//   ARRIVE   - fraction of TWEEN_S at which the active motion phase
//              ends. The remaining (1 - ARRIVE) is a hold period where
//              the card is fully settled. With ARRIVE=0.85, every card
//              "lands" at 85% of the tween (= 1.785s after tick start)
//              and sits motionless for the final 15% (= 0.315s) before
//              the next tick. SHRINK, BEHIND, and GROW all use the
//              same ARRIVE so all three cards visually settle at the
//              same instant.
// TICK_MS - TWEEN_S * 1000 = the silent gap between one transition
// finishing and the next one starting. Tightened to 200ms so the
// carousel reads as nearly continuous — there's still a brief beat
// where the card sits at front-center (the in-tween hold of 315ms
// from ARRIVE=0.85 to TWEEN_S end), but no extended dead time after.
const TICK_MS = 2300
const TWEEN_S = 2.1
const EASE: [number, number, number, number] = [0.32, 0, 0.2, 1]
const ARRIVE = 0.85

const STAGE_W = Math.round(2 * (BACK_X + MIN_BODY_W / 2) + 80)
const STAGE_H = Math.round(MAX_BODY_H + ARC_Y + 96)

export function StoreLoadingAnimation() {
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), TICK_MS)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div
      role="status"
      aria-label="Generating store preview"
      style={{
        position: 'relative',
        width: STAGE_W,
        height: STAGE_H,
      }}
    >
      {CARDS.map((card) => {
        // Each card's morph state is determined by which stage just
        // finished (i.e. where the card currently is), not which one is
        // about to run. At tick 0 that's the previous stage of firstStage.
        const settledStage =
          tick === 0
            ? PREV_STAGE[card.firstStage]
            : stageAtTick(card.firstStage, tick)
        const morphTo = MORPH_END[settledStage]

        if (tick === 0) {
          const init = initialFor(card.firstStage)
          return (
            <motion.div
              key={card.variant}
              initial={false}
              animate={{ x: init.x, y: init.y, scale: init.scale }}
              transition={{ duration: 0 }}
              style={wrapperStyle(init.zIndex)}
            >
              <MorphCard variant={card.variant} morphTo={morphTo} initial />
            </motion.div>
          )
        }

        const stage = settledStage
        const k = STAGE_KEYS[stage]
        const isBehind = stage === STAGE.BEHIND
        const cellTween = { duration: TWEEN_S, ease: EASE }

        return (
          <motion.div
            key={card.variant}
            animate={{
              x: [...k.x],
              y: [...k.y],
              scale: [...k.scale],
              zIndex: [...k.zIndex],
            }}
            transition={{
              duration: TWEEN_S,
              ease: EASE,
              // x: every stage uses the same 3-keyframe profile —
              // active slide from start → destination over the first
              // ARRIVE fraction, then HOLD at destination for the
              // remainder. Because BEHIND, SHRINK, and GROW all use
              // identical times, all three cards are at zero velocity
              // and at their final positions at the same instant
              // (ARRIVE * TWEEN_S = 1.785s after tick start).
              x: { duration: TWEEN_S, ease: EASE, times: [0, ARRIVE, 1] },
              ...(isBehind
                ? {
                    // BEHIND y / scale arc: peaks at the midpoint of
                    // the active motion (ARRIVE/2) and settles back to
                    // baseline at ARRIVE — so the card returns to its
                    // baseline shape at exactly the same moment its x
                    // arrives at the right slot. No residual rising /
                    // sliding after the other cards have settled.
                    y: {
                      duration: TWEEN_S,
                      ease: 'easeInOut',
                      times: [0, ARRIVE / 2, ARRIVE],
                    },
                    scale: {
                      duration: TWEEN_S,
                      ease: 'easeInOut',
                      times: [0, ARRIVE / 2, ARRIVE],
                    },
                  }
                : {
                    // SHRINK / GROW y: rides the same ARRIVE curve as
                    // x so the front-center lift/drop completes at
                    // exactly the moment the slide finishes. Without
                    // explicit times the 3-keyframe y would default to
                    // [0, 0.5, 1] and the lift would settle long
                    // before the slide, producing a visible "drop
                    // first, then slide" two-step.
                    y: {
                      duration: TWEEN_S,
                      ease: EASE,
                      times: [0, ARRIVE, 1],
                    },
                  }),
              zIndex: { duration: TWEEN_S, times: [0, 1] },
            }}
            style={wrapperStyle(k.zIndex[0])}
          >
            <MorphCard
              variant={card.variant}
              morphTo={morphTo}
              transition={cellTween}
            />
          </motion.div>
        )
      })}
    </div>
  )
}

function wrapperStyle(zIndex: number): React.CSSProperties {
  return {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: SVG_W,
    height: SVG_H,
    marginLeft: -SVG_W / 2,
    marginTop: -SVG_H / 2,
    zIndex,
    willChange: 'transform',
  }
}
