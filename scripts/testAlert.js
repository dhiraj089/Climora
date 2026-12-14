// Note: Before running this script, ensure you have set the TWILIO_* environment variables
// either in your shell or by using a package like dotenv to load .env.local

const twilio = require('twilio')
const path = require('path')

// Manually load .env.local for this standalone script if dotenv is installed
try {
  require('dotenv').config({ path: path.resolve(process.cwd(), '.env.local') })
} catch (e) {
  console.log("dotenv not found, relying on system environment variables.")
}

const accountSid = process.env.TWILIO_ACCOUNT_SID
const authToken = process.env.TWILIO_AUTH_TOKEN
const fromPhone = process.env.TWILIO_PHONE_NUMBER
const fromWhatsApp = process.env.TWILIO_WHATSAPP_NUMBER

// Replace with your verified Twilio test number
const TO_PHONE = process.argv[2] 

async function testAlerts() {
  console.log("=== Starting Twilio Alert Test ===")
  
  if (!accountSid || !authToken) {
    console.error("❌ ERROR: Twilio credentials not found in environment variables.")
    console.error("Please ensure TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN are set in .env.local")
    process.exit(1)
  }

  if (!TO_PHONE) {
    console.error("❌ ERROR: No destination phone number provided.")
    console.error("Usage: node scripts/testAlert.js +1234567890")
    process.exit(1)
  }

  const client = twilio(accountSid, authToken)
  let success = true

  // Test 1: SMS
  if (fromPhone) {
    console.log(`\nTesting SMS from ${fromPhone} to ${TO_PHONE}...`)
    try {
      const smsMessage = await client.messages.create({
        body: "🧪 [TEST] HeatShield Command Center SMS Alert System is functioning correctly.",
        from: fromPhone,
        to: TO_PHONE
      })
      console.log(`✅ SMS Sent successfully! Message SID: ${smsMessage.sid}`)
    } catch (error) {
      console.error(`❌ SMS Test Failed:`, error.message)
      success = false
    }
  } else {
    console.warn("⚠️ Skipping SMS test: TWILIO_PHONE_NUMBER is not set.")
  }

  // Test 2: WhatsApp
  if (fromWhatsApp) {
    const formattedToPhone = TO_PHONE.startsWith('whatsapp:') ? TO_PHONE : `whatsapp:${TO_PHONE}`
    console.log(`\nTesting WhatsApp from ${fromWhatsApp} to ${formattedToPhone}...`)
    try {
      const waMessage = await client.messages.create({
        body: "🧪 *[TEST]* HeatShield Command Center WhatsApp Alert System is functioning correctly. 🚨",
        from: fromWhatsApp,
        to: formattedToPhone
      })
      console.log(`✅ WhatsApp Sent successfully! Message SID: ${waMessage.sid}`)
    } catch (error) {
      console.error(`❌ WhatsApp Test Failed:`, error.message)
      success = false
    }
  } else {
    console.warn("⚠️ Skipping WhatsApp test: TWILIO_WHATSAPP_NUMBER is not set.")
  }

  console.log("\n=== Test Completed ===")
  if (!success) {
    console.log("Some tests failed. Check the error messages above.")
    process.exit(1)
  }
}

testAlerts()
