"use client"

import { useState, useEffect, useRef } from "react"

/**
 * Custom React hook to automatically check zones against thresholds and trigger alerts.
 * 
 * @param {Array} zones - Array of zone data objects {zoneName, lst, aqi, rainfall, floodRisk}
 * @param {number} intervalMs - How often to check in milliseconds (default 5 minutes: 300000ms)
 * @returns {object} { alertHistory, lastChecked, isChecking }
 */
export function useAutoAlert(zones = [], intervalMs = 300000) {
  const [alertHistory, setAlertHistory] = useState([])
  const [lastChecked, setLastChecked] = useState(null)
  const [isChecking, setIsChecking] = useState(false)
  
  // Track recently alerted zones in memory across renders
  // Format: { "Thane Station": timestamp }
  const alertedZonesRef = useRef({})

  useEffect(() => {
    if (!zones || zones.length === 0) return

    const checkAndTriggerAlerts = async () => {
      setIsChecking(true)
      console.log(`[useAutoAlert] Auto-checking ${zones.length} zones for critical thresholds...`)
      
      const now = Date.now()
      const cooldownMs = 15 * 60 * 1000 // 15 minute local cooldown to avoid spamming the API

      for (const zone of zones) {
        // Evaluate if zone meets any critical threshold
        const isCritical = 
          zone.lst > 48 || 
          zone.aqi > 300 || 
          zone.rainfall > 50 || 
          (typeof zone.floodRisk === "string" && zone.floodRisk.toUpperCase() === "HIGH")

        if (isCritical) {
          const lastAlerted = alertedZonesRef.current[zone.zoneName] || 0
          
          if (now - lastAlerted > cooldownMs) {
            console.log(`[useAutoAlert] Critical threshold met for ${zone.zoneName}. Triggering API...`)
            
            try {
              const response = await fetch('/api/alerts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(zone)
              })
              
              const data = await response.json()
              
              if (response.ok && data.alertsSent > 0) {
                // Record successful alert
                alertedZonesRef.current[zone.zoneName] = now
                
                setAlertHistory(prev => [
                  {
                    timestamp: new Date(),
                    zoneName: zone.zoneName,
                    message: data.message,
                    success: true
                  },
                  ...prev
                ].slice(0, 50)) // Keep last 50 logs
              }
            } catch (error) {
              console.error(`[useAutoAlert] Failed to trigger alert for ${zone.zoneName}:`, error)
            }
          } else {
            console.log(`[useAutoAlert] ${zone.zoneName} is critical, but in local cooldown period. Skipping.`)
          }
        }
      }

      setLastChecked(new Date())
      setIsChecking(false)
    }

    // Run initial check
    checkAndTriggerAlerts()

    // Set up polling interval
    const intervalId = setInterval(checkAndTriggerAlerts, intervalMs)

    return () => clearInterval(intervalId)
  }, [zones, intervalMs])

  return { alertHistory, lastChecked, isChecking }
}
