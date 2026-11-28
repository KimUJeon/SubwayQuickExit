import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  getStationExits,
  type NavRoute,
} from './data/subwayGraph'
import type { PlaceCandidate } from './services/kakaoLocal'
import type { ArrivalResult } from './services/subwayApi'
import { formatStationDisplay } from './utils/stationName.ts'

export interface SavedRoute {
  id: string
  name: string
  from: string
  to: string
  exitIdx: number
  isCustom?: boolean
}

export interface UiCallbacks {
  onChangeRoute: (from: string, to: string, exitIdx: number) => void
  onSearchPlace: (role: 'from' | 'to', query: string) => void
  onPickPlaceCandidate: (role: 'from' | 'to', place: PlaceCandidate) => void
  onUseCurrentLocation: () => void
  onSelectSavedRoute: (route: SavedRoute) => void
  onSaveCurrentRoute: (name: string) => void
  onDeleteSavedRoute: (id: string) => void
  onSelectStep: (stepIdx: number) => void
  onToggleAutoGps: (enabled: boolean) => void
  onSaveApiSettings: (settings: {
    proxyUrl: string
    kakaoApiKey: string
    seoulApiKey: string
    demoMode: boolean
  }) => void
  onRefreshArrivals: () => void
}

const LINE_COLORS: Record<string, string> = {
  '1호선': '#0052A4',
  '2호선': '#00A84D',
  '3호선': '#EF7C1C',
  '4호선': '#00A5DE',
  '5호선': '#996CAC',
  '6호선': '#CD7C2F',
  '7호선': '#747F00',
  '8호선': '#E6186C',
  '9호선': '#BDB092',
  '신분당선': '#D4003B',
}

const ICONS = {
  gps: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/><circle cx="12" cy="12" r="7"/></svg>`,
  map: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>`,
  swap: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4"/></svg>`,
  refresh: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
}

let statusEl: HTMLDivElement
let savedRouteListEl: HTMLDivElement
let routeEndpointEl: HTMLDivElement
let routeActionRowEl: HTMLDivElement
let exitSelectEl: HTMLSelectElement
let fromSearchInputEl: HTMLInputElement
let toSearchInputEl: HTMLInputElement
let searchFeedbackEl: HTMLDivElement
let mapPickerWrapEl: HTMLDivElement
let mapContainerEl: HTMLDivElement
let candidateListEl: HTMLDivElement
let routeSummaryEl: HTMLDivElement
let heroCardEl: HTMLDivElement
let stepListEl: HTMLDivElement
let saveRouteBtnEl: HTMLButtonElement
let saveRouteFormEl: HTMLFormElement
let saveRouteInputEl: HTMLInputElement
let autoGpsCheckboxEl: HTMLInputElement
let arrivalStatusEl: HTMLSpanElement
let arrivalListEl: HTMLDivElement
let proxyUrlInputEl: HTMLInputElement
let kakaoApiKeyInputEl: HTMLInputElement
let apiKeyInputEl: HTMLInputElement
let demoModeCheckboxEl: HTMLInputElement

let currentFromStation = ''
let currentToStation = ''

export function mountUi(callbacks: UiCallbacks) {
  const app = document.querySelector<HTMLDivElement>('#app')!

  app.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-dot"></span>
          <h1>SubwayQuickExit</h1>
        </div>
        <div id="status" class="status">연결 중…</div>
      </header>

      <section class="card hero-card">
        <div id="heroCard" class="hero-body">
          <div class="empty-hero">출발지와 목적지를 검색하거나 즐겨찾기를 선택해 주세요.</div>
        </div>
        <div class="hero-live">
          <div class="live-head">
            <span class="live-title">실시간 열차</span>
            <div class="live-actions">
              <span id="arrivalStatus" class="arrival-badge">대기 중</span>
              <button id="refreshArrivalBtn" class="icon-btn" type="button" aria-label="새로고침">${ICONS.refresh}</button>
            </div>
          </div>
          <div id="arrivalList" class="arrival-list">실시간 정보 대기 중…</div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <span class="section-title">출발 · 도착 설정</span>
          <div class="btn-group">
            <button id="gpsBtn" class="pill-btn" type="button">${ICONS.gps}<span>현위치</span></button>
            <button id="toggleMapBtn" class="pill-btn" type="button">${ICONS.map}<span>지도</span></button>
            <button id="swapBtn" class="pill-btn" type="button">${ICONS.swap}<span>왕복</span></button>
          </div>
        </div>

        <div class="search-stack">
          <div class="search-row">
            <span class="dot-origin"></span>
            <input id="fromSearchInput" placeholder="출발지 검색 (예: 홍대입구 CGV)" />
            <button id="fromSearchBtn" class="btn-primary-sm" type="button">검색</button>
          </div>
          <div class="search-divider"></div>
          <div class="search-row">
            <span class="dot-dest"></span>
            <input id="toSearchInput" placeholder="목적지 검색 (예: 판교 테크노밸리)" />
            <button id="toSearchBtn" class="btn-primary-sm" type="button">검색</button>
          </div>
        </div>

        <div id="searchFeedback" class="search-feedback"></div>
        <div id="mapPickerWrap" class="map-wrap hidden">
          <div id="mapContainer" class="map-box"></div>
          <div id="candidateList" class="candidate-list"></div>
        </div>

        <div id="routeEndpoint" class="route-endpoint hidden"></div>
        <div id="routeActionRow" class="row hidden">
          <select id="exitSelect" aria-label="도착 출구" class="hidden"></select>
          <button id="saveRouteBtn" class="btn-secondary" type="button">+ 즐겨찾기</button>
        </div>
        <form id="saveRouteForm" class="row hidden">
          <input id="saveRouteInput" placeholder="즐겨찾기 이름 입력" maxlength="30" />
          <button class="btn-primary-sm" type="submit">저장</button>
          <button id="cancelSaveRouteBtn" class="btn-secondary" type="button">취소</button>
        </form>
        <div id="savedRouteList" class="chips"></div>
      </section>

      <section class="card">
        <div class="card-head">
          <span id="routeSummary" class="section-title">여정 타임라인</span>
          <label class="switch-label">
            <input id="autoGpsCheckbox" type="checkbox" />
            <span>GPS 자동진행</span>
          </label>
        </div>
        <div id="stepList" class="timeline"></div>
      </section>

      <details class="card settings-card">
        <summary class="drawer-summary">API · 프록시 설정</summary>
        <form id="apiForm" class="form">
          <input id="proxyUrlInput" name="proxyUrl" placeholder="프록시 URL (로컬: /cf-proxy | 배포: https://...workers.dev)" />
          <input id="kakaoApiKeyInput" name="kakaoApiKey" type="password" placeholder="카카오 REST API 키 (프록시 사용 시 비워둠)" />
          <input id="apiKeyInput" name="apiKey" type="password" placeholder="서울 열린데이터광장 인증키 (프록시 사용 시 비워둠)" />
          <label class="checkbox-row">
            <input id="demoModeCheckbox" name="demoMode" type="checkbox" />
            <span>API 키 없이 데모 실시간 모드 사용</span>
          </label>
          <button class="btn-primary" type="submit">설정 저장</button>
        </form>
      </details>

      <footer class="guide-footer">안경 탭 · 앞 스크롤: 다음 역 &nbsp;|&nbsp; 뒤 스크롤: 이전 역 &nbsp;|&nbsp; 더블탭: 종료</footer>
    </main>
  `

  statusEl = app.querySelector('#status')!
  savedRouteListEl = app.querySelector('#savedRouteList')!
  routeEndpointEl = app.querySelector('#routeEndpoint')!
  routeActionRowEl = app.querySelector('#routeActionRow')!
  exitSelectEl = app.querySelector('#exitSelect')!
  fromSearchInputEl = app.querySelector('#fromSearchInput')!
  toSearchInputEl = app.querySelector('#toSearchInput')!
  searchFeedbackEl = app.querySelector('#searchFeedback')!
  mapPickerWrapEl = app.querySelector('#mapPickerWrap')!
  mapContainerEl = app.querySelector('#mapContainer')!
  candidateListEl = app.querySelector('#candidateList')!
  routeSummaryEl = app.querySelector('#routeSummary')!
  heroCardEl = app.querySelector('#heroCard')!
  saveRouteBtnEl = app.querySelector('#saveRouteBtn')!
  saveRouteFormEl = app.querySelector('#saveRouteForm')!
  saveRouteInputEl = app.querySelector('#saveRouteInput')!
  autoGpsCheckboxEl = app.querySelector('#autoGpsCheckbox')!
  stepListEl = app.querySelector('#stepList')!
  arrivalStatusEl = app.querySelector('#arrivalStatus')!
  arrivalListEl = app.querySelector('#arrivalList')!
  proxyUrlInputEl = app.querySelector('#proxyUrlInput')!
  kakaoApiKeyInputEl = app.querySelector('#kakaoApiKeyInput')!
  apiKeyInputEl = app.querySelector('#apiKeyInput')!
  demoModeCheckboxEl = app.querySelector('#demoModeCheckbox')!

  autoGpsCheckboxEl.addEventListener('change', () => {
    callbacks.onToggleAutoGps(autoGpsCheckboxEl.checked)
  })

  app.querySelector('#toggleMapBtn')!.addEventListener('click', () => {
    const isHidden = mapPickerWrapEl.classList.toggle('hidden')
    if (!isHidden) {
      ensureMap(callbacks)
      window.setTimeout(() => leafletMap?.invalidateSize(), 60)
    }
  })

  candidateListEl.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-candidate-idx]')
    if (!btn) return
    const idx = Number(btn.dataset.candidateIdx)
    const place = currentCandidates[idx]
    if (!place) return
    callbacks.onPickPlaceCandidate(currentMapRole, place)
  })

  app.querySelector('#fromSearchBtn')!.addEventListener('click', () => {
    fromSearchInputEl.blur()
    callbacks.onSearchPlace('from', fromSearchInputEl.value)
  })
  app.querySelector('#toSearchBtn')!.addEventListener('click', () => {
    toSearchInputEl.blur()
    callbacks.onSearchPlace('to', toSearchInputEl.value)
  })
  fromSearchInputEl.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      fromSearchInputEl.blur()
      callbacks.onSearchPlace('from', fromSearchInputEl.value)
    }
  })
  toSearchInputEl.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault()
      toSearchInputEl.blur()
      callbacks.onSearchPlace('to', toSearchInputEl.value)
    }
  })
  app.querySelector('#gpsBtn')!.addEventListener('click', () => {
    callbacks.onUseCurrentLocation()
  })

  const emitRouteChange = () => {
    callbacks.onChangeRoute(
      currentFromStation,
      currentToStation,
      Number(exitSelectEl.value) || 0,
    )
  }

  exitSelectEl.addEventListener('change', emitRouteChange)

  app.querySelector('#swapBtn')!.addEventListener('click', () => {
    if (!currentFromStation && !currentToStation) return
    const nextFrom = currentToStation
    const nextTo = currentFromStation
    syncExitOptions(nextTo, 0)
    callbacks.onChangeRoute(nextFrom, nextTo, 0)
  })

  saveRouteBtnEl.addEventListener('click', () => {
    if (saveRouteBtnEl.disabled) return
    saveRouteInputEl.value = `${currentFromStation}→${currentToStation}`
    saveRouteFormEl.classList.remove('hidden')
    saveRouteInputEl.focus()
    saveRouteInputEl.select()
  })

  app.querySelector('#cancelSaveRouteBtn')!.addEventListener('click', () => {
    saveRouteFormEl.classList.add('hidden')
  })

  saveRouteFormEl.addEventListener('submit', e => {
    e.preventDefault()
    const name = saveRouteInputEl.value.trim()
    if (!name) return
    saveRouteFormEl.classList.add('hidden')
    callbacks.onSaveCurrentRoute(name)
  })

  savedRouteListEl.addEventListener('click', e => {
    const delBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-delete-route]')
    if (delBtn) {
      e.stopPropagation()
      callbacks.onDeleteSavedRoute(delBtn.dataset.deleteRoute!)
      return
    }
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-route-id]')
    if (!btn) return
    const id = btn.dataset.routeId!
    const found = cachedSavedRoutes.find(r => r.id === id)
    if (found) callbacks.onSelectSavedRoute(found)
  })

  stepListEl.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-step-idx]')
    if (!btn) return
    callbacks.onSelectStep(Number(btn.dataset.stepIdx))
  })

  app.querySelector('#refreshArrivalBtn')!.addEventListener('click', () => {
    callbacks.onRefreshArrivals()
  })

  const apiForm = app.querySelector<HTMLFormElement>('#apiForm')!
  apiForm.addEventListener('submit', e => {
    e.preventDefault()
    callbacks.onSaveApiSettings({
      proxyUrl: proxyUrlInputEl.value.trim(),
      kakaoApiKey: kakaoApiKeyInputEl.value.trim(),
      seoulApiKey: apiKeyInputEl.value.trim(),
      demoMode: demoModeCheckboxEl.checked,
    })
  })

  injectStyles()
}

let cachedSavedRoutes: SavedRoute[] = []

function syncExitOptions(toStation: string, selectedIdx: number) {
  if (!exitSelectEl) return
  if (!toStation) {
    exitSelectEl.innerHTML = ''
    exitSelectEl.classList.add('hidden')
    return
  }
  const exits = getStationExits(toStation)
  exitSelectEl.innerHTML = exits
    .map((ex, i) => `<option value="${i}">${escapeHtml(ex.label)} (${ex.car}-${ex.door}번 문)</option>`)
    .join('')
  exitSelectEl.value = String(Math.max(0, Math.min(exits.length - 1, selectedIdx)))
  exitSelectEl.classList.toggle('hidden', exits.length <= 1)
}

export function setStatus(kind: 'ok' | 'error', text: string) {
  if (!statusEl) return
  statusEl.className = `status status-${kind}`
  statusEl.textContent = text
}

export function setApiSettings(settings: {
  proxyUrl: string
  kakaoApiKey: string
  seoulApiKey: string
  demoMode: boolean
}) {
  if (proxyUrlInputEl) proxyUrlInputEl.value = settings.proxyUrl
  if (kakaoApiKeyInputEl) kakaoApiKeyInputEl.value = settings.kakaoApiKey
  if (apiKeyInputEl) apiKeyInputEl.value = settings.seoulApiKey
  if (demoModeCheckboxEl) demoModeCheckboxEl.checked = settings.demoMode
}

export function setSearchFeedback(kind: 'ok' | 'error' | 'info', text: string) {
  if (!searchFeedbackEl) return
  searchFeedbackEl.className = `search-feedback ${kind}`
  searchFeedbackEl.textContent = text
}

function lineColorOf(line: string): string {
  return LINE_COLORS[line] ?? '#232323'
}

function renderTrainCarsHtml(totalCars: number, targetCar: number, lineColor: string): string {
  const items: string[] = []
  for (let i = 1; i <= totalCars; i++) {
    const active = i === targetCar
    const style = active ? `background:${lineColor};color:#fff;border-color:${lineColor};` : ''
    items.push(`<span class="car-cell ${active ? 'active' : ''}" style="${style}">${i}</span>`)
  }
  return `<div class="train-bar">${items.join('')}</div>`
}

export function renderRouteState(
  from: string,
  to: string,
  exitIdx: number,
  route: NavRoute | null,
  activeStepIdx: number,
  savedRoutes: SavedRoute[],
  activeSavedId: string | null,
) {
  cachedSavedRoutes = savedRoutes
  currentFromStation = from
  currentToStation = to
  if (routeEndpointEl) {
    if (!from && !to) {
      routeEndpointEl.classList.add('hidden')
    } else {
      routeEndpointEl.classList.remove('hidden')
      const fromLabel = from ? formatStationDisplay(from) : '미선택'
      const toLabel = to ? formatStationDisplay(to) : '미선택'
      routeEndpointEl.innerHTML = `<span>출발 <strong>${escapeHtml(fromLabel)}</strong></span><span class="arrow">→</span><span>도착 <strong>${escapeHtml(toLabel)}</strong></span>`
    }
  }
  syncExitOptions(to, exitIdx)

  if (savedRouteListEl) {
    savedRouteListEl.classList.toggle('hidden', savedRoutes.length === 0)
    savedRouteListEl.innerHTML = savedRoutes
      .map(
        r => `
        <button type="button" class="chip ${r.id === activeSavedId ? 'active' : ''}" data-route-id="${escapeHtml(r.id)}">
          <span>${escapeHtml(r.name)}</span>
          ${r.isCustom ? `<span class="chip-del" data-delete-route="${escapeHtml(r.id)}" title="삭제">×</span>` : ''}
        </button>
      `,
      )
      .join('')
  }

  if (!routeSummaryEl || !stepListEl || !heroCardEl) return

  if (routeActionRowEl) {
    routeActionRowEl.classList.toggle('hidden', !route)
  }
  if (saveRouteBtnEl) {
    saveRouteBtnEl.disabled = !route
    if (!route && saveRouteFormEl) {
      saveRouteFormEl.classList.add('hidden')
    }
  }

  if (!route) {
    if (!from && !to) {
      routeSummaryEl.textContent = '대기 중'
      heroCardEl.innerHTML = '<div class="empty-hero">출발지와 목적지를 검색하거나 즐겨찾기를 선택해 주세요.</div>'
    } else if (!from) {
      routeSummaryEl.textContent = `도착: ${formatStationDisplay(to)}`
      heroCardEl.innerHTML = `<div class="empty-hero">도착역(${escapeHtml(formatStationDisplay(to))})이 설정되었습니다. 출발역을 선택해 주세요.</div>`
    } else if (!to) {
      routeSummaryEl.textContent = `출발: ${formatStationDisplay(from)}`
      heroCardEl.innerHTML = `<div class="empty-hero">출발역(${escapeHtml(formatStationDisplay(from))})이 설정되었습니다. 도착역을 선택해 주세요.</div>`
    } else {
      routeSummaryEl.textContent = '여정 타임라인'
      heroCardEl.innerHTML = '<div class="empty-hero">출발역과 도착역을 다르게 선택해 주세요.</div>'
    }
    stepListEl.innerHTML = ''
    return
  }

  routeSummaryEl.textContent = `${route.fromName} → ${route.toName} · ${route.totalStops}정거장 · 환승 ${route.transferCount}회 · 약 ${route.estimatedMinutes}분`

  const cur = route.steps[activeStepIdx]
  if (cur) {
    const color = lineColorOf(cur.line)
    const doorRole = cur.kind === 'board' || cur.kind === 'ride' ? '추천 탑승' : '빠른 하차'
    const remainLabel =
      cur.kind === 'arrive'
        ? '목적지 도착'
        : `잔여 ${cur.remainingToGoal}정거장 (${activeStepIdx + 1}/${route.steps.length})`

    heroCardEl.innerHTML = `
      <div class="hero-top">
        <span class="line-pill" style="background:${color};">${escapeHtml(cur.line)}</span>
        <span class="hero-remain">${escapeHtml(remainLabel)}</span>
      </div>
      <div class="hero-main-row">
        <div class="hero-station-info">
          <div class="hero-action">${escapeHtml(cur.actionTitle)}</div>
          <div class="hero-dir">${escapeHtml(cur.direction)}</div>
        </div>
        <div class="door-badge" style="color:${color};border-color:${color};">
          <small>${doorRole}</small>
          <strong>${cur.car}-${cur.door}</strong>
        </div>
      </div>
      ${renderTrainCarsHtml(cur.totalCars, cur.car, color)}
      <div class="hero-target">
        <strong>${escapeHtml(cur.targetLabel)}</strong>
        <span>${escapeHtml(cur.note)}</span>
      </div>
    `
  }

  stepListEl.innerHTML = route.steps
    .map((s, idx) => {
      const color = lineColorOf(s.line)
      const isActive = idx === activeStepIdx
      const isPast = idx < activeStepIdx
      const badge =
        s.kind === 'board'
          ? '승차'
          : s.kind === 'transfer'
            ? `${s.line} 환승`
            : s.kind === 'arrive'
              ? '하차'
              : ''
      return `
        <button type="button" class="tl-item ${isActive ? 'active' : ''} ${isPast ? 'past' : ''}" data-step-idx="${idx}">
          <span class="tl-track">
            <span class="tl-dot" style="border-color:${color};${isActive ? `background:${color};` : ''}"></span>
            ${idx < route.steps.length - 1 ? `<span class="tl-line" style="background:${color};opacity:${isPast ? '0.25' : '0.45'};"></span>` : ''}
          </span>
          <span class="tl-content">
            <span class="tl-name">${escapeHtml(s.stationName)}</span>
            ${badge ? `<span class="tl-tag" style="color:${color};">${escapeHtml(badge)}</span>` : ''}
          </span>
          <span class="tl-door">${s.car}-${s.door}</span>
        </button>
      `
    })
    .join('')
}

export function renderArrivals(result: ArrivalResult) {
  if (!arrivalStatusEl || !arrivalListEl) return
  arrivalStatusEl.textContent = `${result.message} · ${result.fetchedAt}`
  arrivalStatusEl.className = `arrival-badge ${result.ok ? 'ok' : ''}`

  if (!result.ok || result.arrivals.length === 0) {
    arrivalListEl.innerHTML = `<div class="arrival-empty">${escapeHtml(result.message)}</div>`
    return
  }

  arrivalListEl.innerHTML = result.arrivals
    .map((a, idx) => {
      const dest = (a.trainLineNm.split(' - ')[0] || a.updnLine || '').trim()
      const express = a.btrainSttus && a.btrainSttus !== '일반' ? `[${a.btrainSttus}] ` : ''
      const pos = a.arvlMsg3 ? ` (${a.arvlMsg3})` : ''
      return `
      <div class="arrival-row">
        <span class="arrival-order">${idx === 0 ? '이번차' : '다음차'}</span>
        <span class="arrival-line">${escapeHtml(express + dest)}${escapeHtml(pos)}</span>
        <span class="arrival-eta">${escapeHtml(a.arvlMsg2)}</span>
      </div>
    `
    })
    .join('')
}

let leafletMap: L.Map | null = null
let mapLayerGroup: L.LayerGroup | null = null
let currentCandidates: PlaceCandidate[] = []
let currentMapRole: 'from' | 'to' = 'to'

function ensureMap(callbacks: UiCallbacks) {
  if (leafletMap || !mapContainerEl) return
  leafletMap = L.map(mapContainerEl, {
    center: [37.5172, 127.0473],
    zoom: 13,
    zoomControl: false,
  })
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap',
  }).addTo(leafletMap)
  mapLayerGroup = L.layerGroup().addTo(leafletMap)

  leafletMap.on('click', (e: L.LeafletMouseEvent) => {
    callbacks.onPickPlaceCandidate(currentMapRole, {
      placeName: '지도 선택 위치',
      address: `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`,
      category: '',
      lat: e.latlng.lat,
      lng: e.latlng.lng,
    })
  })
}

export function showMapCandidates(
  role: 'from' | 'to',
  candidates: PlaceCandidate[],
  callbacks: UiCallbacks,
) {
  currentMapRole = role
  currentCandidates = candidates
  if (!mapPickerWrapEl || !candidateListEl) return

  mapPickerWrapEl.classList.remove('hidden')
  ensureMap(callbacks)
  window.setTimeout(() => leafletMap?.invalidateSize(), 60)

  if (mapLayerGroup) {
    mapLayerGroup.clearLayers()
  }

  const bounds: L.LatLngExpression[] = []
  candidates.forEach((c, idx) => {
    const pos: L.LatLngExpression = [c.lat, c.lng]
    bounds.push(pos)
    if (mapLayerGroup) {
      const icon = L.divIcon({
        className: 'map-pin-wrap',
        html: `<div class="map-pin">${idx + 1}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      })
      const marker = L.marker(pos, { icon }).addTo(mapLayerGroup)
      marker.on('click', () => {
        callbacks.onPickPlaceCandidate(role, c)
      })
    }
  })

  if (leafletMap && bounds.length > 0) {
    if (bounds.length === 1) {
      leafletMap.setView(bounds[0], 15)
    } else {
      leafletMap.fitBounds(L.latLngBounds(bounds), { padding: [26, 26], maxZoom: 15 })
    }
  }

  candidateListEl.innerHTML = candidates
    .map(
      (c, idx) => `
      <button type="button" class="candidate-item" data-candidate-idx="${idx}">
        <span class="candidate-num">${idx + 1}</span>
        <span class="candidate-info">
          <strong>${escapeHtml(c.placeName)}</strong>
          <small>${escapeHtml(c.address)}</small>
        </span>
      </button>
    `,
    )
    .join('')
}

export function showStationPinOnMap(
  place: PlaceCandidate,
  stationName: string,
  stationLat: number | null,
  stationLng: number | null,
  callbacks: UiCallbacks,
) {
  if (!mapPickerWrapEl) return
  ensureMap(callbacks)
  if (!mapLayerGroup || !leafletMap) return
  mapLayerGroup.clearLayers()

  const placePos: L.LatLngExpression = [place.lat, place.lng]
  L.marker(placePos, {
    icon: L.divIcon({
      className: 'map-pin-wrap',
      html: `<div class="map-pin active">●</div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    }),
  }).addTo(mapLayerGroup)

  const pts: L.LatLngExpression[] = [placePos]
  if (stationLat && stationLng) {
    const stPos: L.LatLngExpression = [stationLat, stationLng]
    pts.push(stPos)
    L.marker(stPos, {
      icon: L.divIcon({
        className: 'map-pin-wrap',
        html: `<div class="map-pin station">${escapeHtml(stationName)}</div>`,
        iconSize: [64, 22],
        iconAnchor: [32, 11],
      }),
    }).addTo(mapLayerGroup)
    L.polyline([placePos, stPos], { color: '#00A84D', dashArray: '4 4', weight: 2.5 }).addTo(
      mapLayerGroup,
    )
  }

  if (pts.length === 1) {
    leafletMap.setView(pts[0], 15)
  } else {
    leafletMap.fitBounds(L.latLngBounds(pts), { padding: [32, 32], maxZoom: 16 })
  }
}

export function setAutoGpsUi(enabled: boolean) {
  if (autoGpsCheckboxEl) autoGpsCheckboxEl.checked = enabled
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

function injectStyles() {
  const css = `
    :root {
      color-scheme: light;
      --bg: #F2F3F5;
      --surface: #FFFFFF;
      --surface-muted: #F7F8FA;
      --text: #232323;
      --text-dim: #7B7B7B;
      --border: #E5E7EB;
      --positive: #00A84D;
      --negative: #FF453A;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; height: 100%; overflow: hidden;
      background: var(--bg); color: var(--text);
      font: 14px/1.45 -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Pretendard', system-ui, sans-serif;
      touch-action: manipulation; -webkit-text-size-adjust: 100%;
    }
    #app {
      display: block; height: 100%; overflow-y: auto; -webkit-overflow-scrolling: touch;
      overscroll-behavior-y: contain; padding: 0; text-align: left;
    }
    .shell {
      display: flex; flex-direction: column; gap: 12px;
      width: 100%; max-width: 560px; margin: 0 auto; padding: 14px 14px 48px;
    }
    .topbar {
      display: flex; align-items: center; justify-content: space-between;
      padding: 2px 4px;
    }
    .brand { display: flex; align-items: center; gap: 8px; }
    .brand-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--positive); }
    h1 { font-size: 17px; font-weight: 700; margin: 0; letter-spacing: -0.02em; }
    .status {
      font-size: 11px; font-weight: 600; padding: 4px 10px; border-radius: 999px;
      background: var(--surface); border: 1px solid var(--border); color: var(--text-dim);
    }
    .status-ok { color: var(--positive); border-color: rgba(0, 168, 77, 0.35); background: rgba(0, 168, 77, 0.08); }
    .status-error { color: var(--negative); border-color: rgba(255, 69, 58, 0.35); background: rgba(255, 69, 58, 0.08); }

    .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 14px;
      padding: 14px; display: flex; flex-direction: column; gap: 12px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
    }
    .card-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .section-title { font-size: 13px; font-weight: 700; color: var(--text); }

    /* Hero Card */
    .hero-body { display: flex; flex-direction: column; gap: 10px; }
    .empty-hero { font-size: 13px; color: var(--text-dim); padding: 12px 0; text-align: center; }
    .hero-top { display: flex; align-items: center; justify-content: space-between; }
    .line-pill {
      font-size: 11px; font-weight: 700; color: #fff; padding: 3px 9px; border-radius: 999px;
    }
    .hero-remain { font-size: 12px; font-weight: 600; color: var(--text-dim); }
    .hero-main-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    .hero-station-info { min-width: 0; }
    .hero-action { font-size: 18px; font-weight: 800; letter-spacing: -0.02em; color: var(--text); }
    .hero-dir { font-size: 12px; color: var(--text-dim); margin-top: 2px; }
    .door-badge {
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      min-width: 72px; padding: 6px 10px; border-radius: 10px;
      border: 1.5px solid var(--positive); background: var(--surface-muted); flex-shrink: 0;
    }
    .door-badge small { font-size: 10px; font-weight: 600; color: var(--text-dim); }
    .door-badge strong { font-size: 18px; font-weight: 800; line-height: 1.15; }
    .train-bar { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 3px; }
    .car-cell {
      text-align: center; font-size: 11px; font-weight: 600; padding: 4px 0;
      border-radius: 5px; background: var(--surface-muted); border: 1px solid var(--border); color: var(--text-dim);
    }
    .car-cell.active { font-weight: 800; }
    .hero-target {
      display: flex; flex-direction: column; gap: 2px;
      background: var(--surface-muted); border-radius: 10px; padding: 9px 11px;
    }
    .hero-target strong { font-size: 13px; color: var(--text); }
    .hero-target span { font-size: 12px; color: var(--text-dim); }

    .hero-live { border-top: 1px solid var(--border); padding-top: 10px; display: flex; flex-direction: column; gap: 6px; }
    .live-head { display: flex; justify-content: space-between; align-items: center; }
    .live-title { font-size: 12px; font-weight: 700; color: var(--text-dim); }
    .live-actions { display: flex; align-items: center; gap: 6px; }
    .arrival-badge {
      font-size: 11px; color: var(--text-dim); background: var(--surface-muted);
      border: 1px solid var(--border); border-radius: 999px; padding: 2px 8px;
    }
    .arrival-badge.ok { color: var(--positive); border-color: rgba(0, 168, 77, 0.3); background: rgba(0, 168, 77, 0.08); }
    .icon-btn {
      display: inline-flex; align-items: center; justify-content: center;
      width: 28px; height: 28px; border-radius: 8px;
      border: 1px solid var(--border); background: var(--surface-muted); color: var(--text); cursor: pointer;
    }
    .arrival-list { display: flex; flex-direction: column; gap: 5px; }
    .arrival-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      font-size: 12.5px; padding: 6px 10px; border-radius: 8px; background: var(--surface-muted);
    }
    .arrival-order { font-size: 11px; font-weight: 700; color: var(--text-dim); flex-shrink: 0; }
    .arrival-line { flex: 1; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .arrival-eta { font-weight: 700; color: var(--positive); flex-shrink: 0; }
    .arrival-empty { font-size: 12px; color: var(--text-dim); }

    /* Route Controls */
    .btn-group { display: flex; gap: 6px; }
    .pill-btn {
      display: inline-flex; align-items: center; gap: 4px;
      background: var(--surface-muted); color: var(--text); border: 1px solid var(--border);
      border-radius: 999px; padding: 5px 10px; font-size: 11.5px; font-weight: 600; cursor: pointer;
    }
    .search-stack {
      border: 1px solid var(--border); border-radius: 10px; background: var(--surface-muted);
      padding: 4px 8px;
    }
    .search-row { display: flex; align-items: center; gap: 8px; height: 40px; }
    .search-divider { height: 1px; background: var(--border); margin-left: 16px; }
    .dot-origin { width: 8px; height: 8px; border-radius: 50%; border: 2px solid var(--positive); flex-shrink: 0; }
    .dot-dest { width: 8px; height: 8px; border-radius: 50%; background: var(--text); flex-shrink: 0; }
    .search-stack input {
      flex: 1; min-width: 0; border: none; background: transparent;
      color: var(--text); padding: 4px 0; font-size: 13.5px; outline: none;
    }
    select, input {
      width: 100%; border: 1px solid var(--border); border-radius: 8px;
      background: var(--surface); color: var(--text); padding: 8px 10px; font-size: 13px;
    }
    .row { display: flex; align-items: center; gap: 8px; }
    .row input, .row select { flex: 1; min-width: 0; }
    .route-endpoint {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      background: var(--surface-muted); border: 1px solid var(--border); border-radius: 8px;
      padding: 8px 10px; font-size: 12.5px; color: var(--text-dim);
    }
    .route-endpoint strong { color: var(--text); }
    .arrow { color: var(--positive); font-weight: 700; }
    .btn-secondary {
      background: var(--surface-muted); color: var(--text); border: 1px solid var(--border);
      border-radius: 8px; padding: 8px 12px; font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap;
    }
    .btn-primary {
      background: var(--text); color: #fff; border: none; border-radius: 10px;
      padding: 11px 14px; font-size: 13.5px; font-weight: 700; cursor: pointer;
    }
    .btn-primary-sm {
      background: var(--text); color: #fff; border: none; border-radius: 7px;
      padding: 6px 11px; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;
    }

    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip {
      display: inline-flex; align-items: center; gap: 6px;
      background: var(--surface-muted); color: var(--text); border: 1px solid var(--border);
      border-radius: 999px; padding: 5px 11px; font-size: 12px; font-weight: 500; cursor: pointer;
    }
    .chip.active { background: var(--text); color: #fff; border-color: var(--text); font-weight: 600; }
    .chip-del { font-weight: 700; opacity: 0.7; }

    .drawer-summary {
      display: inline-flex; align-items: center; gap: 6px;
      cursor: pointer; font-size: 12.5px; font-weight: 600; color: var(--text-dim); list-style: none;
    }
    .search-feedback { font-size: 12px; color: var(--text-dim); min-height: 16px; }
    .search-feedback.ok { color: var(--positive); font-weight: 600; }
    .search-feedback.error { color: var(--negative); font-weight: 600; }

    /* Map */
    .hidden { display: none !important; }
    .map-wrap { display: flex; flex-direction: column; gap: 8px; }
    .map-box { width: 100%; height: 220px; border-radius: 10px; border: 1px solid var(--border); overflow: hidden; background: #e5e7eb; }
    .candidate-list { display: flex; flex-direction: column; gap: 6px; max-height: 170px; overflow-y: auto; }
    .candidate-item {
      display: flex; align-items: center; gap: 8px; text-align: left;
      background: var(--surface-muted); border: 1px solid var(--border); border-radius: 8px;
      padding: 8px 10px; color: var(--text); cursor: pointer;
    }
    .candidate-num {
      width: 20px; height: 20px; border-radius: 50%; background: var(--text); color: #fff;
      font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .candidate-info { display: flex; flex-direction: column; min-width: 0; }
    .candidate-info strong { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .candidate-info small { font-size: 11px; color: var(--text-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .map-pin-wrap { background: transparent; border: none; }
    .map-pin {
      width: 24px; height: 24px; border-radius: 50%; background: #fff; border: 2px solid var(--text);
      color: var(--text); font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 2px 4px rgba(0,0,0,0.2);
    }
    .map-pin.active { background: var(--positive); border-color: #fff; color: #fff; }
    .map-pin.station { width: auto; padding: 2px 8px; border-radius: 999px; background: var(--text); color: #fff; border-color: #fff; white-space: nowrap; }

    /* Vertical Timeline */
    .switch-label { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--text-dim); cursor: pointer; }
    .switch-label input { width: auto; margin: 0; accent-color: var(--positive); }
    .timeline { display: flex; flex-direction: column; }
    .tl-item {
      display: flex; align-items: stretch; gap: 10px; width: 100%;
      background: transparent; border: none; padding: 0 4px; text-align: left; cursor: pointer;
      min-height: 36px; border-radius: 8px;
    }
    .tl-item.active { background: rgba(0, 168, 77, 0.08); }
    .tl-item.past { opacity: 0.55; }
    .tl-track { display: flex; flex-direction: column; align-items: center; width: 14px; padding-top: 10px; flex-shrink: 0; }
    .tl-dot { width: 10px; height: 10px; border-radius: 50%; border: 2.5px solid var(--positive); background: #fff; flex-shrink: 0; }
    .tl-line { width: 2px; flex: 1; min-height: 14px; margin-top: 2px; }
    .tl-content { flex: 1; display: flex; align-items: center; gap: 6px; padding: 7px 0; }
    .tl-name { font-size: 13.5px; font-weight: 600; color: var(--text); }
    .tl-item.active .tl-name { font-weight: 800; }
    .tl-tag { font-size: 11px; font-weight: 700; }
    .tl-door { align-self: center; font-size: 12px; font-weight: 700; color: var(--text-dim); }
    .tl-item.active .tl-door { color: var(--positive); }

    /* Settings */
    .form { display: flex; flex-direction: column; gap: 8px; margin-top: 4px; }
    .checkbox-row { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--text); cursor: pointer; }
    .checkbox-row input { width: auto; accent-color: var(--positive); }
    .guide-footer { font-size: 11.5px; color: var(--text-dim); text-align: center; padding-top: 4px; }
  `
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
}
