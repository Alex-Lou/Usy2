/**
 * The call's sounds, made on the spot (no file to carry): a soft two-note ring for a call
 * coming in, the « tuuut » while the other phone rings. One at a time; stop() silences it.
 */
type Tone = "incoming" | "ringback";

const PATTERNS: Record<Tone, { notes: [number, number][]; every: number; volume: number }> = {
  // [frequency, length in s], played every `every` seconds
  incoming: { notes: [[880, 0.18], [660, 0.18], [880, 0.18], [660, 0.32]], every: 2.2, volume: 0.18 },
  ringback: { notes: [[425, 1.2]], every: 4, volume: 0.08 },
};

let context: AudioContext | null = null;
let timer: number | null = null;

function play(tone: Tone) {
  if (!context) return;
  const { notes, volume } = PATTERNS[tone];
  let at = context.currentTime;
  for (const [frequency, length] of notes) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.02);
    gain.gain.setValueAtTime(volume, at + length - 0.04);
    gain.gain.linearRampToValueAtTime(0, at + length);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + length);
    at += length + 0.04;
  }
}

export function startTone(tone: Tone): void {
  stopTone();
  try {
    context ??= new AudioContext();
    void context.resume();
  } catch {
    return; // no sound here: the screen still shows the call
  }
  play(tone);
  timer = window.setInterval(() => play(tone), PATTERNS[tone].every * 1000);
}

export function stopTone(): void {
  if (timer !== null) window.clearInterval(timer);
  timer = null;
}
