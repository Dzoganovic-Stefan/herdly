import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// Simple 24 px line icons (stroke ~2, round caps) as in the design system.
export type IconName =
  | 'home' | 'cow' | 'milk' | 'plus' | 'search' | 'chevron' | 'back' | 'check';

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
  plus: ['M12 5v14M5 12h14'],
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4-4'],
  chevron: ['M9 6l6 6-6 6'], // points right
  back: ['M15 6l-6 6 6 6'], // points left
  check: ['M5 12.5l4.5 4.5L19 7'],
};

type Props = { name: IconName; color: ColorValue; size?: number };

export function Icon({ name, color, size = 22 }: Props) {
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
