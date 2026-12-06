import { useMemo, useState, type ChangeEvent } from 'react'
import {
  analyzeBooking,
  calculateRentalDays,
  classifyImage,
  extractCustomerIdentity,
  formatDisplayDate,
  formatMoney,
  normalizeText,
  type BookingAnalysis,
  type Camera,
  type CustomerIdentity,
  type RentalItem,
} from './rental'
import './RentalPage.css'

type ImageKind = 'auto' | 'message' | 'identity'
type TesseractWorker = Awaited<ReturnType<typeof import('tesseract.js').createWorker>>

interface IntakeImage {
  id: string
  file: File
  kind: ImageKind
  recognizedText: string
  ocrComplete: boolean
}

interface RentalPageProps {
  cameras: Camera[]
  onOpenCatalog: () => void
}

interface ContractPreviewProps {
  cameras: Camera[]
  customer: CustomerIdentity
  contractDate: string
  startDate: string
  endDate: string
  rentalDays: number
  requestedDays: number | null
  items: RentalItem[]
  itemsReady: boolean
  dailySubtotal: number
  total: number
  totalReady: boolean
  deposit: string
  paymentMethod: string
  onCustomerChange: (field: keyof CustomerIdentity, value: string) => void
  onContractDateChange: (value: string) => void
  onStartDateChange: (value: string) => void
  onEndDateChange: (value: string) => void
  onDepositChange: (value: string) => void
  onPaymentMethodChange: (value: string) => void
  onItemChange: (id: string, update: Partial<RentalItem>) => void
  onCameraChange: (id: string, cameraId: string) => void
  onAddItem: () => void
  onRemoveItem: (id: string) => void
}

interface LessorDetails {
  name: string
  idNumber: string
  address: string
  phone: string
}

const LESSOR_DEFAULTS: LessorDetails = {
  name: import.meta.env.VITE_LESSOR_NAME || '',
  idNumber: import.meta.env.VITE_LESSOR_ID_NUMBER || '',
  address: import.meta.env.VITE_LESSOR_ADDRESS || '',
  phone: import.meta.env.VITE_LESSOR_PHONE || '',
}
const ACCESSORIES_TEXT = 'Đầy đủ phụ kiện kèm theo, không phát sinh thêm chi phí.'
const RENTAL_LOCATION = 'Bảo Lộc, Lâm Đồng'
const DEFAULT_TERMS =
  'Bên thuê cam kết bảo quản tài sản trong tình trạng tốt, hoàn trả đúng thời gian và chịu trách nhiệm nếu thiết bị hư hỏng, mất mát.\nBên cho thuê bàn giao thiết bị đúng mô tả và trong tình trạng hoạt động tốt.'

function localDateValue(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function displayDate(value: string): string {
  return value ? formatDisplayDate(value) : '________________'
}

interface LoadedImage {
  source: CanvasImageSource
  width: number
  height: number
  dispose: () => void
}

interface PreparedOcrImage {
  canvas: HTMLCanvasElement
  cardDetected: boolean
}

async function loadImage(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      dispose: () => bitmap.close(),
    }
  }

  const url = URL.createObjectURL(file)
  const image = new Image()
  image.src = url
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Không thể mở hình ảnh để nhận diện.'))
    })
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      dispose: () => URL.revokeObjectURL(url),
    }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}

function findCardCrop(context: CanvasRenderingContext2D, width: number, height: number) {
  const pixels = context.getImageData(0, 0, width, height).data
  let left = width
  let top = height
  let right = -1
  let bottom = -1

  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const offset = (y * width + x) * 4
      const red = pixels[offset] ?? 0
      const green = pixels[offset + 1] ?? 0
      const blue = pixels[offset + 2] ?? 0
      if (green > red * 1.08 && blue > red * 1.08 && Math.max(red, green, blue) - Math.min(red, green, blue) > 25) {
        left = Math.min(left, x)
        top = Math.min(top, y)
        right = Math.max(right, x)
        bottom = Math.max(bottom, y)
      }
    }
  }

  const cropWidth = right - left + 1
  const cropHeight = bottom - top + 1
  const coverage = (cropWidth * cropHeight) / (width * height)
  const aspectRatio = cropWidth / cropHeight
  if (
    right < left ||
    bottom < top ||
    coverage < 0.1 ||
    cropWidth < width * 0.32 ||
    cropHeight < height * 0.25 ||
    aspectRatio < 1.15 ||
    aspectRatio > 2.5
  ) {
    return { crop: { left: 0, top: 0, width, height }, detected: false }
  }

  const paddingX = Math.round(cropWidth * 0.035)
  const paddingY = Math.round(cropHeight * 0.035)
  const cropLeft = Math.max(0, left - paddingX)
  const cropTop = Math.max(0, top - paddingY)
  const cropRight = Math.min(width, right + paddingX + 1)
  const cropBottom = Math.min(height, bottom + paddingY + 1)
  return {
    crop: {
      left: cropLeft,
      top: cropTop,
      width: cropRight - cropLeft,
      height: cropBottom - cropTop,
    },
    detected: true,
  }
}

async function prepareImageForOcr(file: File): Promise<PreparedOcrImage> {
  const loaded = await loadImage(file)
  try {
    const detectionScale = Math.min(1, 600 / Math.max(loaded.width, loaded.height))
    const detectionCanvas = document.createElement('canvas')
    detectionCanvas.width = Math.max(1, Math.round(loaded.width * detectionScale))
    detectionCanvas.height = Math.max(1, Math.round(loaded.height * detectionScale))
    const detectionContext = detectionCanvas.getContext('2d', { willReadFrequently: true })
    if (!detectionContext) throw new Error('Không thể chuẩn bị hình ảnh cho OCR.')
    detectionContext.drawImage(loaded.source, 0, 0, detectionCanvas.width, detectionCanvas.height)

    const detected = findCardCrop(detectionContext, detectionCanvas.width, detectionCanvas.height)
    const detectedCrop = detected.crop
    const crop = {
      left: Math.round(detectedCrop.left / detectionScale),
      top: Math.round(detectedCrop.top / detectionScale),
      width: Math.min(loaded.width - Math.round(detectedCrop.left / detectionScale), Math.round(detectedCrop.width / detectionScale)),
      height: Math.min(loaded.height - Math.round(detectedCrop.top / detectionScale), Math.round(detectedCrop.height / detectionScale)),
    }
    const scale = Math.max(1, Math.min(3, 2400 / Math.max(crop.width, crop.height)))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(crop.width * scale))
    canvas.height = Math.max(1, Math.round(crop.height * scale))
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('Không thể tăng cường hình ảnh cho OCR.')
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      loaded.source,
      crop.left,
      crop.top,
      crop.width,
      crop.height,
      0,
      0,
      canvas.width,
      canvas.height,
    )

    const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
    for (let offset = 0; offset < imageData.data.length; offset += 4) {
      const red = imageData.data[offset] ?? 0
      const green = imageData.data[offset + 1] ?? 0
      const blue = imageData.data[offset + 2] ?? 0
      const gray = Math.max(0, Math.min(255, ((red * 0.299 + green * 0.587 + blue * 0.114) - 128) * 1.2 + 128))
      imageData.data[offset] = gray
      imageData.data[offset + 1] = gray
      imageData.data[offset + 2] = gray
    }
    context.putImageData(imageData, 0, 0)
    return { canvas, cardDetected: detected.detected }
  } finally {
    loaded.dispose()
  }
}

function cropOcrRegion(
  source: HTMLCanvasElement,
  region: { left: number; top: number; width: number; height: number },
): HTMLCanvasElement {
  const left = Math.round(source.width * region.left)
  const top = Math.round(source.height * region.top)
  const width = Math.max(1, Math.round(source.width * region.width))
  const height = Math.max(1, Math.round(source.height * region.height))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Không thể tách vùng thông tin CCCD.')
  context.drawImage(source, left, top, width, height, 0, 0, width, height)
  return canvas
}

function findStreetAddressLine(text: string): string {
  for (const line of text.split(/\r?\n/)) {
    if (/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/.test(line)) continue
    const match = line.match(/\b([\p{L}]?\d{1,5}(?:[./-]\d{1,5})*)\s+([\p{L}][\p{L}.-]*(?:\s+[\p{L}][\p{L}.-]*)?)/u)
    if (match?.[1] && match[2] && match[1].replace(/\D/g, '').length <= 5) {
      return `${match[1]} ${match[2]}`.replace(/\s+/g, ' ').trim()
    }
  }
  return ''
}

async function recognizeIdentityFields(
  worker: TesseractWorker,
  image: PreparedOcrImage,
  fullText: string,
): Promise<string> {
  if (!image.cardDetected) return ''
  const { PSM } = await import('tesseract.js')
  const numberImage = cropOcrRegion(image.canvas, { left: 0.28, top: 0.33, width: 0.58, height: 0.2 })
  const nameImage = cropOcrRegion(image.canvas, { left: 0.27, top: 0.49, width: 0.7, height: 0.14 })
  const addressFirstLineImage = cropOcrRegion(image.canvas, { left: 0.62, top: 0.82, width: 0.36, height: 0.12 })
  const addressSecondLineImage = cropOcrRegion(image.canvas, { left: 0.29, top: 0.88, width: 0.69, height: 0.11 })

  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_LINE,
    tessedit_char_whitelist: '0123456789',
  })
  const numberResult = await worker.recognize(numberImage)
  await worker.reinitialize('vie')
  let nameResult: Awaited<ReturnType<TesseractWorker['recognize']>>
  let addressFirstLineResult: Awaited<ReturnType<TesseractWorker['recognize']>>
  let addressSecondLineResult: Awaited<ReturnType<TesseractWorker['recognize']>>
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
      tessedit_char_whitelist: '',
    })
    nameResult = await worker.recognize(nameImage)
    addressFirstLineResult = await worker.recognize(addressFirstLineImage)
    addressSecondLineResult = await worker.recognize(addressSecondLineImage)
  } finally {
    await worker.reinitialize('vie+eng')
  }

  const idNumber = numberResult.data.text
    .split(/\r?\n/)
    .map((line) => line.replace(/\D/g, ''))
    .find((value) => value.length === 12) || extractCustomerIdentity(fullText).idNumber
  const nameLines = nameResult.data.text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => {
      const normalized = normalizeText(line)
      return line && !normalized.includes('ho va ten') && !normalized.includes('full name') && !normalized.startsWith('ngay sinh')
    })
  const addressLines = [
    ...addressFirstLineResult.data.text.split(/\r?\n/),
    ...addressSecondLineResult.data.text.split(/\r?\n/),
  ]
    .map((line) => line.trim())
    .filter((line) => {
      const normalized = normalizeText(line)
      return line && !normalized.includes('noi thuong tru') && !normalized.includes('place of residence') && !line.includes('...')
    })
    .map((line) => line.replace(/^[|~–—-]\s*/, ''))
  const parsedName = extractCustomerIdentity(`Họ và tên: ${nameLines.join(' ')}`).name || extractCustomerIdentity(fullText).name
  const address = [
    findStreetAddressLine(fullText),
    ...addressLines,
  ].filter(Boolean).join(', ') || extractCustomerIdentity(fullText).address

  return [
    idNumber.length === 12 ? `Số / No.: ${idNumber}` : '',
    parsedName ? `Họ và tên: ${parsedName}` : '',
    address ? `Nơi thường trú: ${address}` : '',
  ].filter(Boolean).join('\n')
}

function imageKindLabel(kind: ImageKind): string {
  if (kind === 'identity') return 'CCCD'
  if (kind === 'message') return 'Ảnh tin nhắn'
  return 'Tự nhận diện'
}

function AppIcon({ kind }: { kind: 'camera' | 'upload' | 'spark' | 'print' | 'plus' | 'trash' }) {
  const paths = {
    camera: (
      <>
        <path d="M4 7.5h3l1.5-2h7l1.5 2h3A1.5 1.5 0 0 1 21.5 9v9a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5Z" />
        <circle cx="12" cy="13" r="3.25" />
      </>
    ),
    upload: (
      <>
        <path d="M12 16V4m0 0L7 9m5-5 5 5M5 15v4h14v-4" />
      </>
    ),
    spark: <path d="m12 3 1.5 6.5L20 11l-6.5 1.5L12 19l-1.5-6.5L4 11l6.5-1.5L12 3Z" />,
    print: (
      <>
        <path d="M7 8V4h10v4M7 17H5a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2" />
        <path d="M7 14h10v6H7zM18 12h.01" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    trash: (
      <>
        <path d="M4 7h16M9 7V4h6v3m3 0-.8 13H6.8L6 7m4 4v5m4-5v5" />
      </>
    ),
  }
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="18"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
      width="18"
    >
      {paths[kind]}
    </svg>
  )
}

function emptyIdentity(): CustomerIdentity {
  return { name: '', idNumber: '', address: '', phone: '' }
}

function ContractPreview({
  cameras,
  customer,
  contractDate,
  startDate,
  endDate,
  rentalDays,
  requestedDays,
  items,
  itemsReady,
  dailySubtotal,
  total,
  totalReady,
  deposit,
  paymentMethod,
  onCustomerChange,
  onContractDateChange,
  onStartDateChange,
  onEndDateChange,
  onDepositChange,
  onPaymentMethodChange,
  onItemChange,
  onCameraChange,
  onAddItem,
  onRemoveItem,
}: ContractPreviewProps) {
  return (
    <article className="contract-paper" id="contract-preview" aria-label="Xem trước hợp đồng">
      <header className="paper-header">
        <p>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
        <strong>Độc lập - Tự do - Hạnh phúc</strong>
        <span />
        <h2>HỢP ĐỒNG CHO THUÊ MÁY ẢNH</h2>
      </header>

      <p className="paper-opening">
        Hôm nay, ngày{' '}
        <span className="contract-date-control">
          <input
            aria-label="Ngày lập hợp đồng trong bản xem trước"
            className="contract-screen-control"
            type="date"
            value={contractDate}
            onChange={(event) => onContractDateChange(event.target.value)}
          />
          <span className="print-only">{displayDate(contractDate)}</span>
        </span>
        , tại {RENTAL_LOCATION}, chúng tôi gồm:
      </p>

      <section className="paper-party">
        <h3>BÊN CHO THUÊ (Bên A)</h3>
        <p>Họ và tên: {LESSOR_DEFAULTS.name || '_______________________________________'}</p>
        <p>Số CCCD: {LESSOR_DEFAULTS.idNumber || '_______________________________________'}</p>
        <p>Địa chỉ: {LESSOR_DEFAULTS.address || '_______________________________________'}</p>
        <p>Số điện thoại: {LESSOR_DEFAULTS.phone || '_______________________________________'}</p>
      </section>

      <section className="paper-party">
        <h3>BÊN THUÊ (Bên B)</h3>
        <p>
          Họ và tên:{' '}
          <input
            aria-label="Họ tên bên thuê"
            className="contract-inline-input party-value"
            value={customer.name}
            onChange={(event) => onCustomerChange('name', event.target.value)}
            placeholder="_______________________________________"
          />
          <span className="print-only">{customer.name}</span>
        </p>
        <p>
          Số CCCD:{' '}
          <input
            aria-label="Số CCCD bên thuê"
            className="contract-inline-input party-value"
            value={customer.idNumber}
            onChange={(event) => onCustomerChange('idNumber', event.target.value)}
            placeholder="_______________________________________"
          />
          <span className="print-only">{customer.idNumber}</span>
        </p>
        <p>
          Địa chỉ:{' '}
          <input
            aria-label="Địa chỉ bên thuê"
            className="contract-inline-input party-value"
            value={customer.address}
            onChange={(event) => onCustomerChange('address', event.target.value)}
            placeholder="_______________________________________"
          />
          <span className="print-only">{customer.address}</span>
        </p>
        <p>
          Số điện thoại:{' '}
          <input
            aria-label="Số điện thoại bên thuê"
            className="contract-inline-input party-value"
            value={customer.phone}
            onChange={(event) => onCustomerChange('phone', event.target.value)}
            placeholder="_______________________________________"
          />
          <span className="print-only">{customer.phone}</span>
        </p>
      </section>

      <section className="paper-clause">
        <div className="paper-clause-heading">
          <h3>Điều 1: Tài sản cho thuê</h3>
          <button className="button button-secondary no-print" type="button" onClick={onAddItem}>
            Thêm máy
          </button>
        </div>
        {items.length > 0 ? (
          <table className="contract-table">
            <thead>
              <tr>
                <th>Model máy</th>
                <th>Số lượng</th>
                <th>Đơn giá/ngày</th>
                <th>Thành tiền/ngày</th>
                <th className="no-print" />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const dailyAmount = typeof item.quantity === 'number' &&
                  typeof item.pricePerDay === 'number' &&
                  item.quantity > 0
                  ? item.quantity * item.pricePerDay
                  : null
                return (
                  <tr key={item.id}>
                    <td>
                      <select
                        aria-label={`Model ${item.model}`}
                        className="contract-select contract-screen-control"
                        value={item.cameraId}
                        onChange={(event) => onCameraChange(item.id, event.target.value)}
                      >
                        {!cameras.some((camera) => camera.id === item.cameraId) && (
                          <option value={item.cameraId}>{item.model}</option>
                        )}
                        {cameras.map((camera) => (
                          <option key={camera.id} value={camera.id}>{camera.model}</option>
                        ))}
                      </select>
                      <span className="print-only">{item.model}</span>
                    </td>
                    <td>
                      <input
                        aria-label={`Số lượng ${item.model}`}
                        className="contract-inline-input table-number contract-screen-control"
                        type="number"
                        min="1"
                        step="1"
                        value={item.quantity}
                        onChange={(event) => {
                          const value = event.target.value
                          onItemChange(item.id, {
                            quantity: value ? Number(value) : '',
                            quantityNeedsConfirmation: !value,
                          })
                        }}
                      />
                      <span className="print-only">{typeof item.quantity === 'number' ? item.quantity : ''}</span>
                    </td>
                    <td>
                      <input
                        aria-label={`Đơn giá mỗi ngày ${item.model}`}
                        className="contract-inline-input table-number contract-screen-control"
                        inputMode="numeric"
                        value={typeof item.pricePerDay === 'number' ? formatMoney(item.pricePerDay) : ''}
                        onFocus={(event) => event.currentTarget.select()}
                        onChange={(event) => {
                          const value = event.target.value.replace(/\D/g, '')
                          onItemChange(item.id, { pricePerDay: value ? Number(value) : '' })
                        }}
                      />
                      <span className="print-only">
                        {typeof item.pricePerDay === 'number' ? formatMoney(item.pricePerDay) : ''}
                      </span>
                    </td>
                    <td>{dailyAmount === null ? '' : formatMoney(dailyAmount)}</td>
                    <td className="no-print">
                      <button
                        className="icon-button danger-icon"
                        type="button"
                        aria-label={`Xóa ${item.model} khỏi hợp đồng`}
                        onClick={() => onRemoveItem(item.id)}
                      >
                        <AppIcon kind="trash" />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={3}>Tổng tiền mỗi ngày</th>
                <th>{itemsReady ? formatMoney(dailySubtotal) : ''}</th>
                <td className="no-print" />
              </tr>
            </tfoot>
          </table>
        ) : (
          <p>Chưa có thiết bị thuê. Hãy thêm máy để hoàn thiện hợp đồng.</p>
        )}
        <p>Phụ kiện đi kèm: {ACCESSORIES_TEXT}</p>
      </section>

      <section className="paper-clause">
        <h3>Điều 2: Thời gian thuê</h3>
        <p>
          Từ ngày{' '}
          <span className="contract-date-control">
            <input
              aria-label="Ngày bắt đầu thuê trong bản xem trước"
              className="contract-screen-control"
              type="date"
              value={startDate}
              onChange={(event) => onStartDateChange(event.target.value)}
            />
            <span className="print-only">{displayDate(startDate)}</span>
          </span>
          {' '}đến ngày{' '}
          <span className="contract-date-control">
            <input
              aria-label="Ngày trả trong bản xem trước"
              className="contract-screen-control"
              type="date"
              value={endDate}
              onChange={(event) => onEndDateChange(event.target.value)}
            />
            <span className="print-only">{displayDate(endDate)}</span>
          </span>
        </p>
        <p>Tổng số ngày thuê: {rentalDays || requestedDays || '______'} ngày</p>
      </section>

      <section className="paper-clause">
        <h3>Điều 3: Giá thuê và hình thức thanh toán</h3>
        <p>Tổng số tiền thuê: {totalReady ? formatMoney(total) : '________________'}</p>
        <p>
          Tiền đặt cọc (nếu có):{' '}
          <input
            aria-label="Tiền đặt cọc trong bản xem trước"
            className="contract-inline-input party-value"
            inputMode="numeric"
            value={deposit ? formatMoney(Number(deposit)) : ''}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => onDepositChange(event.target.value.replace(/\D/g, ''))}
            placeholder="________________ VNĐ"
          />
          <span className="print-only">{deposit ? formatMoney(Number(deposit)) : '________________ VNĐ'}</span>
        </p>
        <p>
          Hình thức thanh toán:{' '}
          <input
            aria-label="Hình thức thanh toán trong bản xem trước"
            className="contract-inline-input party-value"
            value={paymentMethod}
            onChange={(event) => onPaymentMethodChange(event.target.value)}
            placeholder="___________________________________"
          />
          <span className="print-only">{paymentMethod || '___________________________________'}</span>
        </p>
      </section>

      <section className="paper-clause">
        <h3>Điều 4: Trách nhiệm của các bên</h3>
        {DEFAULT_TERMS.split(/\r?\n/).filter(Boolean).map((line, index) => <p key={`${index}-${line}`}>{line}</p>)}
      </section>

      <footer className="paper-signatures">
        <div><strong>ĐẠI DIỆN BÊN A</strong><span>(Ký, ghi rõ họ tên)</span><b>{LESSOR_DEFAULTS.name}</b></div>
        <div><strong>ĐẠI DIỆN BÊN B</strong><span>(Ký, ghi rõ họ tên)</span><b>{customer.name}</b></div>
      </footer>
    </article>
  )
}

function RentalPage({ cameras, onOpenCatalog }: RentalPageProps) {
  const [messageText, setMessageText] = useState('')
  const [images, setImages] = useState<IntakeImage[]>([])
  const [combinedText, setCombinedText] = useState('')
  const [bookingAnalysis, setBookingAnalysis] = useState<BookingAnalysis | null>(null)
  const [customer, setCustomer] = useState<CustomerIdentity>(emptyIdentity)
  const lessor = LESSOR_DEFAULTS
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [contractDate, setContractDate] = useState(localDateValue)
  const [items, setItems] = useState<RentalItem[]>([])
  const [deposit, setDeposit] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('')
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisStale, setAnalysisStale] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const [printError, setPrintError] = useState('')
  const [analysisNotice, setAnalysisNotice] = useState('')
  const [previewMode, setPreviewMode] = useState(false)

  const rentalDays = useMemo(
    () => calculateRentalDays(startDate, endDate),
    [endDate, startDate],
  )
  const dailySubtotal = useMemo(
    () => items.reduce(
      (sum, item) => sum + (
        typeof item.quantity === 'number' && typeof item.pricePerDay === 'number'
          ? item.quantity * item.pricePerDay
          : 0
      ),
      0,
    ),
    [items],
  )
  const itemsReady = items.length > 0 && items.every((item) =>
    typeof item.quantity === 'number' &&
    Number.isInteger(item.quantity) &&
    item.quantity > 0 &&
    typeof item.pricePerDay === 'number' &&
    Number.isFinite(item.pricePerDay) &&
    item.pricePerDay >= 0,
  )
  const total = dailySubtotal * rentalDays
  const totalReady = rentalDays > 0 && itemsReady
  function markInputChanged() {
    setAnalysisStale(true)
    setAnalysisError('')
  }

  function addImages(files: FileList | null) {
    if (!files) return
    const selected = Array.from(files)
      .filter((file) => file.type.startsWith('image/'))
      .map<IntakeImage>((file) => ({
        id: crypto.randomUUID(),
        file,
        kind: 'auto',
        recognizedText: '',
        ocrComplete: false,
      }))
    if (selected.length > 0) {
      setImages((current) => [...current, ...selected])
      markInputChanged()
    }
  }

  function updateImageKind(id: string, kind: ImageKind) {
    setImages((current) => current.map((image) => image.id === id ? { ...image, kind } : image))
    markInputChanged()
  }

  function removeImage(id: string) {
    setImages((current) => current.filter((image) => image.id !== id))
    markInputChanged()
  }

  async function analyzeSources() {
    if (!messageText.trim() && images.length === 0) {
      setAnalysisError('Hãy nhập tin nhắn hoặc tải lên ít nhất một hình ảnh.')
      return
    }

    setIsAnalyzing(true)
    setAnalysisError('')
    setAnalysisNotice('')
    let worker: TesseractWorker | null = null

    try {
      const recognizedImages: IntakeImage[] = []
      if (images.length > 0) {
        const { createWorker } = await import('tesseract.js')
        worker = await createWorker('vie+eng')
        for (const image of images) {
          const preparedImage = await prepareImageForOcr(image.file)
          const result = await worker.recognize(preparedImage.canvas)
          const detectedKind = image.kind === 'auto' ? classifyImage(result.data.text) : image.kind
          const identityFields = detectedKind === 'identity'
            ? await recognizeIdentityFields(worker, preparedImage, result.data.text)
            : ''
          const recognizedText = identityFields || result.data.text.trim()
          recognizedImages.push({ ...image, kind: detectedKind, recognizedText, ocrComplete: true })
        }
      }

      const bookingText = [
        messageText.trim(),
        ...recognizedImages
          .filter((image) => image.kind === 'message')
          .map((image) => image.recognizedText),
      ].filter(Boolean).join('\n')
      const identityText = [
        messageText.trim(),
        ...recognizedImages
          .filter((image) => image.kind === 'identity')
          .map((image) => image.recognizedText),
      ].filter(Boolean).join('\n')
      const analysis = analyzeBooking(bookingText, new Date(), cameras)
      const identity = extractCustomerIdentity(identityText)
      const identitySummary = recognizedImages.some((image) => image.kind === 'identity')
        ? [
            'THÔNG TIN ĐƯỢC TRÍCH XUẤT TỪ CCCD',
            `Họ và tên: ${identity.name || 'Chưa nhận diện'}`,
            `Số CCCD: ${identity.idNumber || 'Chưa nhận diện'}`,
            `Địa chỉ: ${identity.address || 'Chưa nhận diện'}`,
            ...(!identity.idNumber ? ['Không nhận diện được CCCD 12 số; vui lòng kiểm tra ảnh hoặc nhập thủ công.'] : []),
          ].join('\n')
        : ''

      setImages(recognizedImages.map((image) =>
        image.kind === 'identity' ? { ...image, recognizedText: '' } : image,
      ))
      setCombinedText([
        messageText.trim() ? `TIN NHẮN / TEXT\n${messageText.trim()}` : '',
        ...recognizedImages
          .filter((image) => image.kind !== 'identity')
          .map(
            (image, index) => `${imageKindLabel(image.kind)} ${index + 1}\n${image.recognizedText || 'Không nhận diện được chữ.'}`,
        ),
        identitySummary,
      ].filter(Boolean).join('\n\n────────────────────────\n\n'))
      setBookingAnalysis(analysis)
      setCustomer({
        name: identity.name,
        idNumber: identity.idNumber,
        address: identity.address,
        phone: analysis.phone,
      })
      setStartDate(analysis.startDate)
      setEndDate(analysis.endDate)
      setItems(analysis.items)
      setAnalysisStale(false)
      setAnalysisNotice('Đã tổng hợp nội dung. OCR có thể nhầm dấu tiếng Việt; hãy đối chiếu họ tên, CCCD và địa chỉ với ảnh gốc.')
    } catch (error) {
      console.error('Không thể phân tích nguồn thuê máy ảnh.', error)
      const detail = error instanceof Error ? error.message : 'Lỗi OCR không xác định.'
      setAnalysisError(`Không thể phân tích nguồn nhập. Hãy thử lại hoặc nhập thông tin bằng text. (${detail})`)
    } finally {
      if (worker) await worker.terminate()
      setIsAnalyzing(false)
    }
  }

  function updateItem(id: string, update: Partial<RentalItem>) {
    setItems((current) => current.map((item) => item.id === id ? { ...item, ...update } : item))
  }

  function updateCustomer(field: keyof CustomerIdentity, value: string) {
    setCustomer((current) => ({ ...current, [field]: value }))
    setPrintError('')
  }

  function selectCamera(id: string, cameraId: string) {
    const camera = cameras.find((item) => item.id === cameraId)
    if (!camera) return
    updateItem(id, {
      cameraId: camera.id,
      model: camera.model,
      pricePerDay: camera.pricePerDay,
    })
  }

  function addManualItem() {
    const camera = cameras[0]
    if (!camera) return
    setItems((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        cameraId: camera.id,
        model: camera.model,
        quantity: '',
        quantityNeedsConfirmation: true,
        pricePerDay: camera.pricePerDay,
      },
    ])
  }

  function removeItem(id: string) {
    setItems((current) => current.filter((item) => item.id !== id))
  }

  function onImageInput(event: ChangeEvent<HTMLInputElement>) {
    addImages(event.currentTarget.files)
    event.currentTarget.value = ''
  }

  function printContract() {
    const missing: string[] = []
    if (!lessor.name.trim()) missing.push('họ tên bên cho thuê')
    if (!lessor.idNumber.trim()) missing.push('CCCD bên cho thuê')
    if (!customer.name.trim()) missing.push('họ tên khách thuê')
    if (!customer.idNumber.trim()) missing.push('CCCD khách thuê')
    if (!customer.phone?.trim()) missing.push('số điện thoại khách thuê')
    if (!contractDate) missing.push('ngày lập hợp đồng')
    if (!startDate || !endDate || rentalDays < 1) missing.push('ngày thuê hợp lệ')
    if (items.length === 0) missing.push('ít nhất một model máy')
    if (items.some((item) =>
      typeof item.quantity !== 'number' ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      typeof item.pricePerDay !== 'number' ||
      !Number.isFinite(item.pricePerDay) ||
      item.pricePerDay < 0,
    )) {
      missing.push('số lượng và đơn giá hợp lệ')
    }
    if (missing.length > 0) {
      setPrintError(`Cần bổ sung hoặc kiểm tra: ${missing.join(', ')}.`)
      return
    }
    setPrintError('')
    window.print()
  }

  function resetDraft() {
    setPreviewMode(false)
    setMessageText('')
    setImages([])
    setCombinedText('')
    setBookingAnalysis(null)
    setCustomer(emptyIdentity())
    setStartDate('')
    setEndDate('')
    setItems([])
    setDeposit('')
    setPaymentMethod('')
    setAnalysisStale(false)
    setAnalysisError('')
    setPrintError('')
    setAnalysisNotice('')
  }

  const phoneDigits = customer.phone?.replace(/\D/g, '') ?? ''
  const phoneWarning = customer.phone && (phoneDigits.length < 10 || phoneDigits.length > 12)

  return (
    <div className="rental-page">
      <header className="rental-topbar no-print">
        <a className="rental-brand" href="#" onClick={(event) => event.preventDefault()}>
          <span className="rental-brand-mark"><AppIcon kind="camera" /></span>
          <span>
            <strong>Máy Ảnh Bảo Lộc</strong>
            <small>HỢP ĐỒNG THUÊ MÁY</small>
          </span>
        </a>
        <button className="button button-secondary catalog-nav-button" type="button" onClick={onOpenCatalog}>
          Danh mục và giá thuê
        </button>
        <span className="device-badge"><span /> Xử lý trên thiết bị</span>
      </header>

      <main className="rental-main">
        {previewMode ? (
          <section className="preview-screen">
            <div className="preview-toolbar no-print">
              <button
                className="button button-secondary"
                type="button"
                onClick={() => {
                  setPrintError('')
                  setPreviewMode(false)
                }}
              >
                Quay lại chỉnh sửa
              </button>
              <div>
                <h1>Xem trước hợp đồng</h1>
                <p>Có thể sửa trực tiếp các trường gạch chân trước khi in.</p>
              </div>
              <button className="button button-primary preview-print-button" type="button" onClick={printContract}>
                <AppIcon kind="print" /> In hợp đồng
              </button>
            </div>
            {printError && <p className="inline-message error-message no-print" role="alert">{printError}</p>}
            <ContractPreview
              cameras={cameras}
              customer={customer}
              contractDate={contractDate}
              startDate={startDate}
              endDate={endDate}
              rentalDays={rentalDays}
              requestedDays={bookingAnalysis?.requestedDays ?? null}
              items={items}
              itemsReady={itemsReady}
              dailySubtotal={dailySubtotal}
              total={total}
              totalReady={totalReady}
              deposit={deposit}
              paymentMethod={paymentMethod}
              onCustomerChange={updateCustomer}
              onContractDateChange={setContractDate}
              onStartDateChange={setStartDate}
              onEndDateChange={setEndDate}
              onDepositChange={setDeposit}
              onPaymentMethodChange={setPaymentMethod}
              onItemChange={updateItem}
              onCameraChange={selectCamera}
              onAddItem={addManualItem}
              onRemoveItem={removeItem}
            />
          </section>
        ) : (
          <>
        <section className="rental-intro no-print">
          <div>
            <p className="rental-eyebrow"><span /> HỢP ĐỒNG THUÊ MÁY</p>
            <h1>Tạo hợp đồng thuê máy ảnh</h1>
            <p className="rental-lead">
              Nhập tin nhắn và ảnh cùng lúc. Kiểm tra nội dung OCR, chỉnh hợp đồng rồi in khi sẵn sàng.
            </p>
          </div>
          <button className="button button-quiet" type="button" onClick={resetDraft}>
            Làm mới bản nháp
          </button>
        </section>

        <section className="intake-layout no-print" aria-label="Nguồn nhập liệu">
          <article className="panel intake-card">
            <div className="section-heading">
              <div>
                <span className="step-kicker">BƯỚC 1</span>
                <h2>Thu thập nội dung</h2>
              </div>
              <span className="soft-icon"><AppIcon kind="spark" /></span>
            </div>
            <p className="muted-copy">
              Có thể dán tin nhắn và tải ảnh chat hoặc CCCD trong cùng một lần nhập.
            </p>

            <label className="field-label" htmlFor="booking-source">
              Tin nhắn và thông tin khách
            </label>
            <textarea
              id="booking-source"
              className="text-area source-area"
              value={messageText}
              onChange={(event) => {
                setMessageText(event.target.value)
                markInputChanged()
              }}
              placeholder={'Ví dụ: SĐT 038... thuê 2 ngày 7 và 8, máy Fuji XS10'}
            />

            <div className="upload-area">
              <label className="upload-button">
                <AppIcon kind="upload" />
                <span>Thêm hình ảnh</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={onImageInput}
                />
              </label>
              <span className="upload-note">JPG, PNG, WebP · xử lý ngay trong trình duyệt</span>
            </div>

            {images.length > 0 && (
              <ul className="image-list" aria-label="Hình ảnh đã thêm">
                {images.map((image) => (
                  <li className="image-row" key={image.id}>
                    <span className="image-file-icon"><AppIcon kind="camera" /></span>
                    <span className="image-name" title={image.file.name}>{image.file.name}</span>
                    <select
                      aria-label={`Loại ảnh ${image.file.name}`}
                      value={image.kind}
                      onChange={(event) => updateImageKind(image.id, event.target.value as ImageKind)}
                    >
                      <option value="auto">Tự nhận diện</option>
                      <option value="message">Ảnh tin nhắn</option>
                      <option value="identity">Ảnh CCCD</option>
                    </select>
                    <button
                      className="icon-button danger-icon"
                      type="button"
                      aria-label={`Xóa ${image.file.name}`}
                      onClick={() => removeImage(image.id)}
                    >
                      <AppIcon kind="trash" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="privacy-note">
              <span aria-hidden="true">i</span>
              <p>
                Ảnh không được gửi lên máy chủ hay lưu sau khi đóng tab. Lần đầu OCR cần mạng để tải bộ
                máy nhận diện từ CDN.
              </p>
            </div>

            {analysisError && <p className="inline-message error-message" role="alert">{analysisError}</p>}
            {analysisNotice && !analysisStale && <p className="inline-message success-message" role="status">{analysisNotice}</p>}
            {analysisStale && combinedText && (
              <p className="inline-message warning-message" role="status">
                Nguồn nhập đã thay đổi. Hãy phân tích lại để cập nhật nội dung tổng hợp.
              </p>
            )}

            <button
              className="button button-primary analyze-button"
              type="button"
              disabled={isAnalyzing}
              onClick={() => void analyzeSources()}
            >
              <AppIcon kind="spark" />
              {isAnalyzing ? 'Đang đọc nội dung…' : 'Phân tích và tổng hợp'}
            </button>
          </article>

        </section>

        {combinedText && (
          <section className="panel combined-panel no-print" aria-labelledby="combined-title">
            <div className="section-heading">
              <div>
                <span className="step-kicker">KẾT QUẢ OCR</span>
                <h2 id="combined-title">Nội dung tổng hợp mới nhất</h2>
              </div>
              <span className="combined-status"><span /> {images.filter((image) => image.ocrComplete).length} ảnh đã đọc</span>
            </div>
            <textarea
              className="text-area combined-area"
              value={combinedText}
              readOnly
              aria-label="Nội dung tổng hợp từ text và hình ảnh"
              spellCheck={false}
            />
            {bookingAnalysis?.warnings.map((warning) => (
              <p className="inline-message warning-message" key={warning} role="status">{warning}</p>
            ))}
            {items.some((item) => item.quantityNeedsConfirmation) && (
              <p className="inline-message warning-message" role="status">
                Chưa nhận diện được số lượng cho một số model; vui lòng nhập số lượng để tính tiền.
              </p>
            )}
          </section>
        )}

        <section className="contract-workspace" aria-label="Chỉnh sửa hợp đồng">
          <div className="contract-editor no-print">
            <div className="section-heading">
              <div>
                <span className="step-kicker">BƯỚC 2</span>
                <h2>Thông tin hợp đồng</h2>
              </div>
              <span className="edit-badge">Có thể chỉnh sửa</span>
            </div>

            <div className="form-section">
              <h3>Bên thuê</h3>
              <div className="form-grid">
                <label className="field-label">
                  Họ và tên
                  <input
                    className="text-input"
                    value={customer.name}
                    onChange={(event) => setCustomer({ ...customer, name: event.target.value })}
                    placeholder="Nhập hoặc kiểm tra từ ảnh CCCD"
                  />
                </label>
                <label className="field-label">
                  Số CCCD
                  <input
                    className="text-input"
                    value={customer.idNumber}
                    onChange={(event) => setCustomer({ ...customer, idNumber: event.target.value })}
                    placeholder="Nhập hoặc kiểm tra từ ảnh CCCD"
                  />
                </label>
                <label className="field-label field-span">
                  Địa chỉ
                  <input
                    className="text-input"
                    value={customer.address}
                    onChange={(event) => setCustomer({ ...customer, address: event.target.value })}
                    placeholder="Nhập hoặc kiểm tra từ ảnh CCCD"
                  />
                </label>
                <label className="field-label">
                  Số điện thoại
                  <input
                    className={`text-input ${phoneWarning ? 'input-warning' : ''}`}
                    value={customer.phone ?? ''}
                    onChange={(event) => setCustomer({ ...customer, phone: event.target.value })}
                    placeholder="Nhập hoặc kiểm tra từ tin nhắn"
                  />
                  {phoneWarning && <span className="field-hint warning-copy">Vui lòng kiểm tra số điện thoại.</span>}
                </label>
              </div>
            </div>

            <div className="form-section">
              <h3>Thời gian thuê</h3>
              <div className="form-grid date-grid">
                <label className="field-label">
                  Ngày bắt đầu
                  <input
                    className="text-input"
                    type="date"
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                  />
                </label>
                <label className="field-label">
                  Ngày trả
                  <input
                    className="text-input"
                    type="date"
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                  />
                </label>
                <div className="days-summary">
                  <span>Số ngày thuê</span>
                  <strong>{rentalDays || bookingAnalysis?.requestedDays || '—'} <small>ngày</small></strong>
                  <span className="field-hint">Tính theo ngày lịch, bao gồm ngày bắt đầu và ngày trả.</span>
                </div>
                <label className="field-label">
                  Ngày lập hợp đồng
                  <input
                    className="text-input"
                    type="date"
                    value={contractDate}
                    onChange={(event) => setContractDate(event.target.value)}
                  />
                </label>
              </div>
            </div>

            <div className="form-section">
              <div className="section-heading compact-heading">
                <div>
                  <h3>Thiết bị thuê</h3>
                  <p className="section-hint">Mỗi model có thể chỉnh số lượng và giá riêng.</p>
                </div>
                <button className="button button-secondary add-item-button" type="button" onClick={addManualItem}>
                  <AppIcon kind="plus" /> Thêm máy
                </button>
              </div>
              {items.length > 0 ? (
                <div className="rental-items">
                  {items.map((item) => (
                    <div className="rental-item-row" key={item.id}>
                      <label className="field-label model-field">
                        Model
                        <select
                          className="text-input"
                          value={item.cameraId}
                          onChange={(event) => selectCamera(item.id, event.target.value)}
                        >
                          {cameras.map((camera) => (
                            <option key={camera.id} value={camera.id}>
                              {camera.model} — {formatMoney(camera.pricePerDay)}/ngày
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field-label quantity-field">
                        Số lượng
                        <input
                          className="text-input"
                          type="number"
                          min="1"
                          step="1"
                          value={item.quantity}
                          placeholder="Nhập số lượng"
                          onChange={(event) => {
                            const value = event.target.value
                            updateItem(item.id, {
                              quantity: value ? Number(value) : '',
                              quantityNeedsConfirmation: !value,
                            })
                          }}
                        />
                      </label>
                      <label className="field-label rate-field">
                        Giá / ngày
                        <input
                          className="text-input"
                          type="text"
                          inputMode="numeric"
                          value={typeof item.pricePerDay === 'number' ? formatMoney(item.pricePerDay) : ''}
                          onFocus={(event) => event.currentTarget.select()}
                          onChange={(event) => {
                            const value = event.target.value.replace(/\D/g, '')
                            updateItem(item.id, { pricePerDay: value ? Number(value) : '' })
                          }}
                        />
                      </label>
                      <span className="item-total">
                        {typeof item.quantity === 'number' &&
                        item.quantity > 0 &&
                        typeof item.pricePerDay === 'number' &&
                        item.pricePerDay >= 0 &&
                        Number.isInteger(item.quantity)
                          ? formatMoney(item.quantity * item.pricePerDay)
                          : '—'}
                        {typeof item.quantity === 'number' &&
                          typeof item.pricePerDay === 'number' &&
                          item.quantity > 0 &&
                          Number.isInteger(item.quantity) && <small>Thành tiền/ngày</small>}
                        {item.quantityNeedsConfirmation && <small>Chưa có số lượng</small>}
                      </span>
                      <button
                        className="icon-button danger-icon"
                        type="button"
                        aria-label={`Xóa ${item.model}`}
                        onClick={() => removeItem(item.id)}
                      >
                        <AppIcon kind="trash" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-items">Chưa có model máy. Phân tích tin nhắn hoặc thêm máy thủ công.</div>
              )}
              {items.length > 0 && (
                <div className="total-strip">
                  <span>
                    {rentalDays > 0 ? `Tổng tiền thuê (${rentalDays} ngày)` : 'Tổng tiền thuê'}
                  </span>
                  <strong>{totalReady ? formatMoney(total) : '—'}</strong>
                  {!totalReady && <small>Nhập đủ ngày thuê và số lượng để tính</small>}
                </div>
              )}
            </div>

            <div className="form-section">
              <h3>Thanh toán</h3>
              <div className="form-grid">
                <label className="field-label">
                  Tiền đặt cọc
                  <input
                    className="text-input"
                    inputMode="numeric"
                    value={deposit}
                    onChange={(event) => setDeposit(event.target.value.replace(/[^\d]/g, ''))}
                    placeholder="Không bắt buộc"
                  />
                </label>
                <label className="field-label">
                  Hình thức thanh toán
                  <input
                    className="text-input"
                    value={paymentMethod}
                    onChange={(event) => setPaymentMethod(event.target.value)}
                    placeholder="Tiền mặt / chuyển khoản..."
                  />
                </label>
              </div>
            </div>

            {bookingAnalysis?.warnings.map((warning) => (
              <p className="inline-message warning-message" key={`form-${warning}`} role="status">{warning}</p>
            ))}
            {printError && <p className="inline-message error-message" role="alert">{printError}</p>}
            <button
              className="button button-primary print-button"
              type="button"
              onClick={() => {
                setPrintError('')
                setPreviewMode(true)
              }}
            >
              Xem trước hợp đồng
            </button>
          </div>
        </section>
          </>
        )}
      </main>
    </div>
  )
}

export default RentalPage
