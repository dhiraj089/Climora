"use client"

import { useEffect, useRef, useMemo } from "react"

// ── Weather condition type ──────────────────────────────────────────────────
export type WeatherCondition = "rain" | "heavy-rain" | "storm" | "cloudy" | "sunny" | "windy" | "none"

interface Props {
  condition: WeatherCondition
  windspeed: number   // km/h
  intensity?: string | null
}

// ── WMO code → condition ───────────────────────────────────────────────────
export function getConditionFromCode(
  weathercode: number | null,
  currentRain: number | null,
  windspeed: number | null,
): WeatherCondition {
  const rain = currentRain ?? 0
  const wind = windspeed ?? 0
  const code = weathercode ?? 0

  if (code >= 95 || rain >= 20) return "storm"
  if (rain >= 7.6 || (code >= 80 && code <= 82)) return "heavy-rain"
  if (rain >= 0.5 || (code >= 51 && code <= 67)) return "rain"
  if (code >= 1 && code <= 3) return "cloudy"
  if (wind >= 25) return "windy"
  if (code === 0) return "sunny"
  return "none"
}

// ── Particle types ─────────────────────────────────────────────────────────
interface RainDrop { x: number; y: number; len: number; speed: number; opacity: number; width: number }
interface CloudPuff { x: number; y: number; r: number; vx: number; opacity: number }
interface Cloud     { x: number; y: number; puffs: CloudPuff[]; vx: number; vy: number }
interface WindLine  { x: number; y: number; len: number; speed: number; opacity: number; fade: number }
interface SunRay    { angle: number; len: number; width: number; opacity: number }

// ── Canvas weather animation ───────────────────────────────────────────────
export function WeatherCanvasOverlay({ condition, windspeed, intensity }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rafRef    = useRef<number>(0)

  // ── Particle initialization ──────────────────────────────────────────────
  const rainDrops = useRef<RainDrop[]>([])
  const clouds    = useRef<Cloud[]>([])
  const windLines = useRef<WindLine[]>([])
  const sunAngle  = useRef(0)
  const sunPulse  = useRef(0)
  const lightning = useRef<{ opacity: number; timer: number }>({ opacity: 0, timer: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const W = canvas.width  = canvas.offsetWidth
    const H = canvas.height = canvas.offsetHeight
    const ctx = canvas.getContext("2d")!

    // ── Resize observer ────────────────────────────────────────────────────
    const ro = new ResizeObserver(() => {
      canvas.width  = canvas.offsetWidth
      canvas.height = canvas.offsetHeight
    })
    ro.observe(canvas)

    // ── Initialize particles ───────────────────────────────────────────────
    const isRaining   = condition === "rain" || condition === "heavy-rain" || condition === "storm"
    const dropCount   = condition === "storm" ? 320 : condition === "heavy-rain" ? 200 : 100
    const windAngle   = 18 // degrees from vertical

    rainDrops.current = isRaining
      ? Array.from({ length: dropCount }, () => initDrop(W, H))
      : []

    clouds.current = (condition === "cloudy" || condition === "storm")
      ? Array.from({ length: condition === "storm" ? 6 : 4 }, (_, i) => initCloud(W, H, i))
      : condition === "rain" || condition === "heavy-rain"
      ? Array.from({ length: 2 }, (_, i) => initCloud(W, H, i))
      : []

    windLines.current = (condition === "windy" || condition === "storm")
      ? Array.from({ length: 80 }, () => initWind(W, H))
      : condition === "rain" || condition === "heavy-rain"
      ? Array.from({ length: 20 }, () => initWind(W, H))
      : []

    function initDrop(w: number, h: number): RainDrop {
      return {
        x:       Math.random() * (w + 200) - 100,
        y:       Math.random() * h,
        len:     8 + Math.random() * 18,
        speed:   8 + Math.random() * 14,
        opacity: 0.25 + Math.random() * 0.5,
        width:   0.6 + Math.random() * 0.8,
      }
    }

    function initCloud(w: number, h: number, idx: number): Cloud {
      const numPuffs = 4 + Math.floor(Math.random() * 4)
      const cx = (idx / 4) * w + Math.random() * w * 0.4
      const cy = 40 + Math.random() * (h * 0.28)
      return {
        x: cx, y: cy,
        vx: -(0.15 + Math.random() * 0.25),
        vy: 0,
        puffs: Array.from({ length: numPuffs }, (_, j) => ({
          x: (j / numPuffs - 0.5) * 90 + Math.random() * 30,
          y: (Math.random() - 0.5) * 28,
          r: 22 + Math.random() * 28,
          vx: 0,
          opacity: 0.55 + Math.random() * 0.3,
        })),
      }
    }

    function initWind(w: number, h: number): WindLine {
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        len: 30 + Math.random() * 80,
        speed: (windspeed / 10) * (2 + Math.random() * 3),
        opacity: 0,
        fade: Math.random() > 0.5 ? 0.015 : -0.015,
      }
    }

    // ── Draw functions ─────────────────────────────────────────────────────
    function drawRain(w: number, h: number) {
      const sinA = Math.sin((windAngle * Math.PI) / 180)
      const cosA = Math.cos((windAngle * Math.PI) / 180)

      rainDrops.current.forEach((d) => {
        d.y += d.speed
        d.x += d.speed * sinA * 0.5

        // Splash at bottom
        if (d.y > h + 10) {
          Object.assign(d, initDrop(w, -5))
          d.y = -5
        }
        if (d.x > w + 30) d.x = -30

        ctx.beginPath()
        ctx.moveTo(d.x, d.y)
        ctx.lineTo(d.x - d.len * sinA * 0.5, d.y - d.len * cosA)
        ctx.strokeStyle = `rgba(180, 220, 255, ${d.opacity})`
        ctx.lineWidth = d.width
        ctx.stroke()
      })
    }

    function drawClouds(w: number) {
      clouds.current.forEach((cloud) => {
        cloud.x += cloud.vx
        if (cloud.x < -200) cloud.x = w + 100

        cloud.puffs.forEach((p) => {
          const px = cloud.x + p.x
          const py = cloud.y + p.y

          const darkness = condition === "storm" ? "40,40,60" : "220,225,240"
          const grad = ctx.createRadialGradient(px, py - p.r * 0.15, p.r * 0.1, px, py, p.r)
          grad.addColorStop(0, `rgba(${darkness}, ${p.opacity})`)
          grad.addColorStop(1, `rgba(${darkness}, 0)`)

          ctx.beginPath()
          ctx.arc(px, py, p.r, 0, Math.PI * 2)
          ctx.fillStyle = grad
          ctx.fill()
        })
      })
    }

    function drawSun(w: number) {
      sunAngle.current += 0.003
      sunPulse.current += 0.04
      const cx = w - 70
      const cy = 70
      const pulse = 1 + Math.sin(sunPulse.current) * 0.06

      // Outer glow
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 90 * pulse)
      glow.addColorStop(0,   "rgba(255, 210, 60, 0.18)")
      glow.addColorStop(0.5, "rgba(255, 160, 20, 0.08)")
      glow.addColorStop(1,   "rgba(255, 130, 0, 0)")
      ctx.beginPath()
      ctx.arc(cx, cy, 90 * pulse, 0, Math.PI * 2)
      ctx.fillStyle = glow
      ctx.fill()

      // Rays
      const numRays = 12
      for (let i = 0; i < numRays; i++) {
        const a = (i / numRays) * Math.PI * 2 + sunAngle.current
        const inner = 26 * pulse
        const outer = (38 + (i % 2) * 14) * pulse
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
        ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer)
        ctx.strokeStyle = `rgba(255, 200, 50, ${0.6 + (i % 2) * 0.2})`
        ctx.lineWidth = 2.5
        ctx.lineCap = "round"
        ctx.stroke()
      }

      // Core circle
      const core = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 22 * pulse)
      core.addColorStop(0,   "rgba(255, 245, 180, 1)")
      core.addColorStop(0.5, "rgba(255, 200, 50, 1)")
      core.addColorStop(1,   "rgba(250, 140, 10, 0.9)")
      ctx.beginPath()
      ctx.arc(cx, cy, 22 * pulse, 0, Math.PI * 2)
      ctx.fillStyle = core
      ctx.fill()
    }

    function drawWind(w: number, h: number) {
      windLines.current.forEach((wl) => {
        wl.x -= wl.speed
        wl.opacity += wl.fade
        if (wl.opacity >= 0.45) wl.fade = -Math.abs(wl.fade)
        if (wl.opacity <= 0)   { Object.assign(wl, initWind(w, h)); wl.x = w + 10; wl.opacity = 0 }
        if (wl.x + wl.len < 0){ Object.assign(wl, initWind(w, h)); wl.x = w + 10 }

        const grad = ctx.createLinearGradient(wl.x, wl.y, wl.x + wl.len, wl.y)
        grad.addColorStop(0, `rgba(200, 230, 255, 0)`)
        grad.addColorStop(0.4, `rgba(200, 230, 255, ${wl.opacity})`)
        grad.addColorStop(1, `rgba(200, 230, 255, 0)`)

        ctx.beginPath()
        ctx.moveTo(wl.x, wl.y)
        // slight curve
        ctx.quadraticCurveTo(
          wl.x + wl.len * 0.5, wl.y + Math.sin(wl.x * 0.05) * 4,
          wl.x + wl.len, wl.y
        )
        ctx.strokeStyle = grad
        ctx.lineWidth = 1 + Math.random() * 0.5
        ctx.stroke()
      })
    }

    function drawLightning(w: number, h: number) {
      lightning.current.timer--
      if (lightning.current.timer <= 0) {
        lightning.current.timer = 80 + Math.floor(Math.random() * 120)
        lightning.current.opacity = 1
      }
      if (lightning.current.opacity > 0) {
        ctx.fillStyle = `rgba(200, 220, 255, ${lightning.current.opacity * 0.12})`
        ctx.fillRect(0, 0, w, h)
        lightning.current.opacity -= 0.08

        // Bolt
        if (lightning.current.opacity > 0.7) {
          const bx = 100 + Math.random() * (w - 200)
          ctx.beginPath()
          ctx.moveTo(bx, 0)
          let y = 0; let x = bx
          while (y < h * 0.6) {
            y += 20 + Math.random() * 30
            x += (Math.random() - 0.4) * 40
            ctx.lineTo(x, y)
          }
          ctx.strokeStyle = `rgba(220, 240, 255, ${lightning.current.opacity})`
          ctx.lineWidth = 2
          ctx.stroke()
        }
      }
    }

    // ── Main animation loop ────────────────────────────────────────────────
    function draw() {
      if (!canvas || !ctx) return
      const cw = canvas.width
      const ch = canvas.height
      ctx.clearRect(0, 0, cw, ch)

      switch (condition) {
        case "storm":
          drawClouds(cw)
          drawWind(cw, ch)
          drawRain(cw, ch)
          drawLightning(cw, ch)
          break
        case "heavy-rain":
          drawClouds(cw)
          drawWind(cw, ch)
          drawRain(cw, ch)
          break
        case "rain":
          drawClouds(cw)
          drawRain(cw, ch)
          break
        case "cloudy":
          drawClouds(cw)
          break
        case "sunny":
          drawSun(cw)
          break
        case "windy":
          drawWind(cw, ch)
          break
        default:
          break
      }

      rafRef.current = requestAnimationFrame(draw)
    }

    rafRef.current = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(rafRef.current)
      ro.disconnect()
    }
  }, [condition, windspeed])

  if (condition === "none") return null

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{ zIndex: 500 }}
    />
  )
}
