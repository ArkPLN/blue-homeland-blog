#!/usr/bin/env node
/**
 * Pre-generate the Sonnet demo track.
 *
 * The page used to download the whole MP3, decode it, run onset analysis and
 * only then render anything. On a slow origin that meant minutes behind a
 * loading overlay. Everything that can be computed ahead of time is baked here:
 *
 *   src/features/sonnet/track.generated.json   lyrics + onset-aligned timings
 *   public/media/qingmingshanghetu-cover.jpg   downscaled cover art
 *
 * The runtime then paints the scene from the JSON immediately and streams the
 * audio separately, so playback no longer gates the first frame.
 *
 * The engine is TypeScript with extensionless imports, so it is loaded through
 * Vite's SSR module runner instead of Node's ESM resolver.
 *
 * Usage: node scripts/build-sonnet-track.mjs
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseFile } from 'music-metadata'
import { createServer } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = resolve(root, 'public/media/qingmingshanghetu')
const jsonOut = resolve(root, 'src/features/sonnet/track.generated.json')
const coverOut = resolve(root, 'public/media/qingmingshanghetu-cover.jpg')

/** Decode the track to mono float PCM with ffmpeg (matches the browser's decode). */
function decodePcm(path) {
  const args = ['-v', 'error', '-i', path, '-ac', '1', '-ar', '44100', '-f', 'f32le', 'pipe:1']
  const buffer = execFileSync('ffmpeg', args, { maxBuffer: 1024 * 1024 * 512 })
  return {
    samples: new Float32Array(buffer.buffer, buffer.byteOffset, buffer.byteLength / 4),
    sampleRate: 44100,
  }
}

const metadata = await parseFile(source, { duration: true })
const { samples, sampleRate } = decodePcm(source)

const vite = await createServer({
  root,
  logLevel: 'error',
  server: { middlewareMode: true },
  appType: 'custom',
})

let built
let onsets
try {
  const lyrics = await vite.ssrLoadModule('/src/features/sonnet/engine/mp3/lyrics.ts')
  const onsetModule = await vite.ssrLoadModule('/src/features/sonnet/engine/mp3/onsets.ts')
  onsets = onsetModule.detectOnsets(samples, sampleRate)
  built = lyrics.buildTrackFromMetadata(metadata, metadata.format.duration ?? 0, onsets)
} finally {
  await vite.close()
}

console.log(`onsets detected: ${onsets.length}`)

const payload = {
  title: built.title,
  artist: built.artist,
  album: built.album,
  duration: built.duration,
  source: built.source,
  aligned: built.aligned,
  seed: built.seed,
  previewTime: built.previewTime,
  cover: '/media/qingmingshanghetu-cover.jpg',
  lines: built.lines,
}

writeFileSync(jsonOut, `${JSON.stringify(payload)}\n`, 'utf8')
console.log(`wrote ${jsonOut}: ${payload.lines.length} lines, ${payload.lines.filter((line) => line.graphemeTimings).length} aligned`)

const picture = metadata.common.picture?.[0]
if (picture) {
  const tmp = resolve(root, '.tmp-cover.bin')
  writeFileSync(tmp, picture.data)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-vf', 'scale=320:-2', '-q:v', '4', coverOut])
  unlinkSync(tmp)
  console.log(`wrote ${coverOut}`)
} else {
  console.log('no embedded cover art')
}

// Keep a reference so a future refactor does not drop the import.
void readFileSync
