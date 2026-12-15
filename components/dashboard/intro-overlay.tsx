"use client"

import React, { useCallback, useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"
import styles from "./intro-overlay.module.css"

export interface IntroOverlayProps {
  onEnter: () => void
  isOpen: boolean
}

const AUTO_ENTER_DELAY_MS = 18000
const FADE_OUT_DURATION_MS = 450
const WORDMARK_LETTERS = "CLIMORA".split("")

export function IntroOverlay({ onEnter, isOpen }: IntroOverlayProps) {
  const rawId = useId()
  const uid = rawId.replace(/:/g, "")

  const [replayKey, setReplayKey] = useState(0)
  const [isExiting, setIsExiting] = useState(false)
  const [isPortrait, setIsPortrait] = useState(false)
  const [isClient, setIsClient] = useState(false)

  const rafRef = useRef<number | null>(null)
  const autoTimerRef = useRef<number | null>(null)
  const fadeTimerRef = useRef<number | null>(null)
  const hasExitedRef = useRef(false)

  useEffect(() => {
    setIsClient(true)
  }, [])

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return
    const query = window.matchMedia("(orientation: portrait)")
    const updateOrientation = () => setIsPortrait(query.matches)
    updateOrientation()

    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", updateOrientation)
      return () => query.removeEventListener("change", updateOrientation)
    }
    query.addListener(updateOrientation)
    return () => query.removeListener(updateOrientation)
  }, [])

  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return
    const prevHtmlOverflow = document.documentElement.style.overflow
    const prevBodyOverflow = document.body.style.overflow
    document.documentElement.style.overflow = "hidden"
    document.body.style.overflow = "hidden"
    if (typeof window !== "undefined") {
      window.scrollTo(0, 0)
    }

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow
      document.body.style.overflow = prevBodyOverflow
    }
  }, [isOpen])

  const clearTimers = useCallback(() => {
    if (rafRef.current !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current)
      autoTimerRef.current = null
    }
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current)
      fadeTimerRef.current = null
    }
  }, [])

  const finishIntro = useCallback(
    (immediate = false) => {
      if (hasExitedRef.current) return
      hasExitedRef.current = true
      clearTimers()

      if (immediate) {
        setIsExiting(false)
        onEnter()
        return
      }

      setIsExiting(true)
      fadeTimerRef.current = window.setTimeout(() => {
        fadeTimerRef.current = null
        setIsExiting(false)
        onEnter()
      }, FADE_OUT_DURATION_MS)
    },
    [clearTimers, onEnter]
  )

  useEffect(() => {
    if (!isOpen) {
      clearTimers()
      hasExitedRef.current = false
      setIsExiting(false)
      return
    }

    hasExitedRef.current = false
    setIsExiting(false)
    clearTimers()

    const scheduleCompletion = () => {
      rafRef.current = null
      autoTimerRef.current = window.setTimeout(() => {
        autoTimerRef.current = null
        finishIntro(false)
      }, AUTO_ENTER_DELAY_MS)
    }

    if (typeof window.requestAnimationFrame === "function") {
      rafRef.current = window.requestAnimationFrame(scheduleCompletion)
    } else {
      scheduleCompletion()
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        finishIntro(true)
      }
    }
    window.addEventListener("keydown", handleKeyDown)

    return () => {
      clearTimers()
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [isOpen, replayKey, clearTimers, finishIntro])

  const handleSkip = useCallback(() => {
    finishIntro(true)
  }, [finishIntro])

  const handleEnter = useCallback(() => {
    finishIntro(false)
  }, [finishIntro])

  const handleReplay = useCallback(() => {
    clearTimers()
    hasExitedRef.current = false
    setIsExiting(false)
    setReplayKey((prev) => prev + 1)
  }, [clearTimers])

  if (!isOpen) return null

  const goldId = `gold-${uid}`
  const bmId = `bm-${uid}`
  const clId = `cl-${uid}`
  const cLId = `cL-${uid}`
  const cRId = `cR-${uid}`
  const rgId = `rg-${uid}`
  const cpId = `cp-${uid}`

  const overlayNode = (
    <div
      className={`${styles.overlay} ${isExiting ? styles.overlayExiting : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Climora cinematic introduction"
    >
      <div key={replayKey} className={styles.stage}>
        <button
          type="button"
          className={styles.skip}
          data-act="skip"
          onClick={handleSkip}
        >
          SKIP INTRO
        </button>
        <button
          type="button"
          className={styles.replay}
          data-act="replay"
          onClick={handleReplay}
        >
          ↺ REPLAY
        </button>

        {/* Scene 1: The World */}
        <div className={styles.world}>
          <svg
            viewBox={isPortrait ? "160 0 880 700" : "0 0 1200 700"}
            preserveAspectRatio={isPortrait ? "xMidYMid meet" : "xMidYMid slice"}
            aria-hidden="true"
          >
            <defs>
              <radialGradient id={goldId}>
                <stop offset="0" stopColor="#fff3c8" />
                <stop offset=".45" stopColor="#f3d58a" stopOpacity=".7" />
                <stop offset="1" stopColor="#f3d58a" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={bmId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#f3d58a" stopOpacity=".8" />
                <stop offset="1" stopColor="#f3d58a" stopOpacity="0" />
              </linearGradient>
              <path
                id={clId}
                d="M20 80 C0 80 0 52 24 50 C22 24 56 14 72 32 C80 8 124 6 134 34 C160 24 184 44 170 62 C192 64 192 80 170 80 Z"
              />
              <clipPath id={cLId}>
                <rect x="-20" y="-10" width="120" height="120" />
              </clipPath>
              <clipPath id={cRId}>
                <rect x="100" y="-10" width="140" height="120" />
              </clipPath>
            </defs>
            <g className={styles.cam}>
              <circle className={styles.sun} cx="930" cy="470" r="90" fill={`url(#${goldId})`} />
              <circle className={styles.sun} cx="930" cy="470" r="34" fill="#e8c878" />
              <g className={styles.drift} opacity=".9">
                <use href={`#${clId}`} transform="translate(120 130) scale(1.1)" fill="#fff" stroke="#e1dcc6" strokeWidth="2" />
              </g>
              <g className={`${styles.drift} ${styles.d2}`}>
                <use href={`#${clId}`} transform="translate(860 90) scale(1.3)" fill="#fff" stroke="#e1dcc6" strokeWidth="2" />
              </g>
              <g className={`${styles.drift} ${styles.d2}`}>
                <use href={`#${clId}`} transform="translate(280 290) scale(.7)" fill="#fff" stroke="#e1dcc6" strokeWidth="2" />
              </g>
              <circle className={styles.gl} cx="600" cy="160" r="130" fill={`url(#${goldId})`} />
              <g transform="translate(500 110) scale(1.0)">
                <g className={styles.hl} clipPath={`url(#${cLId})`}>
                  <use href={`#${clId}`} fill="#fff" stroke="#d9d3ba" strokeWidth="2" />
                </g>
                <g className={styles.hr} clipPath={`url(#${cRId})`}>
                  <use href={`#${clId}`} fill="#fff" stroke="#d9d3ba" strokeWidth="2" />
                </g>
              </g>
              <polygon className={styles.beam} points="560,200 640,200 720,610 480,610" fill={`url(#${bmId})`} />
              <path d="M0 520 C200 470 400 500 600 480 C800 460 1000 500 1200 470 L1400 470 L1400 1800 L-200 1800 L-200 520Z" fill="#eee8d2" />
              <path d="M0 585 C250 545 500 595 760 565 C960 545 1100 575 1200 560 L1400 560 L1400 1800 L-200 1800 L-200 585Z" fill="#dfe5d0" />
              <g transform="translate(0 612)">
                <g className={styles.walker}>
                  <ellipse cx="0" cy="3" rx="32" ry="4.5" fill="#6b5f3a" opacity=".16" />
                  <g className={`${styles.th} ${styles.f}`}>
                    <path d="M0 -88L0 -46" stroke="#4a5c53" strokeWidth="12" strokeLinecap="round" />
                    <g className={`${styles.sh} ${styles.f}`}>
                      <path d="M0 -46L0 -5" stroke="#4a5c53" strokeWidth="9" strokeLinecap="round" />
                      <path d="M-2 -2L11 -2" stroke="#2a2420" strokeWidth="6" strokeLinecap="round" />
                    </g>
                  </g>
                  <g className={`${styles.ua} ${styles.f}`}>
                    <path d="M0 -144L0 -114" stroke="#4a5c53" strokeWidth="8" strokeLinecap="round" />
                    <g className={`${styles.fa} ${styles.f}`}>
                      <path d="M0 -114L0 -90" stroke="#4a5c53" strokeWidth="7" strokeLinecap="round" />
                      <circle cx="0" cy="-87" r="4.5" fill="#cfa684" />
                    </g>
                  </g>
                  <g className={styles.body}>
                    <rect x="-23" y="-148" width="13" height="44" rx="6" fill="#7d9a6e" />
                    <path d="M-14 -148Q0 -157 14 -148L12 -90L-12 -90Z" fill="#2b3a34" />
                    <path d="M-12 -92L12 -92L16 -72L-16 -72Z" fill="#2b3a34" />
                    <g className={styles.head}>
                      <path d="M-4 -152L4 -152L4 -146L-4 -146Z" fill="#cfa684" />
                      <circle cx="2" cy="-162" r="11" fill="#d9b08c" />
                      <circle cx="12.5" cy="-160" r="2.6" fill="#d9b08c" />
                      <path d="M-10 -163Q-9 -176 4 -174Q15 -172 13 -163Q5 -169 -3 -160Q-8 -158 -10 -163Z" fill="#2a2420" />
                    </g>
                    <path d="M-11 -149Q0 -142 11 -149L10 -143Q0 -136 -10 -143Z" fill="#d2b068" />
                  </g>
                  <g className={`${styles.th} ${styles.n}`}>
                    <path d="M0 -88L0 -46" stroke="#243229" strokeWidth="12" strokeLinecap="round" />
                    <g className={`${styles.sh} ${styles.n}`}>
                      <path d="M0 -46L0 -5" stroke="#243229" strokeWidth="9" strokeLinecap="round" />
                      <path d="M-2 -2L12 -2" stroke="#1a1612" strokeWidth="6.5" strokeLinecap="round" />
                    </g>
                  </g>
                  <g className={`${styles.ua} ${styles.n}`}>
                    <path d="M0 -144L0 -114" stroke="#2b3a34" strokeWidth="8.5" strokeLinecap="round" />
                    <g className={`${styles.fa} ${styles.n}`}>
                      <path d="M0 -114L0 -90" stroke="#2b3a34" strokeWidth="7.5" strokeLinecap="round" />
                      <circle cx="0" cy="-87" r="4.8" fill="#d9b08c" />
                    </g>
                  </g>
                </g>
              </g>
            </g>
          </svg>
        </div>

        {/* Scene 2: Climate Emerges */}
        <div
          className={styles.orb}
          style={{ "--c": "#d9803a", "--x": "-27vmin", "--y": "7vmin", "--d": "5.7s", "--m": "8.1s" } as React.CSSProperties}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0zM12 9v6" />
          </svg>
          <em>Heat</em>
        </div>
        <div
          className={styles.orb}
          style={{ "--c": "#5b8fd0", "--x": "-9vmin", "--y": "-2vmin", "--d": "5.85s", "--m": "8.18s" } as React.CSSProperties}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3C8 9 6 12 6 15a6 6 0 0 0 12 0c0-3-2-6-6-12z" />
          </svg>
          <em>Rain</em>
        </div>
        <div
          className={styles.orb}
          style={{ "--c": "#8aa77c", "--x": "9vmin", "--y": "-2vmin", "--d": "6s", "--m": "8.26s" } as React.CSSProperties}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 9h10a3 3 0 1 0-3-3M3 14h14a3 3 0 1 1-3 3M3 19h7" />
          </svg>
          <em>Air</em>
        </div>
        <div
          className={styles.orb}
          style={{ "--c": "#6f8f64", "--x": "27vmin", "--y": "7vmin", "--d": "6.15s", "--m": "8.34s" } as React.CSSProperties}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 19C5 9 12 4 20 4c0 9-5 15-15 15zM5 19l8-8" />
          </svg>
          <em>Earth</em>
        </div>

        {/* Scene 3: Brand Reveal */}
        <div className={styles.ripple} style={{ animationDelay: "8.6s" }} />
        <div className={styles.ripple} style={{ animationDelay: "9.2s" }} />
        <svg className={styles.logo} viewBox="0 0 200 200" role="img" aria-label="Climora logo">
          <defs>
            <linearGradient id={rgId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#d2b068" />
              <stop offset=".45" stopColor="#9db58a" />
              <stop offset="1" stopColor="#6f8f64" />
            </linearGradient>
            <clipPath id={cpId}>
              <circle cx="100" cy="100" r="88" />
            </clipPath>
          </defs>
          <circle
            className={styles.ring}
            cx="100"
            cy="100"
            r="90"
            pathLength="1"
            fill="none"
            stroke={`url(#${rgId})`}
            strokeWidth="4"
            strokeLinecap="round"
            transform="rotate(-90 100 100)"
          />
          <g clipPath={`url(#${cpId})`}>
            <circle className={styles.lsun} cx="133" cy="50" r="15" fill="#d2b068" />
            <path
              className={styles.lcloud}
              d="M30 82 C30 70 40 66 48 68 C50 54 68 50 76 60 C88 54 102 62 98 74 C108 74 108 84 98 84 L36 84 Z"
              fill="#c8d6bc"
              stroke="#8aa77c"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              className={styles.wind}
              pathLength="1"
              d="M50 96 C78 84 100 100 128 90 C142 85 152 80 160 72"
              fill="none"
              stroke="#8aa77c"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              className={`${styles.wind} ${styles.b}`}
              pathLength="1"
              d="M62 108 C88 100 112 110 142 100"
              fill="none"
              stroke="#a9bf9a"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path className={`${styles.hill} ${styles.h1}`} d="M10 140 C45 112 95 112 128 138 L128 200 L10 200 Z" fill="#a9bf9a" />
            <path className={`${styles.hill} ${styles.h2}`} d="M10 158 C55 136 110 146 140 178 L140 200 L10 200 Z" fill="#7d9a6e" />
            <path
              className={`${styles.hill} ${styles.h2}`}
              d="M22 140 C60 126 100 134 126 152"
              fill="none"
              stroke="#faf8f1"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path className={styles.leaf} d="M116 186 C114 150 136 120 170 100 C172 140 154 172 122 192 Z" fill="#6f8f64" />
            <path
              className={styles.leaf}
              d="M121 190 C130 156 146 132 164 112"
              fill="none"
              stroke="#faf8f1"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        </svg>

        <h1 className={styles.word} aria-label="Climora">
          {WORDMARK_LETTERS.map((char, i) => (
            <span key={i} style={{ animationDelay: `${10.9 + i * 0.12}s` }}>
              {char}
            </span>
          ))}
        </h1>

        <p className={styles.tag}>Your climate. Understood.</p>
        <p className={styles.pil}>
          WEATHER<i>·</i>ENVIRONMENT<i>·</i>INTELLIGENCE
        </p>

        <div className={styles.dev}>
          <small>Developed by</small>
          <a
            href="https://dhirajjadhavportfolio.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Visit Dhiraj Jadhav's portfolio"
            className={styles.devLink}
          >
            <b>Dhiraj Jadhav</b>
          </a>
        </div>

        <button
          type="button"
          className={styles.enter}
          data-act="enter"
          onClick={handleEnter}
        >
          ENTER CLIMORA →
        </button>
        <div className={styles.prog} />
      </div>
    </div>
  )

  if (isClient && typeof document !== "undefined") {
    return createPortal(overlayNode, document.body)
  }

  return overlayNode
}
