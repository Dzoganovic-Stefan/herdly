import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// Simple 24 px line icons (stroke ~2, round caps) as in the design system.
// Only the three tab icons for now; more are added with the screens that need them.
export type IconName = 'home' | 'cow' | 'milk';

const paths: Record<IconName, string[]> = {
  home: ['M3 11.5 12 4l9 7.5', 'M5.5 10v9.5h13V10', 'M10 19.5v-5h4v5'],
  // Cow head: face, ears/horns and two eyes
  cow: [
    'M7 8c0-2 1.5-3 5-3s5 1 5 3v6.5c0 2.5-2 4.5-5 4.5s-5-2-5-4.5V8z',
    'M7 8 3.5 6M17 8l3.5-2',
    'M9.5 11.5v.01M14.5 11.5v.01',
    'M9.5 16.5h5',
  ],
  // Milk bottle
  milk: [
    'M9.5 3h5M10 3v3.5L7.5 10v10a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V10L14 6.5V3',
    'M7.5 13.5h9',
  ],
};

type Props = { name: IconName; color: ColorValue; size?: number };

export function TabIcon({ name, color, size = 22 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {paths[name].map((d) => (
        <Path
          key={d}
          d={d}
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}
