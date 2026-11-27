import { BlurView } from 'expo-blur';
import type { ReactNode, Ref } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, MAX_WIDTH, radius, space, theme, themed } from '@/theme';

import { AppText } from './AppText';
import { IconButton } from './IconButton';

/**
 * Glass bottom sheet (slides up over the current screen).
 * Used instead of extra screens to keep the app small.
 */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  scrollRef,
  overlay,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Pinned under the scrollable content (e.g. a Save button). */
  footer?: ReactNode;
  /** Lets the content scroll itself, e.g. to show a newly added row. */
  scrollRef?: Ref<ScrollViewInstance>;
  /** Drawn on top of everything in the sheet (e.g. a reward animation). Doesn't block touches by itself. */
  overlay?: ReactNode;
}) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close">
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} />
        </Pressable>

        <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
          {Platform.OS === 'android' ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.sheetAndroid }]} />
          ) : (
            <>
              <BlurView intensity={60} tint={theme.blur} style={StyleSheet.absoluteFill} />
              <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.sheetFill }]} />
            </>
          )}
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <AppText variant="title">{title}</AppText>
              {subtitle && (
                <AppText variant="caption" tone="muted">
                  {subtitle}
                </AppText>
              )}
            </View>
            <IconButton icon="close" label="Close" size={36} onPress={onClose} />
          </View>
          <ScrollView
            ref={scrollRef}
            style={{ flexShrink: 1 }}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          {footer && <View style={styles.footer}>{footer}</View>}
          {overlay}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themed(() => ({
  root: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  panel: {
    width: '100%',
    maxWidth: MAX_WIDTH + 40,
    maxHeight: '90%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.glassStroke,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.handle,
    marginTop: space.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
  body: { paddingHorizontal: space.xl, paddingBottom: space.lg, gap: space.lg },
  footer: { paddingHorizontal: space.xl, paddingTop: space.sm },
}));
