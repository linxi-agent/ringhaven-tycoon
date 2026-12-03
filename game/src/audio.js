// Synthesised sound effects with WebAudio: no audio files, nothing fetched.
// The context is created on the first user gesture, as browsers require.
let ctx = null;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, at, dur, type = 'sine', gain = 0.08) {
  const ac = ensureContext();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, ac.currentTime + at);
  amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + at + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(ac.currentTime + at);
  osc.stop(ac.currentTime + at + dur + 0.02);
}

export function playCue(cue, muted) {
  if (muted || !cue) return;
  if (cue === 'coin') { tone(1180, 0, 0.07, 'square', 0.03); tone(1560, 0.05, 0.09, 'square', 0.03); }
  else if (cue === 'build') { tone(220, 0, 0.12, 'triangle', 0.1); tone(330, 0.07, 0.14, 'triangle', 0.09); tone(440, 0.14, 0.16, 'triangle', 0.07); }
  else if (cue === 'click') tone(660, 0, 0.05, 'sine', 0.05);
  else if (cue === 'error') tone(160, 0, 0.16, 'sawtooth', 0.05);
  else if (cue === 'start') { tone(523, 0, 0.12, 'triangle', 0.08); tone(784, 0.1, 0.18, 'triangle', 0.08); }
  else if (cue === 'day') { tone(880, 0, 0.1, 'sine', 0.06); tone(1174, 0.09, 0.14, 'sine', 0.05); }
  else if (cue === 'win') [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.22, 'triangle', 0.09));
  else if (cue === 'lose') [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.16, 0.24, 'triangle', 0.08));
}
