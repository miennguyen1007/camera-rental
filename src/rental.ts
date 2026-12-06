export interface Camera {
  id: string
  brand: string
  model: string
  pricePerDay: number
  aliases: string[]
}

export interface RentalItem {
  id: string
  cameraId: string
  model: string
  quantity: number | ''
  quantityNeedsConfirmation: boolean
  pricePerDay: number | ''
}

export interface BookingAnalysis {
  items: RentalItem[]
  phone: string
  startDate: string
  endDate: string
  requestedDays: number | null
  dateNeedsConfirmation: boolean
  warnings: string[]
}

export interface CustomerIdentity {
  name: string
  idNumber: string
  address: string
  phone: string
}

export const CAMERA_CATALOG: Camera[] = [
  { id: 'fuji-xs10', brand: 'Fuji', model: 'Fuji XS10', pricePerDay: 350_000, aliases: ['Fuji XS10', 'Fuji XS 10', 'FujiXS 10', 'Fuji X-S10', 'Fujifilm X-S10', 'XS10', 'XS 10'] },
  { id: 'fuji-xm5', brand: 'Fuji', model: 'Fuji XM5', pricePerDay: 320_000, aliases: ['Fuji XM5', 'Fuji XM 5', 'Fuji X-M5', 'Fujifilm X-M5', 'XM5', 'XM 5'] },
  { id: 'fuji-xh1', brand: 'Fuji', model: 'Fuji XH1', pricePerDay: 250_000, aliases: ['Fuji XH1', 'Fuji X-H1', 'Fujifilm X-H1', 'XH1'] },
  { id: 'fuji-xt20', brand: 'Fuji', model: 'Fuji XT20', pricePerDay: 250_000, aliases: ['Fuji XT20', 'Fuji XT 20', 'Fuji X-T20', 'Fujifilm X-T20', 'XT20', 'XT 20'] },
  { id: 'fuji-xt200', brand: 'Fuji', model: 'Fuji XT200', pricePerDay: 250_000, aliases: ['Fuji XT200', 'Fuji XT 200', 'Fuji X-T200', 'Fujifilm X-T200', 'XT200', 'XT 200'] },
  { id: 'fuji-xt2', brand: 'Fuji', model: 'Fuji XT2', pricePerDay: 230_000, aliases: ['Fuji XT2', 'Fuji XT 2', 'Fuji X-T2', 'Fujifilm X-T2', 'XT2', 'XT 2'] },
  { id: 'fuji-xt100', brand: 'Fuji', model: 'Fuji XT100', pricePerDay: 170_000, aliases: ['Fuji XT100', 'Fuji XT 100', 'Fuji X-T100', 'Fujifilm X-T100', 'XT100', 'XT 100'] },
  { id: 'fuji-xt1', brand: 'Fuji', model: 'Fuji XT1', pricePerDay: 150_000, aliases: ['Fuji XT1', 'Fuji XT 1', 'Fuji X-T1', 'Fujifilm X-T1', 'XT1', 'XT 1'] },
  { id: 'fuji-xt10', brand: 'Fuji', model: 'Fuji XT10', pricePerDay: 150_000, aliases: ['Fuji XT10', 'Fuji XT 10', 'Fuji X-T10', 'Fujifilm X-T10', 'XT10', 'XT 10'] },
  { id: 'fuji-xa5', brand: 'Fuji', model: 'Fuji XA5', pricePerDay: 150_000, aliases: ['Fuji XA5', 'Fuji XA 5', 'Fuji X-A5', 'Fujifilm X-A5', 'XA5'] },
  { id: 'fuji-xe2', brand: 'Fuji', model: 'Fuji XE2', pricePerDay: 130_000, aliases: ['Fuji XE2', 'Fuji XE 2', 'Fuji X-E2', 'Fujifilm X-E2', 'XE2'] },
  { id: 'fuji-xa3', brand: 'Fuji', model: 'Fuji XA3', pricePerDay: 130_000, aliases: ['Fuji XA3', 'Fuji XA 3', 'Fuji X-A3', 'Fujifilm X-A3', 'XA3'] },
  { id: 'canon-r50', brand: 'Canon', model: 'Canon R50', pricePerDay: 200_000, aliases: ['Canon R50', 'R50'] },
  { id: 'canon-rp', brand: 'Canon', model: 'Canon RP', pricePerDay: 250_000, aliases: ['Canon RP', 'Canon R P'] },
  { id: 'canon-6d', brand: 'Canon', model: 'Canon 6D', pricePerDay: 150_000, aliases: ['Canon 6D'] },
  { id: 'canon-m3', brand: 'Canon', model: 'Canon M3', pricePerDay: 170_000, aliases: ['Canon M3'] },
  { id: 'canon-m10', brand: 'Canon', model: 'Canon M10', pricePerDay: 150_000, aliases: ['Canon M10'] },
  { id: 'canon-600d', brand: 'Canon', model: 'Canon 600D', pricePerDay: 100_000, aliases: ['Canon 600D', '600D'] },
  { id: 'sony-a6000', brand: 'Sony', model: 'Sony A6000', pricePerDay: 150_000, aliases: ['Sony A6000', 'A6000'] },
  { id: 'sony-nex6', brand: 'Sony', model: 'Sony NEX6', pricePerDay: 130_000, aliases: ['Sony NEX6', 'Sony NEX 6', 'NEX6', 'NEX 6'] },
]

const quantityWords: Record<string, number> = {
  mot: 1,
  hai: 2,
  ba: 3,
  bon: 4,
  nam: 5,
  sau: 6,
  bay: 7,
  tam: 8,
  chin: 9,
  muoi: 10,
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s/-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function localDateValue(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function dateInMonth(year: number, month: number, day: number): Date | null {
  const date = new Date(year, month, day)
  return date.getMonth() === month && date.getDate() === day ? date : null
}

function nextDateForDay(day: number, after: Date): Date | null {
  const today = new Date(after.getFullYear(), after.getMonth(), after.getDate())
  let date = dateInMonth(today.getFullYear(), today.getMonth(), day)
  if (!date) return null
  if (date < today) {
    date = dateInMonth(today.getFullYear(), today.getMonth() + 1, day)
  }
  return date
}

function dateForDayAfter(day: number, startDate: Date): Date | null {
  let date = dateInMonth(startDate.getFullYear(), startDate.getMonth(), day)
  if (!date) {
    date = dateInMonth(startDate.getFullYear(), startDate.getMonth() + 1, day)
  }
  if (date && date < startDate) {
    date = dateInMonth(startDate.getFullYear(), startDate.getMonth() + 1, day)
  }
  return date
}

function parseDate(value: string, referenceDate: Date): { date: Date; hasYear: boolean } | null {
  const parts = value.split(/[/-]/).map(Number)
  if (parts.some((part) => !Number.isInteger(part))) return null

  let day: number
  let month: number
  let year: number
  let hasYear: boolean
  if (parts.length === 3 && (parts[0] ?? 0) > 31) {
    ;[year, month, day] = parts
    hasYear = true
  } else {
    ;[day, month] = parts
    year = parts[2] ?? referenceDate.getFullYear()
    if (year < 100) year += 2000
    hasYear = parts.length === 3
  }

  const date = new Date(year!, month! - 1, day!)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month! - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return { date, hasYear }
}

function findModelOccurrence(
  normalizedText: string,
  aliases: string[],
): { index: number; alias: string } | null {
  const normalizedAliases = aliases
    .map((alias) => normalizeText(alias))
    .filter(Boolean)
    .sort((left, right) => right.length - left.length)

  for (const alias of normalizedAliases) {
    let index = normalizedText.indexOf(alias)
    while (index >= 0) {
      const before = normalizedText[index - 1] ?? ' '
      const after = normalizedText[index + alias.length] ?? ' '
      if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after)) {
        return { index, alias }
      }
      index = normalizedText.indexOf(alias, index + 1)
    }
  }
  return null
}

function quantityNearModel(
  normalizedText: string,
  index: number,
  alias: string,
  sharedQuantity: number | null,
): { quantity: number | ''; needsConfirmation: boolean } {
  const before = normalizedText.slice(Math.max(0, index - 32), index)
  const after = normalizedText.slice(index + alias.length, index + alias.length + 32)
  const rawBeforeMatch = before.match(/(?:^|\s)(\d+)\s*(?:x|cai|may|chiec)?\s*$/)
  const beforeContext = before.slice(0, rawBeforeMatch?.index ?? 0)
  const beforeMatch = rawBeforeMatch &&
    !/(?:ngay|sdt|so dien thoai|dien thoai|phone)\s*$/u.test(beforeContext)
    ? rawBeforeMatch
    : null
  const afterMatch = after.match(/^\s*(?:x\s*)?(\d+)(?:\s*(?:cai|may|chiec))?(?:\s|$)/)
  const quantityWord = before.match(/(?:^|\s)(mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)\s+(?:cai|may|chiec)\s*$/)?.[1]
  const value = Number(beforeMatch?.[1] ?? afterMatch?.[1] ?? sharedQuantity ?? quantityWords[quantityWord ?? ''])
  const foundQuantity = Boolean(beforeMatch || afterMatch || sharedQuantity !== null || quantityWord)
  const isValidQuantity = Number.isInteger(value) && value > 0
  return {
    quantity: isValidQuantity ? value : '',
    needsConfirmation: !foundQuantity || !isValidQuantity,
  }
}

function parseRequestedDays(text: string): number | null {
  const match = normalizeText(text).match(
    /\b(\d+|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)\s*ngay\b/,
  )
  if (!match) return null
  const days = Number(match[1]) || quantityWords[match[1] ?? '']
  return Number.isInteger(days) && days > 0 ? days : null
}

function parseRentalDates(
  text: string,
  referenceDate: Date,
): { startDate: string; endDate: string; needsConfirmation: boolean; warning: string } {
  const normalized = normalizeText(text)
  const explicitRange = normalized.match(
    /(\d{1,4}[/-]\d{1,2}[/-]\d{1,4}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?)\s*(?:den|toi|->|–|—|-)\s*(\d{1,4}[/-]\d{1,2}[/-]\d{1,4}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?)/,
  )

  if (explicitRange?.[1] && explicitRange[2]) {
    const start = parseDate(explicitRange[1], referenceDate)
    const end = parseDate(explicitRange[2], referenceDate)
    if (start && end) {
      const needsConfirmation = !start.hasYear || !end.hasYear
      return {
        startDate: localDateValue(start.date),
        endDate: localDateValue(end.date),
        needsConfirmation,
        warning: needsConfirmation ? 'Tin nhắn chưa ghi đủ năm; vui lòng kiểm tra ngày đã điền.' : '',
      }
    }
  }

  const dayOnlyRange = normalized.match(/\bngay\s+(\d{1,2})\s+(?:va|den|toi)\s+ngay\s+(\d{1,2})\b/)
  if (dayOnlyRange) {
    const start = nextDateForDay(Number(dayOnlyRange[1]), referenceDate)
    const end = start && dateForDayAfter(Number(dayOnlyRange[2]), start)
    if (start && end) {
      return {
        startDate: localDateValue(start),
        endDate: localDateValue(end),
        needsConfirmation: true,
        warning: 'Tin nhắn chỉ có ngày trong tháng; tháng và năm được gợi ý, vui lòng xác nhận.',
      }
    }
  }

  return { startDate: '', endDate: '', needsConfirmation: false, warning: '' }
}

export function analyzeBooking(
  text: string,
  referenceDate = new Date(),
  cameras: Camera[] = CAMERA_CATALOG,
): BookingAnalysis {
  const normalizedText = normalizeText(text)
  const sharedQuantityMatch = normalizedText.match(
    /\bmoi\s+(?:loai|model)\s+(\d+|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)\b/,
  )
  const sharedQuantity = sharedQuantityMatch
    ? Number(sharedQuantityMatch[1]) || quantityWords[sharedQuantityMatch[1] ?? ''] || null
    : null
  const items: RentalItem[] = []

  for (const camera of cameras) {
    const occurrence = findModelOccurrence(normalizedText, camera.aliases)
    if (!occurrence) continue
    const quantity = quantityNearModel(
      normalizedText,
      occurrence.index,
      occurrence.alias,
      sharedQuantity,
    )
    items.push({
      id: camera.id,
      cameraId: camera.id,
      model: camera.model,
      quantity: quantity.quantity,
      quantityNeedsConfirmation: quantity.needsConfirmation,
      pricePerDay: camera.pricePerDay,
    })
  }

  const normalizedPhoneMatch = normalizedText.match(
    /\b(?:sdt|so dien thoai|dien thoai|phone)\s*[:-]?\s*(\+?84|0)[\d\s().-]{7,14}/,
  )
  const phone = normalizedPhoneMatch?.[0]
    ?.replace(/^[\s\S]*?\b(?:sdt|so dien thoai|dien thoai|phone)\s*[:-]?\s*/i, '')
    .replace(/[^\d+]/g, '') ?? ''
  const dateResult = parseRentalDates(text, referenceDate)
  const requestedDays = parseRequestedDays(text)
  const warnings: string[] = []
  if (phone && (phone.replace(/\D/g, '').length < 10 || phone.replace(/\D/g, '').length > 12)) {
    warnings.push('Số điện thoại có độ dài khác thông thường; vui lòng kiểm tra.')
  }
  if (dateResult.warning) warnings.push(dateResult.warning)
  if (requestedDays && dateResult.startDate && dateResult.endDate) {
    const calculated = calculateRentalDays(dateResult.startDate, dateResult.endDate)
    if (calculated !== requestedDays) {
      warnings.push(`Tin nhắn ghi ${requestedDays} ngày nhưng khoảng ngày đã chọn là ${calculated} ngày.`)
    }
  }

  return {
    items,
    phone,
    startDate: dateResult.startDate,
    endDate: dateResult.endDate,
    requestedDays,
    dateNeedsConfirmation: dateResult.needsConfirmation,
    warnings,
  }
}

function valueOnLabelledLine(
  lines: string[],
  normalizedLines: string[],
  labels: string[],
): string {
  const index = normalizedLines.findIndex((line) => labels.some((label) => line.includes(label)))
  if (index < 0) return ''

  const rawLine = lines[index] ?? ''
  const inline = rawLine.match(/.*(?:họ\s*và\s*tên|full\s*name)\s*[:：]?\s*(.*)$/i)?.[1]?.trim()
  if (inline) return inline
  const colon = Math.max(rawLine.lastIndexOf(':'), rawLine.lastIndexOf('：'))
  const afterColon = colon >= 0 ? rawLine.slice(colon + 1).trim() : ''
  if (afterColon) return afterColon

  const next = (lines[index + 1] ?? '').trim()
  const normalizedNext = normalizedLines[index + 1] ?? ''
  if (
    next &&
    !/^(?:ngay sinh|gioi tinh|quoc tich|que quan|noi thuong tru|so no|date of birth|sex|nationality|place of origin|place of residence)\b/.test(normalizedNext)
  ) {
    return next
  }
  return ''
}

function valueAfterAddressLabel(rawLine: string): string {
  const match = rawLine.match(
    /.*(?:nơi\s+thường\s+trú|place\s+of\s+residence|permanent\s+residence|permanent\s+address|current\s+residence|current\s+address|residence|address)\s*[:：]?\s*(.*)$/i,
  )
  return match?.[1]?.trim() ?? ''
}

export function extractCustomerIdentity(text: string): CustomerIdentity {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const normalizedLines = lines.map((line) => normalizeText(line))
  const cccdLabel = /\b(?:so\s*\/?\s*no|so\s+cccd|so\s+can\s+cuoc|cccd|citizen\s+identity(?:\s+card)?(?:\s+no)?)\b/
  const idLineIndex = normalizedLines.findIndex((line) => cccdLabel.test(line))
  const idCandidates = idLineIndex >= 0
    ? [lines[idLineIndex] ?? '', lines[idLineIndex + 1] ?? '']
    : []
  const idNumber = idCandidates
    .map((line) => line.match(/\d[\d\s-]*/g)?.map((value) => value.replace(/\D/g, ''))
      .find((value) => value.length === 12) ?? '')
    .find(Boolean) ?? ''

  const rawName = valueOnLabelledLine(lines, normalizedLines, ['ho va ten', 'full name'])
    .replace(/^(?:\/\s*)?full name\s*[:：]?\s*/i, '')
    .trim()
  const name = /^[\p{L}]+(?:[ '-][\p{L}]+)+$/u.test(rawName) ? rawName : ''

  const addressLabels = [
    'noi thuong tru',
    'place of residence',
    'permanent residence',
    'permanent address',
    'current residence',
    'current address',
    'residence',
    'address',
  ]
  const addressIndex = normalizedLines.findIndex((line) =>
    addressLabels.some((label) => line.includes(label)),
  )
  const addressParts: string[] = []
  if (addressIndex >= 0) {
    const inline = valueAfterAddressLabel(lines[addressIndex] ?? '')
    if (inline) addressParts.push(trimAddressAtBoundary(inline))
    for (let index = addressIndex + 1; index < lines.length && addressParts.length < 3; index += 1) {
      const normalized = normalizedLines[index] ?? ''
      if (/^(?:ngay sinh|gioi tinh|quoc tich|que quan|so no|date of birth|sex|nationality|place of origin|co gia tri den|ngay het han|date of expiry|valid until|ngay cap|date of issue)\b/.test(normalized)) {
        break
      }
      const addressLine = trimAddressAtBoundary(lines[index] ?? '')
      if (addressLine) addressParts.push(addressLine)
      if (addressLine !== (lines[index] ?? '').trim()) break
    }
  }

  return {
    name,
    idNumber,
    address: addressParts.join(', ').trim(),
    phone: '',
  }
}

function trimAddressAtBoundary(value: string): string {
  return value
    .split(/(?:có giá trị đến|ngày hết hạn|date of expiry|valid until|ngày cấp|date of issue)/i)[0]
    ?.trim() ?? ''
}

export function classifyImage(text: string): 'identity' | 'message' {
  const normalized = normalizeText(text)
  if (normalized.includes('can cuoc cong dan') || normalized.includes('citizen identity card')) {
    return 'identity'
  }
  const markers = ['can cuoc cong dan', 'citizen identity card', 'ho va ten', 'noi thuong tru']
  return markers.filter((marker) => normalized.includes(marker)).length >= 2
    ? 'identity'
    : 'message'
}

export function calculateRentalDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 0
  const startParts = startDate.split('-').map(Number)
  const endParts = endDate.split('-').map(Number)
  if (startParts.length !== 3 || endParts.length !== 3) return 0
  const start = Date.UTC(startParts[0]!, startParts[1]! - 1, startParts[2]!)
  const end = Date.UTC(endParts[0]!, endParts[1]! - 1, endParts[2]!)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0
  return Math.floor((end - start) / 86_400_000) + 1
}

export function formatMoney(value: number): string {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(value)
}

export function formatDisplayDate(value: string): string {
  const [year, month, day] = value.split('-')
  return year && month && day ? `${day}/${month}/${year}` : ''
}
