import { NextResponse } from "next/server"
import { checkAndAlert } from "@/services/twilioService"

// In-memory object to store last alert time per zone
// Format: { "Thane Station": 1718292837383 }
const lastAlertTimes = {}

// Read official phone from env, fallback to empty array if not set
const OFFICIAL_PHONES = process.env.OFFICIAL_ALERT_PHONE 
  ? [process.env.OFFICIAL_ALERT_PHONE] 
  : []

export async function POST(request) {
  try {
    const zoneData = await request.json()
    
    // Validate request
    if (!zoneData || !zoneData.zoneName) {
      return NextResponse.json(
        { success: false, message: "Invalid payload: zoneName is required" },
        { status: 400 }
      )
    }

    const { zoneName } = zoneData
    console.log(`Received alert request for zone: ${zoneName}`)

    // Rate limiting: max 1 alert per zone per 15 minutes
    const now = Date.now()
    const fifteenMinutesInMs = 15 * 60 * 1000
    const lastAlertTime = lastAlertTimes[zoneName]

    if (lastAlertTime && (now - lastAlertTime < fifteenMinutesInMs)) {
      console.log(`Rate limit hit for zone: ${zoneName}. Last alert was less than 15 minutes ago.`)
      return NextResponse.json(
        { success: false, message: "Alert already sent for this zone in last 15 minutes" },
        { status: 429 }
      )
    }

    // Call checkAndAlert service
    const alertsSent = await checkAndAlert(zoneData, OFFICIAL_PHONES)

    // Update last alert time only if alerts were actually sent
    if (alertsSent > 0) {
      lastAlertTimes[zoneName] = now
    }

    return NextResponse.json({
      success: true,
      message: `Checked zone ${zoneName}. Alerts triggered: ${alertsSent}`,
      alertsSent
    })

  } catch (error) {
    console.error("API /api/alerts error:", error)
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    )
  }
}
