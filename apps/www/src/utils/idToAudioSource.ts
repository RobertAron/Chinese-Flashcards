let warningLogged = false;
function getUrl() {
  if (!warningLogged) {
    console.warn("Using R2.dev subdomain. Not suitable for prod.");
    warningLogged = true;
  }
  return "https://pub-e683ff6c0a5345b8af9cb2df0fbc7e43.r2.dev";
}

type AudioResource = { id: number; audioKey: string | null };
type ImageResource = { id: number; imageKey: string | null };

export const phraseAudioKey = ({ id, audioKey }: AudioResource) => audioKey ?? `phrases/${id}.mp3`;

export function wordToAudioSource({ id, audioKey }: AudioResource) {
  return `${getUrl()}/${audioKey ?? `words/${id}.mp3`}`;
}
export function phraseToAudioSource(phrase: AudioResource) {
  return `${getUrl()}/${phraseAudioKey(phrase)}`;
}
export function phraseToImageSource({ id, imageKey }: ImageResource) {
  return `${getUrl()}/${imageKey ?? `phrases/${id}.webp`}`;
}
