import { useState, type FormEvent } from 'react'
import type { Camera } from './rental'
import { formatMoney, normalizeText } from './rental'
import './CatalogPage.css'

interface CatalogPageProps {
  cameras: Camera[]
  onSave: (cameras: Camera[]) => void
  onRestoreDefaults: () => void
  onBackToRental: () => void
  storageWarning: string
}

interface CameraForm {
  brand: string
  model: string
  pricePerDay: string
  aliases: string
}

const EMPTY_FORM: CameraForm = { brand: '', model: '', pricePerDay: '', aliases: '' }

function modelName(camera: Camera): string {
  return camera.model.startsWith(`${camera.brand} `)
    ? camera.model.slice(camera.brand.length).trim()
    : camera.model
}

function createCameraId(brand: string, model: string): string {
  const slug = normalizeText(`${brand} ${model}`)
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
  return `${slug}-${crypto.randomUUID().slice(0, 8)}`
}

function CatalogPage({
  cameras,
  onSave,
  onRestoreDefaults,
  onBackToRental,
  storageWarning,
}: CatalogPageProps) {
  const [form, setForm] = useState<CameraForm>(EMPTY_FORM)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formError, setFormError] = useState('')

  function resetForm() {
    setForm(EMPTY_FORM)
    setEditingId(null)
    setFormError('')
  }

  function editCamera(camera: Camera) {
    setEditingId(camera.id)
    setForm({
      brand: camera.brand,
      model: modelName(camera),
      pricePerDay: String(camera.pricePerDay),
      aliases: camera.aliases.join(', '),
    })
    setFormError('')
  }

  function saveCamera(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const brand = form.brand.trim()
    const shortModel = form.model.trim()
    const pricePerDay = Number(form.pricePerDay)
    const fullModel = `${brand} ${shortModel}`.trim()

    if (!brand || !shortModel) {
      setFormError('Vui lòng nhập hãng và tên model.')
      return
    }
    if (!form.pricePerDay || !Number.isSafeInteger(pricePerDay) || pricePerDay < 0) {
      setFormError('Giá thuê phải là số nguyên không âm.')
      return
    }
    if (
      cameras.some((camera) =>
        camera.id !== editingId && normalizeText(camera.model) === normalizeText(fullModel),
      )
    ) {
      setFormError('Model này đã có trong danh mục.')
      return
    }

    const aliases = [...new Set([
      fullModel,
      shortModel,
      ...form.aliases.split(/[,\n]/).map((alias) => alias.trim()).filter(Boolean),
    ])]
    const updatedCamera: Camera = {
      id: editingId ?? createCameraId(brand, shortModel),
      brand,
      model: fullModel,
      pricePerDay,
      aliases,
    }
    const updatedCameras = editingId
      ? cameras.map((camera) => camera.id === editingId ? updatedCamera : camera)
      : [...cameras, updatedCamera]

    onSave(updatedCameras)
    resetForm()
  }

  function deleteCamera(camera: Camera) {
    if (!window.confirm(`Xóa model ${camera.model} khỏi danh mục?`)) return
    onSave(cameras.filter((item) => item.id !== camera.id))
    if (editingId === camera.id) resetForm()
  }

  function restoreDefaults() {
    if (!window.confirm('Khôi phục danh sách model và giá ban đầu? Thay đổi hiện tại sẽ bị thay thế.')) return
    onRestoreDefaults()
    resetForm()
  }

  return (
    <div className="catalog-page">
      <header className="catalog-topbar">
        <a className="catalog-brand" href="#catalog" onClick={(event) => event.preventDefault()}>
          <strong>Máy Ảnh Bảo Lộc</strong>
          <span>QUẢN LÝ DANH MỤC</span>
        </a>
        <button className="catalog-button catalog-button-secondary" type="button" onClick={onBackToRental}>
          Quay lại hợp đồng
        </button>
      </header>

      <main className="catalog-main">
        <div className="catalog-intro">
          <div>
            <p className="catalog-eyebrow">CÀI ĐẶT CỬA HÀNG</p>
            <h1>Danh mục và giá thuê</h1>
            <p>Quản lý các model có thể chọn khi lập hợp đồng. Giá được tính theo ngày.</p>
          </div>
          <button className="catalog-button catalog-button-quiet" type="button" onClick={restoreDefaults}>
            Khôi phục danh sách ban đầu
          </button>
        </div>

        {storageWarning && <p className="catalog-alert" role="alert">{storageWarning}</p>}
        {formError && <p className="catalog-alert" role="alert">{formError}</p>}

        <section className="catalog-layout">
          <form className="catalog-form" onSubmit={saveCamera}>
            <div className="catalog-section-heading">
              <div>
                <span>{editingId ? 'CHỈNH SỬA' : 'THÊM MỚI'}</span>
                <h2>{editingId ? 'Cập nhật model' : 'Thêm model máy'}</h2>
              </div>
            </div>
            <label>
              Hãng
              <input
                autoComplete="off"
                value={form.brand}
                onChange={(event) => setForm({ ...form, brand: event.target.value })}
                placeholder="Ví dụ: Fuji"
              />
            </label>
            <label>
              Tên model
              <input
                autoComplete="off"
                value={form.model}
                onChange={(event) => setForm({ ...form, model: event.target.value })}
                placeholder="Ví dụ: XS10"
              />
            </label>
            <label>
              Giá thuê mỗi ngày
              <input
                inputMode="numeric"
                value={form.pricePerDay ? formatMoney(Number(form.pricePerDay)) : ''}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => setForm({
                  ...form,
                  pricePerDay: event.target.value.replace(/\D/g, ''),
                })}
                placeholder="Ví dụ: 350.000"
              />
            </label>
            <label>
              Từ khóa nhận diện (phân cách bằng dấu phẩy)
              <textarea
                value={form.aliases}
                onChange={(event) => setForm({ ...form, aliases: event.target.value })}
                placeholder="Ví dụ: X-S10, Fujifilm XS10"
              />
            </label>
            <div className="catalog-form-actions">
              <button className="catalog-button catalog-button-primary" type="submit">
                {editingId ? 'Lưu thay đổi' : 'Thêm vào danh mục'}
              </button>
              {editingId && (
                <button className="catalog-button catalog-button-secondary" type="button" onClick={resetForm}>
                  Hủy sửa
                </button>
              )}
            </div>
          </form>

          <section className="catalog-list-card" aria-label="Danh sách model máy">
            <div className="catalog-section-heading catalog-list-heading">
              <div>
                <span>{cameras.length} MODEL</span>
                <h2>Danh sách hiện tại</h2>
              </div>
              <small>Lưu tự động trên thiết bị</small>
            </div>
            {cameras.length > 0 ? (
              <ul className="catalog-items">
                {cameras.map((camera) => (
                  <li className="catalog-item" key={camera.id}>
                    <div className="catalog-item-info">
                      <span>{camera.brand}</span>
                      <strong>{camera.model}</strong>
                      <small>{formatMoney(camera.pricePerDay)} / ngày</small>
                    </div>
                    <div className="catalog-item-actions">
                      <button
                        className="catalog-button catalog-button-secondary"
                        type="button"
                        aria-label={`Sửa ${camera.model}`}
                        onClick={() => editCamera(camera)}
                      >
                        Sửa
                      </button>
                      <button
                        className="catalog-button catalog-button-danger"
                        type="button"
                        aria-label={`Xóa ${camera.model}`}
                        onClick={() => deleteCamera(camera)}
                      >
                        Xóa
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="catalog-empty">Danh mục chưa có model nào. Hãy thêm model mới.</p>
            )}
          </section>
        </section>
      </main>
    </div>
  )
}

export default CatalogPage
