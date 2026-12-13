import { Buffer } from 'node:buffer'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const SAMPLE_RATE = 48_000
const SECONDS = 4

/**
 * A WAV for Chromium's fake microphone that never stops "talking": harmonics with a moving pitch
 * and a syllable-like swell. Chromium's own fake microphone only beeps briefly once a second,
 * which LiveKit does not reliably count as speech (it failed on CI), and a steady tone would be
 * removed by the browser's noise suppression. Chromium plays the file in a loop.
 */
export function fakeVoiceFile(): string {
  const samples = SAMPLE_RATE * SECONDS
  const wav = Buffer.alloc(44 + samples * 2)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + samples * 2, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20) // PCM
  wav.writeUInt16LE(1, 22) // mono
  wav.writeUInt32LE(SAMPLE_RATE, 24)
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(samples * 2, 40)

  let phase = 0
  for (let index = 0; index < samples; index++) {
    const time = index / SAMPLE_RATE
    phase += 2 * Math.PI * (170 + 50 * Math.sin(2 * Math.PI * 1.5 * time)) / SAMPLE_RATE
    let voice = 0
    for (let harmonic = 1; harmonic <= 8; harmonic++)
      voice += Math.sin(phase * harmonic) / harmonic
    const swell = 0.75 + 0.25 * Math.sin(2 * Math.PI * 4 * time)
    wav.writeInt16LE(Math.round(voice * swell * 0.35 * 32767), 44 + index * 2)
  }

  const path = join(tmpdir(), 'kangeikai-e2e-voice.wav')
  writeFileSync(path, wav)
  return path
}
