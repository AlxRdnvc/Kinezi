import { voicePacket } from "@kinezi/protocol/lobby";

// 80 ms mono speech frames at 8 kHz. Square-root companding preserves quiet speech.
export function capture(context: AudioContext, stream: MediaStream, send: (frame: string) => void) {
  const source = context.createMediaStreamSource(stream);
  const processor = context.createScriptProcessor(2048, 1, 1);
  const frame = new Uint8Array(640);
  let phase = 0,
    sum = 0,
    samples = 0,
    index = 0,
    peak = 0,
    tail = 0;
  processor.onaudioprocess = (event) => {
    for (const sample of event.inputBuffer.getChannelData(0)) {
      sum += sample;
      samples++;
      phase += 8000;
      if (phase < context.sampleRate) continue;
      phase -= context.sampleRate;
      const x = Math.min(1, Math.max(-1, sum / samples));
      sum = 0;
      samples = 0;
      peak = Math.max(peak, Math.abs(x));
      frame[index++] = 128 + Math.round(Math.sign(x) * Math.sqrt(Math.abs(x)) * 127);
      if (index === frame.length) {
        if (peak > 0.008) tail = 4;
        if (tail > 0 && stream.getAudioTracks()[0]?.enabled) {
          send(btoa(String.fromCharCode(...frame)));
          tail--;
        }
        index = 0;
        peak = 0;
      }
    }
  };
  source.connect(processor);
  processor.connect(context.destination);
  return () => {
    processor.onaudioprocess = null;
    source.disconnect();
    processor.disconnect();
  };
}

export function playFrame(
  context: AudioContext,
  destination: AudioNode,
  raw: unknown,
  next: number,
) {
  const frame = voicePacket.safeParse(raw);
  if (!frame.success || context.state !== "running" || next > context.currentTime + 0.32)
    return next;
  const data = atob(frame.data);
  const buffer = context.createBuffer(1, data.length, 8000);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const x = (data.charCodeAt(i) - 128) / 127;
    samples[i] = x * Math.abs(x);
  }
  const audio = context.createBufferSource();
  audio.buffer = buffer;
  audio.connect(destination);
  const start = next > context.currentTime ? next : context.currentTime + 0.07;
  audio.start(start);
  return start + buffer.duration;
}
