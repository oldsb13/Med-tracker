/**
 * Tactile Web Audio synthesizer & safe haptic feedback helper.
 * Produces delicate, organic sounds without any external audio assets.
 */

let ctx = null;
let soundEnabled = true;

export function setSoundEnabled(enabled) {
  soundEnabled = Boolean(enabled);
}

function getContext() {
  if (!soundEnabled) return null;
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function haptic(pattern = 10) {
  try {
    if (navigator && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore on unsupported platforms
  }
}

export function playTap() {
  const ac = getContext();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
  gain.gain.setValueAtTime(0.05, now);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.05);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.055);
}

export function playPillBounce(intensity = 0.4) {
  const ac = getContext();
  if (!ac) return;
  const vol = Math.min(0.032, Math.max(0.006, intensity * 0.025));
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'triangle';
  const base = 340 + Math.random() * 190;
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.exponentialRampToValueAtTime(base * 0.55, now + 0.032);
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.036);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.04);
}

export function playTake() {
  haptic([12, 30, 18]);
  const ac = getContext();
  if (!ac) return;
  const now = ac.currentTime;

  // Soft juicy pop
  const pop = ac.createOscillator();
  const popGain = ac.createGain();
  pop.type = 'sine';
  pop.frequency.setValueAtTime(280, now);
  pop.frequency.exponentialRampToValueAtTime(640, now + 0.09);
  popGain.gain.setValueAtTime(0.09, now);
  popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
  pop.connect(popGain);
  popGain.connect(ac.destination);
  pop.start(now);
  pop.stop(now + 0.15);

  // Subtle crystalline confirmation chime
  const chime = ac.createOscillator();
  const chimeGain = ac.createGain();
  chime.type = 'sine';
  chime.frequency.setValueAtTime(880, now + 0.055);
  chimeGain.gain.setValueAtTime(0.0001, now);
  chimeGain.gain.setValueAtTime(0.055, now + 0.055);
  chimeGain.gain.exponentialRampToValueAtTime(0.0006, now + 0.36);
  chime.connect(chimeGain);
  chimeGain.connect(ac.destination);
  chime.start(now + 0.05);
  chime.stop(now + 0.38);
}

export function playUndo() {
  haptic(8);
  const ac = getContext();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(620, now);
  osc.frequency.exponentialRampToValueAtTime(320, now + 0.13);
  gain.gain.setValueAtTime(0.055, now);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.16);
}

export function playAllTaken() {
  haptic([10, 40, 12, 40, 24]);
  const ac = getContext();
  if (!ac) return;
  const now = ac.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    const start = now + i * 0.075;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.048, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.55);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(start);
    osc.stop(start + 0.58);
  });
}

export function playBeadTick() {
  const ac = getContext();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1100 + Math.random() * 650, now);
  gain.gain.setValueAtTime(0.011, now);
  gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.022);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.025);
}
