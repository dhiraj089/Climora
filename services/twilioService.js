import twilio from "twilio"

// Initialize Twilio client using environment variables
const accountSid = process.env.TWILIO_ACCOUNT_SID
const authToken = process.env.TWILIO_AUTH_TOKEN
const fromPhone = process.env.TWILIO_PHONE_NUMBER
const fromWhatsApp = process.env.TWILIO_WHATSAPP_NUMBER

let client = null
try {
  if (accountSid && authToken) {
    client = twilio(accountSid, authToken)
  } else {
    console.warn("Twilio credentials not found in environment variables. SMS/WhatsApp alerts will not be sent.")
  }
} catch (error) {
  console.error("Failed to initialize Twilio client:", error)
}

/**
 * Sends an SMS alert for Thane City
 * @param {string} toPhone - The recipient's phone number
 * @param {string} zone - The Thane city zone name
 * @param {string} hazardType - Type of hazard (Heat, AQI, Rainfall, FloodRisk)
 * @param {string} severity - Severity level (CRITICAL, WARNING, etc.)
 * @param {string|number} value - The actual measurement value
 */
export async function sendSMSAlert(toPhone, zone, hazardType, severity, value) {
  if (!client || !fromPhone) {
    console.error("Twilio client not initialized or TWILIO_PHONE_NUMBER missing")
    return false
  }

  try {
    console.log(`Sending SMS alert to ${toPhone} for ${zone}...`)
    const message = await client.messages.create({
      body: `[CLIMORA — THANE CITY ALERT]\nZone: ${zone}\nHazard: ${hazardType}\nSeverity: ${severity}\nReading: ${value}\nPlease take necessary precautions immediately.`,
      from: fromPhone,
      to: toPhone
    })
    console.log(`SMS sent successfully. SID: ${message.sid}`)
    return true
  } catch (error) {
    console.error(`Failed to send SMS to ${toPhone}:`, error)
    return false
  }
}

/**
 * Sends a WhatsApp alert for Thane City
 * @param {string} toPhone - The recipient's phone number
 * @param {string} zone - The Thane city zone name
 * @param {string} hazardType - Type of hazard (Heat, AQI, Rainfall, FloodRisk)
 * @param {string} severity - Severity level (CRITICAL, WARNING, etc.)
 * @param {string|number} value - The actual measurement value
 */
export async function sendWhatsAppAlert(toPhone, zone, hazardType, severity, value) {
  if (!client || !fromWhatsApp) {
    console.error("Twilio client not initialized or TWILIO_WHATSAPP_NUMBER missing")
    return false
  }

  // Ensure toPhone has 'whatsapp:' prefix for WhatsApp API
  const formattedToPhone = toPhone.startsWith('whatsapp:') ? toPhone : `whatsapp:${toPhone}`

  let emoji = "🚨"
  if (hazardType === "Heat") emoji = "🔥"
  if (hazardType === "AQI") emoji = "😷"
  if (hazardType === "Rainfall") emoji = "🌧️"
  if (hazardType === "FloodRisk") emoji = "🌊"

  try {
    console.log(`Sending WhatsApp alert to ${formattedToPhone} for ${zone}...`)
    const message = await client.messages.create({
      body: `${emoji} *THANE CITY EMERGENCY ALERT* ${emoji}\n\n*Zone:* ${zone}\n*Hazard:* ${hazardType}\n*Severity:* ${severity}\n*Reading:* ${value}\n\n_This is an automated alert from the Climora Environmental Intelligence Platform._`,
      from: fromWhatsApp,
      to: formattedToPhone
    })
    console.log(`WhatsApp sent successfully. SID: ${message.sid}`)
    return true
  } catch (error) {
    console.error(`Failed to send WhatsApp to ${formattedToPhone}:`, error)
    return false
  }
}

/**
 * Loops through official phone numbers and sends both SMS and WhatsApp with a delay
 * @param {string[]} phoneList - Array of phone numbers (e.g. ['+919876543210'])
 * @param {string} zone - The Thane city zone name
 * @param {string} hazardType - Type of hazard
 * @param {string} severity - Severity level
 * @param {string|number} value - Measurement value
 */
export async function sendBulkAlert(phoneList, zone, hazardType, severity, value) {
  console.log(`Starting bulk alert for ${zone} to ${phoneList.length} officials...`)
  let successCount = 0

  for (const phone of phoneList) {
    // Send SMS
    const smsSuccess = await sendSMSAlert(phone, zone, hazardType, severity, value)
    
    // 500ms delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 500))
    
    // Send WhatsApp
    const waSuccess = await sendWhatsAppAlert(phone, zone, hazardType, severity, value)
    
    // Another 500ms delay before next number
    await new Promise(resolve => setTimeout(resolve, 500))

    if (smsSuccess || waSuccess) {
      successCount++
    }
  }

  console.log(`Bulk alert completed. Reached ${successCount}/${phoneList.length} officials.`)
  return successCount
}

/**
 * Checks thresholds and triggers alerts for a specific zone
 * Heat: LST > 48 = CRITICAL, LST > 42 = WARNING
 * AQI: > 300 = HAZARDOUS, > 200 = VERY UNHEALTHY
 * Rainfall: > 50mm/hr = HEAVY
 * FloodRisk: HIGH = emergency alert
 * 
 * @param {object} zoneData - Object containing {zoneName, lst, aqi, rainfall, floodRisk}
 * @param {string[]} officialPhones - List of phone numbers to alert
 */
export async function checkAndAlert(zoneData, officialPhones) {
  const { zoneName, lst, aqi, rainfall, floodRisk } = zoneData
  console.log(`Checking thresholds for zone: ${zoneName}...`)
  
  let alertsSentCount = 0

  // 1. Heat check
  if (lst > 48) {
    console.log(`${zoneName}: Heat is CRITICAL (${lst}°C)`)
    alertsSentCount += await sendBulkAlert(officialPhones, zoneName, "Heat", "CRITICAL", `${lst}°C`)
  } else if (lst > 42) {
    console.log(`${zoneName}: Heat is WARNING (${lst}°C)`)
    alertsSentCount += await sendBulkAlert(officialPhones, zoneName, "Heat", "WARNING", `${lst}°C`)
  }

  // 2. AQI check
  if (aqi > 300) {
    console.log(`${zoneName}: AQI is HAZARDOUS (${aqi})`)
    alertsSentCount += await sendBulkAlert(officialPhones, zoneName, "AQI", "HAZARDOUS", `${aqi} AQI`)
  } else if (aqi > 200) {
    console.log(`${zoneName}: AQI is VERY UNHEALTHY (${aqi})`)
    alertsSentCount += await sendBulkAlert(officialPhones, zoneName, "AQI", "VERY UNHEALTHY", `${aqi} AQI`)
  }

  // 3. Rainfall check
  if (rainfall > 50) {
    console.log(`${zoneName}: Rainfall is HEAVY (${rainfall}mm/hr)`)
    alertsSentCount += await sendBulkAlert(officialPhones, zoneName, "Rainfall", "HEAVY", `${rainfall}mm/hr`)
  }

  // 4. FloodRisk check
  if (floodRisk === "HIGH" || floodRisk === "High") {
    console.log(`${zoneName}: FloodRisk is HIGH`)
    alertsSentCount += await sendBulkAlert(officialPhones, zoneName, "FloodRisk", "EMERGENCY", "High Flood Risk")
  }

  return alertsSentCount
}
