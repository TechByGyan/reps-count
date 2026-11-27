import { Asset } from 'expo-asset';
import { Image } from 'expo-image';
import type { StyleProp, ImageStyle } from 'react-native';

/** The gorilla mascot sticker pack (transparent WebP images in assets/stickers). */
const STICKERS = {
  flex: require('../../../assets/stickers/flex.webp'),
  roar: require('../../../assets/stickers/roar.webp'),
  pr: require('../../../assets/stickers/pr.webp'),
  complete: require('../../../assets/stickers/complete.webp'),
  deadlift: require('../../../assets/stickers/deadlift.webp'),
  squat: require('../../../assets/stickers/squat.webp'),
  rest: require('../../../assets/stickers/rest.webp'),
  hydrate: require('../../../assets/stickers/hydrate.webp'),
  thumbs: require('../../../assets/stickers/thumbs.webp'),
  letsgo: require('../../../assets/stickers/letsgo.webp'),
  tired: require('../../../assets/stickers/tired.webp'),
  proud: require('../../../assets/stickers/proud.webp'),
} as const;

export type StickerName = keyof typeof STICKERS;

let preloading: Promise<unknown> | null = null;
/** Download every sticker ahead of time, so the first reward pops in with its picture (not a blank). */
export function preloadStickers() {
  preloading ??= Asset.loadAsync(Object.values(STICKERS)).catch(() => {
    preloading = null; // try again next time; a missing preload only means a slower first pop
  });
  return preloading;
}

export function Sticker({
  name,
  size,
  label,
  style,
}: {
  name: StickerName;
  size: number;
  /** Read out by screen readers; leave empty when the sticker is only decoration. */
  label?: string;
  style?: StyleProp<ImageStyle>;
}) {
  return (
    <Image
      source={STICKERS[name]}
      style={[{ width: size, height: size }, style]}
      contentFit="contain"
      accessible={!!label}
      accessibilityLabel={label}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
    />
  );
}
