"use client"

import { useState } from "react"
import { X, Send, MapPin, AlertTriangle } from "lucide-react"

interface Props {
  lat?: number
  lon?: number
  onClose: () => void
}

export default function CitizenReportForm({ lat, lon, onClose }: Props) {
  const [name, setName] = useState("")
  const [type, setType] = useState("heat")
  const [description, setDescription] = useState("")
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    console.log("Citizen report submitted:", { name, type, description, lat, lon })
    setSubmitted(true)
    setTimeout(() => onClose(), 2000)
  }

  if (submitted) {
    return (
      <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-6 text-center space-y-3 shadow-xl">
        <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 flex items-center justify-center">
          <Send size={20} className="text-emerald-400" />
        </div>
        <h3 className="text-sm font-bold text-emerald-400">Report Submitted!</h3>
        <p className="text-xs text-slate-400">Thank you for helping keep Thane safe.</p>
      </div>
    )
  }

  return (
    <div className="bg-slate-900 border border-border rounded-xl p-5 shadow-xl space-y-4 max-w-sm">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
          <AlertTriangle size={16} className="text-amber-500" />
          Report Issue
        </h3>
        <button onClick={onClose} className="p-1 rounded hover:bg-slate-800 transition-colors">
          <X size={16} className="text-slate-400" />
        </button>
      </div>

      {lat && lon && (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <MapPin size={12} />
          {lat.toFixed(4)}, {lon.toFixed(4)}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <input
          type="text"
          placeholder="Your name (optional)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-lg border border-border bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="w-full rounded-lg border border-border bg-slate-800 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
        >
          <option value="heat" className="bg-slate-900">🔥 Extreme Heat</option>
          <option value="flood" className="bg-slate-900">🌊 Waterlogging / Flood</option>
          <option value="pollution" className="bg-slate-900">😷 Air Pollution</option>
          <option value="other" className="bg-slate-900">⚠️ Other</option>
        </select>
        <textarea
          placeholder="Describe the issue..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="w-full rounded-lg border border-border bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500 resize-none"
          required
        />
        <button
          type="submit"
          className="w-full rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold py-2 transition-colors"
        >
          Submit Report
        </button>
      </form>
    </div>
  )
}
