'use client'

// Generative Web Audio API Tactile Soundscape Engine for L'Heure Corail
// Produces warm paper rustles, fountain-pen nib ticks, wax-seal chords, and hushed room tone

class SalonSoundEngine {
  private ctx: AudioContext | null = null
  private enabled: boolean = false
  private ambientNodes: { osc1?: OscillatorNode; osc2?: OscillatorNode; gain?: GainNode } | null =
    null

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (AudioCtx) {
        this.ctx = new AudioCtx()
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  public isEnabled(): boolean {
    return this.enabled
  }

  public toggleSound(): boolean {
    this.enabled = !this.enabled
    if (this.enabled) {
      this.ensureContext()
      this.playWaxSealChord()
      this.startAmbientDrone()
    } else {
      this.stopAmbientDrone()
    }
    return this.enabled
  }

  private startAmbientDrone() {
    const ctx = this.ensureContext()
    if (!ctx || this.ambientNodes) return
    try {
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.012, ctx.currentTime + 2.0)

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(220, ctx.currentTime)

      const osc1 = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      osc1.type = 'sine'
      osc2.type = 'triangle'
      osc1.frequency.setValueAtTime(110, ctx.currentTime) // Warm A2
      osc2.frequency.setValueAtTime(164.81, ctx.currentTime) // E3 fifth

      osc1.connect(filter)
      osc2.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)

      osc1.start()
      osc2.start()
      this.ambientNodes = { osc1, osc2, gain }
    } catch {
      // Ignore audio autoplay block if any
    }
  }

  private stopAmbientDrone() {
    if (!this.ambientNodes || !this.ctx) return
    try {
      const { osc1, osc2, gain } = this.ambientNodes
      if (gain) {
        gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.4)
      }
      setTimeout(() => {
        try {
          osc1?.stop()
          osc2?.stop()
        } catch {}
        this.ambientNodes = null
      }, 450)
    } catch {
      this.ambientNodes = null
    }
  }

  // Tactile cotton-paper brush when hovering a character portrait
  public playPaperWhisper() {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx) return

    try {
      const duration = 0.14
      const bufferSize = ctx.sampleRate * duration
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

      noise.start()
    } catch {}
  }

  // Delicate fountain-pen nib tick on pills, sliders, and archetype filters
  public playNibClick(pitchMultiplier: number = 1) {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx) return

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
      osc.start()
      osc.stop(ctx.currentTime + 0.065)
    } catch {}
  }

  // Warm intimate chord when unsealing a letter or entering the chamber
  public playWaxSealChord() {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx) return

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

        osc.start(now + idx * 0.04)
        osc.stop(now + 1.3)
      })
    } catch {}
  }

  // Chime when inscribing or burning a long-term memory
  public playMemoryChime(isDelete: boolean = false) {
    if (!this.enabled) return
    const ctx = this.ensureContext()
    if (!ctx) return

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
      osc.start(now)
      osc.stop(now + 0.42)
    } catch {}
  }
}

export const soundEngine = new SalonSoundEngine()
