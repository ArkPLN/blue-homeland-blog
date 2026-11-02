import type { AudioFrame } from '../sonnet/types'

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

/**
 * Audio engine with two load modes:
 *
 * - `loadUrl(url)`: the built-in demo track. Uses an `<audio>` element pointed
 *   straight at the URL, so the browser streams it progressively and playback
 *   can start before the whole file has arrived. Critical on slow origins.
 * - `load(file)`: a user-imported local file, played from an object URL.
 *
 * Both go through a `MediaElementAudioSourceNode` so the analyser can drive the
 * audio-reactive layers. The element is never given an empty blob, which is what
 * produced `net::ERR_REQUEST_RANGE_NOT_SATISFIABLE` when a download manager
 * intercepted the previous blob-based path.
 */
export class AudioEngine {
  private element: HTMLAudioElement | null = null
  private context: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private source: MediaElementAudioSourceNode | null = null
  private objectUrl: string | null = null
  private bins: Uint8Array<ArrayBuffer> | null = null
  private smoothed = { power: 0, bass: 0, vocal: 0 }
  private lastTime = -1
  /** Set when the source cannot be routed through WebAudio (analyser disabled). */
  private analyserFailed = false
  fileName: string | null = null
  failed = false
  /** True once the element has metadata, i.e. duration is trustworthy. */
  ready = false

  get currentTime(): number {
    return this.element?.currentTime ?? 0
  }

  get duration(): number {
    const value = this.element?.duration ?? 0
    return Number.isFinite(value) ? value : 0
  }

  get paused(): boolean {
    return this.element?.paused ?? true
  }

  get ended(): boolean {
    return this.element?.ended ?? false
  }

  /** Stream the built-in track from a URL. Resolves once metadata is available. */
  async loadUrl(url: string, fileName = 'track.mp3'): Promise<void> {
    this.disposeAudio()
    this.fileName = fileName
    this.element = this.createElement(url)
    this.wireAnalyser(this.element)
    await this.waitForMetadata(this.element)
    this.ready = true
  }

  /** Play a user-selected local file. The bytes never leave the browser. */
  async load(file: File): Promise<void> {
    this.disposeAudio()
    this.fileName = file.name
    this.objectUrl = URL.createObjectURL(file)
    this.element = this.createElement(this.objectUrl)
    this.wireAnalyser(this.element)
    await this.waitForMetadata(this.element)
    this.ready = true
  }

  async setPlaying(playing: boolean): Promise<boolean> {
    if (!this.element) return false
    if (!playing) {
      this.element.pause()
      return true
    }
    try {
      if (this.context?.state === 'suspended') await this.context.resume()
      await this.element.play()
      return true
    } catch {
      this.failed = true
      return false
    }
  }

  seek(time: number): void {
    if (!this.element) return
    const duration = this.element.duration
    if (!Number.isFinite(duration) || duration <= 0) return
    this.element.currentTime = Math.max(0, Math.min(duration - 0.02, time))
  }

  frame(time: number): AudioFrame {
    if (!this.analyser || !this.bins || !this.element || this.element.paused) {
      return { power: 0, bass: 0, vocal: 0 }
    }
    this.analyser.getByteFrequencyData(this.bins)
    const length = this.bins.length
    const usable = Math.min(96, length)
    if (usable === 0) return this.simulated(time)
    const step = Math.max(1, Math.floor(length / usable))
    const values: number[] = []
    for (let index = 0; index < usable; index++) {
      let sum = 0
      let count = 0
      for (let inner = 0; inner < step; inner++) {
        const bin = index * step + inner
        if (bin >= length) break
        sum += this.bins[bin]
        count++
      }
      values.push(count > 0 ? sum / count / 255 : 0)
    }
    const bassEnd = Math.max(1, Math.floor(values.length / 3))
    const vocalStart = bassEnd
    const vocalEnd = Math.max(vocalStart + 1, Math.floor((values.length * 2) / 3))
    const power = values.reduce((sum, value) => sum + value, 0) / values.length
    const bass = values.slice(0, bassEnd).reduce((sum, value) => sum + value, 0) / bassEnd
    const vocal = values.slice(vocalStart, vocalEnd).reduce((sum, value) => sum + value, 0) / Math.max(1, vocalEnd - vocalStart)
    const delta = this.lastTime < 0 ? 1 : Math.max(0, Math.min(0.25, time - this.lastTime))
    this.lastTime = time
    const factorUp = 1 - Math.pow(1 - 0.34, delta * 60)
    const factorDown = 1 - Math.pow(1 - 0.16, delta * 60)
    this.smoothed.power += (power - this.smoothed.power) * (power > this.smoothed.power ? factorUp : factorDown)
    this.smoothed.bass += (bass - this.smoothed.bass) * (bass > this.smoothed.bass ? factorUp : factorDown)
    this.smoothed.vocal += (vocal - this.smoothed.vocal) * (vocal > this.smoothed.vocal ? factorUp : factorDown)
    return { ...this.smoothed }
  }

  simulated(time: number): AudioFrame {
    const pulse = (frequency: number, phase: number): number => (Math.sin(time * frequency + phase) + 1) / 2
    const phrase = clamp01((time % 9.4) / 9.4)
    const swell = Math.sin(Math.PI * phrase) * 0.35 + 0.35
    const bass = clamp01(0.18 + swell * 0.4 + pulse(3.1, 1.2) * 0.12)
    const vocal = clamp01(0.16 + swell * 0.52 + pulse(1.7, 0.4) * 0.16)
    const power = clamp01(0.22 + swell * 0.42 + pulse(0.9, 2.1) * 0.1)
    return { power, bass, vocal }
  }

  private createElement(src: string): HTMLAudioElement {
    const element = document.createElement('audio')
    element.loop = false
    // `auto` lets the browser keep buffering ahead while the scene animates.
    element.preload = 'auto'
    element.crossOrigin = 'anonymous'
    element.src = src
    element.style.display = 'none'
    document.body.appendChild(element)
    return element
  }

  /**
   * Route playback through the analyser. If the context cannot be created the
   * element still plays directly, just without audio-reactive visuals.
   */
  private wireAnalyser(element: HTMLAudioElement): void {
    try {
      const context = new AudioContext()
      this.context = context
      this.source = context.createMediaElementSource(element)
      this.analyser = context.createAnalyser()
      this.analyser.fftSize = 2048
      this.analyser.smoothingTimeConstant = 0.72
      this.source.connect(this.analyser)
      this.analyser.connect(context.destination)
      this.bins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount))
    } catch {
      this.analyserFailed = true
    }
  }

  private async waitForMetadata(element: HTMLAudioElement): Promise<void> {
    if (element.readyState >= 1) return
    await new Promise<void>((resolve) => {
      const done = (): void => resolve()
      element.addEventListener('loadedmetadata', done, { once: true })
      element.addEventListener('error', done, { once: true })
      window.setTimeout(done, 8000)
    })
  }

  disposeAudio(): void {
    this.element?.pause()
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl)
    this.objectUrl = null
    this.source?.disconnect()
    this.analyser?.disconnect()
    this.element?.remove()
    this.source = null
    this.analyser = null
    this.element = null
    this.bins = null
    this.fileName = null
    this.ready = false
    this.lastTime = -1
    this.smoothed = { power: 0, bass: 0, vocal: 0 }
    this.context?.close().catch(() => {})
    this.context = null
  }

  clear(): void {
    this.disposeAudio()
    this.failed = false
    this.analyserFailed = false
  }

  dispose(): void {
    this.disposeAudio()
  }
}
