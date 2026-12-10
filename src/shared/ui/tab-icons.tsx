import type { ColorValue } from 'react-native'
import Svg, { Circle, Line, Path } from 'react-native-svg'

/**
 * Solid versions of two Lucide icons for the chosen tab (owner 2026-12-10): a filled disc in the tab's colour with the inside
 * drawn in white, since filling the outline icon would hide its needle or face. Same 24-unit grid as Lucide, so they line up.
 */
type Props = { color: ColorValue; size: number }

const INSIDE = '#FFFFFF'

export function CompassSolid({ color, size }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={10.75} fill={color} />
      <Path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z" fill={INSIDE} />
    </Svg>
  )
}

export function SmileSolid({ color, size }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={INSIDE} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={12} cy={12} r={10.75} fill={color} stroke="none" />
      <Path d="M8 14s1.5 2 4 2 4-2 4-2" />
      <Line x1={9} x2={9.01} y1={9} y2={9} strokeWidth={2.5} />
      <Line x1={15} x2={15.01} y1={9} y2={9} strokeWidth={2.5} />
    </Svg>
  )
}
