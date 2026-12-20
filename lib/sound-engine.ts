'use client'

// Generative Web Audio API Tactile Soundscape Engine for Maison du Désir
// Produces warm paper rustles, fountain-pen nib ticks, wax-seal chords, and hushed room tone

export type SoundAudioState = AudioContextState | 'uninitialized' | 'unsupported'

export interface SoundEngineSnapshot {
  enabled: boolean
  audioState: SoundAudioState
  lastError: string | null
}

type SoundEngineListener = (snapshot: SoundEngineSnapshot) => void

interface AmbientNodes {
  osc1: OscillatorNode
  osc2: OscillatorNode
  filter: BiquadFilterNode
  gain: GainNode
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as {
    AudioContext?: typeof AudioContext
    webkitAudioContext?: typeof AudioContext
  }
  return win.AudioContext || win.webkitAudioContext || null
}

function formatAudioError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message
  }
  return fallback
}

class SalonSoundEngine {
  private ctx: AudioContext | null = null
  private enabled: boolean = false
  private lastError: string | null = null
  private ambientNodes: AmbientNodes | null = null
  private stopTimeoutId: ReturnType<typeof setTimeout> | null = null
  private listeners = new Set<SoundEngineListener>()

  private notifyListeners() {
    const snapshot = this.getSnapshot()
    this.listeners.forEach((listener) => {
      listener(snapshot)
    })
  }

  public getAudioState(): SoundAudioState {
    if (typeof window === 'undefined') return 'uninitialized'
    if (this.ctx) return this.ctx.state
    return getAudioContextConstructor() ? 'uninitialized' : 'unsupported'
  }

  public getLastError(): string | null {
    return this.lastError
  }

  public getSnapshot(): SoundEngineSnapshot {
    return {
      enabled: this.isEnabled(),
      audioState: this.getAudioState(),
      lastError: this.lastError,
    }
  }

  public subscribe(listener: SoundEngineListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private handlePlaybackFailure(context: string, error: unknown, disableOnFailure: boolean) {
    this.lastError = `${context}: ${formatAudioError(error, 'Audio playback failed.')}`
    if (disableOnFailure) {
      this.enabled = false
      this.clearStopTimeout()
      this.teardownAmbientNodesImmediately()
    }
    this.notifyListeners()
  }

  private clearStopTimeout() {
    if (this.stopTimeoutId !== null) {
      clearTimeout(this.stopTimeoutId)
      this.stopTimeoutId = null
    }
  }

  private teardownAmbientNodesImmediately() {
    const nodes = this.ambientNodes
    this.ambientNodes = null
    if (!nodes) return
    try {
      nodes.osc1.stop()
    } catch {}
    try {
      nodes.osc2.stop()
    } catch {}
    try {
      nodes.osc1.disconnect()
      nodes.osc2.disconnect()
      nodes.filter.disconnect()
      nodes.gain.disconnect()
    } catch {}
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    const AudioCtx = getAudioContextConstructor()
    if (!AudioCtx) {
      this.handlePlaybackFailure(
        'Audio initialization',
        new Error('Web Audio API is unavailable in this browser.'),
        true,
      )
      return null
    }

    if (!this.ctx || this.ctx.state === 'closed') {
      try {
        const ctx = new AudioCtx()
        ctx.onstatechange = () => {
          if (this.ctx !== ctx) return
          if (ctx.state === 'closed') {
            this.enabled = false
            this.clearStopTimeout()
            this.teardownAmbientNodesImmediately()
          }
          this.notifyListeners()
        }
        this.ctx = ctx
      } catch (error) {
        this.handlePlaybackFailure('Audio initialization', error, true)
        return null
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          if (!this.ctx) return
          if (this.ctx.state !== 'running') {
            if (this.enabled) {
              this.handlePlaybackFailure(
                'Audio resume',
                new Error(`AudioContext remained ${this.ctx.state}.`),
                true,
              )
            }
            return
          }
          if (this.enabled) {
            this.lastError = null
            if (!this.ambientNodes) {
              this.startAmbientDrone()
            }
          }
          this.notifyListeners()
        })
        .catch((error) => {
          if (this.enabled) {
            this.handlePlaybackFailure('Audio resume', error, true)
          }
        })
    }

    return this.ctx
  }

  public isEnabled(): boolean {
    return this.enabled && this.ctx !== null && this.ctx.state !== 'closed'
  }

  public mute(): void {
    if (!this.enabled && !this.ambientNodes) return
    this.enabled = false
    this.lastError = null
    this.stopAmbientDrone()
    this.notifyListeners()
  }

  public toggleSound(): boolean {
    if (this.enabled) {
      this.enabled = false
      this.lastError = null
      this.stopAmbientDrone()
      this.notifyListeners()
      return false
    }

    this.lastError = null
    this.enabled = true
    const ctx = this.ensureContext()
    if (!ctx || ctx.state === 'closed') {
      this.enabled = false
      if (!this.lastError) {
        this.lastError = 'Audio initialization: AudioContext is unavailable.'
      }
      this.notifyListeners()
      return false
    }

    const chordPlayed = this.playWaxSealChord()
    const droneStarted = this.startAmbientDrone()
    if (!chordPlayed || !droneStarted) {
      this.enabled = false
      this.teardownAmbientNodesImmediately()
      this.notifyListeners()
      return false
    }

    this.notifyListeners()
    return true
  }

  private startAmbientDrone(): boolean {
    // Cancel any pending fade-out timeout so rapid off/on toggles never kill the new drone
    this.clearStopTimeout()

    const ctx = this.ensureContext()
    if (!ctx || ctx.state === 'closed') return false

    if (this.ambientNodes) {
      this.teardownAmbientNodesImmediately()
    }

    try {
      const now = ctx.currentTime
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime(0.012, now + 2.0)

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(220, now)

      const osc1 = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      osc1.type = 'sine'
      osc2.type = 'triangle'
      osc1.frequency.setValueAtTime(110, now) // Warm A2
      osc2.frequency.setValueAtTime(164.81, now) // E3 fifth

      osc1.connect(filter)
      osc2.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)

      osc1.start(now)
      osc2.start(now)
      this.ambientNodes = { osc1, osc2, filter, gain }
      return true
    } catch (error) {
      this.handlePlaybackFailure('Ambient drone', error, true)
      return false
    }
  }

  private stopAmbientDrone() {
    this.clearStopTimeout()
    const nodes = this.ambientNodes
    if (!nodes) return

    if (!this.ctx || this.ctx.state === 'closed') {
      this.teardownAmbientNodesImmediately()
      return
    }

    try {
      const now = this.ctx.currentTime
      nodes.gain.gain.cancelScheduledValues(now)
      nodes.gain.gain.setValueAtTime(Math.max(nodes.gain.gain.value, 0.0001), now)
      nodes.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4)

      this.stopTimeoutId = setTimeout(() => {
        this.stopTimeoutId = null
        if (this.ambientNodes === nodes) {
          this.teardownAmbientNodesImmediately()
        }
      }, 450)
    } catch (error) {
      this.teardownAmbientNodesImmediately()
      this.handlePlaybackFailure('Stop ambient drone', error, false)
    }
  }

  // Tactile cotton-paper brush when hovering a character portrait
  public playPaperWhisper(): boolean {
    if (!this.enabled) return false
    const ctx = this.ensureContext()
    if (!ctx || ctx.state === 'closed') return false

    try {
      const duration = 0.14
      const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration))
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI)
      }

      const noise = ctx.createBufferSource()
      noise.buffer = buffer

      const bandpass = ctx.createBiquadFilter()
      bandpass.type = 'bandpass'
      bandpass.frequency.setValueAtTime(1150, ctx.currentTime)
      bandpass.Q.setValueAtTime(2.4, ctx.currentTime)

      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.022, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration)

      noise.connect(bandpass)
      bandpass.connect(gain)
      gain.connect(ctx.destination)

      noise.onended = () => {
        for (const node of [noise, bandpass, gain]) {
          try {
            node.disconnect()
          } catch {
            // Audio node may already be disconnected when context closes.
          }
        }
      }

      noise.start()
      return true
    } catch (error) {
      this.handlePlaybackFailure('Paper whisper', error, false)
      return false
    }
  }

  // Delicate fountain-pen nib tick on pills, sliders, and archetype filters
  public playNibClick(pitchMultiplier: number = 1): boolean {
    if (!this.enabled) return false
    const ctx = this.ensureContext()
    if (!ctx || ctx.state === 'closed') return false

    try {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      const baseFreq = 340 * pitchMultiplier
      osc.frequency.setValueAtTime(baseFreq, ctx.currentTime)
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.48, ctx.currentTime + 0.055)

      gain.gain.setValueAtTime(0.035, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + 0.06)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.onended = () => {
        for (const node of [osc, gain]) {
          try {
            node.disconnect()
          } catch {
            // Audio node may already be disconnected when context closes.
          }
        }
      }
      osc.start()
      osc.stop(ctx.currentTime + 0.065)
      return true
    } catch (error) {
      this.handlePlaybackFailure('Nib click', error, false)
      return false
    }
  }

  // Warm intimate chord when unsealing a letter or entering the chamber
  public playWaxSealChord(): boolean {
    if (!this.enabled) return false
    const ctx = this.ensureContext()
    if (!ctx || ctx.state === 'closed') return false

    try {
      const freqs = [220, 277.18, 329.63, 415.3] // Warm Amaj7
      const now = ctx.currentTime

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        const filter = ctx.createBiquadFilter()

        osc.type = idx % 2 === 0 ? 'sine' : 'triangle'
        osc.frequency.setValueAtTime(f, now + idx * 0.04)

        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(880, now)

        gain.gain.setValueAtTime(0.0001, now + idx * 0.04)
        gain.gain.linearRampToValueAtTime(0.024, now + idx * 0.04 + 0.12)
        gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.25)

        osc.connect(filter)
        filter.connect(gain)
        gain.connect(ctx.destination)

        osc.onended = () => {
          for (const node of [osc, filter, gain]) {
            try {
              node.disconnect()
            } catch {
              // Audio node may already be disconnected when context closes.
            }
          }
        }

        osc.start(now + idx * 0.04)
        osc.stop(now + 1.3)
      })
      return true
    } catch (error) {
      this.handlePlaybackFailure('Wax seal chord', error, false)
      return false
    }
  }

  // Chime when inscribing or burning a long-term memory
  public playMemoryChime(isDelete: boolean = false): boolean {
    if (!this.enabled) return false
    const ctx = this.ensureContext()
    if (!ctx || ctx.state === 'closed') return false

    try {
      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      if (isDelete) {
        osc.frequency.setValueAtTime(392, now)
        osc.frequency.exponentialRampToValueAtTime(196, now + 0.35)
      } else {
        osc.frequency.setValueAtTime(440, now)
        osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.38)
      }

      gain.gain.setValueAtTime(0.03, now)
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.4)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.onended = () => {
        for (const node of [osc, gain]) {
          try {
            node.disconnect()
          } catch {
            // Audio node may already be disconnected when context closes.
          }
        }
      }
      osc.start(now)
      osc.stop(now + 0.42)
      return true
    } catch (error) {
      this.handlePlaybackFailure('Memory chime', error, false)
      return false
    }
  }
}

export const soundEngine = new SalonSoundEngine()
