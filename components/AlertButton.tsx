"use client"

import { useState } from "react"
import { Bell, Loader2 } from "lucide-react"

export interface AlertButtonProps {
  zoneData: {
    zoneName?: string
    lst?: number
    aqi?: number
    rainfall?: number
    floodRisk?: string
  }
  onToast?: (message: string, type: "success" | "error") => void
}

export default function AlertButton({ zoneData, onToast }: AlertButtonProps) {
  const [isSending, setIsSending] = useState(false)

  // Determine if zone is critical based on thresholds
  const { lst = 0, aqi = 0, rainfall = 0, floodRisk = "" } = zoneData
  const isCritical = 
    lst > 48 || 
    aqi > 300 || 
    rainfall > 50 || 
    (typeof floodRisk === "string" && floodRisk.toUpperCase() === "HIGH")

  const handleSendAlert = async () => {
    setIsSending(true)
    console.log(`Sending alert request for ${zoneData.zoneName}...`)
    
    try {
      const response = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(zoneData)
      })
      
      const data = await response.json()
      
      if (response.ok) {
        console.log(`Alert success: ${data.message}`)
        if (data.alertsSent > 0) {
          if (onToast) onToast(`Alert sent to ${data.alertsSent} officials`, "success")
        } else {
          // If 0 alerts sent but response ok, it means thresholds weren't met
          if (onToast) onToast(`No critical thresholds met. 0 alerts sent.`, "success")
        }
      } else if (response.status === 429) {
        console.warn(`Rate limit: ${data.message}`)
        if (onToast) onToast(data.message, "error")
      } else {
        throw new Error(data.message || "Failed to send alert")
      }
    } catch (error) {
      console.error("Alert request failed:", error)
      if (onToast) onToast("Failed to send alert. Try again later.", "error")
    } finally {
      setIsSending(false)
    }
  }

  return (
    <button
      onClick={handleSendAlert}
      disabled={isSending}
      className={`relative inline-flex items-center justify-center p-2 rounded-full transition-colors ${
        isCritical ? 'bg-red-500/20 text-red-500 hover:bg-red-500/30' : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white'
      }`}
      title="Send emergency alert to officials"
    >
      {/* Pulsing ring behind the icon if critical */}
      {isCritical && !isSending && (
        <span className="absolute inset-0 rounded-full animate-ping bg-red-500 opacity-75"></span>
      )}
      
      {isSending ? (
        <Loader2 className="w-5 h-5 animate-spin relative z-10" />
      ) : (
        <Bell className="w-5 h-5 relative z-10" />
      )}
    </button>
  )
}
