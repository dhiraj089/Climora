"use client"

import React, { useState, useRef, useEffect, useCallback } from "react"
import {
  X,
  Send,
  Loader2,
  MapPin,
  ChevronDown,
  RotateCcw,
  Square,
  Copy,
  Check,
  RefreshCw,
  Minus,
  ArrowLeft,
  Languages,
  Sparkles,
} from "lucide-react"
import { ClimoraLogo } from "@/components/branding/ClimoraLogo"
import { CLIMORA_BRAND } from "@/lib/branding"
import { useIsDesktop } from "@/hooks/useIsDesktop"
import type {
  AssistantApiResponse,
  AssistantCard,
  AssistantHealthStatus,
  AssistantLanguage,
  AssistantLocationInput,
  AssistantSectionLink,
  AssistantSectionTab,
  AssistantSourceAttribution,
  AssistantStatusMode,
  ResolvedAssistantLocation,
} from "@/lib/assistant/types"
import {
  AssistantCardList,
  AssistantSectionLinks,
  AssistantSourceFooter,
  SafeMarkdownMessage,
} from "./assistant/AssistantCards"
import { AssistantLocationPicker } from "./assistant/AssistantLocationPicker"

interface ChatMessage {
  id: string
  role: "user" | "assistant"
  content: string
  mode?: "gemini_grounded" | "data_summary_fallback" | "error"
  cards?: AssistantCard[]
  sources?: AssistantSourceAttribution[]
  sectionLinks?: AssistantSectionLink[]
  resolvedLocationLabel?: string
  notice?: string | null
  failedPrompt?: string
  timestamp: string
}

const SESSION_STORAGE_KEY = "climora_assistant_session_v1"

const DEFAULT_LOCATION: AssistantLocationInput = {
  mode: "selected",
  locationId: "mumbai",
  cityName: "Mumbai",
  stateName: "Maharashtra",
  displayName: "Mumbai, Maharashtra",
  latitude: 19.076,
  longitude: 72.8777,
}

const SUGGESTED_QUESTIONS: Record<AssistantLanguage, string[]> = {
  en: [
    "Today's weather",
    "Will it rain tomorrow?",
    "Air quality near me",
    "Best time to go out",
    "What should I wear today?",
    "Should I carry an umbrella?",
    "Waterlogging risk near me",
    "Weather for the next seven days",
    "Compare the last five monsoon seasons",
    "Current seasonal risks",
  ],
  hi: [
    "आज का मौसम कैसा है?",
    "क्या कल बारिश होगी?",
    "मेरे पास वायु गुणवत्ता कैसी है?",
    "बाहर जाने का सबसे अच्छा समय",
    "आज क्या पहनना चाहिए?",
    "क्या मुझे छाता ले जाना चाहिए?",
    "अगले सात दिनों का मौसम",
    "पिछले पांच मानसून की तुलना करें",
  ],
  mr: [
    "आजचे हवामान कसे आहे?",
    "उद्या पाऊस पडेल का?",
    "माझ्या जवळची हवेची गुणवत्ता",
    "बाहेर जाण्यासाठी सर्वोत्तम वेळ",
    "आज काय घालावे?",
    "छत्री सोबत घ्यावी का?",
    "पुढील सात दिवसांचे हवामान",
    "मागील पाच मान्सूनची तुलना करा",
  ],
}

const WELCOME_COPY: Record<
  AssistantLanguage,
  { title: string; body: string; tryAsking: string }
> = {
  en: {
    title: "Hello! I'm your Climora Assistant.",
    body: "Ask me about your local weather, air quality, rainfall, seasonal risks, 5-year climate patterns, or how to prepare for your day.",
    tryAsking: "Try asking",
  },
  hi: {
    title: "नमस्ते! मैं आपका Climora Assistant हूँ।",
    body: "मुझसे स्थानीय मौसम, वायु गुणवत्ता, बारिश, मौसमी जोखिम, 5-वर्षीय जलवायु रुझान या दैनिक तैयारी के बारे में पूछें।",
    tryAsking: "ये प्रश्न पूछें",
  },
  mr: {
    title: "नमस्कार! मी तुमचा Climora Assistant आहे.",
    body: "मला स्थानिक हवामान, हवेची गुणवत्ता, पाऊस, हंगामी धोके, 5-वर्षीय हवामान नोंदी किंवा दैनंदिन तयारीबद्दल विचारा.",
    tryAsking: "हे प्रश्न विचारा",
  },
}

const LANGUAGE_LABELS: Record<AssistantLanguage, string> = {
  en: "EN",
  hi: "हिंदी",
  mr: "मराठी",
}

function getStatusBadge(
  status: AssistantStatusMode,
  isLoading: boolean
): { label: string; dotClass: string; badgeClass: string } {
  if (isLoading) {
    return {
      label: "Loading",
      dotClass: "bg-[#E07A5F] animate-pulse",
      badgeClass: "bg-[#FCEEE9] text-[#A84A24] border-[#E07A5F]/30",
    }
  }
  switch (status) {
    case "ai_available":
      return {
        label: "AI Available",
        dotClass: "bg-[#2F7D57]",
        badgeClass: "bg-[#E3F1E8] text-[#245A3F] border-[#84A59D]/40",
      }
    case "data_available":
      return {
        label: "Data Available",
        dotClass: "bg-[#6B8E85]",
        badgeClass: "bg-[#EEF3EE] text-[#2F5D50] border-[#84A59D]/40",
      }
    case "offline":
      return {
        label: "Offline",
        dotClass: "bg-[#9A9FA8]",
        badgeClass: "bg-[#F2E9E4] text-[#5C627A] border-[#84A59D]/30",
      }
    default:
      return {
        label: "Temporarily Unavailable",
        dotClass: "bg-[#D97757]",
        badgeClass: "bg-[#FCEEE9] text-[#9A4020] border-[#E07A5F]/30",
      }
  }
}

export function ChatWidget() {
  const isDesktopOrTablet = useIsDesktop(768)
  const isMobile = isDesktopOrTablet === false

  const [isOpen, setIsOpen] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [statusMode, setStatusMode] = useState<AssistantStatusMode>("data_available")
  const [language, setLanguage] = useState<AssistantLanguage>("en")
  const [location, setLocation] = useState<AssistantLocationInput>(DEFAULT_LOCATION)
  const [conversationLocation, setConversationLocation] =
    useState<ResolvedAssistantLocation | null>(null)
  const [showLocationPicker, setShowLocationPicker] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const isNearBottomRef = useRef(true)

  // Restore non-sensitive session chat history on mount
  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as {
        messages?: ChatMessage[]
        language?: AssistantLanguage
        location?: AssistantLocationInput
      }
      if (Array.isArray(parsed.messages)) {
        setMessages(parsed.messages.slice(-20))
      }
      if (parsed.language === "en" || parsed.language === "hi" || parsed.language === "mr") {
        setLanguage(parsed.language)
      }
      if (parsed.location && parsed.location.mode !== "gps") {
        // Privacy-conscious: restore manual city selection, never persist GPS coordinates
        setLocation(parsed.location)
      }
    } catch {
      // Ignore storage errors
    }
  }, [])

  // Persist session chat history (excluding precise GPS coordinates)
  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const safeLocation = location.mode === "gps" ? DEFAULT_LOCATION : location
      window.sessionStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({
          messages: messages.slice(-20),
          language,
          location: safeLocation,
        })
      )
    } catch {
      // Ignore storage errors
    }
  }, [messages, language, location])

  // Check real server assistant status when opened & track browser online/offline
  const fetchHealthStatus = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setStatusMode("offline")
      return
    }
    try {
      const res = await fetch("/api/chat", { method: "GET", cache: "no-store" })
      if (!res.ok) {
        setStatusMode("temporarily_unavailable")
        return
      }
      const data = (await res.json()) as AssistantHealthStatus
      setStatusMode(data.statusMode ?? (data.aiConfigured ? "ai_available" : "data_available"))
    } catch {
      setStatusMode(
        typeof navigator !== "undefined" && !navigator.onLine
          ? "offline"
          : "temporarily_unavailable"
      )
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return
    fetchHealthStatus()
  }, [isOpen, fetchHealthStatus])

  useEffect(() => {
    if (typeof window === "undefined") return
    const handleOnline = () => fetchHealthStatus()
    const handleOffline = () => setStatusMode("offline")
    window.addEventListener("online", handleOnline)
    window.addEventListener("offline", handleOffline)
    return () => {
      window.removeEventListener("online", handleOnline)
      window.removeEventListener("offline", handleOffline)
    }
  }, [fetchHealthStatus])

  // Prevent background dashboard scrolling while full-screen mobile assistant is open
  useEffect(() => {
    if (typeof document === "undefined") return
    if (isOpen && isMobile) {
      const prevOverflow = document.body.style.overflow
      document.body.style.overflow = "hidden"
      return () => {
        document.body.style.overflow = prevOverflow
      }
    }
  }, [isOpen, isMobile])

  // Smart scroll: only scroll to bottom when near bottom
  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    isNearBottomRef.current = distanceFromBottom < 100
  }

  useEffect(() => {
    if (isNearBottomRef.current && scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      })
    }
  }, [messages, isLoading])

  // Focus input on desktop when panel opens
  useEffect(() => {
    if (isOpen && !isMinimized && !isMobile) {
      const t = setTimeout(() => inputRef.current?.focus(), 200)
      return () => clearTimeout(t)
    }
  }, [isOpen, isMinimized, isMobile])

  // Abort in-flight request on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  const stopGeneration = () => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setIsLoading(false)
  }

  const handleNewChat = () => {
    stopGeneration()
    setMessages([])
    setConversationLocation(null)
    setShowLocationPicker(false)
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY)
    } catch {
      // Ignore
    }
  }

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800)
    } catch {
      // Ignore clipboard permission errors
    }
  }

  const handleNavigateSection = (tab: AssistantSectionTab) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("climora:navigate-tab", { detail: { tab } }))
    }
    if (isMobile) {
      setIsOpen(false)
    }
  }

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim()
    if (!trimmed || isLoading) return

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setStatusMode("offline")
      setMessages((prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          role: "user",
          content: trimmed,
          timestamp: new Date().toISOString(),
        },
        {
          id: `err-${Date.now() + 1}`,
          role: "assistant",
          mode: "error",
          content:
            "You appear to be offline. Please check your internet connection and try again.",
          failedPrompt: trimmed,
          timestamp: new Date().toISOString(),
        },
      ])
      setInput("")
      return
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
      timestamp: new Date().toISOString(),
    }

    isNearBottomRef.current = true
    setMessages((prev) => [...prev, userMsg])
    setInput("")
    setShowLocationPicker(false)
    setIsLoading(true)

    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      const historyPayload = messages
        .filter((m) => m.mode !== "error")
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }))

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          location,
          conversationLocation,
          language,
        }),
      })

      const data = (await res.json()) as Partial<AssistantApiResponse>

      if (res.ok && data.ok && data.reply) {
        if (data.resolvedLocation) {
          setConversationLocation(data.resolvedLocation)
        }
        if (data.mode === "gemini_grounded") {
          setStatusMode("ai_available")
        } else if (data.mode === "data_summary_fallback") {
          setStatusMode("data_available")
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `ast-${Date.now()}`,
            role: "assistant",
            content: data.reply!,
            mode: data.mode,
            cards: data.cards ?? [],
            sources: data.sources ?? [],
            sectionLinks: data.sectionLinks ?? [],
            resolvedLocationLabel: data.resolvedLocation?.displayName,
            notice: data.notice ?? null,
            timestamp: data.generatedAt ?? new Date().toISOString(),
          },
        ])
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            mode: "error",
            content:
              data.reply ||
              "The AI assistant is temporarily unavailable. You can still view your local weather and environmental information.",
            failedPrompt: trimmed,
            timestamp: new Date().toISOString(),
          },
        ])
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        setMessages((prev) => [
          ...prev,
          {
            id: `cancel-${Date.now()}`,
            role: "assistant",
            mode: "error",
            content: "Request cancelled.",
            failedPrompt: trimmed,
            timestamp: new Date().toISOString(),
          },
        ])
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `net-${Date.now()}`,
            role: "assistant",
            mode: "error",
            content:
              "Unable to reach Climora services right now. Please check your connection and try again.",
            failedPrompt: trimmed,
            timestamp: new Date().toISOString(),
          },
        ])
      }
    } finally {
      abortControllerRef.current = null
      setIsLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !isMobile) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  const cycleLanguage = () => {
    const order: AssistantLanguage[] = ["en", "hi", "mr"]
    const next = order[(order.indexOf(language) + 1) % order.length]
    setLanguage(next)
  }

  const activeLocationLabel =
    location.mode === "national"
      ? "India Overview"
      : location.cityName || location.displayName || "Select location"

  const dynamicPlaceholder =
    language === "hi"
      ? `${activeLocationLabel} के मौसम, AQI या बारिश के बारे में पूछें...`
      : language === "mr"
      ? `${activeLocationLabel} मधील हवामान, AQI किंवा पावसाबाबत विचारा...`
      : location.cityName
      ? `Ask about weather in ${location.cityName}...`
      : "Ask about weather, AQI, rain or more..."

  const statusBadge = getStatusBadge(statusMode, isLoading)
  const welcome = WELCOME_COPY[language]
  const suggestions = SUGGESTED_QUESTIONS[language]

  // Panel container classes: Mobile full-screen sheet vs Tablet/Desktop floating panel
  const panelWrapperClasses = isMobile
    ? "fixed inset-0 z-[9995] flex flex-col bg-[#FAF8F0] h-[100dvh] w-full overflow-hidden"
    : `fixed bottom-24 right-6 z-[9970] w-[420px] max-w-[calc(100vw-2rem)] transition-all duration-200 ease-out ${
        isMinimized ? "h-auto" : "h-[min(680px,calc(100dvh-7.5rem))]"
      } flex flex-col rounded-2xl border border-[#84A59D]/40 bg-[#FAF8F0] shadow-[0_20px_50px_-15px_rgba(47,93,80,0.22)] overflow-hidden`

  return (
    <>
      {/* ── Floating Sage/Forest-Green Launcher Button ── */}
      {(!isOpen || !isMobile) && (
        <button
          type="button"
          onClick={() => {
            if (isOpen && isMinimized) {
              setIsMinimized(false)
            } else {
              setIsOpen((prev) => !prev)
              setIsMinimized(false)
            }
          }}
          className={`fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 md:bottom-6 md:right-6 z-[9970] flex items-center justify-center w-14 h-14 rounded-full border border-[#84A59D]/50 shadow-[0_10px_28px_-6px_rgba(47,93,80,0.45)] transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#84A59D] focus:ring-offset-2 focus:ring-offset-[#F4F1DE] ${
            isOpen && !isMinimized
              ? "bg-[#3D405B] hover:bg-[#2F3247] text-white"
              : "bg-gradient-to-br from-[#3B6E5F] to-[#2F5D50] hover:from-[#467D6D] hover:to-[#285045] hover:scale-105 text-white"
          }`}
          aria-label={isOpen ? "Close Climora Assistant" : "Open Climora Assistant"}
          title={`${CLIMORA_BRAND.assistantName} — ${CLIMORA_BRAND.slogan}`}
        >
          {isOpen && !isMinimized ? (
            <X size={22} />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FAF8F0]/95 shadow-inner">
              <ClimoraLogo variant="emblem" surface="light" className="h-7 w-7" />
            </div>
          )}
        </button>
      )}

      {/* ── Assistant Panel (Mobile Full-Screen OR Desktop/Tablet Floating) ── */}
      {isOpen && (
        <section
          role="dialog"
          aria-label={CLIMORA_BRAND.assistantName}
          className={panelWrapperClasses}
        >
          {/* 1. Header */}
          <header
            className="shrink-0 flex items-center gap-2.5 px-3.5 py-3 border-b border-[#84A59D]/30 bg-gradient-to-r from-[#EEF3EE] via-[#F4F5EC] to-[#F7F4E6]"
            style={
              isMobile
                ? { paddingTop: "max(0.75rem, env(safe-area-inset-top))" }
                : undefined
            }
          >
            {isMobile && (
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#2F5D50] hover:bg-[#E1ECE4] transition-colors"
                aria-label="Back to dashboard"
              >
                <ArrowLeft size={20} />
              </button>
            )}

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/90 border border-[#84A59D]/35 shadow-xs">
              <ClimoraLogo variant="emblem" surface="light" className="h-6 w-6" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-[15px] font-semibold text-[#2A3B34] truncate">
                  {CLIMORA_BRAND.assistantName}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium shrink-0 ${statusBadge.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dotClass}`} />
                  {statusBadge.label}
                </span>
              </div>
              <p className="text-[11px] text-[#5C627A] truncate">
                Weather, climate &amp; environmental insights
              </p>
            </div>

            {/* Header Actions */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={cycleLanguage}
                className="inline-flex items-center gap-1 rounded-lg border border-[#84A59D]/35 bg-white/80 px-2 py-1.5 text-[11px] font-medium text-[#2F5D50] hover:bg-[#E3EFE7] transition-colors"
                title="Switch language (English / Hindi / Marathi)"
                aria-label="Switch language"
              >
                <Languages size={13} />
                <span>{LANGUAGE_LABELS[language]}</span>
              </button>

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5C627A] hover:bg-[#E3EFE7] hover:text-[#2F5D50] transition-colors"
                  title="New Chat"
                  aria-label="Start a new chat"
                >
                  <RotateCcw size={15} />
                </button>
              )}

              {!isMobile && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsMinimized((prev) => !prev)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5C627A] hover:bg-[#E3EFE7] hover:text-[#2F5D50] transition-colors"
                    title={isMinimized ? "Expand" : "Minimize"}
                    aria-label={isMinimized ? "Expand assistant" : "Minimize assistant"}
                  >
                    <Minus size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5C627A] hover:bg-[#FCE8DC] hover:text-[#A84A24] transition-colors"
                    title="Close"
                    aria-label="Close assistant"
                  >
                    <X size={16} />
                  </button>
                </>
              )}
            </div>
          </header>

          {!isMinimized && (
            <>
              {/* 2. Location Selector Bar */}
              <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[#84A59D]/20 bg-[#F4F1DE]/70">
                <button
                  type="button"
                  onClick={() => setShowLocationPicker((prev) => !prev)}
                  className="flex items-center gap-1.5 rounded-full border border-[#84A59D]/35 bg-white/90 px-3 py-1 text-xs font-medium text-[#2F5D50] hover:bg-[#EEF3EE] transition-colors min-w-0"
                >
                  <MapPin size={13} className="shrink-0 text-[#6B8E85]" />
                  <span className="truncate max-w-[210px]">
                    {location.displayName || activeLocationLabel}
                  </span>
                  <ChevronDown
                    size={13}
                    className={`shrink-0 transition-transform ${
                      showLocationPicker ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {conversationLocation &&
                  conversationLocation.displayName !== location.displayName && (
                    <span className="text-[10.5px] text-[#5C627A] truncate">
                      Context: <strong className="text-[#2F5D50]">{conversationLocation.cityName}</strong>
                    </span>
                  )}
              </div>

              {showLocationPicker && (
                <AssistantLocationPicker
                  currentLocation={location}
                  onSelectLocation={(nextLoc) => {
                    setLocation(nextLoc)
                    setConversationLocation(null)
                  }}
                  onClose={() => setShowLocationPicker(false)}
                />
              )}

              {/* 3. Scrollable Conversation Area */}
              <div
                ref={scrollRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4 custom-scrollbar bg-[#FAF8F0]"
              >
                {messages.length === 0 && !isLoading ? (
                  <div className="flex flex-col items-center text-center pt-3 pb-2 space-y-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EEF3EE] border border-[#84A59D]/35 shadow-xs">
                      <ClimoraLogo variant="emblem" surface="light" className="h-9 w-9" />
                    </div>
                    <div className="space-y-1.5 max-w-[300px]">
                      <h3 className="font-serif text-base font-semibold text-[#2A3B34]">
                        {welcome.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-[#5C627A]">{welcome.body}</p>
                    </div>

                    {/* Interactive Suggested Questions */}
                    <div className="w-full pt-1 text-left">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6B8E85] mb-2 px-0.5 flex items-center gap-1">
                        <Sparkles size={11} /> {welcome.tryAsking}
                      </p>
                      <div
                        className={
                          isMobile
                            ? "flex gap-2 overflow-x-auto pb-2 -mx-1 px-1 snap-x"
                            : "flex flex-wrap gap-1.5"
                        }
                      >
                        {suggestions.slice(0, isMobile ? 8 : 6).map((q, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => sendMessage(q)}
                            className={`${
                              isMobile ? "shrink-0 snap-start py-2 px-3.5" : "py-1.5 px-3"
                            } rounded-full border border-[#84A59D]/35 bg-white text-xs font-medium text-[#2F5D50] hover:bg-[#EEF3EE] hover:border-[#2F5D50]/40 transition-colors text-left shadow-2xs`}
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          msg.role === "user" ? "items-end" : "items-start"
                        }`}
                      >
                        {msg.role === "user" ? (
                          <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#2F5D50] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white shadow-xs break-words">
                            {msg.content}
                          </div>
                        ) : (
                          <div className="w-full max-w-[95%] rounded-2xl rounded-bl-sm border border-[#84A59D]/30 bg-white px-3.5 py-3 shadow-xs">
                            {msg.notice && (
                              <div className="mb-2 rounded-lg bg-[#F4F1DE] border border-[#84A59D]/25 px-2.5 py-1.5 text-[11px] text-[#5C627A]">
                                {msg.notice}
                              </div>
                            )}

                            <SafeMarkdownMessage content={msg.content} />

                            {msg.cards && msg.cards.length > 0 && (
                              <AssistantCardList cards={msg.cards} />
                            )}

                            {msg.sectionLinks && msg.sectionLinks.length > 0 && (
                              <AssistantSectionLinks
                                links={msg.sectionLinks}
                                onNavigate={handleNavigateSection}
                              />
                            )}

                            {msg.sources && msg.sources.length > 0 && (
                              <AssistantSourceFooter sources={msg.sources} />
                            )}

                            {/* Message utility actions */}
                            <div className="mt-2 flex items-center justify-end gap-2">
                              {msg.failedPrompt && (
                                <button
                                  type="button"
                                  onClick={() => sendMessage(msg.failedPrompt!)}
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#2F5D50] hover:bg-[#EEF3EE] transition-colors"
                                >
                                  <RefreshCw size={11} /> Retry
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleCopy(msg.id, msg.content)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-[#5C627A] hover:bg-[#F4F1DE] hover:text-[#2F5D50] transition-colors"
                                aria-label="Copy response"
                              >
                                {copiedId === msg.id ? (
                                  <>
                                    <Check size={11} className="text-[#2F7D57]" /> Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy size={11} /> Copy
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}

                    {isLoading && (
                      <div className="flex items-start">
                        <div className="rounded-2xl rounded-bl-sm border border-[#84A59D]/30 bg-white px-3.5 py-2.5 flex items-center gap-2.5 shadow-xs">
                          <Loader2 size={15} className="animate-spin text-[#2F5D50]" />
                          <span className="text-xs text-[#5C627A]">
                            Checking live Climora environmental data...
                          </span>
                          <button
                            type="button"
                            onClick={stopGeneration}
                            className="ml-1 inline-flex items-center gap-1 rounded-full bg-[#FCE8DC] px-2 py-0.5 text-[10.5px] font-medium text-[#A84A24] hover:bg-[#FADBD8]"
                          >
                            <Square size={9} fill="currentColor" /> Stop
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* 4. Quick suggestion strip when conversation is active (compact) */}
              {messages.length > 0 && !isLoading && (
                <div className="shrink-0 flex gap-1.5 overflow-x-auto px-3.5 py-1.5 bg-[#F4F1DE]/50 border-t border-[#84A59D]/15 custom-scrollbar">
                  {suggestions.slice(0, 4).map((q, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="shrink-0 rounded-full border border-[#84A59D]/30 bg-white/90 px-2.5 py-1 text-[11px] text-[#2F5D50] hover:bg-[#EEF3EE] transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {/* 5. Fixed / Sticky Message Composer */}
              <div
                className="shrink-0 border-t border-[#84A59D]/25 bg-[#F7F5EA] px-3 pt-2.5 pb-2.5"
                style={
                  isMobile
                    ? { paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }
                    : undefined
                }
              >
                <div className="flex items-end gap-2 rounded-2xl border border-[#84A59D]/40 bg-white px-3 py-1.5 focus-within:border-[#2F5D50] focus-within:ring-1 focus-within:ring-[#84A59D]/40 transition-all shadow-2xs">
                  <textarea
                    ref={inputRef}
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={dynamicPlaceholder}
                    maxLength={1000}
                    disabled={isLoading}
                    className="flex-1 resize-none bg-transparent text-sm text-[#3D405B] placeholder-[#8A8F9E] outline-none py-1.5 max-h-24 leading-snug"
                    aria-label="Ask Climora Assistant"
                  />
                  {isLoading ? (
                    <button
                      type="button"
                      onClick={stopGeneration}
                      className="shrink-0 flex h-9 w-9 items-center justify-center rounded-xl bg-[#E07A5F] text-white hover:bg-[#C9684E] transition-colors"
                      aria-label="Stop response"
                      title="Stop"
                    >
                      <Square size={14} fill="currentColor" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => sendMessage(input)}
                      disabled={!input.trim()}
                      className="shrink-0 flex h-9 w-9 items-center justify-center rounded-xl bg-[#2F5D50] text-white hover:bg-[#244A3F] disabled:opacity-35 disabled:hover:bg-[#2F5D50] transition-colors"
                      aria-label="Send message"
                      title="Send"
                    >
                      <Send size={15} />
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-center text-[10px] text-[#6C757D]">
                  {CLIMORA_BRAND.name} · {CLIMORA_BRAND.slogan} · Data: Open-Meteo &amp; CAMS
                </p>
              </div>
            </>
          )}
        </section>
      )}
    </>
  )
}
