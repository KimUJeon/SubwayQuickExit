import type { NavRoute } from '../data/subwayGraph'
import { formatStationDisplay } from '../utils/stationName.ts'

export const MINIMAP_WIDTH = 200
export const MINIMAP_HEIGHT = 144

// Even G2 green Micro-LED palette on pure black (transparent in waveguide)
const BG = '#000000'
const GREEN_BRIGHT = '#ffffff' // white/brightest maps to peak green intensity on G2
const GREEN_MID = '#909090'
const GREEN_DIM = '#484848'

function drawCornerBrackets(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const len = 8
  ctx.strokeStyle = GREEN_DIM
  ctx.lineWidth = 1
  ctx.beginPath()
  // Top-left
  ctx.moveTo(1, len)
  ctx.lineTo(1, 1)
  ctx.lineTo(len, 1)
  // Top-right
  ctx.moveTo(w - len, 1)
  ctx.lineTo(w - 1, 1)
  ctx.lineTo(w - 1, len)
  // Bottom-left
  ctx.moveTo(1, h - len)
  ctx.lineTo(1, h - 1)
  ctx.lineTo(len, h - 1)
  // Bottom-right
  ctx.moveTo(w - len, h - 1)
  ctx.lineTo(w - 1, h - 1)
  ctx.lineTo(w - 1, h - len)
  ctx.stroke()
}

function drawStandbyMinimap(
  ctx: CanvasRenderingContext2D,
  fromStation: string,
  toStation: string,
) {
  const w = MINIMAP_WIDTH

  ctx.strokeStyle = GREEN_DIM
  ctx.lineWidth = 1.5
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.moveTo(32, 62)
  ctx.lineTo(w - 32, 62)
  ctx.stroke()
  ctx.setLineDash([])

  // Left node
  ctx.fillStyle = fromStation ? GREEN_BRIGHT : BG
  ctx.strokeStyle = fromStation ? GREEN_BRIGHT : GREEN_MID
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(32, 62, 5, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  // Right node
  ctx.fillStyle = toStation ? GREEN_BRIGHT : BG
  ctx.strokeStyle = toStation ? GREEN_BRIGHT : GREEN_MID
  ctx.beginPath()
  ctx.arc(w - 32, 62, 5, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = GREEN_BRIGHT
  ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(!fromStation && !toStation ? 'STANDBY' : 'ROUTE', w / 2, 34)

  ctx.fillStyle = GREEN_MID
  ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(fromStation ? formatStationDisplay(fromStation).slice(0, 6) : '출발', 16, 86)
  ctx.textAlign = 'right'
  ctx.fillText(toStation ? formatStationDisplay(toStation).slice(0, 6) : '도착', w - 16, 86)

  ctx.textAlign = 'center'
  ctx.fillStyle = GREEN_DIM
  ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText('앱에서 경로를 선택하세요', w / 2, 118)
}

function drawRouteTrack(
  ctx: CanvasRenderingContext2D,
  route: NavRoute,
  stepIdx: number,
) {
  const cur = route.steps[stepIdx]
  if (!cur) return

  const w = MINIMAP_WIDTH
  const trackY = 38
  const startX = 24
  const endX = w - 24

  // Header: line badge + progress
  ctx.fillStyle = GREEN_BRIGHT
  ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(cur.line, 10, 18)

  ctx.fillStyle = GREEN_MID
  ctx.textAlign = 'right'
  ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText(`${stepIdx + 1}/${route.steps.length}`, w - 10, 18)

  // Window of up to 5 steps centered around stepIdx
  const total = route.steps.length
  const visibleCount = Math.min(5, total)
  let winStart = Math.max(0, stepIdx - 2)
  if (winStart + visibleCount > total) {
    winStart = Math.max(0, total - visibleCount)
  }
  const winEnd = winStart + visibleCount - 1

  // Base track line
  ctx.strokeStyle = GREEN_DIM
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(startX, trackY)
  ctx.lineTo(endX, trackY)
  ctx.stroke()

  // Progress line up to current step
  const stepSpan = visibleCount > 1 ? (endX - startX) / (visibleCount - 1) : 0
  const curRel = stepIdx - winStart
  const curX = visibleCount > 1 ? startX + curRel * stepSpan : (startX + endX) / 2

  ctx.strokeStyle = GREEN_BRIGHT
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(startX, trackY)
  ctx.lineTo(curX, trackY)
  ctx.stroke()

  // Nodes
  for (let i = winStart; i <= winEnd; i++) {
    const s = route.steps[i]
    const rel = i - winStart
    const x = visibleCount > 1 ? startX + rel * stepSpan : (startX + endX) / 2
    const isCurrent = i === stepIdx
    const isPassed = i < stepIdx
    const isSpecial = s.kind === 'transfer' || s.kind === 'arrive'

    if (isCurrent) {
      // Outer ring
      ctx.strokeStyle = GREEN_BRIGHT
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(x, trackY, 7, 0, Math.PI * 2)
      ctx.stroke()
      // Inner dot
      ctx.fillStyle = GREEN_BRIGHT
      ctx.beginPath()
      ctx.arc(x, trackY, 3.5, 0, Math.PI * 2)
      ctx.fill()
    } else if (isSpecial) {
      ctx.fillStyle = BG
      ctx.strokeStyle = isPassed ? GREEN_DIM : GREEN_BRIGHT
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(x, trackY, 4.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    } else {
      ctx.fillStyle = isPassed ? GREEN_DIM : GREEN_MID
      ctx.beginPath()
      ctx.arc(x, trackY, 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Current station label + next action arrow
  ctx.fillStyle = GREEN_BRIGHT
  ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'center'
  const stLabel = cur.stationName.length > 7 ? `${cur.stationName.slice(0, 6)}…` : cur.stationName
  ctx.fillText(stLabel, w / 2, 62)

  // Subtle divider
  ctx.strokeStyle = GREEN_DIM
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(14, 74)
  ctx.lineTo(w - 14, 74)
  ctx.stroke()
}

function drawTrainCarVector(
  ctx: CanvasRenderingContext2D,
  route: NavRoute,
  stepIdx: number,
) {
  const cur = route.steps[stepIdx]
  if (!cur) return

  const w = MINIMAP_WIDTH
  const totalCars = Math.max(1, cur.totalCars)
  const targetCar = Math.max(1, Math.min(totalCars, cur.car))

  const marginX = 12
  const gap = 2
  const availW = w - marginX * 2
  const carW = Math.floor((availW - gap * (totalCars - 1)) / totalCars)
  const totalDrawW = carW * totalCars + gap * (totalCars - 1)
  const startX = Math.floor((w - totalDrawW) / 2)
  const carY = 92
  const carH = 18

  const roleText = cur.kind === 'board' || cur.kind === 'ride' ? '추천 탑승' : '빠른 하차'
  ctx.fillStyle = GREEN_MID
  ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(roleText, 12, 86)

  ctx.fillStyle = GREEN_BRIGHT
  ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(`${cur.car}칸 ${cur.door}번 문`, w - 12, 86)

  for (let i = 1; i <= totalCars; i++) {
    const x = startX + (i - 1) * (carW + gap)
    const isTarget = i === targetCar

    if (isTarget) {
      ctx.fillStyle = GREEN_BRIGHT
      ctx.fillRect(x, carY, carW, carH)
      // Door indicator pip below target car
      const doorOffset = Math.max(1, Math.min(4, cur.door))
      const pipX = x + Math.round(((doorOffset - 0.5) / 4) * carW)
      ctx.beginPath()
      ctx.moveTo(pipX, carY + carH + 2)
      ctx.lineTo(pipX - 3, carY + carH + 6)
      ctx.lineTo(pipX + 3, carY + carH + 6)
      ctx.closePath()
      ctx.fill()
    } else {
      ctx.strokeStyle = GREEN_MID
      ctx.lineWidth = 1
      ctx.strokeRect(x + 0.5, carY + 0.5, carW - 1, carH - 1)
    }
  }

  // Target label at bottom
  ctx.fillStyle = GREEN_MID
  ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'center'
  const targetShort =
    cur.targetLabel.length > 18 ? `${cur.targetLabel.slice(0, 17)}…` : cur.targetLabel
  ctx.fillText(targetShort, w / 2, 134)
}

export async function renderVectorMinimapPng(
  route: NavRoute | null,
  stepIdx: number,
  fromStation: string,
  toStation: string,
): Promise<number[] | null> {
  if (typeof document === 'undefined') return null

  const canvas = document.createElement('canvas')
  canvas.width = MINIMAP_WIDTH
  canvas.height = MINIMAP_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.fillStyle = BG
  ctx.fillRect(0, 0, MINIMAP_WIDTH, MINIMAP_HEIGHT)
  drawCornerBrackets(ctx, MINIMAP_WIDTH, MINIMAP_HEIGHT)

  if (!route) {
    drawStandbyMinimap(ctx, fromStation, toStation)
  } else {
    drawRouteTrack(ctx, route, stepIdx)
    drawTrainCarVector(ctx, route, stepIdx)
  }

  const blob = await new Promise<Blob | null>(resolve => {
    canvas.toBlob(resolve, 'image/png')
  })
  if (!blob) return null

  const buf = await blob.arrayBuffer()
  return Array.from(new Uint8Array(buf))
}