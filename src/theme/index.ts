import { Platform, StyleSheet, type TextStyle } from 'react-native';

/**
 * Reps Count design tokens, with three switchable themes:
 * - original: the app's own dark glass look (electric lime on deep violet aurora)
 * - iosDark:  dark glass in the style of iOS dark mode (system blue, SF font, black)
 * - iosLight: iOS light mode (system blue, SF font, light grey with white frosted cards)
 *
 * Every colour, gradient and font in the app comes from here. The exported objects are
 * filled with the active theme's values by `applyTheme`; the app re-mounts its screens
 * after a switch, so everything re-reads them. Styles use `themed(() => ({...}))`
 * instead of `StyleSheet.create`, so they're rebuilt for the new theme too.
 */

export type ThemeName = 'original' | 'iosDark' | 'iosLight';

type Palette = {
  bg: string;
  bgElevated: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentDeep: string;
  accentSoft: string;
  /** Faint accent wash (selected rows). */
  accentFaint: string;
  accentBorder: string;
  /** Border of a focused text box. */
  accentFocus: string;
  onAccent: string;
  violet: string;
  cyan: string;
  cyanSoft: string;
  pink: string;
  success: string;
  warning: string;
  warningSoft: string;
  warningBorder: string;
  danger: string;
  dangerSoft: string;
  dangerBorder: string;
  /** Trophy / PR colour for icons and text. */
  gold: string;
  goldSoft: string;
  goldBorder: string;
  goldHalo: string;
  goldHaloBorder: string;
  goldPale: string;
  /** Text on a gold fill. */
  onGold: string;
  glassFill: string;
  glassFillStrong: string;
  glassStroke: string;
  glassHighlight: string;
  glassAndroid: string;
  divider: string;
  scrim: string;
  /** Very light fill for cards inside sheets. */
  surface: string;
  /** A touch stronger: text boxes, small round buttons. */
  surfaceStrong: string;
  /** Recessed wells: number fields, segmented controls. */
  sunken: string;
  sheetFill: string;
  sheetAndroid: string;
  tabBarFill: string;
  loginCard: string;
  /** Dims the aurora behind full-screen overlays. */
  backdropDim: string;
  /** Surface colour behind chart dots. */
  chartRing: string;
  toggleOn: string;
  toggleOff: string;
  toggleKnob: string;
  toggleKnobOn: string;
  /** Disc behind a sticker on an error message. */
  stickerDisc: string;
  /** Grab bar at the top of bottom sheets. */
  handle: string;
  /** Unfilled part of progress bars and rings. */
  track: string;
  /** Warm glow along the top of gold (trophy) cards. */
  goldGlow: string;
};

type Gradient = readonly [string, string];
type Gradients = { accent: Gradient; ring: Gradient; violet: Gradient; gold: Gradient };
type Fonts = { display: string; displaySemi: string; body: string; bodyMedium: string; bodySemi: string; bodyBold: string };
type Aurora = { a: string; aOpacity: number; b: string; bOpacity: number; c: string; cOpacity: number };

export type ThemeMeta = {
  name: ThemeName;
  label: string;
  dark: boolean;
  /** expo-blur tint for glass surfaces. */
  blur: 'dark' | 'light';
  statusBar: 'light' | 'dark';
  aurora: Aurora;
  /** True when the theme uses the phone's system font (SF Pro on iPhone). */
  systemFont: boolean;
};

// ---------------------------------------------------------------------------
// Palettes
// ---------------------------------------------------------------------------

const ORIGINAL: Palette = {
  bg: '#06070B',
  bgElevated: '#0E1018',
  text: '#F4F6FB',
  textSecondary: 'rgba(228, 233, 247, 0.66)',
  textMuted: 'rgba(228, 233, 247, 0.42)',
  accent: '#C6F432', // electric lime — primary actions & progress
  accentDeep: '#8FD10C',
  accentSoft: 'rgba(198, 244, 50, 0.14)',
  accentFaint: 'rgba(198, 244, 50, 0.06)',
  accentBorder: 'rgba(198, 244, 50, 0.35)',
  accentFocus: 'rgba(198, 244, 50, 0.55)',
  onAccent: '#0A0C06',
  violet: '#7B6CFF',
  cyan: '#38D5F0',
  cyanSoft: 'rgba(56, 213, 240, 0.14)',
  pink: '#FF5CA8',
  success: '#3EE08F',
  warning: '#FFB547',
  warningSoft: 'rgba(255, 181, 71, 0.1)',
  warningBorder: 'rgba(255, 181, 71, 0.55)',
  danger: '#FF5470',
  dangerSoft: 'rgba(255, 84, 112, 0.14)',
  dangerBorder: 'rgba(255, 84, 112, 0.3)',
  gold: '#FFD66B',
  goldSoft: 'rgba(255, 214, 107, 0.14)',
  goldBorder: 'rgba(255, 214, 107, 0.3)',
  goldHalo: 'rgba(255, 214, 107, 0.22)',
  goldHaloBorder: 'rgba(255, 214, 107, 0.55)',
  goldPale: '#FFF3C4',
  onGold: '#0A0C06',
  glassFill: 'rgba(255, 255, 255, 0.055)',
  glassFillStrong: 'rgba(255, 255, 255, 0.09)',
  glassStroke: 'rgba(255, 255, 255, 0.10)',
  glassHighlight: 'rgba(255, 255, 255, 0.16)',
  glassAndroid: 'rgba(22, 24, 34, 0.82)',
  divider: 'rgba(255, 255, 255, 0.07)',
  scrim: 'rgba(3, 4, 8, 0.6)',
  surface: 'rgba(255, 255, 255, 0.03)',
  surfaceStrong: 'rgba(255, 255, 255, 0.05)',
  sunken: 'rgba(0, 0, 0, 0.3)',
  sheetFill: 'rgba(14, 16, 24, 0.82)',
  sheetAndroid: '#12141D',
  tabBarFill: 'rgba(14, 16, 24, 0.55)',
  loginCard: 'rgba(10, 11, 18, 0.55)',
  backdropDim: 'rgba(3, 4, 8, 0.35)',
  chartRing: '#10121A',
  toggleOn: '#C6F432',
  toggleOff: 'rgba(255, 255, 255, 0.12)',
  toggleKnob: '#E8EBF3',
  toggleKnobOn: '#0A0C06',
  stickerDisc: 'rgba(255, 255, 255, 0.14)',
  handle: 'rgba(255, 255, 255, 0.16)',
  track: 'rgba(255, 255, 255, 0.09)',
  goldGlow: '#FFD66B',
};

/** iOS dark mode: true black, system blue, frosted dark materials. */
const IOS_DARK: Palette = {
  bg: '#000000',
  bgElevated: '#1C1C1E',
  text: '#FFFFFF',
  textSecondary: 'rgba(235, 235, 245, 0.62)',
  textMuted: 'rgba(235, 235, 245, 0.4)',
  accent: '#0A84FF',
  accentDeep: '#0071E3',
  accentSoft: 'rgba(10, 132, 255, 0.2)',
  accentFaint: 'rgba(10, 132, 255, 0.08)',
  accentBorder: 'rgba(10, 132, 255, 0.45)',
  accentFocus: 'rgba(10, 132, 255, 0.75)',
  onAccent: '#FFFFFF',
  violet: '#5E5CE6',
  cyan: '#64D2FF',
  cyanSoft: 'rgba(100, 210, 255, 0.16)',
  pink: '#FF375F',
  success: '#FF9F0A', // orange instead of green (user's choice) for 'better' numbers
  warning: '#FF9F0A',
  warningSoft: 'rgba(255, 159, 10, 0.12)',
  warningBorder: 'rgba(255, 159, 10, 0.55)',
  danger: '#FF453A',
  dangerSoft: 'rgba(255, 69, 58, 0.16)',
  dangerBorder: 'rgba(255, 69, 58, 0.35)',
  gold: '#FFD60A',
  goldSoft: 'rgba(255, 214, 10, 0.14)',
  goldBorder: 'rgba(255, 214, 10, 0.3)',
  goldHalo: 'rgba(255, 214, 10, 0.2)',
  goldHaloBorder: 'rgba(255, 214, 10, 0.55)',
  goldPale: '#FFF6C2',
  onGold: '#000000',
  glassFill: 'rgba(255, 255, 255, 0.07)',
  glassFillStrong: 'rgba(255, 255, 255, 0.11)',
  glassStroke: 'rgba(255, 255, 255, 0.12)',
  glassHighlight: 'rgba(255, 255, 255, 0.14)',
  glassAndroid: 'rgba(28, 28, 30, 0.94)',
  divider: 'rgba(84, 84, 88, 0.5)',
  scrim: 'rgba(0, 0, 0, 0.55)',
  surface: 'rgba(118, 118, 128, 0.12)',
  surfaceStrong: 'rgba(118, 118, 128, 0.2)',
  sunken: 'rgba(118, 118, 128, 0.24)',
  sheetFill: 'rgba(28, 28, 30, 0.86)',
  sheetAndroid: '#1C1C1E',
  tabBarFill: 'rgba(22, 22, 24, 0.6)',
  loginCard: 'rgba(28, 28, 30, 0.6)',
  backdropDim: 'rgba(0, 0, 0, 0.35)',
  chartRing: '#161618',
  toggleOn: '#FF9F0A', // orange toggles (user's choice)
  toggleOff: 'rgba(120, 120, 128, 0.32)',
  toggleKnob: '#FFFFFF',
  toggleKnobOn: '#FFFFFF',
  stickerDisc: 'rgba(255, 255, 255, 0.16)',
  handle: 'rgba(235, 235, 245, 0.3)',
  track: 'rgba(118, 118, 128, 0.32)',
  goldGlow: '#FF9F0A', // warm amber: a yellow glow over dark glass reads olive
};

/** iOS light mode: grouped grey background, white frosted cards, system blue. */
const IOS_LIGHT: Palette = {
  bg: '#F2F2F7',
  bgElevated: '#FFFFFF',
  text: '#000000',
  textSecondary: 'rgba(60, 60, 67, 0.68)',
  textMuted: 'rgba(60, 60, 67, 0.48)',
  accent: '#007AFF',
  accentDeep: '#0062CC',
  accentSoft: 'rgba(0, 122, 255, 0.12)',
  accentFaint: 'rgba(0, 122, 255, 0.06)',
  accentBorder: 'rgba(0, 122, 255, 0.35)',
  accentFocus: 'rgba(0, 122, 255, 0.6)',
  onAccent: '#FFFFFF',
  violet: '#5856D6',
  cyan: '#0A9FD8',
  cyanSoft: 'rgba(50, 173, 230, 0.14)',
  pink: '#FF2D55',
  success: '#E07B00', // orange instead of green (user's choice); a touch deeper so it reads on white
  warning: '#E08600',
  warningSoft: 'rgba(255, 149, 0, 0.1)',
  warningBorder: 'rgba(255, 149, 0, 0.5)',
  danger: '#FF3B30',
  dangerSoft: 'rgba(255, 59, 48, 0.1)',
  dangerBorder: 'rgba(255, 59, 48, 0.3)',
  gold: '#A86F00', // dark enough to read on white and on pale yellow
  goldSoft: 'rgba(255, 204, 0, 0.16)',
  goldBorder: 'rgba(214, 160, 0, 0.35)',
  goldHalo: 'rgba(255, 204, 0, 0.25)',
  goldHaloBorder: 'rgba(214, 160, 0, 0.6)',
  goldPale: '#FFF3C4',
  onGold: '#1C1400',
  glassFill: 'rgba(255, 255, 255, 0.72)',
  glassFillStrong: 'rgba(255, 255, 255, 0.86)',
  glassStroke: 'rgba(0, 0, 0, 0.06)',
  glassHighlight: 'rgba(255, 255, 255, 0.9)',
  glassAndroid: 'rgba(255, 255, 255, 0.94)',
  divider: 'rgba(60, 60, 67, 0.16)',
  scrim: 'rgba(0, 0, 0, 0.28)',
  surface: 'rgba(118, 118, 128, 0.06)',
  surfaceStrong: 'rgba(118, 118, 128, 0.1)',
  sunken: 'rgba(118, 118, 128, 0.12)',
  sheetFill: 'rgba(242, 242, 247, 0.9)',
  sheetAndroid: '#F2F2F7',
  tabBarFill: 'rgba(255, 255, 255, 0.7)',
  loginCard: 'rgba(255, 255, 255, 0.75)',
  backdropDim: 'rgba(255, 255, 255, 0.2)',
  chartRing: '#FFFFFF',
  toggleOn: '#FF9500', // orange toggles (user's choice)
  toggleOff: 'rgba(120, 120, 128, 0.16)',
  toggleKnob: '#FFFFFF',
  toggleKnobOn: '#FFFFFF',
  stickerDisc: 'rgba(0, 0, 0, 0.06)',
  handle: 'rgba(60, 60, 67, 0.3)',
  track: 'rgba(118, 118, 128, 0.18)',
  goldGlow: '#FFB800',
};

const GRADIENTS: Record<ThemeName, Gradients> = {
  original: {
    accent: ['#D8FF5A', '#A6E31A'],
    ring: ['#C6F432', '#38D5F0'],
    violet: ['#8F7FFF', '#5B4BEA'],
    gold: ['#FFD66B', '#FF9F43'],
  },
  iosDark: {
    accent: ['#3D9BFF', '#0A84FF'],
    ring: ['#0A84FF', '#64D2FF'],
    violet: ['#7D7AFF', '#5E5CE6'],
    gold: ['#FFD60A', '#FF9F0A'],
  },
  iosLight: {
    accent: ['#2E90FF', '#007AFF'],
    ring: ['#007AFF', '#32ADE6'],
    violet: ['#7472F0', '#5856D6'],
    gold: ['#FFC800', '#FF9500'],
  },
};

/** The phone's own font: SF Pro on iPhone, Roboto on Android, the system UI font on the web. */
const SYSTEM_FONT =
  Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  }) ?? 'System';

const BRAND_FONTS: Fonts = {
  display: 'Sora_700Bold',
  displaySemi: 'Sora_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
};
const SYSTEM_FONTS: Fonts = {
  display: SYSTEM_FONT,
  displaySemi: SYSTEM_FONT,
  body: SYSTEM_FONT,
  bodyMedium: SYSTEM_FONT,
  bodySemi: SYSTEM_FONT,
  bodyBold: SYSTEM_FONT,
};

const META: Record<ThemeName, ThemeMeta> = {
  original: {
    name: 'original',
    label: 'Original',
    dark: true,
    blur: 'dark',
    statusBar: 'light',
    systemFont: false,
    aurora: { a: '#7B6CFF', aOpacity: 0.55, b: '#38D5F0', bOpacity: 0.32, c: '#C6F432', cOpacity: 0.16 },
  },
  iosDark: {
    name: 'iosDark',
    label: 'iOS Dark',
    dark: true,
    blur: 'dark',
    statusBar: 'light',
    systemFont: true,
    aurora: { a: '#5E5CE6', aOpacity: 0.42, b: '#0A84FF', bOpacity: 0.26, c: '#BF5AF2', cOpacity: 0.14 },
  },
  iosLight: {
    name: 'iosLight',
    label: 'iOS Light',
    dark: false,
    blur: 'light',
    statusBar: 'dark',
    systemFont: true,
    aurora: { a: '#5AC8FA', aOpacity: 0.22, b: '#AF52DE', bOpacity: 0.12, c: '#007AFF', cOpacity: 0.1 },
  },
};

export const THEMES: ThemeName[] = ['original', 'iosDark', 'iosLight'];
export const themeLabel = (name: ThemeName) => META[name].label;
/** A few colours of each theme, for the picker's little previews. */
export const themePreview = (name: ThemeName) => {
  const p = name === 'original' ? ORIGINAL : name === 'iosDark' ? IOS_DARK : IOS_LIGHT;
  return { bg: p.bg, card: name === 'iosLight' ? '#FFFFFF' : p.bgElevated, accent: p.accent, text: p.text, muted: p.textMuted, stroke: p.glassStroke };
};

// ---------------------------------------------------------------------------
// The live values (filled by applyTheme)
// ---------------------------------------------------------------------------

/**
 * Keeps a live token object switchable forever. In development, Reanimated "freezes" any object
 * that reaches the UI thread (it swaps each key for a read-only getter), and on phones something
 * hands `colors` over, after which applyTheme could no longer change it: the first theme stuck.
 * The freeze skips non-configurable keys, so make every key non-configurable but still writable.
 * (Every theme has the same keys, so nothing is ever added or removed.)
 */
function keepSwitchable<T extends object>(obj: T): T {
  for (const key of Object.keys(obj)) {
    Object.defineProperty(obj, key, {
      value: (obj as Record<string, unknown>)[key],
      writable: true,
      enumerable: true,
      configurable: false,
    });
  }
  return obj;
}

export const colors: Palette = keepSwitchable({ ...ORIGINAL });
export const gradients: Gradients = keepSwitchable({ ...GRADIENTS.original });
export const fonts: Fonts = keepSwitchable({ ...BRAND_FONTS });
export const theme: ThemeMeta = keepSwitchable({ ...META.original });

export const space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

type TypeName = 'hero' | 'title' | 'headline' | 'body' | 'bodyStrong' | 'caption' | 'label' | 'number' | 'numberSm';

function buildType(f: Fonts, system: boolean): Record<TypeName, TextStyle> {
  // The brand fonts carry their weight in the font file; the system font needs fontWeight.
  const w = (weight: TextStyle['fontWeight']) => (system ? { fontWeight: weight } : {});
  return {
    hero: { fontFamily: f.display, fontSize: 34, lineHeight: 40, letterSpacing: system ? 0.2 : -0.8, ...w('700') },
    title: { fontFamily: f.display, fontSize: 24, lineHeight: 30, letterSpacing: system ? 0.1 : -0.5, ...w('700') },
    headline: { fontFamily: f.displaySemi, fontSize: 17, lineHeight: 22, letterSpacing: system ? -0.4 : -0.2, ...w('600') },
    body: { fontFamily: f.body, fontSize: 15, lineHeight: 22, ...w('400') },
    bodyStrong: { fontFamily: f.bodySemi, fontSize: 15, lineHeight: 22, ...w('600') },
    caption: { fontFamily: f.bodyMedium, fontSize: 13, lineHeight: 18, ...w('500') },
    label: { fontFamily: f.bodySemi, fontSize: 11, lineHeight: 14, letterSpacing: system ? 0.6 : 1.4, textTransform: 'uppercase', ...w('600') },
    number: { fontFamily: f.display, fontSize: 40, lineHeight: 46, letterSpacing: system ? -0.4 : -1.2, fontVariant: ['tabular-nums'], ...w('700') },
    numberSm: { fontFamily: f.display, fontSize: 22, lineHeight: 28, letterSpacing: system ? -0.2 : -0.6, fontVariant: ['tabular-nums'], ...w('700') },
  };
}

export const type: Record<TypeName, TextStyle> = keepSwitchable(buildType(BRAND_FONTS, false));
export type TypeVariant = TypeName;

let version = 0;

/** Switch every token to another theme. Call before (re)mounting the screens. */
export function applyTheme(name: ThemeName) {
  if (theme.name === name && version > 0) return;
  const palette = name === 'original' ? ORIGINAL : name === 'iosDark' ? IOS_DARK : IOS_LIGHT;
  const f = META[name].systemFont ? SYSTEM_FONTS : BRAND_FONTS;
  Object.assign(colors, palette);
  Object.assign(gradients, GRADIENTS[name]);
  Object.assign(fonts, f);
  Object.assign(theme, META[name]);
  const t = buildType(f, META[name].systemFont);
  for (const key of Object.keys(t) as TypeName[]) type[key] = t[key];
  version++;
}

/** The style-sheet shape StyleSheet.create accepts. */
type Styles = Parameters<typeof StyleSheet.create>[0];

/**
 * Like `StyleSheet.create`, but the styles are rebuilt whenever the theme changes.
 * Write `const styles = themed(() => ({ ... }))` and use `styles.x` as usual.
 */
export function themed<S extends Styles>(factory: () => S & Styles): Readonly<S> {
  let cache: Readonly<S> | null = null;
  let builtFor = -1;
  const current = (): Readonly<S> => {
    if (!cache || builtFor !== version) {
      cache = StyleSheet.create(factory());
      builtFor = version;
    }
    return cache;
  };
  return new Proxy({} as Readonly<S>, {
    get: (_, key) => current()[key as keyof S],
    has: (_, key) => key in current(),
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor: (_, key) => Object.getOwnPropertyDescriptor(current(), key),
  });
}

/** Height reserved at the bottom of scroll views for the floating tab bar. */
export const TAB_BAR_SPACE = 120;
/** Max content width so the layout looks right on tablets / desktop web. */
export const MAX_WIDTH = 560;

export const APP_NAME = 'Reps Count';
