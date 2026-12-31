const rate = 22050;

// Two separated alerts with a soft attack and a ringing tail.
function alert(first, second) {
  const samples = new Float64Array(rate * 2);
  for (const [index, hz] of [first, second].entries()) {
    for (let i = 0; i < rate * .8; i++) {
      const t = i / rate, phase = 2 * Math.PI * hz * t;
      const envelope = Math.min(1, t / .035, (.8 - t) / .15) * Math.exp(-4 * t);
      samples[Math.round((.1 + .85 * index) * rate) + i] =
        envelope * (Math.sin(phase) + .13 * Math.sin(phase * 2));
    }
  }
  const peak = samples.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  samples.forEach((v, i) => wav.writeInt16LE(Math.round((23200 * v) / peak), 44 + i * 2));
  return wav;
}

export const sounds = {
  'ridgeline/pictures/turn-coming.wav': () => alert(554, 831),
  'ridgeline/pictures/off-route.wav': () => alert(659, 330),
};

export function sameSound(a, b) {
  if (!a.subarray(0, 44).equals(b.subarray(0, 44))) return false;
  for (let i = 44; i < b.length; i += 2) if (Math.abs(a.readInt16LE(i) - b.readInt16LE(i)) > 1) return false;
  return a.length === b.length;
}
