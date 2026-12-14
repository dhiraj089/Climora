import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"
import type { PlacedIntervention, ZoneImpactInfo } from "./green-planner"
import { INTERVENTION_SPECS } from "./green-planner"
import type { Zone } from "./types"

export interface ExportPlanData {
  interventions: PlacedIntervention[]
  zoneImpactMap: Map<string, ZoneImpactInfo>
  baselineZones: Zone[]
  simulatedZones: Zone[]
  summary: {
    totalInterventions: number
    totalTrees: number
    totalRoofs: number
    totalWater: number
    totalParks: number
    totalCostInr: number
    totalCostLakh: number
    maxLstDrop: number
    avgLstDrop: number
    affectedWardsCount: number
  }
}

export function exportGreenPlanPDF(data: ExportPlanData) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()

  // ── Header Background & Branding ──
  doc.setFillColor(30, 41, 59) // Slate-800
  doc.rect(0, 0, pageWidth, 38, "F")

  // Accent Green Line
  doc.setFillColor(22, 163, 74) // Emerald-600
  doc.rect(0, 38, pageWidth, 3, "F")

  // Header Titles
  doc.setTextColor(255, 255, 255)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(14)
  doc.text("THANE MUNICIPAL CORPORATION", 14, 14)

  doc.setFontSize(11)
  doc.setTextColor(134, 239, 172) // Green-300
  doc.text("Urban Heat Island Mitigation & Green Infrastructure Action Plan", 14, 21)

  doc.setFontSize(8)
  doc.setFont("helvetica", "normal")
  doc.setTextColor(203, 213, 225) // Slate-300
  doc.text(
    `Generated via Climora Environmental Intelligence Platform | Date: ${new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })}`,
    14,
    28
  )
  doc.text(`Official Document ID: TMC-HEAT-${Date.now().toString(36).toUpperCase()}`, 14, 33)

  let cursorY = 48

  // ── Executive Summary KPI Cards ──
  doc.setTextColor(15, 23, 42)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(11)
  doc.text("1. Executive Summary & Cooling Projections", 14, cursorY)
  cursorY += 5

  const kpis = [
    { label: "Total Interventions", value: `${data.summary.totalInterventions} Assets` },
    { label: "Peak Surface Cooling", value: `-${data.summary.maxLstDrop.toFixed(1)} °C LST` },
    { label: "Avg Ward Cooling", value: `-${data.summary.avgLstDrop.toFixed(1)} °C LST` },
    { label: "Total Estimated Budget", value: `₹${data.summary.totalCostLakh.toFixed(2)} Lakh` },
  ]

  const cardWidth = (pageWidth - 28 - 9) / 4
  kpis.forEach((kpi, index) => {
    const cardX = 14 + index * (cardWidth + 3)
    doc.setFillColor(248, 250, 252) // Slate-50
    doc.setDrawColor(226, 232, 240) // Slate-200
    doc.roundedRect(cardX, cursorY, cardWidth, 18, 2, 2, "FD")

    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.5)
    doc.setTextColor(100, 116, 139) // Slate-500
    doc.text(kpi.label, cardX + 3, cursorY + 6)

    doc.setFont("helvetica", "bold")
    doc.setFontSize(10)
    doc.setTextColor(22, 101, 52) // Green-800
    doc.text(kpi.value, cardX + 3, cursorY + 13)
  })

  cursorY += 24

  // Breakdown of placed asset types
  doc.setFillColor(240, 253, 244) // Green-50
  doc.setDrawColor(187, 247, 208)
  doc.roundedRect(14, cursorY, pageWidth - 28, 11, 2, 2, "FD")
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.setTextColor(21, 128, 61)
  doc.text(
    `Asset Allocation:  🌳 Trees: ${data.summary.totalTrees}   |   🏢 Green Roofs: ${data.summary.totalRoofs}   |   💧 Water Bodies: ${data.summary.totalWater}   |   🌿 Pocket Parks: ${data.summary.totalParks}   |   Wards Impacted: ${data.summary.affectedWardsCount}`,
    18,
    cursorY + 7
  )

  cursorY += 17

  // ── Ward Level Impact Table ──
  doc.setTextColor(15, 23, 42)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(11)
  doc.text("2. Targeted Ward Impact & Thermal Relief Analysis", 14, cursorY)
  cursorY += 4

  const wardRows: (string | number)[][] = []
  data.zoneImpactMap.forEach((impact, zoneId) => {
    const zone = data.baselineZones.find((z) => z.id === zoneId)
    if (!zone) return

    wardRows.push([
      zone.name,
      `${zone.lat.toFixed(4)}°N, ${zone.lon.toFixed(4)}°E`,
      impact.interventionCount,
      `${impact.originalLst.toFixed(1)}°C`,
      `${impact.simulatedLst.toFixed(1)}°C`,
      `-${impact.lstDelta.toFixed(1)}°C`,
      `${impact.originalRisk.toUpperCase()} -> ${impact.simulatedRisk.toUpperCase()}`,
      `₹${(impact.totalCostInr / 100000).toFixed(2)} L`,
    ])
  })

  if (wardRows.length > 0) {
    autoTable(doc, {
      startY: cursorY,
      head: [
        [
          "Locality / Ward",
          "Centroid GPS",
          "Assets",
          "Baseline LST",
          "Simulated LST",
          "Relief (ΔT)",
          "Risk Shift",
          "Est. Cost",
        ],
      ],
      body: wardRows,
      theme: "grid",
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: 255,
        fontSize: 8,
        fontStyle: "bold",
      },
      styles: {
        fontSize: 7.5,
        cellPadding: 2,
      },
      columnStyles: {
        0: { fontStyle: "bold" },
        5: { textColor: [22, 101, 52], fontStyle: "bold" },
      },
      margin: { left: 14, right: 14 },
    })

    // @ts-ignore
    cursorY = doc.lastAutoTable.finalY + 10
  } else {
    doc.setFont("helvetica", "italic")
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text("No specific ward interventions placed yet.", 14, cursorY + 4)
    cursorY += 12
  }

  // ── Placed Intervention Asset Manifest with Exact GPS Coordinates ──
  if (cursorY > pageHeight - 60) {
    doc.addPage()
    cursorY = 20
  }

  doc.setTextColor(15, 23, 42)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(11)
  doc.text("3. Placed Green Assets Manifest (Exact GPS Coordinates)", 14, cursorY)
  cursorY += 4

  const assetRows = data.interventions.map((item, index) => {
    const spec = INTERVENTION_SPECS[item.type]
    const impact = data.zoneImpactMap.get(item.wardId)
    return [
      `#${index + 1}`,
      spec.label,
      item.wardName,
      item.lat.toFixed(6),
      item.lon.toFixed(6),
      `${spec.coolingRadiusMeters} m`,
      spec.badgeText,
      `₹${(spec.costInr).toLocaleString("en-IN")}`,
    ]
  })

  autoTable(doc, {
    startY: cursorY,
    head: [
      [
        "#",
        "Asset Type",
        "Target Locality",
        "Latitude (°N)",
        "Longitude (°E)",
        "Cooling Radius",
        "Simulated Impact",
        "Unit Cost",
      ],
    ],
    body: assetRows.length > 0 ? assetRows : [["-", "No assets placed", "-", "-", "-", "-", "-", "-"]],
    theme: "striped",
    headStyles: {
      fillColor: [22, 101, 52],
      textColor: 255,
      fontSize: 8,
      fontStyle: "bold",
    },
    styles: {
      fontSize: 7,
      cellPadding: 2,
    },
    columnStyles: {
      3: { fontStyle: "bold" },
      4: { fontStyle: "bold" },
    },
    margin: { left: 14, right: 14 },
  })

  // @ts-ignore
  cursorY = doc.lastAutoTable.finalY + 12

  // ── Sign-off Block ──
  if (cursorY > pageHeight - 40) {
    doc.addPage()
    cursorY = 20
  }

  doc.setDrawColor(203, 213, 225)
  doc.line(14, cursorY, pageWidth - 14, cursorY)
  cursorY += 8

  doc.setFont("helvetica", "bold")
  doc.setFontSize(8)
  doc.setTextColor(71, 85, 105)
  doc.text("Municipal Sign-off & Urban Forestry Authorization:", 14, cursorY)

  cursorY += 12
  const colW = (pageWidth - 28) / 3

  doc.setFont("helvetica", "normal")
  doc.setFontSize(7)
  doc.setTextColor(100, 116, 139)

  doc.text("Prepared by: Planning Officer", 14, cursorY)
  doc.text("Verified by: Chief Town Planner", 14 + colW, cursorY)
  doc.text("Approved by: Municipal Commissioner", 14 + colW * 2, cursorY)

  cursorY += 6
  doc.text("Signature: ______________________", 14, cursorY)
  doc.text("Signature: ______________________", 14 + colW, cursorY)
  doc.text("Signature: ______________________", 14 + colW * 2, cursorY)

  // Save the document
  const fileName = `TMC_Green_Infrastructure_Plan_${new Date().toISOString().slice(0, 10)}.pdf`
  doc.save(fileName)
}
