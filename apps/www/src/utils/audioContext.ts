import { createSingletonGetter } from "./singletonGenerator";

// Audio Session API (Safari 16.4+), not yet in TypeScript's DOM types.
type NavigatorWithAudioSession = Navigator & { audioSession?: { type: string } };

export const getAudioContext = createSingletonGetter(() => {
  // On iOS, audio routed through Web Audio obeys the mute switch (button on the side of a phone).
  // Our <audio> goes through Web Audio for the visualizer, so it would be silent when muted.
  // "playback" makes it play even with mute enabled (media apps can play sound anyway, e.g. Netflix).
  const { audioSession } = navigator as NavigatorWithAudioSession;
  if (audioSession) audioSession.type = "playback";
  return new AudioContext();
});
