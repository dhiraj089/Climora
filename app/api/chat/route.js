import { NextResponse } from "next/server"

/**
 * AI Chat API Route
 * Fetches live Thane weather/AQI data, combines it with topography knowledge,
 * and sends the user's question to Gemini API for a natural language answer.
 */

const THANE_AREAS = [
  { name: "Thane Station", lat: 19.1859, lon: 72.9755, elevation: 12, slope: 2 },
  { name: "Naupada", lat: 19.1983, lon: 72.9683, elevation: 10, slope: 1 },
  { name: "Kopri", lat: 19.2247, lon: 72.9938, elevation: 3, slope: 0 },
  { name: "Wagle Estate", lat: 19.2041, lon: 72.9691, elevation: 15, slope: 2 },
  { name: "Majiwada", lat: 19.2374, lon: 72.975, elevation: 8, slope: 1 },
  { name: "Manpada", lat: 19.2561, lon: 73.0031, elevation: 30, slope: 5 },
  { name: "Ghodbunder Rd", lat: 19.2703, lon: 72.9677, elevation: 55, slope: 8 },
  { name: "Hiranandani Est.", lat: 19.2554, lon: 72.9788, elevation: 40, slope: 3 },
  { name: "Pokhran Road", lat: 19.2189, lon: 72.9903, elevation: 25, slope: 3 },
  { name: "Kolbad", lat: 19.1935, lon: 72.9701, elevation: 10, slope: 1 },
  { name: "Charai", lat: 19.1921, lon: 72.9774, elevation: 8, slope: 1 },
  { name: "Panchpakhadi", lat: 19.1957, lon: 72.9785, elevation: 12, slope: 2 },
  { name: "Louis Wadi", lat: 19.2093, lon: 72.9734, elevation: 15, slope: 2 },
  { name: "Brahmand", lat: 19.2631, lon: 72.974, elevation: 45, slope: 6 },
  { name: "Kalwa", lat: 19.17, lon: 73.0013, elevation: 5, slope: 1 },
]

const RAIN_FACTORS = {
  "Thane Station": 1.0, "Naupada": 0.88, "Kopri": 1.28, "Wagle Estate": 0.82,
  "Majiwada": 1.12, "Manpada": 1.35, "Ghodbunder Rd": 1.42, "Hiranandani Est.": 1.18,
  "Pokhran Road": 1.05, "Kolbad": 0.85, "Charai": 0.92, "Panchpakhadi": 0.96,
  "Louis Wadi": 1.08, "Brahmand": 1.38, "Kalwa": 1.22,
}

function estimateWaterloggingRisk(currentRain, dailyRain, elevation, slope) {
  if (currentRain === 0 && dailyRain < 5) return "Low"
  const rainFactor = (currentRain * 1.5) + (dailyRain * 0.1)
  const elevVuln = Math.max(0, (20 - elevation) / 10)
  const slopeVuln = Math.max(0, (5 - slope) / 2)
  const terrainFactor = 1 + (elevVuln * 1.2) + (slopeVuln * 1.5)
  const riskScore = rainFactor * terrainFactor
  if (riskScore < 5) return "Low"
  if (riskScore < 15) return "Medium"
  return "High"
}

async function fetchLiveData() {
  const LAT = 19.215, LON = 72.978
  try {
    const [wRes, aRes] = await Promise.allSettled([
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,rain,precipitation,weather_code,wind_speed_10m&daily=precipitation_sum&timezone=Asia%2FKolkata`, { signal: AbortSignal.timeout(8000) }),
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${LAT}&longitude=${LON}&current=us_aqi,pm2_5,pm10&timezone=Asia%2FKolkata`, { signal: AbortSignal.timeout(8000) })
    ])
    const wData = wRes.status === "fulfilled" && wRes.value.ok ? await wRes.value.json() : {}
    const aData = aRes.status === "fulfilled" && aRes.value.ok ? await aRes.value.json() : {}

    const baseTemp = typeof wData.current?.temperature_2m === "number" ? wData.current.temperature_2m : null
    const baseRain = typeof wData.current?.rain === "number" ? Math.max(0, wData.current.rain) : (typeof wData.current?.precipitation === "number" ? Math.max(0, wData.current.precipitation) : null)
    const baseDailyRain = typeof wData.daily?.precipitation_sum?.[0] === "number" ? wData.daily.precipitation_sum[0] : null
    const baseAqi = typeof aData.current?.us_aqi === "number" ? aData.current.us_aqi : null
    const basePm25 = typeof aData.current?.pm2_5 === "number" ? aData.current.pm2_5 : null
    const basePm10 = typeof aData.current?.pm10 === "number" ? aData.current.pm10 : null
    const windspeed = typeof wData.current?.wind_speed_10m === "number" ? wData.current.wind_speed_10m : null
    const weathercode = typeof wData.current?.weather_code === "number" ? wData.current.weather_code : null

    // Build per-area snapshot
    const areaData = THANE_AREAS.map(area => {
      const rf = RAIN_FACTORS[area.name] || 1.0
      const localRain = baseRain !== null ? baseRain * rf : null
      const localDailyRain = baseDailyRain !== null ? baseDailyRain * rf : null
      const localTemp = baseTemp !== null ? baseTemp + (15 - area.elevation) * 0.05 : null
      const localAqi = baseAqi !== null ? baseAqi + (area.elevation < 15 ? 12 : -8) : null
      const wlRisk = (localRain !== null && localDailyRain !== null)
        ? estimateWaterloggingRisk(localRain, localDailyRain, area.elevation, area.slope)
        : "Unavailable"
      return {
        name: area.name,
        elevation: area.elevation,
        slope: area.slope,
        temperature: localTemp !== null ? +localTemp.toFixed(1) : null,
        rainfall_mm_h: localRain !== null ? +localRain.toFixed(1) : null,
        daily_rain_mm: localDailyRain !== null ? +localDailyRain.toFixed(1) : null,
        aqi: localAqi !== null ? Math.round(localAqi) : null,
        waterlogging_risk: wlRisk,
      }
    })

    return {
      timestamp: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
      central_thane: { temperature: baseTemp, rain: baseRain, daily_rain: baseDailyRain, aqi: baseAqi, pm2_5: basePm25, pm10: basePm10, windspeed, weathercode },
      areas: areaData,
    }
  } catch (e) {
    console.error("Failed to fetch live data for chat:", e)
    return null
  }
}

export async function POST(request) {
  try {
    const { message, history } = await request.json()

    if (!message || typeof message !== "string") {
      return NextResponse.json({ error: "Message is required" }, { status: 400 })
    }

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      return NextResponse.json({ error: "Gemini API key not configured. Add GEMINI_API_KEY to .env.local" }, { status: 500 })
    }

    // Fetch live data
    console.log("[Chat API] Fetching live data for context...")
    const liveData = await fetchLiveData()

    const systemPrompt = `You are Climora Assistant, the AI assistant for Climora — Weather & Environmental Intelligence Platform (covering weather, climate, environmental monitoring, and personal activity planning).
You help people, municipal officers, and city planners understand real-time environmental conditions across 15 localities in Thane, Maharashtra, India.

LIVE DATA (fetched just now):
${liveData ? JSON.stringify(liveData, null, 2) : "Live data is temporarily unavailable. Answer based on your knowledge of Thane's geography."}

THANE TOPOGRAPHY KNOWLEDGE:
- Kopri: Elevation 3m, Slope 0° — lowest point, next to Thane Creek. Extremely flood-prone.
- Kalwa: Elevation 5m, Slope 1° — adjacent to Ulhas River. High flood vulnerability.
- Naupada/Kolbad/Charai: Elevation 8-10m — dense old-city core, moderate flood risk.
- Majiwada: Elevation 8m, major traffic junction. Moderate waterlogging.
- Thane Station/Panchpakhadi: Elevation 12m — central city, moderate drainage.
- Wagle Estate/Louis Wadi: Elevation 15m — industrial zone, decent drainage.
- Pokhran Road: Elevation 25m — mid-city, good drainage.
- Manpada: Elevation 30m, Slope 5° — hillside, drains well.
- Hiranandani Estate: Elevation 40m — elevated plateau, low flood risk.
- Brahmand: Elevation 45m, Slope 6° — Ghodbunder hills, very low flood risk.
- Ghodbunder Road: Elevation 55m, Slope 8° — highest point near SGNP foothills. Lowest flood risk but receives most orographic rainfall.

WATERLOGGING RISK FORMULA: risk = (currentRain*1.5 + dailyRain*0.1) * terrainFactor. Low elevation + flat slope = high terrain vulnerability.

RULES:
1. Always answer using the LIVE DATA provided above. Never make up numbers.
2. Be concise but thorough. Use bullet points for lists.
3. If asked about flooding/waterlogging for a hypothetical rainfall (e.g., "80mm"), apply the waterlogging formula with each area's real elevation and slope.
4. For "safest" or "worst" queries, rank all 15 areas and highlight top 3.
5. Use emojis sparingly for visual clarity (🔥 heat, 😷 AQI, 🌧️ rain, 🌊 flood).
6. If the question is unrelated to Thane weather/environment, politely redirect.
7. Always mention the data timestamp so the user knows how fresh the data is.`

    // Build conversation for Gemini
    const contents = []

    // Add history if present
    if (history && Array.isArray(history)) {
      for (const msg of history.slice(-6)) { // Keep last 6 messages for context
        contents.push({
          role: msg.role === "user" ? "user" : "model",
          parts: [{ text: msg.content }]
        })
      }
    }

    // Add current user message
    contents.push({
      role: "user",
      parts: [{ text: message }]
    })

    // Call Gemini API
    console.log("[Chat API] Calling Gemini API...")
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`

    const geminiRes = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 1024,
        }
      })
    })

    if (!geminiRes.ok) {
      const errText = await geminiRes.text()
      console.error("[Chat API] Gemini error:", errText)
      return NextResponse.json({ error: "AI service error. Please try again." }, { status: 502 })
    }

    const geminiData = await geminiRes.json()
    const reply = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "I couldn't generate a response. Please try again."

    console.log("[Chat API] Response generated successfully.")
    return NextResponse.json({ reply })

  } catch (error) {
    console.error("[Chat API] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
