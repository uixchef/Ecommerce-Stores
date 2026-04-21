/**
 * Single skeleton "store template" card used inside the loading animation.
 *
 * The visual is rendered straight from the source design SVGs (extracted
 * one-card-per-file from `template-{1,2,3}.svg` via `scripts/extract-cards.py`),
 * so it carries the original watercolor blue gradient, drop shadow, blue
 * border, and detailed storefront icon — matching the design system 1:1.
 *
 * Three layout variants are supported:
 *   - hero   : large image area on top + two horizontal bars at the bottom
 *   - square : single large image area
 *   - grid4  : 4-cell grid (one big cell + three smaller cells)
 *
 * Each variant ships in TWO sizes from the source templates:
 *   - large : 224 x 240 body (~0.93 aspect, almost square) → front-center
 *   - small : 180 x 220 body (~0.82 aspect, taller)        → back-left / back-right
 *
 * The two sizes have visibly different inner proportions (the grid4's 4
 * cells, the hero's image-vs-bars ratio, etc.), so the carousel renders
 * BOTH sizes per card and crossfades between them as a card moves between
 * front and back positions. That produces the "container shape morphs into
 * the slot it's heading to" effect from the source recording.
 */

import HeroLarge from '../assets/card-t3-c.svg?react'
import SquareLarge from '../assets/card-t1-c.svg?react'
import Grid4Large from '../assets/card-t2-c.svg?react'

import HeroSmall from '../assets/card-t1-l.svg?react'
import SquareSmall from '../assets/card-t2-l.svg?react'
import Grid4Small from '../assets/card-t1-r.svg?react'

export type Variant = 'hero' | 'square' | 'grid4'
export type Size = 'large' | 'small'

// Outer SVG dimensions include the drop-shadow padding. The carousel uses
// the LARGE wrapper for layout (so both sizes are visually centered inside
// the same motion.div).
export const CARD_LG = {
  svgW: 336,
  svgH: 352,
  bodyW: 224,
  bodyH: 240,
} as const

export const CARD_SM = {
  svgW: 292,
  svgH: 332,
  bodyW: 180,
  bodyH: 220,
} as const

const LARGE: Record<Variant, React.FunctionComponent<React.SVGProps<SVGSVGElement>>> = {
  hero: HeroLarge,
  square: SquareLarge,
  grid4: Grid4Large,
}

const SMALL: Record<Variant, React.FunctionComponent<React.SVGProps<SVGSVGElement>>> = {
  hero: HeroSmall,
  square: SquareSmall,
  grid4: Grid4Small,
}

type Props = {
  variant: Variant
  size: Size
}

export function StoreCard({ variant, size }: Props) {
  const Asset = (size === 'large' ? LARGE : SMALL)[variant]
  const dims = size === 'large' ? CARD_LG : CARD_SM
  return (
    <Asset
      width={dims.svgW}
      height={dims.svgH}
      style={{ display: 'block', overflow: 'visible' }}
      aria-hidden
    />
  )
}
