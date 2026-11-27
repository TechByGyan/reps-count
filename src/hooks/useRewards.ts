import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect } from 'react';

import { haptics } from '@/lib/haptics';
import { useAuth } from '@/providers/AuthProvider';

const chime = require('../../assets/sounds/chime.wav');
const fanfare = require('../../assets/sounds/pr.wav');
const finale = require('../../assets/sounds/complete.wav');
const badgeSound = require('../../assets/sounds/badge.wav');

/**
 * Feedback for a logged set: a short vibration and a soft chime.
 * Both follow the user's Sound / Haptics settings.
 */
export function useRewards() {
  const { profile } = useAuth();
  const soundOn = profile?.sound_on ?? true;
  const hapticsOn = profile?.haptics_on ?? true;
  const player = useAudioPlayer(chime);
  const prPlayer = useAudioPlayer(fanfare);
  const finalePlayer = useAudioPlayer(finale);
  const badgePlayer = useAudioPlayer(badgeSound);

  useEffect(() => {
    // A UI sound: mix with the user's music, and stay quiet when the phone is on silent.
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }, []);

  const play = useCallback(
    (p: typeof player) => {
      if (!soundOn) return;
      try {
        p.seekTo(0);
        p.play();
      } catch {
        // Sound is a bonus; never let it break logging.
      }
    },
    [soundOn],
  );
  const playChime = useCallback(() => play(player), [play, player]);

  /** A normal set. */
  const setLogged = useCallback(() => {
    if (hapticsOn) haptics.medium();
    playChime();
  }, [hapticsOn, playChime]);

  /** The last set of the day was ticked: a success buzz now; the celebration screen plays the fanfare. */
  const dayFinished = useCallback(() => {
    if (hapticsOn) haptics.success();
  }, [hapticsOn]);

  /** The full-screen "workout complete" celebration: its own fanfare and a triple buzz. */
  const celebrate = useCallback(() => {
    if (hapticsOn) {
      haptics.heavy();
      setTimeout(() => haptics.success(), 180);
      setTimeout(() => haptics.heavy(), 420);
    }
    play(finalePlayer);
  }, [hapticsOn, play, finalePlayer]);

  /** A new personal record: a stronger double buzz and its own fanfare. */
  const newPr = useCallback(() => {
    if (hapticsOn) {
      haptics.heavy();
      setTimeout(() => haptics.success(), 140);
    }
    play(prPlayer);
  }, [hapticsOn, play, prPlayer]);

  /** A challenge badge unlocked: its own fanfare and a long, building buzz. */
  const badge = useCallback(() => {
    if (hapticsOn) {
      haptics.medium();
      setTimeout(() => haptics.heavy(), 150);
      setTimeout(() => haptics.success(), 360);
      setTimeout(() => haptics.heavy(), 640);
    }
    play(badgePlayer);
  }, [hapticsOn, play, badgePlayer]);

  return { setLogged, dayFinished, newPr, celebrate, badge };
}
