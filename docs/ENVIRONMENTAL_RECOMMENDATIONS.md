# Heat Shield India — Phase 5 Environmental Recommendation Engine

Implemented in `lib/recommendations/engine.ts` and exposed at `GET /api/recommendations`.

## Supported Personas
- `general_citizen`
- `student`
- `commuter`
- `outdoor_worker`
- `athlete`
- `urban_planner`
- `environmental_researcher`

## Safety & Provenance Guarantees
1. **Zero Synthetic ML Inputs:** `syntheticModelOutputsUsed` is locked to `false`. All public-facing recommendations derive strictly from authentic Phase 3 Open-Meteo NWP current weather, 48-hour hourly forecast, Copernicus CAMS air quality, and deterministic scientific heat stress formulas.
2. **Official Warning Priority:** Every payload explicitly states that official IMD (India Meteorological Department), NDMA, CPCB, and municipal emergency advisories always take priority.
3. **No Absolute Safety Guarantees:** Lower-risk outdoor time windows (extracted from the authentic 48-hour forecast where daytime temperature ≤ 32 °C and precipitation < 2 mm/h) are explicitly labeled as lower relative risk, never as guaranteed safe.
4. **Stale & Unavailable Data Handling:** When live weather, 48h forecast, or air quality feeds are stale or unavailable, explicit `dataFreshnessWarnings` are surfaced and affected modules return `UNAVAILABLE` rather than fabricated advice.
5. **Capabilities Prepared for Phase 6 UI Integration:**
   - Outdoor activity guidance & persona-specific heat exposure precautions
   - Lower-risk 48-hour activity time windows
   - Air quality awareness (US EPA AQI explicitly labeled; never mislabeled as CPCB NAQI)
   - Rainfall preparedness (explicitly noting rainfall alone is not a flood probability)
   - Plain-language explanations of Heat Index, Wet-Bulb, and UTCI availability
   - Qualitative green infrastructure planning guidance for urban planners and researchers
