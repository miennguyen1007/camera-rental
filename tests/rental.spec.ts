import { expect, test } from '@playwright/test'
import {
  analyzeBooking,
  classifyImage,
  extractCustomerIdentity,
} from '../src/rental'

const referenceDate = new Date(2026, 11, 6)
const customerMessage = 'SĐT: 038840537, thuê 2 ngày: ngày 7 và ngày 8, máy fujiXS 10.'

test('parses the supplied request but leaves its unspecified quantity blank', () => {
  const analysis = analyzeBooking(customerMessage, referenceDate)
  const item = analysis.items[0]

  expect(analysis.items).toHaveLength(1)
  if (!item) throw new Error('Expected the Fuji XS10 request to produce one rental item.')
  expect(analysis.phone).toBe('038840537')
  expect(analysis.requestedDays).toBe(2)
  expect(analysis.startDate).toBe('2026-12-07')
  expect(analysis.endDate).toBe('2026-12-08')
  expect(analysis.dateNeedsConfirmation).toBe(true)
  expect(item).toMatchObject({
    cameraId: 'fuji-xs10',
    model: 'Fuji XS10',
    quantity: '',
    quantityNeedsConfirmation: true,
    pricePerDay: 350_000,
  })
  expect(item.quantity).toBe('')
  expect(analysis.warnings).toContain('Số điện thoại có độ dài khác thông thường; vui lòng kiểm tra.')

  const explicitQuantity = analyzeBooking('2 Fuji XS10', referenceDate).items[0]
  expect(explicitQuantity?.quantity).toBe(2)
})

test('extracts only contract identity fields from typed identity text', () => {
  const identity = extractCustomerIdentity([
    'CĂN CƯỚC CÔNG DÂN',
    'Số / No.: 123456789012',
    'Họ và tên / Full name:',
    'NGUYỄN THỊ MINH',
    'Nơi thường trú / Place of residence:',
    '12 Đường Mẫu, Phường 1',
    'Quốc tịch / Nationality: Việt Nam',
  ].join('\n'))

  expect(identity).toEqual({
    name: 'NGUYỄN THỊ MINH',
    idNumber: '123456789012',
    address: '12 Đường Mẫu, Phường 1',
    phone: '',
  })
})

test('extracts an address labelled as permanent residence', () => {
  const identity = extractCustomerIdentity([
    'Full name: SAMPLE CUSTOMER',
    'Permanent residence:',
    '45 Example Street, Ward 2',
    'Nationality: Vietnamese',
  ].join('\n'))

  expect(identity.address).toBe('45 Example Street, Ward 2')
})

test('accepts only a labeled 12-digit CCCD number and never substitutes a phone or CMND', () => {
  expect(extractCustomerIdentity('SĐT: 0388405377').idNumber).toBe('')
  expect(extractCustomerIdentity('Số CCCD: 0388405377').idNumber).toBe('')
  expect(extractCustomerIdentity('Số CMND: 123456789').idNumber).toBe('')
  expect(extractCustomerIdentity('CCCD: 035187012156').idNumber).toBe('035187012156')
})

test('does not fill an OCR-garbled name and stops the address before expiry details', () => {
  const identity = extractCustomerIdentity([
    'Họ và tên: ) oh -',
    'Nơi thường trú: D13.05 Phú Gia',
    'Ấp 1, Phú Xuân, Nhà Bè, TP. Hồ Chí Minh',
    'Có giá trị đến: 10/06/2027',
  ].join('\n'))

  expect(identity.name).toBe('')
  expect(identity.address).toBe('D13.05 Phú Gia, Ấp 1, Phú Xuân, Nhà Bè, TP. Hồ Chí Minh')
})

test('classifies identity-card OCR separately from booking text', () => {
  expect(classifyImage('CĂN CƯỚC CÔNG DÂN')).toBe('identity')
  expect(classifyImage('CĂN CƯỚC CÔNG DÂN\nHọ và tên\nNơi thường trú')).toBe('identity')
  expect(classifyImage('Thuê máy Fuji XS10 ngày 7 và ngày 8')).toBe('message')
})

test('fills an editable contract from the combined message and typed identity data', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Tin nhắn và thông tin khách').fill([
    customerMessage,
    'Họ và tên: Nguyễn Thị Minh',
    'Số / No.: 123456789012',
    'Nơi thường trú: 12 Đường Mẫu, Phường 1',
  ].join('\n'))
  await page.getByRole('button', { name: 'Phân tích và tổng hợp' }).click()

  const renterSection = page.locator('.form-section').filter({ hasText: 'Bên thuê' })
  await expect(renterSection.locator('input').nth(0)).toHaveValue('Nguyễn Thị Minh')
  await expect(renterSection.locator('input').nth(1)).toHaveValue('123456789012')
  await expect(renterSection.locator('input').nth(3)).toHaveValue('038840537')
  await expect(page.locator('.rental-item-row')).toHaveCount(1)
  await expect(page.locator('.rental-item-row input[type="number"]').first()).toHaveValue('')
  await expect(page.locator('.rate-field input')).toHaveValue('350.000')
  await expect(page.locator('.item-total')).toContainText('—')
  await expect(page.locator('.item-total')).not.toContainText(/\d/)
  await expect(page.locator('.total-strip strong')).toHaveText('—')
  await expect(page.locator('#contract-preview')).toHaveCount(0)
  await expect(page.locator('.contract-editor')).not.toContainText('Bên cho thuê')
  await expect(page.locator('.contract-editor')).not.toContainText('Phụ kiện đi kèm')
  await expect(page.locator('.contract-editor')).not.toContainText('Điều khoản trách nhiệm')
  await expect(page.locator('.contract-editor')).not.toContainText('Địa điểm lập hợp đồng')

  await page.locator('.rental-item-row input[type="number"]').first().fill('1')
  await expect(page.locator('.item-total')).toContainText('350.000')
  await expect(page.locator('.total-strip')).toContainText('700.000')
  await renterSection.locator('input').nth(0).fill('Tên đã chỉnh sửa')

  await expect(page.locator('.contract-editor h3', { hasText: 'Bên cho thuê' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Xem trước hợp đồng' }).click()
  await expect(page.getByRole('heading', { name: 'Xem trước hợp đồng' })).toBeVisible()
  await expect(page.locator('#contract-preview')).toContainText('07/12/2026')
  await expect(page.locator('#contract-preview')).toContainText('08/12/2026')
  await expect(page.locator('#contract-preview')).toContainText('Tên đã chỉnh sửa')
  await expect(page.locator('.contract-table thead')).toContainText('Thành tiền/ngày')
  await expect(page.locator('.contract-table tbody tr')).toContainText('350.000')
  await page.getByLabel('Số lượng Fuji XS10').fill('2')
  await expect(page.locator('.contract-table tbody tr')).toContainText('700.000')
  await expect(page.locator('.paper-clause').filter({ hasText: 'Tổng số tiền thuê' })).toContainText('1.400.000')
  await page.getByLabel('Họ tên bên thuê').fill('Tên sửa tại xem trước')
  await expect(page.locator('.paper-signatures')).toContainText('Tên sửa tại xem trước')

  await page.evaluate(() => {
    const testWindow = window as Window & { __printCalled?: boolean }
    window.print = () => {
      testWindow.__printCalled = true
    }
  })
  await page.getByRole('button', { name: 'In hợp đồng' }).click()
  expect(await page.evaluate(() => (window as Window & { __printCalled?: boolean }).__printCalled)).toBe(true)
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.preview-toolbar')).toHaveCSS('visibility', 'hidden')
  await expect(page.locator('#contract-preview')).toHaveCSS('visibility', 'visible')
  await expect(page.getByLabel('Họ tên bên thuê')).toHaveCSS('display', 'none')
  await expect(page.locator('#contract-preview .print-only').first()).toHaveCSS('display', 'inline')
})

test('keeps the rental workflow within a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')

  const widths = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }))
  expect(widths.document).toBeLessThanOrEqual(widths.viewport)
  await expect(page.getByRole('heading', { name: 'Tạo hợp đồng thuê máy ảnh' })).toBeVisible()

  await page.getByLabel('Tin nhắn và thông tin khách').fill('1 Fuji XS10')
  await page.getByRole('button', { name: 'Phân tích và tổng hợp' }).click()
  await page.getByRole('button', { name: 'Xem trước hợp đồng' }).click()
  const previewWidths = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }))
  expect(previewWidths.document).toBeLessThanOrEqual(previewWidths.viewport)
  await expect(page.locator('.contract-table')).toBeVisible()
})

test('clears fields that are missing from the latest analysis', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Tin nhắn và thông tin khách').fill([
    'SĐT: 0912345678',
    'Fuji XS10',
    'Họ và tên: SAMPLE CUSTOMER',
    'Số / No.: 123456789012',
    'Nơi thường trú: Example Street',
  ].join('\n'))
  await page.getByRole('button', { name: 'Phân tích và tổng hợp' }).click()

  const renter = page.locator('.form-section').filter({ hasText: 'Bên thuê' })
  await expect(renter.locator('input').nth(0)).toHaveValue('SAMPLE CUSTOMER')
  await expect(renter.locator('input').nth(2)).toHaveValue('Example Street')

  await page.getByLabel('Tin nhắn và thông tin khách').fill('Fuji XS10')
  await page.getByRole('button', { name: 'Phân tích và tổng hợp' }).click()
  await expect(renter.locator('input').nth(0)).toHaveValue('')
  await expect(renter.locator('input').nth(1)).toHaveValue('')
  await expect(renter.locator('input').nth(2)).toHaveValue('')
  await expect(renter.locator('input').nth(3)).toHaveValue('')
  await expect(page.locator('.quantity-field input')).toHaveValue('')
})

test('keeps the rental draft while opening and returning from the separate catalog page', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Tin nhắn và thông tin khách').fill('Đang soạn hợp đồng')
  await page.getByRole('button', { name: 'Danh mục và giá thuê' }).click()
  await expect(page.getByRole('heading', { name: 'Danh mục và giá thuê' })).toBeVisible()
  await page.getByRole('button', { name: 'Quay lại hợp đồng' }).click()
  await expect(page.getByLabel('Tin nhắn và thông tin khách')).toHaveValue('Đang soạn hợp đồng')
})

test('adds, edits, formats, deletes, and persists catalog entries', async ({ page }) => {
  await page.goto('/#catalog')
  await expect(page.locator('.catalog-item')).toHaveCount(20)

  await page.getByLabel('Hãng').fill('Nikon')
  await page.getByLabel('Tên model').fill('Z30')
  await page.getByLabel('Giá thuê mỗi ngày').fill('420000')
  await page.getByLabel('Từ khóa nhận diện (phân cách bằng dấu phẩy)').fill('Nikon Z 30')
  await page.getByRole('button', { name: 'Thêm vào danh mục' }).click()

  const addedRow = page.locator('.catalog-item').filter({ hasText: 'Nikon Z30' })
  await expect(addedRow).toContainText('420.000 / ngày')
  await expect(page.locator('.catalog-item')).toHaveCount(21)
  await page.waitForFunction(() => localStorage.getItem('camera-rental.catalog.v1')?.includes('Nikon Z30'))

  await page.getByRole('button', { name: 'Quay lại hợp đồng' }).click()
  await page.getByLabel('Tin nhắn và thông tin khách').fill('1 Nikon Z30')
  await page.getByRole('button', { name: 'Phân tích và tổng hợp' }).click()
  await expect(page.locator('.rental-item-row')).toHaveCount(1)
  await expect(page.locator('.model-field select')).toContainText('Nikon Z30 — 420.000/ngày')
  await page.getByRole('button', { name: 'Danh mục và giá thuê' }).click()

  await page.getByRole('button', { name: 'Sửa Nikon Z30' }).click()
  await page.getByLabel('Giá thuê mỗi ngày').fill('425000')
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
  await expect(page.locator('.catalog-item').filter({ hasText: 'Nikon Z30' })).toContainText('425.000 / ngày')
  await page.waitForFunction(() => localStorage.getItem('camera-rental.catalog.v1')?.includes('425000'))
  await page.reload()
  await expect(page.locator('.catalog-item').filter({ hasText: 'Nikon Z30' })).toContainText('425.000 / ngày')

  await page.getByRole('button', { name: 'Quay lại hợp đồng' }).click()
  await page.getByRole('button', { name: 'Làm mới bản nháp' }).click()
  await page.getByLabel('Tin nhắn và thông tin khách').fill('1 Nikon Z30')
  await page.getByRole('button', { name: 'Phân tích và tổng hợp' }).click()
  await expect(page.locator('.model-field select')).toContainText('Nikon Z30 — 425.000/ngày')
  await page.getByRole('button', { name: 'Danh mục và giá thuê' }).click()

  page.on('dialog', (dialog) => void dialog.accept())
  await page.getByRole('button', { name: 'Xóa Nikon Z30' }).click()
  await expect(page.locator('.catalog-item')).toHaveCount(20)
  await page.reload()
  await expect(page.locator('.catalog-item')).toHaveCount(20)
  await expect(page.getByText('Nikon Z30')).toHaveCount(0)
})
