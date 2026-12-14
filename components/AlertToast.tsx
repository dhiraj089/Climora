"use client"

import { useState, useEffect } from "react"
import { CheckCircle, XCircle, X } from "lucide-react"

export interface AlertToastProps {
  message: string
  type?: "success" | "error" | "info"
  onClose?: () => void
  duration?: number
}

export default function AlertToast({ message, type = "success", onClose, duration = 5000 }: AlertToastProps) {
  const [isVisible, setIsVisible] = useState(true)

  useEffect(() => {
    // Auto dismiss after duration
    const timer = setTimeout(() => {
      handleClose()
    }, duration)

    return () => clearTimeout(timer)
  }, [duration])

  const handleClose = () => {
    setIsVisible(false)
    setTimeout(() => {
      if (onClose) onClose()
    }, 300) // allow exit animation to finish
  }

  if (!isVisible && !message) return null

  const isSuccess = type === "success"

  return (
    <div className={`fixed top-4 right-4 z-[9999] transition-all duration-300 ease-in-out transform ${
      isVisible ? 'translate-y-0 opacity-100' : '-translate-y-4 opacity-0 pointer-events-none'
    }`}>
      <div className={`flex items-center gap-3 p-4 rounded-lg shadow-xl border ${
        isSuccess ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200' : 'bg-red-950/90 border-red-500/50 text-red-200'
      }`}>
        {isSuccess ? (
          <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0" />
        ) : (
          <XCircle className="w-5 h-5 text-red-500 shrink-0" />
        )}
        
        <p className="text-sm font-medium pr-4">{message}</p>
        
        <button 
          onClick={handleClose}
          className={`shrink-0 p-1 rounded-full transition-colors ${
            isSuccess ? 'hover:bg-emerald-900/50 text-emerald-400' : 'hover:bg-red-900/50 text-red-400'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
