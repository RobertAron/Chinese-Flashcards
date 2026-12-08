import { createSingletonGetter } from "./singletonGenerator";

// Audio Session API (Safari 16.4+), not yet in TypeScript's DOM types.
type NavigatorWithAudioSession = Navigator & { audioSession?: { type: string } };

export const getAudioContext = createSingletonGetter(() => {
  // On iOS, audio routed through Web Audio obeys the silent switch, unlike a plain <audio>
  // element. "playback" makes it play with the switch on, like a media app.
  const { audioSession } = navigator as NavigatorWithAudioSession;
  if (audioSession) audioSession.type = "playback";
  return new AudioContext();
});
