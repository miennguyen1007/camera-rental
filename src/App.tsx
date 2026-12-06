import { useEffect, useState } from 'react'
import CatalogPage from './CatalogPage'
import { getDefaultCatalog, loadCatalog, saveCatalog } from './catalogStorage'
import RentalPage from './RentalPage'
import type { Camera } from './rental'

function App() {
  const [initialCatalog] = useState(loadCatalog)
  const [cameras, setCameras] = useState(initialCatalog.cameras)
  const [catalogWarning, setCatalogWarning] = useState(initialCatalog.warning)
  const [currentPage, setCurrentPage] = useState<'rental' | 'catalog'>(() =>
    window.location.hash === '#catalog' ? 'catalog' : 'rental',
  )

  useEffect(() => {
    function syncPageFromHash() {
      setCurrentPage(window.location.hash === '#catalog' ? 'catalog' : 'rental')
    }
    window.addEventListener('hashchange', syncPageFromHash)
    return () => window.removeEventListener('hashchange', syncPageFromHash)
  }, [])

  function updateCatalog(updatedCameras: Camera[]) {
    setCameras(updatedCameras)
    try {
      saveCatalog(updatedCameras)
      setCatalogWarning('')
    } catch (error) {
      console.error('Không thể lưu danh mục máy ảnh.', error)
      setCatalogWarning('Không thể lưu danh mục trên thiết bị này. Các thay đổi chỉ còn trong phiên hiện tại.')
    }
  }

  function navigateTo(page: 'rental' | 'catalog') {
    window.location.hash = page === 'catalog' ? 'catalog' : 'rental'
    setCurrentPage(page)
  }

  return (
    <>
      <div hidden={currentPage !== 'rental'}>
        <RentalPage cameras={cameras} onOpenCatalog={() => navigateTo('catalog')} />
      </div>
      <div hidden={currentPage !== 'catalog'}>
        <CatalogPage
          cameras={cameras}
          onSave={updateCatalog}
          onRestoreDefaults={() => updateCatalog(getDefaultCatalog())}
          onBackToRental={() => navigateTo('rental')}
          storageWarning={catalogWarning}
        />
      </div>
    </>
  )
}

export default App
