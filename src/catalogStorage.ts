import { CAMERA_CATALOG, type Camera } from './rental'

export const CATALOG_STORAGE_KEY = 'camera-rental.catalog.v1'

export interface CatalogLoadResult {
  cameras: Camera[]
  warning: string
}

function defaultCatalog(): Camera[] {
  return CAMERA_CATALOG.map((camera) => ({ ...camera, aliases: [...camera.aliases] }))
}

function isCamera(value: unknown): value is Camera {
  if (!value || typeof value !== 'object') return false
  const camera = value as Record<string, unknown>
  return typeof camera.id === 'string' &&
    camera.id.trim().length > 0 &&
    typeof camera.brand === 'string' &&
    camera.brand.trim().length > 0 &&
    typeof camera.model === 'string' &&
    camera.model.trim().length > 0 &&
    typeof camera.pricePerDay === 'number' &&
    Number.isFinite(camera.pricePerDay) &&
    camera.pricePerDay >= 0 &&
    Array.isArray(camera.aliases) &&
    camera.aliases.every((alias) => typeof alias === 'string')
}

export function loadCatalog(): CatalogLoadResult {
  let saved: string | null
  try {
    saved = window.localStorage.getItem(CATALOG_STORAGE_KEY)
  } catch (error) {
    console.error('Không thể đọc danh mục máy ảnh đã lưu.', error)
    return {
      cameras: defaultCatalog(),
      warning: 'Không đọc được danh mục đã lưu; đang hiển thị danh sách ban đầu.',
    }
  }

  if (!saved) return { cameras: defaultCatalog(), warning: '' }

  let parsed: unknown
  try {
    parsed = JSON.parse(saved)
  } catch (error) {
    console.error('Dữ liệu danh mục máy ảnh đã lưu không phải JSON hợp lệ.', error)
    return {
      cameras: defaultCatalog(),
      warning: 'Danh mục đã lưu bị lỗi; đang hiển thị danh sách ban đầu.',
    }
  }

  if (
    !Array.isArray(parsed) ||
    !parsed.every(isCamera) ||
    new Set(parsed.map((camera) => camera.id)).size !== parsed.length
  ) {
    return {
      cameras: defaultCatalog(),
      warning: 'Danh mục đã lưu không đúng định dạng; đang hiển thị danh sách ban đầu.',
    }
  }

  return { cameras: parsed, warning: '' }
}

export function saveCatalog(cameras: Camera[]): void {
  window.localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(cameras))
}

export function getDefaultCatalog(): Camera[] {
  return defaultCatalog()
}
