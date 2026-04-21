import { motion } from 'motion/react'

/**
 * Parametric "skeleton store template" card.
 *
 * Replaces the static SVG snapshot approach. Instead of rendering one of
 * two pre-rendered SVGs and crossfading between them, this component
 * renders the card body and inner cells as `motion.rect` elements whose
 * dimensions interpolate between the LARGE (front-center) and SMALL
 * (back-left/back-right) layouts.
 *
 * That means the inner block heights/widths *continuously* morph as the
 * card travels between positions in the carousel — there is no swap
 * moment. A grid4 card going to the back literally has its small cells
 * compress in height (78 → 48) and its big cells stretch in height
 * (130 → 140), driven by the same easing curve as the slide. To the
 * eye it reads as a single fluid container reshaping itself.
 *
 * Layouts are extracted from the source SVGs (template-1/2/3) so block
 * positions, padding, and aspect ratios match the design 1:1 in both end
 * states.
 */

export type Variant = 'hero' | 'square' | 'grid4'
export type MorphState = 'large' | 'small'

type Cell = {
  x: number
  y: number
  w: number
  h: number
  // Whether the storefront icon is overlaid on this cell.
  icon?: boolean
  // Bars in the hero variant get a different look (small pill, no
  // watercolor / no icon).
  bar?: boolean
}

type Layout = {
  bodyW: number
  bodyH: number
  cells: Cell[]
}

// Layouts measured directly from the source SVG assets.
const LAYOUTS: Record<Variant, Record<MorphState, Layout>> = {
  hero: {
    large: {
      bodyW: 224,
      bodyH: 240,
      cells: [
        { x: 12, y: 12, w: 200, h: 168, icon: true },
        { x: 12, y: 188, w: 200, h: 16, bar: true },
        { x: 12, y: 212, w: 120, h: 16, bar: true },
      ],
    },
    small: {
      bodyW: 180,
      bodyH: 220,
      cells: [
        { x: 12, y: 12, w: 156, h: 148, icon: true },
        { x: 12, y: 168, w: 156, h: 16, bar: true },
        { x: 12, y: 192, w: 120, h: 16, bar: true },
      ],
    },
  },
  square: {
    large: {
      bodyW: 224,
      bodyH: 240,
      cells: [{ x: 12, y: 12, w: 200, h: 216, icon: true }],
    },
    small: {
      bodyW: 180,
      bodyH: 220,
      cells: [{ x: 12, y: 12, w: 156, h: 196, icon: true }],
    },
  },
  grid4: {
    large: {
      bodyW: 224,
      bodyH: 240,
      cells: [
        { x: 12, y: 12, w: 96, h: 130, icon: true },
        { x: 12, y: 150, w: 96, h: 78 },
        { x: 116, y: 12, w: 96, h: 78 },
        { x: 116, y: 98, w: 96, h: 130 },
      ],
    },
    small: {
      bodyW: 180,
      bodyH: 220,
      cells: [
        { x: 12, y: 12, w: 74, h: 140, icon: true },
        { x: 12, y: 160, w: 74, h: 48 },
        { x: 94, y: 12, w: 74, h: 48 },
        { x: 94, y: 68, w: 74, h: 140 },
      ],
    },
  },
}

// Outer SVG canvas matches the LARGE source SVG (336x352), which already
// includes ~56px of drop-shadow padding around the 224x240 body. Both
// sizes render inside this same canvas, centered, so the body's morphing
// dimensions don't shift the SVG bounding box around.
export const SVG_W = 336
export const SVG_H = 352
const SHADOW_PAD_X = (SVG_W - 224) / 2 // = 56
const SHADOW_PAD_Y = (SVG_H - 240) / 2 // = 56

// Stage size needs to know the maximum body footprint to allocate room.
export const MAX_BODY_W = 224
export const MAX_BODY_H = 240
export const MIN_BODY_W = 180
export const MIN_BODY_H = 220

const CORNER_R = 8
const CELL_R = 4
const BAR_R = 8

type Props = {
  variant: Variant
  morphTo: MorphState
  /**
   * Tween applied to every animating sub-element. Should match the
   * carousel's slide tween so the cell morph and the slide are
   * perceptually a single motion.
   */
  transition?: object
  /**
   * Set true on the very first render so cells snap to their initial
   * layout instead of animating from a stale prior state.
   */
  initial?: boolean
}

export function MorphCard({
  variant,
  morphTo,
  transition,
  initial = false,
}: Props) {
  const layout = LAYOUTS[variant][morphTo]

  // Body is centered horizontally inside the SVG canvas. Vertically we
  // anchor to the LARGE body's top edge (so as the body shrinks vertically
  // when going to SMALL, it shrinks "downward from the top" — this keeps
  // the icon roughly at a stable y as the card morphs, which reads as
  // less jittery than a center-vertical anchor).
  const bodyX = (SVG_W - layout.bodyW) / 2
  const bodyY = SHADOW_PAD_Y // top-anchored

  const tween = initial ? { duration: 0 } : transition

  return (
    <svg
      width={SVG_W}
      height={SVG_H}
      viewBox={`0 0 ${SVG_W} ${SVG_H}`}
      style={{ display: 'block', overflow: 'visible' }}
      aria-hidden
    >
      <Defs />

      {/* Card body: rounded white rect with 1px blue border and the
          ambient drop shadow defined in <Defs />. */}
      <motion.rect
        initial={false}
        animate={{
          x: bodyX,
          y: bodyY,
          width: layout.bodyW,
          height: layout.bodyH,
        }}
        transition={tween}
        rx={CORNER_R}
        ry={CORNER_R}
        fill="white"
        stroke="#84ADFF"
        strokeWidth={2}
        filter="url(#card-shadow)"
        shapeRendering="crispEdges"
      />

      {/* Inner cells. Each cell is its own motion.rect that animates
          from its current layout to the new one when morphTo flips. */}
      {layout.cells.map((cell, i) => {
        const cx = bodyX + cell.x
        const cy = bodyY + cell.y
        return (
          <CellGroup
            key={`${variant}-${i}`}
            variant={variant}
            cell={cell}
            x={cx}
            y={cy}
            tween={tween}
          />
        )
      })}
    </svg>
  )
}

function CellGroup({
  variant,
  cell,
  x,
  y,
  tween,
}: {
  variant: Variant
  cell: Cell
  x: number
  y: number
  tween: object | undefined
}) {
  const r = cell.bar ? BAR_R : CELL_R

  // Bars use the same watercolor gradient as image cells. Because the
  // gradient is defined in objectBoundingBox units, it auto-stretches
  // to the bar's wide-and-thin shape — saturated blue at the left,
  // pale → white toward the right.
  if (cell.bar) {
    return (
      <motion.rect
        initial={false}
        animate={{ x, y, width: cell.w, height: cell.h }}
        transition={tween}
        rx={r}
        ry={r}
        fill="url(#watercolor)"
      />
    )
  }

  // Cells with watercolor: a single rect filled with the watercolor
  // radial gradient. The gradient uses objectBoundingBox units so it
  // stretches with the cell as it morphs.
  return (
    <>
      <motion.rect
        initial={false}
        animate={{ x, y, width: cell.w, height: cell.h }}
        transition={tween}
        rx={r}
        ry={r}
        fill="url(#watercolor)"
      />
      {cell.icon && (
        <StorefrontIcon
          variant={variant}
          cell={cell}
          x={x}
          y={y}
          tween={tween}
        />
      )}
    </>
  )
}

/**
 * Per-variant icon sizing. Numbers are taken from the source SVGs:
 *   - grid4: cell is narrow (96 / 74), icon fills ~48% of width.
 *   - hero:  cell is wide (200), icon is ~22% of width — a focal
 *            point rather than a fill.
 *   - square: cell is wide (200), icon is ~26% of width.
 *
 * The icon's natural aspect comes from the source symbol viewBox
 * (44 wide × 36 tall = 1.22).
 */
const ICON_W_FRAC: Record<Variant, number> = {
  grid4: 0.48,
  hero: 0.23,
  square: 0.26,
}

const ICON_NATURAL_ASPECT = 44 / 36
const ICON_CENTER_Y = 0.48

function StorefrontIcon({
  variant,
  cell,
  x,
  y,
  tween,
}: {
  variant: Variant
  cell: Cell
  x: number
  y: number
  tween: object | undefined
}) {
  const wFromWidth = cell.w * ICON_W_FRAC[variant]
  const wFromHeight = cell.h * 0.7 * ICON_NATURAL_ASPECT
  const iconW = Math.min(wFromWidth, wFromHeight)
  const iconH = iconW / ICON_NATURAL_ASPECT

  const iconX = x + (cell.w - iconW) / 2
  const iconY = y + cell.h * ICON_CENTER_Y - iconH / 2

  return (
    <motion.use
      href="#storefront"
      initial={false}
      animate={{ x: iconX, y: iconY, width: iconW, height: iconH }}
      transition={tween}
    />
  )
}

/**
 * SVG defs: drop shadow filter, watercolor gradient, storefront icon
 * symbol. Defined once per card; with three cards on stage we get three
 * `<defs>` blocks. Ids are document-scoped (not per-card) because all
 * cards share the same visual language.
 */
function Defs() {
  return (
    <defs>
      <filter
        id="card-shadow"
        x="-30%"
        y="-30%"
        width="160%"
        height="160%"
        filterUnits="objectBoundingBox"
        colorInterpolationFilters="sRGB"
      >
        <feGaussianBlur in="SourceAlpha" stdDeviation="14" />
        <feOffset dy="8" />
        <feColorMatrix
          type="matrix"
          values="0 0 0 0 0.519608 0 0 0 0 0.678431 0 0 0 0 1 0 0 0 0.35 0"
        />
        <feMerge>
          <feMergeNode />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>

      {/* Watercolor: linear gradient flowing diagonally from saturated
          blue at the top-left toward white. The endpoint is pushed
          beyond the right edge of the bounding box (x2=1.3) so the
          pure-white stop sits OFF-canvas. The visible portion of any
          filled element covers only ~0% → ~77% of the gradient, which
          ends in a soft pale-blue (around #E0EAFF) instead of pure
          white. Same angle as before (~19° downward tilt), just a
          longer line — saturated blue stays anchored at the left edge,
          the white pocket no longer appears on the right edge of bars
          or cells. y2 scaled with x2 to preserve the diagonal angle. */}
      <linearGradient
        id="watercolor"
        x1="0"
        y1="0"
        x2="1.3"
        y2="0.455"
        gradientUnits="objectBoundingBox"
      >
        <stop offset="0%" stopColor="#7DA7FF" />
        <stop offset="35%" stopColor="#A8C5FF" />
        <stop offset="68%" stopColor="#DCE8FF" />
        <stop offset="100%" stopColor="#FFFFFF" />
      </linearGradient>

      {/* Storefront icon — paths copied verbatim from the source SVG
          (template-2 / grid4 large, top-left cell). The viewBox is set
          to the icon's absolute coord range in the source so all path
          coordinates resolve correctly when the symbol is `<use>`'d at
          any size. preserveAspectRatio="xMidYMid meet" (default) keeps
          the icon's natural proportions inside whatever box we render
          it into. */}
      <symbol
        id="storefront"
        viewBox="223 180 45 38"
        overflow="visible"
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Building front (white) */}
        <path
          d="M230.317 193.916V213.835C230.335 214.011 230.429 214.783 230.987 215.315C231.308 215.62 231.641 215.716 231.819 215.748H263.961C264.107 215.732 264.603 215.652 265.016 215.15C265.533 214.52 265.511 213.714 265.505 213.58C265.447 212.218 265.521 204.612 265.505 194.171"
          fill="white"
        />
        {/* Awning silhouette (white base) */}
        <path
          d="M228.951 189.65C230.752 186.266 232.15 183.801 232.65 183.001C232.782 182.79 233.067 182.343 233.606 182.084C234.011 181.888 234.383 181.869 234.585 181.873H260.872C261.046 181.873 261.628 181.853 262.186 182.196C262.601 182.449 262.845 182.806 262.98 183.051C264.287 185.271 265.593 187.493 266.901 189.712V195.091C266.829 196.934 265.393 198.422 263.644 198.551C262.049 198.671 260.523 197.636 260.015 196.038C259.486 197.596 258.012 198.649 256.367 198.643C254.724 198.637 253.258 197.578 252.737 196.018C252.526 196.397 252.119 197.014 251.397 197.506C250.368 198.212 249.323 198.246 248.625 198.27C247.809 198.298 246.621 198.336 245.442 197.582C243.984 196.647 243.543 195.135 243.432 194.698C243.402 195.063 243.258 196.206 242.335 197.135C241.322 198.154 239.716 198.565 238.278 198.029C236.414 197.335 235.919 195.458 235.877 195.292C235.556 196.998 234.092 198.232 232.453 198.252C230.64 198.274 229.031 196.808 228.889 194.882C228.907 193.137 228.927 191.393 228.945 189.648L228.951 189.65Z"
          fill="white"
        />
        {/* Awning panel #1 (blue) */}
        <path
          d="M232.921 182.957C233.031 182.818 233.269 182.554 233.665 182.381C234.112 182.185 234.513 182.209 234.688 182.231C235.444 182.243 236.202 182.255 236.958 182.269C237.03 182.269 237.327 182.285 237.52 182.508C237.754 182.778 237.748 183.244 237.461 183.609C236.785 185.65 236.108 187.692 235.432 189.732C235.249 190.113 235.283 190.516 235.506 190.737C235.556 190.785 235.66 190.869 235.841 190.905C235.847 192.4 235.853 193.894 235.859 195.39C235.797 195.739 235.604 196.553 234.91 197.233C233.616 198.499 231.801 198.1 231.671 198.07C230.281 197.741 229.19 196.559 228.879 195.055C228.901 193.254 228.923 191.453 228.945 189.652C230.269 187.42 231.593 185.191 232.918 182.959L232.921 182.957Z"
          fill="#84ADFF"
        />
        {/* Awning panel #2 (blue) */}
        <path
          d="M244.756 182.916C244.854 182.888 244.995 182.83 245.073 182.697C245.161 182.549 245.097 182.425 245.167 182.324C245.298 182.132 245.755 182.232 245.837 182.25C246.936 182.481 249.006 182.35 249.652 182.288C250.164 182.238 250.537 182.16 250.861 182.4C251.22 182.665 251.283 183.139 251.307 183.311C251.449 184.298 251.957 186.604 252.685 189.787C252.749 190.317 252.799 190.869 252.835 191.442C252.935 193.079 252.883 194.585 252.751 195.931C251.327 197.658 249.361 198.59 247.662 198.215C246.766 198.017 246.024 197.475 245.895 197.377C245.542 197.114 244.57 196.37 244.239 195.107C244.128 194.679 244.128 194.342 244.128 194.14C244.128 192.72 244.012 191.3 244.002 189.88C243.988 187.756 244.341 185.634 244.221 183.514C244.215 183.401 244.187 183.02 244.389 182.9C244.501 182.832 244.648 182.87 244.76 182.914L244.756 182.916Z"
          fill="#84ADFF"
        />
        {/* Awning panel #3 (blue) */}
        <path
          d="M257.224 181.932C258.89 182.034 259.893 181.986 260.519 181.914C260.657 181.898 260.948 181.862 261.319 181.932C261.319 181.932 262.093 182.08 262.829 182.806C263.59 183.557 265.16 186.132 266.863 189.804C267.063 192.249 266.731 194.143 266.416 195.368C266.024 196.894 265.641 197.422 265.15 197.749C264.171 198.405 262.809 198.23 261.893 197.711C260.683 197.027 260.29 195.763 260.126 195.236C259.883 194.453 259.923 193.064 260.015 190.324C260.023 190.105 260.029 189.923 260.033 189.804C259.095 187.179 258.16 184.557 257.222 181.932H257.224Z"
          fill="#84ADFF"
        />
        {/* Awning bottom shadow line (dark blue) */}
        <path
          d="M254.604 183.308C253.537 183.751 252.482 184.22 251.401 184.629C250.32 185.037 249.217 185.398 248.103 185.713C245.873 186.342 243.591 186.776 241.288 187.018C239.992 187.153 238.689 187.213 237.389 187.269C237.347 187.269 237.347 187.333 237.389 187.335C238.562 187.377 239.734 187.315 240.903 187.209C242.072 187.104 243.186 186.95 244.319 186.747C246.613 186.334 248.87 185.721 251.058 184.916C252.273 184.469 253.491 183.976 254.624 183.348C254.646 183.336 254.63 183.298 254.608 183.308H254.604Z"
          fill="#00359E"
        />
        {/* Awning small details (white) */}
        <path
          d="M231.607 188.335C231.426 188.031 231.649 187.517 231.954 187.244C232.507 186.745 233.534 186.841 233.741 187.268C233.887 187.569 233.616 188.008 233.368 188.235C232.838 188.724 231.857 188.749 231.607 188.335Z"
          fill="white"
        />
        <path
          d="M232.674 186.15C232.204 185.57 232.744 184.363 233.418 183.693C233.498 183.616 234.467 182.672 235.056 182.999C235.546 183.273 235.458 184.256 235.303 184.786C235.081 185.548 234.403 186.469 233.516 186.473C233.414 186.473 232.938 186.475 232.672 186.15H232.674Z"
          fill="white"
        />
        {/* Door (blue) */}
        <path
          d="M262.651 199.686H255.894C254.965 199.686 254.211 200.439 254.211 201.369V213.187C254.211 214.117 254.965 214.87 255.894 214.87H262.651C263.581 214.87 264.334 214.117 264.334 213.187V201.369C264.334 200.439 263.581 199.686 262.651 199.686Z"
          fill="#84ADFF"
        />
        {/* Awning corner highlight */}
        <path
          d="M230.927 186.005C231.276 185.714 231.563 185.457 231.781 185.257C232.124 184.944 232.405 184.667 232.674 184.264C232.846 184.007 233.007 183.762 232.922 183.644C232.8 183.474 232.255 183.69 232.229 183.7C231.795 184.468 231.36 185.235 230.925 186.003L230.927 186.005Z"
          fill="white"
        />
        {/* Door knob */}
        <path
          d="M258.603 200.988C258.617 200.687 258.854 200.368 259.199 200.368C259.542 200.368 259.795 200.689 259.795 200.988C259.795 201.385 259.355 201.716 259.002 201.609C258.752 201.533 258.593 201.252 258.605 200.988H258.603Z"
          fill="white"
        />
        {/* Door handle */}
        <path
          d="M256.269 203.022C256.642 202.635 256.525 202.4 256.84 202.155C257.171 201.895 257.396 202.083 257.757 201.808C257.966 201.648 258.238 201.325 258.18 201.014C258.09 200.541 257.29 200.384 257.089 200.344C256.806 200.288 255.988 200.126 255.426 200.667C254.893 201.177 254.993 201.935 255.053 202.404C255.087 202.665 255.174 203.329 255.523 203.421C255.813 203.497 256.146 203.15 256.267 203.024L256.269 203.022Z"
          fill="white"
        />
        {/* Awning hanging detail */}
        <path
          d="M263.309 196.299C263.575 195.278 264.829 194.542 265.282 194.829C265.649 195.063 265.565 196.014 265.17 196.634C264.771 197.26 263.928 197.755 263.515 197.49C263.192 197.282 263.216 196.666 263.309 196.299Z"
          fill="white"
        />
        {/* Awning highlight dot */}
        <path
          d="M243.888 183.795C243.755 183.718 243.804 183.422 243.814 183.375C243.858 183.135 244.044 182.828 244.237 182.854C244.403 182.874 244.54 183.133 244.51 183.351C244.467 183.674 244.05 183.891 243.89 183.797L243.888 183.795Z"
          fill="#D1E0FF"
        />
        {/* Awning lighter shadow */}
        <path
          d="M240.275 198.236C239.904 198.266 239.65 198.174 239.509 198.109C238.643 197.696 238.402 196.425 238.677 195.63C238.777 195.34 238.91 195.219 238.95 195.183C239.239 194.93 239.614 194.969 240.191 195.009C241.653 195.109 242.089 194.694 242.398 195.033C242.482 195.125 242.718 195.45 242.387 196.372C242.319 196.645 242.145 197.171 241.679 197.59C241.405 197.835 241.118 197.967 240.996 198.021C240.713 198.148 240.458 198.206 240.275 198.236Z"
          fill="#D1E0FF"
        />
        {/* Window (light blue) */}
        <path
          d="M251.09 199.686H233.662C232.904 199.686 232.289 200.3 232.289 201.058V213.498C232.289 214.256 232.904 214.87 233.662 214.87H251.09C251.848 214.87 252.462 214.256 252.462 213.498V201.058C252.462 200.3 251.848 199.686 251.09 199.686Z"
          fill="#D1E0FF"
        />
        {/* Window cross detail #1 */}
        <path
          d="M252.386 208.71C250.222 210.738 248.056 212.766 245.893 214.795H246.692C248.615 212.958 250.537 211.123 252.462 209.286C252.438 209.095 252.412 208.901 252.388 208.71H252.386Z"
          fill="#00359E"
        />
        {/* Window cross detail #2 */}
        <path
          d="M252.462 209.81C250.872 211.497 249.283 213.184 247.694 214.871H250.043C250.849 213.872 251.656 212.873 252.462 211.876V209.81Z"
          fill="#00359E"
        />
        {/* Window cross detail #3 */}
        <path
          d="M237.965 199.686C236.073 200.988 234.182 202.29 232.289 203.592V204.113C234.389 202.655 236.489 201.197 238.588 199.739C238.38 199.721 238.173 199.702 237.963 199.684L237.965 199.686Z"
          fill="#00359E"
        />
        {/* Window cross detail #4 */}
        <path
          d="M238.894 199.742C236.693 201.289 234.491 202.837 232.289 204.384V204.608C234.585 202.98 236.88 201.351 239.174 199.724C239.08 199.73 238.988 199.736 238.894 199.742Z"
          fill="#00359E"
        />
        {/* Door knob highlight */}
        <path
          d="M256.157 207.248C256.463 207.248 256.71 207.001 256.71 206.696C256.71 206.391 256.463 206.144 256.157 206.144C255.852 206.144 255.605 206.391 255.605 206.696C255.605 207.001 255.852 207.248 256.157 207.248Z"
          fill="#00359E"
        />
        {/* Awning outline (stroke) */}
        <path
          d="M228.951 189.65C230.752 186.266 232.15 183.801 232.65 183.001C232.782 182.79 233.067 182.343 233.606 182.084C234.011 181.888 234.383 181.869 234.585 181.873H260.872C261.046 181.873 261.628 181.853 262.186 182.196C262.601 182.449 262.845 182.806 262.98 183.051C264.287 185.271 265.593 187.493 266.901 189.712V195.091C266.829 196.934 265.393 198.422 263.644 198.551C262.049 198.671 260.523 197.636 260.015 196.038C259.486 197.596 258.012 198.649 256.367 198.643C254.724 198.637 253.258 197.578 252.737 196.018C252.526 196.397 252.119 197.014 251.397 197.506C250.368 198.212 249.323 198.246 248.625 198.27C247.809 198.298 246.621 198.336 245.442 197.582C243.984 196.647 243.543 195.135 243.432 194.698C243.402 195.063 243.258 196.206 242.335 197.135C241.322 198.154 239.716 198.565 238.278 198.029C236.414 197.335 235.919 195.458 235.877 195.292C235.556 196.998 234.092 198.232 232.453 198.252C230.64 198.274 229.031 196.808 228.889 194.882C228.907 193.137 228.927 191.393 228.945 189.648L228.951 189.65Z"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="M229.399 189.748C241.715 189.764 254.03 189.782 266.345 189.798"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M235.881 195.295V190.289"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M243.436 194.941V190.177"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M252.777 196.126V190.891"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M260.016 196.05V189.884"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Building outline (stroke) */}
        <path
          d="M230.317 197.64V214.165C230.335 214.31 230.429 214.951 230.987 215.393C231.308 215.647 231.641 215.724 231.819 215.752H263.961C264.107 215.738 264.603 215.672 265.016 215.256C265.533 214.733 265.511 214.063 265.505 213.953V197.853"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Window pane divider (stroke) */}
        <path
          d="M252.462 201.435V202.452"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M252.462 202.751V212.998"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M250.861 214.871H233.915"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M232.289 213.022V201.026C232.289 200.286 232.89 199.686 233.63 199.686H251.122C251.144 199.686 251.166 199.686 251.188 199.686"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Door outline (stroke) */}
        <path
          d="M262.651 199.686H255.894C254.965 199.686 254.211 200.439 254.211 201.369V213.187C254.211 214.117 254.965 214.87 255.894 214.87H262.651C263.581 214.87 264.334 214.117 264.334 213.187V201.369C264.334 200.439 263.581 199.686 262.651 199.686Z"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="M256.157 207.248C256.463 207.248 256.71 207.001 256.71 206.696C256.71 206.391 256.463 206.144 256.157 206.144C255.852 206.144 255.605 206.391 255.605 206.696C255.605 207.001 255.852 207.248 256.157 207.248Z"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* Hanging price tag (small element bottom-left of icon) */}
        <path
          d="M224.888 216.31C224.95 214.872 224.98 213.378 224.974 211.832C224.97 210.865 224.95 209.92 224.918 208.998C224.9 208.793 224.88 208.247 225.239 207.906C225.403 207.75 225.584 207.696 225.84 207.636C226.803 207.415 227.643 207.399 227.98 207.395C228.341 207.391 228.807 207.391 229.354 207.403C229.461 207.409 229.797 207.443 230.082 207.706C230.249 207.862 230.331 208.031 230.371 208.135C230.744 209.232 231.105 210.418 231.438 211.689C231.777 212.987 232.046 214.226 232.26 215.388C232.283 215.508 232.307 215.695 232.273 215.923C232.254 216.054 232.23 216.208 232.128 216.363C231.966 216.607 231.713 216.697 231.603 216.728C230.624 216.912 229.505 217.06 228.269 217.123C227.296 217.173 226.394 217.163 225.576 217.119C225.517 217.109 225.261 217.066 225.072 216.832C224.896 216.615 224.892 216.377 224.892 216.312L224.888 216.31Z"
          fill="#84ADFF"
        />
        <path
          d="M224.912 208.693C224.793 209.756 224.633 210.875 224.428 212.042C224.26 212.993 224.073 213.905 223.873 214.77C223.853 214.862 223.819 215.003 223.774 215.175C223.638 215.676 223.562 215.791 223.598 215.965C223.62 216.072 223.688 216.206 224.037 216.447C224.294 216.625 224.713 216.868 225.311 217.03"
          fill="#84ADFF"
        />
        <path
          d="M229.685 211.677L229.719 212.216C229.725 212.301 229.659 212.377 229.571 212.383L229.108 212.413C229.023 212.419 228.957 212.493 228.961 212.581L228.991 213.043C228.997 213.129 228.931 213.205 228.843 213.211L228.305 213.245C228.219 213.251 228.143 213.185 228.137 213.097L228.107 212.631C228.101 212.545 228.027 212.479 227.94 212.483L227.473 212.513C227.387 212.519 227.311 212.453 227.306 212.365L227.272 211.827C227.266 211.741 227.331 211.665 227.419 211.659L227.958 211.625C228.043 211.619 228.119 211.685 228.125 211.773L228.155 212.24C228.161 212.325 228.235 212.391 228.323 212.387L228.714 212.361C228.799 212.355 228.865 212.282 228.861 212.194L228.831 211.731C228.825 211.645 228.891 211.57 228.979 211.564L229.517 211.53C229.603 211.524 229.679 211.59 229.685 211.677Z"
          fill="#00359E"
        />
        <path
          d="M229.585 215.6C229.803 215.001 230.451 214.788 230.548 214.758C230.738 214.7 231.302 214.525 231.56 214.824C231.735 215.027 231.689 215.362 231.587 215.57C231.428 215.901 231.081 216.007 230.718 216.118C230.52 216.178 229.761 216.409 229.555 216.108C229.453 215.959 229.531 215.741 229.583 215.598L229.585 215.6Z"
          fill="white"
        />
        <path
          d="M230.415 213.891C230.301 213.627 230.415 213.266 230.698 213.153C230.909 213.069 231.177 213.139 231.284 213.304C231.478 213.603 231.131 214.198 230.794 214.192C230.622 214.19 230.477 214.03 230.417 213.889L230.415 213.891Z"
          fill="white"
        />
        {/* Tag outline (stroke) */}
        <path
          d="M224.888 216.31C224.95 214.872 224.98 213.378 224.974 211.832C224.97 210.865 224.95 209.92 224.918 208.998C224.9 208.793 224.88 208.247 225.239 207.906C225.403 207.75 225.584 207.696 225.84 207.636C226.803 207.415 227.643 207.399 227.98 207.395C228.341 207.391 228.807 207.391 229.354 207.403C229.461 207.409 229.796 207.443 230.082 207.706C230.249 207.862 230.331 208.031 230.371 208.135C230.744 209.232 231.105 210.418 231.438 211.689C231.777 212.987 232.046 214.226 232.26 215.388C232.283 215.508 232.307 215.695 232.273 215.923C232.254 216.054 232.23 216.208 232.128 216.363C231.966 216.607 231.713 216.697 231.603 216.728C230.624 216.912 229.505 217.06 228.269 217.123C227.296 217.173 226.394 217.163 225.576 217.119C225.517 217.109 225.261 217.066 225.072 216.832C224.896 216.615 224.892 216.377 224.892 216.312L224.888 216.31Z"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="M224.912 208.693C224.793 209.756 224.633 210.875 224.428 212.042C224.26 212.993 224.073 213.905 223.873 214.77C223.853 214.862 223.819 215.003 223.774 215.175C223.638 215.676 223.562 215.791 223.598 215.965C223.62 216.072 223.688 216.206 224.037 216.447C224.294 216.625 224.713 216.868 225.311 217.03"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="M226.711 208.807C226.183 208.221 226.095 207.429 226.446 206.909C226.655 206.6 227.026 206.374 227.427 206.352C228.067 206.318 228.484 206.819 228.638 207.002C229.051 207.497 229.088 208.057 229.09 208.259"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="M226.703 209.014C226.818 209.014 226.911 208.922 226.911 208.807C226.911 208.692 226.818 208.6 226.703 208.6C226.589 208.6 226.496 208.692 226.496 208.807C226.496 208.922 226.589 209.014 226.703 209.014Z"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="M229.092 208.514C229.207 208.514 229.3 208.422 229.3 208.307C229.3 208.192 229.207 208.1 229.092 208.1C228.978 208.1 228.885 208.192 228.885 208.307C228.885 208.422 228.978 208.514 229.092 208.514Z"
          stroke="#00359E"
          strokeWidth="0.424"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </symbol>
    </defs>
  )
}
