"use client"

import { useCallback, useRef } from "react"

// ─── Type Definitions ──────────────────────────────────────────────────────────
export type SoundType =
  | "rain"
  | "thunder"
  | "raindrop"
  | "drizzle"
  | "storm"
  | "wind"
  | "cloud_whoosh"
  | "cloud_pop"
  | "lightning"
  | "fog_hum"
  | "heatwave"
  | "water_splash"
  | "water_flow"
  | "alert_beep"
  | "radar_ping"
  | "eco_chime"
  | "ui_click"
  | "ui_open"
  | "ui_close"
  | "ui_dismiss"
  | "ui_search"
  | "success_chime"

// Tab → sound mapping
export const TAB_SOUNDS: Record<string, SoundType> = {
  analytics:   "radar_ping",
  forecast:    "drizzle",
  historical:  "fog_hum",
  map:         "heatwave",
  air_quality: "wind",
  rainfall:    "rain",
  waterlogging:"water_splash",
  hotspots:    "alert_beep",
  drivers:     "eco_chime",
  plan:        "cloud_pop",
  model:       "thunder",
  architecture:"cloud_whoosh",
}

// ─── Main Hook ────────────────────────────────────────────────────────────────
export function useWeatherSound() {
  const ctxRef = useRef<AudioContext | null>(null)
  const enabledRef = useRef<boolean>(true)

  const getCtx = useCallback((): AudioContext | null => {
    if (!enabledRef.current) return null
    if (typeof window === "undefined") return null
    try {
      if (!ctxRef.current) {
        ctxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
      }
      if (ctxRef.current.state === "suspended") {
        ctxRef.current.resume()
      }
      return ctxRef.current
    } catch {
      return null
    }
  }, [])

  const playTone = useCallback((
    ctx: AudioContext,
    freq: number,
    type: OscillatorType,
    gainVal: number,
    startTime: number,
    duration: number,
    fadeTo = 0,
  ) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.type = type
    osc.frequency.setValueAtTime(freq, startTime)
    gain.gain.setValueAtTime(gainVal, startTime)
    gain.gain.linearRampToValueAtTime(fadeTo, startTime + duration)
    osc.start(startTime)
    osc.stop(startTime + duration + 0.01)
  }, [])

  const playNoise = useCallback((
    ctx: AudioContext,
    gainVal: number,
    startTime: number,
    duration: number,
    lowFreq = 0,
    highFreq = 0,
    fadeTo = 0,
  ) => {
    const bufferSize = Math.ceil(ctx.sampleRate * duration)
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1

    const source = ctx.createBufferSource()
    source.buffer = buffer

    const gainNode = ctx.createGain()
    gainNode.gain.setValueAtTime(gainVal, startTime)
    gainNode.gain.linearRampToValueAtTime(fadeTo, startTime + duration)

    if (lowFreq > 0 && highFreq > 0) {
      const filter = ctx.createBiquadFilter()
      filter.type = "bandpass"
      filter.frequency.setValueAtTime((lowFreq + highFreq) / 2, startTime)
      filter.Q.value = (lowFreq + highFreq) / (highFreq - lowFreq)
      source.connect(filter)
      filter.connect(gainNode)
    } else {
      source.connect(gainNode)
    }

    gainNode.connect(ctx.destination)
    source.start(startTime)
  }, [])

  const play = useCallback((sound: SoundType) => {
    const ctx = getCtx()
    if (!ctx) return
    try {
      const t = ctx.currentTime
      switch (sound) {
        // 🌧️ Heavy rain
        case "rain":
          playNoise(ctx, 0.28, t,        0.9, 400,  4000, 0.15)
          playNoise(ctx, 0.15, t + 0.05, 0.6, 1000, 6000, 0.05)
          playNoise(ctx, 0.10, t + 0.10, 0.5, 200,  800,  0.02)
          break

        // ⛈️ Thunder rumble
        case "thunder":
          playNoise(ctx, 0.55, t,        0.15, 20,   120, 0.50)
          playNoise(ctx, 0.40, t + 0.12, 0.80, 30,   200, 0.05)
          playNoise(ctx, 0.25, t + 0.30, 0.60, 50,   300, 0.02)
          playTone(ctx, 55,   "sine", 0.18, t + 0.05, 0.6, 0)
          break

        // 💧 Single raindrop pluck
        case "raindrop":
          playTone(ctx, 1200, "sine", 0.22, t,        0.12, 0)
          playTone(ctx, 800,  "sine", 0.14, t + 0.06, 0.10, 0)
          playNoise(ctx, 0.06, t, 0.08, 600, 2400, 0)
          break

        // 🌦️ Drizzle
        case "drizzle":
          for (let i = 0; i < 5; i++) {
            const delay = i * 0.09 + Math.random() * 0.04
            const freq  = 800 + Math.random() * 600
            playTone(ctx, freq, "sine", 0.10 + Math.random() * 0.08, t + delay, 0.09, 0)
          }
          playNoise(ctx, 0.08, t, 0.5, 500, 3000, 0.01)
          break

        // 🌪️ Storm
        case "storm":
          playNoise(ctx, 0.30, t,        1.2,  100,  1200, 0.10)
          playNoise(ctx, 0.45, t + 0.05, 0.15,  20,    80, 0.40)
          playNoise(ctx, 0.20, t + 0.15, 0.80,  40,   250, 0.05)
          playTone(ctx, 80, "sawtooth", 0.08, t, 0.5, 0)
          break

        // 💨 Wind
        case "wind":
          playNoise(ctx, 0.22, t,        1.0, 200,  800,  0.03)
          playNoise(ctx, 0.14, t + 0.15, 0.7, 400,  1600, 0.01)
          playTone(ctx, 180, "sine", 0.06, t, 0.8, 0)
          break

        // ☁️ Cloud whoosh
        case "cloud_whoosh": {
          const osc  = ctx.createOscillator()
          const gain = ctx.createGain()
          const filter = ctx.createBiquadFilter()
          filter.type = "lowpass"
          filter.frequency.setValueAtTime(300, t)
          filter.frequency.linearRampToValueAtTime(2200, t + 0.35)
          filter.frequency.linearRampToValueAtTime(400,  t + 0.70)
          osc.type = "sawtooth"
          osc.frequency.setValueAtTime(120, t)
          osc.frequency.linearRampToValueAtTime(180, t + 0.35)
          gain.gain.setValueAtTime(0, t)
          gain.gain.linearRampToValueAtTime(0.18, t + 0.15)
          gain.gain.linearRampToValueAtTime(0, t + 0.70)
          osc.connect(filter)
          filter.connect(gain)
          gain.connect(ctx.destination)
          osc.start(t)
          osc.stop(t + 0.72)
          playNoise(ctx, 0.10, t, 0.70, 300, 1800, 0)
          break
        }

        // 🌂 Cloud pop
        case "cloud_pop":
          playTone(ctx, 400, "sine", 0.22, t,        0.05, 0)
          playTone(ctx, 320, "sine", 0.14, t + 0.04, 0.08, 0)
          playNoise(ctx, 0.09, t, 0.08, 200, 1200, 0)
          break

        // ⚡ Lightning crack
        case "lightning":
          playNoise(ctx, 0.75, t,        0.04,  2000, 18000, 0)
          playNoise(ctx, 0.55, t + 0.03, 0.12,  200,  2000, 0)
          playNoise(ctx, 0.35, t + 0.10, 0.40,  40,   300,  0)
          playTone(ctx, 1800, "square", 0.12, t, 0.03, 0)
          break

        // 🌫️ Fog hum
        case "fog_hum":
          playTone(ctx, 60,  "sine", 0.12, t,        0.8, 0.04)
          playTone(ctx, 120, "sine", 0.06, t + 0.05, 0.7, 0.01)
          playNoise(ctx, 0.05, t, 0.8, 50, 300, 0.01)
          break

        // 🔥 Heatwave shimmer
        case "heatwave":
          for (let i = 0; i < 4; i++) {
            playTone(ctx, 2200 + i * 400, "sine", 0.05, t + i * 0.06, 0.12, 0)
          }
          playNoise(ctx, 0.07, t, 0.45, 1500, 5000, 0)
          playTone(ctx, 440, "triangle", 0.09, t, 0.35, 0.02)
          break

        // 🌊 Water splash
        case "water_splash":
          playNoise(ctx, 0.40, t,        0.10,  80,   600, 0.10)
          playNoise(ctx, 0.25, t + 0.08, 0.25, 800,  4000, 0.02)
          playTone(ctx, 280, "sine", 0.18, t, 0.18, 0)
          playTone(ctx, 900, "sine", 0.08, t + 0.06, 0.15, 0)
          break

        // 💧 Water flow
        case "water_flow":
          playNoise(ctx, 0.20, t, 0.8, 300, 2400, 0.03)
          playNoise(ctx, 0.12, t + 0.1, 0.6, 600, 4000, 0.01)
          break

        // 🚨 Alert beep
        case "alert_beep":
          for (let i = 0; i < 3; i++) {
            playTone(ctx, 880,  "square", 0.22, t + i * 0.14, 0.08, 0)
            playTone(ctx, 1100, "square", 0.15, t + i * 0.14 + 0.05, 0.06, 0)
          }
          break

        // 📡 Radar ping
        case "radar_ping":
          playTone(ctx, 1500, "sine", 0.20, t,        0.06, 0)
          playTone(ctx, 1200, "sine", 0.12, t + 0.08, 0.10, 0)
          playTone(ctx, 900,  "sine", 0.07, t + 0.20, 0.12, 0)
          playTone(ctx, 650,  "sine", 0.04, t + 0.36, 0.15, 0)
          break

        // 🌿 Eco chime
        case "eco_chime": {
          const notes = [523.25, 659.25, 783.99, 1046.5]
          notes.forEach((freq, i) => {
            playTone(ctx, freq, "sine", 0.16 - i * 0.02, t + i * 0.07, 0.4 - i * 0.05, 0)
          })
          break
        }

        // 🖱️ UI click
        case "ui_click":
          playNoise(ctx, 0.15, t, 0.025, 1000, 8000, 0)
          playTone(ctx, 800, "sine", 0.08, t, 0.04, 0)
          break

        // 📂 UI open (rising tone)
        case "ui_open": {
          const osc  = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = "sine"
          osc.frequency.setValueAtTime(200, t)
          osc.frequency.linearRampToValueAtTime(600, t + 0.18)
          gain.gain.setValueAtTime(0.14, t)
          gain.gain.linearRampToValueAtTime(0, t + 0.20)
          osc.connect(gain)
          gain.connect(ctx.destination)
          osc.start(t)
          osc.stop(t + 0.22)
          break
        }

        // 📁 UI close (descending tone)
        case "ui_close": {
          const osc  = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = "sine"
          osc.frequency.setValueAtTime(600, t)
          osc.frequency.linearRampToValueAtTime(200, t + 0.16)
          gain.gain.setValueAtTime(0.12, t)
          gain.gain.linearRampToValueAtTime(0, t + 0.18)
          osc.connect(gain)
          gain.connect(ctx.destination)
          osc.start(t)
          osc.stop(t + 0.20)
          break
        }

        // ❌ UI dismiss
        case "ui_dismiss":
          playTone(ctx, 220, "square", 0.15, t, 0.08, 0)
          playNoise(ctx, 0.10, t, 0.07, 200, 1200, 0)
          break

        // 🔍 UI search
        case "ui_search":
          playNoise(ctx, 0.12, t, 0.03, 2000, 10000, 0)
          playTone(ctx, 1200, "sine", 0.10, t, 0.05, 0)
          break

        // ✅ Success chime
        case "success_chime": {
          const notes = [392, 523.25, 659.25, 783.99]
          notes.forEach((freq, i) => {
            playTone(ctx, freq, "sine", 0.18, t + i * 0.09, 0.25, 0)
          })
          break
        }
      }
    } catch (e) {
      console.warn("[WeatherSound] Error:", e)
    }
  }, [getCtx, playTone, playNoise])

  const playForTab = useCallback((tabId: string) => {
    const sound = TAB_SOUNDS[tabId] ?? "ui_click"
    play(sound)
  }, [play])

  const setEnabled = useCallback((val: boolean) => {
    enabledRef.current = val
  }, [])

  return { play, playForTab, setEnabled, enabledRef }
}
