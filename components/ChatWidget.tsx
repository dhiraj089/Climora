"use client"

import { useState, useRef, useEffect } from "react"
import { MessageCircle, X, Send, Bot, User, Loader2, Sparkles } from "lucide-react"
import { ClimoraLogo } from "@/components/branding/ClimoraLogo"
import { CLIMORA_BRAND } from "@/lib/branding"

interface ChatMessage {
  role: "user" | "assistant"
  content: string
}

const SUGGESTED_QUERIES = [
  "🔥 Worst heat zone today",
  "😷 AQI safe areas right now",
  "🌊 Which area will flood if it rains 80mm?",
  "🌧️ Current rainfall across Thane",
  "📊 Give me a full city status report",
]

export function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, isLoading])

  // Focus input when chat opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 300)
    }
  }, [isOpen])

  const sendMessage = async (text: string) => {
    if (!text.trim() || isLoading) return

    const userMsg: ChatMessage = { role: "user", content: text.trim() }
    setMessages(prev => [...prev, userMsg])
    setInput("")
    setIsLoading(true)

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text.trim(),
          history: [...messages, userMsg].map(m => ({ role: m.role, content: m.content }))
        })
      })

      const data = await res.json()

      if (res.ok && data.reply) {
        setMessages(prev => [...prev, { role: "assistant", content: data.reply }])
      } else {
        setMessages(prev => [...prev, { role: "assistant", content: data.error || "Sorry, I couldn't process that. Please try again." }])
      }
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "Network error. Please check your connection." }])
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  // Simple markdown-like rendering for bold and bullet points
  const renderContent = (text: string) => {
    const lines = text.split("\n")
    return lines.map((line, i) => {
      // Bold: **text**
      let processed = line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      // Bullet points
      const isBullet = line.trimStart().startsWith("- ") || line.trimStart().startsWith("• ")
      if (isBullet) {
        processed = processed.replace(/^(\s*)[-•]\s/, '$1')
        return <div key={i} className="flex gap-1.5 ml-2"><span className="text-indigo-400 shrink-0">•</span><span dangerouslySetInnerHTML={{ __html: processed }} /></div>
      }
      if (line.trim() === "") return <div key={i} className="h-2" />
      return <div key={i} dangerouslySetInnerHTML={{ __html: processed }} />
    })
  }

  return (
    <>
      {/* ── Floating Chat Button ── */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`fixed bottom-6 right-6 z-[9998] flex items-center justify-center w-14 h-14 rounded-full shadow-2xl transition-all duration-300 ${
          isOpen
            ? "bg-slate-700 hover:bg-slate-600 rotate-0"
            : "bg-gradient-to-br from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 hover:scale-110"
        }`}
        title="Ask AI about Thane conditions"
      >
        {isOpen ? (
          <X className="text-white" size={22} />
        ) : (
          <>
            <MessageCircle className="text-white" size={24} />
            {/* Pulse ring */}
            <span className="absolute inset-0 rounded-full animate-ping bg-indigo-500 opacity-20" />
          </>
        )}
      </button>

      {/* ── Chat Panel ── */}
      <div className={`fixed bottom-24 right-6 z-[9997] w-[400px] max-w-[calc(100vw-2rem)] transition-all duration-300 ease-out ${
        isOpen ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-4 pointer-events-none"
      }`}>
        <div className="flex flex-col h-[560px] rounded-2xl border border-slate-700/80 bg-slate-900/95 backdrop-blur-xl shadow-2xl overflow-hidden">
          
          {/* Header */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-700/60 bg-gradient-to-r from-indigo-950/50 to-purple-950/50">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2E3146]/90 border border-[#84A59D]/30">
              <ClimoraLogo variant="emblem" surface="dark" className="h-6 w-6" />
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-bold text-white">{CLIMORA_BRAND.assistantName}</h3>
              <p className="text-[11px] text-slate-400">Weather, climate &amp; environmental insights</p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] text-emerald-400 font-medium">Live</span>
            </div>
          </div>

          {/* Messages Area */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
            {messages.length === 0 && !isLoading ? (
              <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border border-indigo-500/20">
                  <Bot size={32} className="text-indigo-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white mb-1">Hi! I'm your AI assistant.</p>
                  <p className="text-xs text-slate-400 max-w-[260px]">I can answer questions about live weather, AQI, rainfall, and flood risk across Thane City.</p>
                </div>
                <div className="w-full space-y-2 mt-2">
                  <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Try asking:</p>
                  {SUGGESTED_QUERIES.map((q, i) => (
                    <button
                      key={i}
                      onClick={() => sendMessage(q)}
                      className="w-full text-left px-3 py-2 rounded-lg border border-slate-700/50 bg-slate-800/50 text-xs text-slate-300 hover:bg-slate-700/70 hover:text-white hover:border-indigo-500/40 transition-all"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, i) => (
                <div key={i} className={`flex gap-2.5 ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                  {msg.role === "assistant" && (
                    <div className="shrink-0 w-7 h-7 rounded-lg bg-indigo-500/20 flex items-center justify-center mt-0.5">
                      <Bot size={14} className="text-indigo-400" />
                    </div>
                  )}
                  <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                    msg.role === "user"
                      ? "bg-indigo-600 text-white rounded-br-md"
                      : "bg-slate-800 text-slate-200 border border-slate-700/50 rounded-bl-md"
                  }`}>
                    {msg.role === "assistant" ? renderContent(msg.content) : msg.content}
                  </div>
                  {msg.role === "user" && (
                    <div className="shrink-0 w-7 h-7 rounded-lg bg-indigo-600/30 flex items-center justify-center mt-0.5">
                      <User size={14} className="text-indigo-300" />
                    </div>
                  )}
                </div>
              ))
            )}

            {/* Loading indicator */}
            {isLoading && (
              <div className="flex gap-2.5">
                <div className="shrink-0 w-7 h-7 rounded-lg bg-indigo-500/20 flex items-center justify-center">
                  <Bot size={14} className="text-indigo-400" />
                </div>
                <div className="bg-slate-800 border border-slate-700/50 rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin text-indigo-400" />
                  <span className="text-xs text-slate-400">Analyzing live data...</span>
                </div>
              </div>
            )}
          </div>

          {/* Input Area */}
          <div className="border-t border-slate-700/60 p-3 bg-slate-900/80">
            <div className="flex items-center gap-2 bg-slate-800 rounded-xl border border-slate-700/50 px-3 py-1 focus-within:border-indigo-500/50 transition-colors">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about Thane weather, AQI, floods..."
                className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 outline-none py-2"
                disabled={isLoading}
              />
              <button
                onClick={() => sendMessage(input)}
                disabled={!input.trim() || isLoading}
                className="shrink-0 p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-30 disabled:hover:bg-indigo-600 transition-colors"
              >
                <Send size={14} className="text-white" />
              </button>
            </div>
            <p className="text-[10px] text-slate-500 text-center mt-1.5">Powered by Gemini AI · Live data from Open-Meteo</p>
          </div>
        </div>
      </div>
    </>
  )
}
