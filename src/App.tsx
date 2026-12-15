import { useEffect, useRef, useState } from 'react'
import { Circle, Image as KonvaImage, Layer, Line, Rect, Stage, Text, Transformer } from 'react-konva'
import Konva from 'konva'
import { get, set } from 'idb-keyval'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Circle as CircleIcon,
  Eye,
  EyeOff,
  Download,
  Grid3X3,
  ImagePlus,
  Layers3,
  Lock,
  Menu,
  Minus,
  MousePointer2,
  Plus,
  Redo2,
  Save,
  Settings,
  Shapes,
  Square,
  Trash2,
  TextCursorInput,
  Undo2,
  Unlock,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import './App.css'
import editorI18n from './i18n'
import { useTranslation } from 'react-i18next'

type LayerType = 'image' | 'text' | 'rect' | 'circle' | 'line'

type EditorLayer = {
  id: string
  type: LayerType
  name: string
  x: number
  y: number
  width?: number
  height?: number
  radius?: number
  text?: string
  fill?: string
  fontSize?: number
  opacity: number
  rotation: number
  src?: string
  visible: boolean
  locked: boolean
  scaleX?: number
  scaleY?: number
  align?: 'left' | 'center' | 'right'
  fontFamily?: string
  fontStyle?: string
  letterSpacing?: number
  lineHeight?: number
  stroke?: string
  strokeWidth?: number
  shadowBlur?: number
  brightness?: number
  contrast?: number
  saturation?: number
  blur?: number
  cropX?: number
  cropY?: number
  cropWidth?: number
  cropHeight?: number
  fontData?: string
}

type LocalFont = {
  family: string
  fullName: string
}

declare global {
  interface Window {
    queryLocalFonts?: () => Promise<LocalFont[]>
  }
}

type ProjectState = {
  name: string
  width: number
  height: number
  backgroundColor?: string | null
  layers: EditorLayer[]
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const aspectRatio = (width: number, height: number) => {
  const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a
  const divisor = gcd(width, height)
  return `${width / divisor}:${height / divisor}`
}

function App() {
  const { t, i18n } = useTranslation()
  const stageRef = useRef<Konva.Stage>(null)
  const transformerRef = useRef<Konva.Transformer>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const fontRef = useRef<HTMLInputElement>(null)
  const layerPanelRef = useRef<HTMLDivElement>(null)
  const [projectName, setProjectName] = useState(t('untitledProject'))
  const [canvasWidth, setCanvasWidth] = useState(760)
  const [canvasHeight, setCanvasHeight] = useState(560)
  const [backgroundColor, setBackgroundColor] = useState<string | null>('#ffffff')
  const [layers, setLayers] = useState<EditorLayer[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(82)
  const [history, setHistory] = useState<EditorLayer[][]>([])
  const [future, setFuture] = useState<EditorLayer[][]>([])
  const [saved, setSaved] = useState(true)
  const [ready, setReady] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [exportFormat, setExportFormat] = useState<'png' | 'jpeg' | 'webp' | 'svg'>('png')
  const [exportResolution, setExportResolution] = useState<'original' | '1080p' | '2k' | '4k' | 'custom'>('original')
  const [exportWidth, setExportWidth] = useState(760)
  const [exportHeight, setExportHeight] = useState(560)
  const [exportQuality, setExportQuality] = useState(80)
  const [downloadOpen, setDownloadOpen] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [isDraggingFiles, setIsDraggingFiles] = useState(false)
  const [localFonts, setLocalFonts] = useState<string[]>([])
  const [fontError, setFontError] = useState('')
  const [fileError, setFileError] = useState('')
  const [exportError, setExportError] = useState('')
  const [copySuccess, setCopySuccess] = useState(false)
  const [replaceImageId, setReplaceImageId] = useState<string | null>(null)
  const shortcutActionsRef = useRef({
    undo: () => {},
    redo: () => {},
    deleteSelected: () => {},
  })

  const changeLanguage = (language: 'en' | 'si') => {
    void i18n.changeLanguage(language)
    localStorage.setItem('editor-language', language)
    document.documentElement.lang = language
  }

  useEffect(() => {
    void get<ProjectState>('active-project').then((project) => {
      if (project) {
        setProjectName(project.name)
        setCanvasWidth(project.width || 760)
        setCanvasHeight(project.height || 560)
        setExportWidth(project.width || 760)
        setExportHeight(project.height || 560)
        setBackgroundColor(project.backgroundColor === undefined ? '#ffffff' : project.backgroundColor)
        setLayers(project.layers)
        for (const layer of project.layers) {
          if (layer.fontData && layer.fontFamily) {
            const fontFace = new FontFace(layer.fontFamily, `url(${layer.fontData})`)
            void fontFace.load()
              .then((loadedFont) => document.fonts.add(loadedFont))
              .catch((error: unknown) => setFontError(error instanceof Error ? error.message : editorI18n.t('fontLoadError')))
          }
        }
      }
      setReady(true)
    }).catch((error: unknown) => {
      setFileError(error instanceof Error ? error.message : editorI18n.t('loadProjectError'))
      setReady(true)
    })
  }, [])

  useEffect(() => {
    if (!ready) return
    setSaved(false)
    const timeout = window.setTimeout(() => {
      void set('active-project', {
        name: projectName,
        width: canvasWidth,
        height: canvasHeight,
        backgroundColor,
        layers,
      }).then(() => setSaved(true)).catch((error: unknown) => {
        setSaved(false)
        setFileError(error instanceof Error ? error.message : editorI18n.t('saveError'))
      })
    }, 500)
    return () => window.clearTimeout(timeout)
  }, [layers, projectName, ready, canvasWidth, canvasHeight, backgroundColor])

  useEffect(() => {
    if (!stageRef.current || !selectedId || layers.find((layer) => layer.id === selectedId)?.locked) {
      transformerRef.current?.nodes([])
      return
    }
    const node = stageRef.current.findOne(`#${selectedId}`)
    transformerRef.current?.nodes(node ? [node] : [])
  }, [selectedId, layers])

  const commit = (updater: (current: EditorLayer[]) => EditorLayer[]) => {
    setHistory((previous) => [...previous.slice(-49), layers])
    setFuture([])
    setLayers(updater)
  }

  const undo = () => {
    if (!history.length) return
    const previous = history[history.length - 1]
    setFuture((items) => [layers, ...items])
    setHistory((items) => items.slice(0, -1))
    setLayers(previous)
  }

  const redo = () => {
    if (!future.length) return
    const next = future[0]
    setHistory((items) => [...items, layers])
    setFuture((items) => items.slice(1))
    setLayers(next)
  }

  const updateSelected = (patch: Partial<EditorLayer>) => {
    if (!selectedId) return
    commit((current) =>
      current.map((layer) => (layer.id === selectedId ? { ...layer, ...patch } : layer)),
    )
  }

  const addText = () => {
    const layer: EditorLayer = {
      id: uid(),
      type: 'text',
      name: `${t('textPrefix')} ${layers.length + 1}`,
      x: canvasWidth / 2 - 110,
      y: canvasHeight / 2 - 30,
      text: t('sampleText'),
      fill: '#24242e',
      fontSize: 48,
      opacity: 1,
      rotation: 0,
      visible: true,
      locked: false,
      brightness: 0,
      contrast: 0,
      saturation: 0,
      blur: 0,
      align: 'center',
      fontFamily: 'Noto Sans Sinhala',
      fontStyle: 'normal',
      letterSpacing: 0,
      lineHeight: 1.2,
      strokeWidth: 0,
      shadowBlur: 0,
    }
    commit((current) => [...current, layer])
    setSelectedId(layer.id)
    setUploadOpen(true)
  }

  const addRect = () => {
    const layer: EditorLayer = {
      id: uid(),
      type: 'rect',
      name: `${t('shapePrefix')} ${layers.length + 1}`,
      x: canvasWidth / 2 - 140,
      y: canvasHeight / 2 - 90,
      width: 280,
      height: 180,
      fill: '#6d5dfc',
      opacity: 1,
      rotation: 0,
      visible: true,
      locked: false,
    }
    commit((current) => [...current, layer])
    setSelectedId(layer.id)
    setUploadOpen(true)
  }

  const addCircle = () => {
    const layer: EditorLayer = {
      id: uid(),
      type: 'circle',
      name: `${t('circlePrefix')} ${layers.length + 1}`,
      x: canvasWidth / 2,
      y: canvasHeight / 2,
      radius: 90,
      fill: '#ff5c93',
      opacity: 1,
      rotation: 0,
      visible: true,
      locked: false,
    }
    commit((current) => [...current, layer])
    setSelectedId(layer.id)
    setUploadOpen(true)
  }

  const addLine = () => {
    const layer: EditorLayer = {
      id: uid(),
      type: 'line',
      name: `${t('line')} ${layers.length + 1}`,
      x: canvasWidth / 2 - 110,
      y: canvasHeight / 2,
      width: 220,
      fill: '#24242e',
      opacity: 1,
      rotation: 0,
      visible: true,
      locked: false,
    }
    commit((current) => [...current, layer])
    setSelectedId(layer.id)
    setUploadOpen(true)
  }

  const importImage = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files?.length) {
      loadImageFiles(Array.from(event.target.files), replaceImageId)
    } else {
      setReplaceImageId(null)
    }
    event.target.value = ''
  }

  const loadImageFiles = (files: File[], targetId: string | null = null) => {
    const images = files.filter((file) => file.type.startsWith('image/'))
    if (!images.length) {
      setFileError(t('imageLoadError'))
      return
    }
    setFileError('')
    const filesToLoad = targetId ? images.slice(0, 1) : images
    filesToLoad.forEach((file, index) => {
    const reader = new FileReader()
    reader.onload = () => {
      const src = String(reader.result)
      const image = new window.Image()
      image.onload = () => {
        setFileError('')
        const scale = Math.min(620 / image.width, 420 / image.height, 1)
        const currentTarget = targetId && index === 0 ? layers.find((layer) => layer.id === targetId) : undefined
        if (currentTarget) {
          const currentScaleX = currentTarget.scaleX || 1
          const currentScaleY = currentTarget.scaleY || 1
          const currentWidth = (currentTarget.cropWidth || currentTarget.width || 1) * Math.abs(currentScaleX)
          const currentHeight = (currentTarget.cropHeight || currentTarget.height || 1) * Math.abs(currentScaleY)
          const replacementScale = Math.min(currentWidth / image.width, currentHeight / image.height)
          const centerX = currentTarget.x + currentWidth * Math.sign(currentScaleX) / 2
          const centerY = currentTarget.y + currentHeight * Math.sign(currentScaleY) / 2
          const nextScaleX = replacementScale * Math.sign(currentScaleX)
          const nextScaleY = replacementScale * Math.sign(currentScaleY)
          const replacement: EditorLayer = {
            ...currentTarget,
            name: file.name,
            src,
            width: image.width,
            height: image.height,
            cropX: undefined,
            cropY: undefined,
            cropWidth: undefined,
            cropHeight: undefined,
            x: centerX - image.width * nextScaleX / 2,
            y: centerY - image.height * nextScaleY / 2,
            scaleX: nextScaleX,
            scaleY: nextScaleY,
            brightness: 0,
            contrast: 0,
            saturation: 0,
            blur: 0,
          }
          commit((current) => current.map((layer) => layer.id === targetId ? replacement : layer))
          setSelectedId(targetId)
          setUploadOpen(true)
          return
        }
        const layer: EditorLayer = {
          id: uid(),
          type: 'image',
          name: file.name,
          x: (canvasWidth - image.width * scale) / 2,
          y: (canvasHeight - image.height * scale) / 2,
          width: image.width,
          height: image.height,
          scaleX: scale,
          scaleY: scale,
          opacity: 1,
          rotation: 0,
          src,
          visible: true,
          locked: false,
        }
        commit((current) => [...current, layer])
        setSelectedId(layer.id)
        setUploadOpen(true)
      }
      image.onerror = () => setFileError(t('imageLoadError'))
      image.src = src
    }
    reader.onerror = () => setFileError(t('imageReadError'))
    reader.readAsDataURL(file)
    })
    if (targetId) setReplaceImageId(null)
  }

  const importFont = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const family = file.name.replace(/\.[^.]+$/, '')
    try {
      const fontData = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error(t('fontReadError')))
        reader.readAsDataURL(file)
      })
      const fontFace = new FontFace(family, `url(${fontData})`)
      await fontFace.load()
      document.fonts.add(fontFace)
      setFontError('')
      setLocalFonts((current) => [...new Set([...current, family])])
      if (selected?.type === 'text') {
        commit((current) =>
          current.map((layer) =>
            layer.id === selectedId ? { ...layer, fontFamily: family, fontData } : layer,
          ),
        )
      }
    } catch (error) {
      setFontError(error instanceof Error ? error.message : t('fontLoadError'))
    } finally {
      event.target.value = ''
    }
  }

  const loadSystemFonts = async () => {
    setFontError('')
    if (!window.queryLocalFonts) {
      setFontError(t('systemFontsUnsupported'))
      return
    }
    try {
      const fonts = await window.queryLocalFonts()
      const families = [...new Set(fonts.map((font) => font.family))].sort((a, b) => a.localeCompare(b))
      setLocalFonts(families)
    } catch (error) {
      setFontError(error instanceof Error ? error.message : t('systemFontError'))
    }
  }

  const setCanvasPreset = (width: number, height: number) => {
    setCanvasWidth(width)
    setCanvasHeight(height)
    if (exportResolution === 'original') {
      setExportWidth(width)
      setExportHeight(height)
    } else if (exportResolution !== 'custom') {
      const longestEdge = exportResolution === '1080p' ? 1920 : exportResolution === '2k' ? 2560 : 3840
      const ratio = longestEdge / Math.max(width, height)
      setExportWidth(Math.round(width * ratio))
      setExportHeight(Math.round(height * ratio))
    }
  }

  const setResolution = (resolution: typeof exportResolution) => {
    setExportResolution(resolution)
    if (resolution === 'original') {
      setExportWidth(canvasWidth)
      setExportHeight(canvasHeight)
    } else if (resolution !== 'custom') {
      const longestEdge = resolution === '1080p' ? 1920 : resolution === '2k' ? 2560 : 3840
      const ratio = longestEdge / Math.max(canvasWidth, canvasHeight)
      setExportWidth(Math.round(canvasWidth * ratio))
      setExportHeight(Math.round(canvasHeight * ratio))
    }
  }

  const cropImageToSquare = () => {
    if (!selected || selected.type !== 'image' || !selected.width || !selected.height) return
    const sourceWidth = selected.cropWidth || selected.width
    const sourceHeight = selected.cropHeight || selected.height
    const size = Math.min(sourceWidth, sourceHeight)
    const cropX = (selected.cropX || 0) + (sourceWidth - size) / 2
    const cropY = (selected.cropY || 0) + (sourceHeight - size) / 2
    const scaleX = selected.scaleX || 1
    const scaleY = selected.scaleY || 1
    const centerX = selected.x + sourceWidth * scaleX / 2
    const centerY = selected.y + sourceHeight * scaleY / 2
    updateSelected({
      cropX,
      cropY,
      cropWidth: size,
      cropHeight: size,
      x: centerX - size * scaleX / 2,
      y: centerY - size * scaleY / 2,
    })
  }

  const resetImageCrop = () => {
    if (!selected || selected.type !== 'image' || !selected.width || !selected.height) return
    const currentWidth = selected.cropWidth || selected.width
    const currentHeight = selected.cropHeight || selected.height
    const scaleX = selected.scaleX || 1
    const scaleY = selected.scaleY || 1
    const centerX = selected.x + currentWidth * scaleX / 2
    const centerY = selected.y + currentHeight * scaleY / 2
    updateSelected({
      cropX: 0,
      cropY: 0,
      cropWidth: selected.width,
      cropHeight: selected.height,
      x: centerX - selected.width * scaleX / 2,
      y: centerY - selected.height * scaleY / 2,
    })
  }

  const duplicateSelected = () => {
    if (!selected) return
    const duplicate = { ...selected, id: uid(), name: `${selected.name} copy`, x: selected.x + 24, y: selected.y + 24 }
    commit((current) => [...current, duplicate])
    setSelectedId(duplicate.id)
  }

  const moveSelected = (direction: 'up' | 'down') => {
    if (!selectedId) return
    commit((current) => {
      const index = current.findIndex((layer) => layer.id === selectedId)
      if (index < 0) return current
      const target = direction === 'up' ? index + 1 : index - 1
      if (target < 0 || target >= current.length) return current
      const next = [...current]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  const selectLayer = (id: string) => {
    setSelectedId(id)
  }

  const onNodeChange = (id: string, node: Konva.Node) => {
    commit((current) =>
      current.map((layer) =>
        layer.id === id
          ? {
              ...layer,
              x: node.x(),
              y: node.y(),
              rotation: node.rotation(),
              scaleX: node.scaleX(),
              scaleY: node.scaleY(),
            }
          : layer,
      ),
    )
  }

  const getExportCanvas = async () => {
    if (!stageRef.current) return
    if (exportWidth * exportHeight > 40_000_000) throw new Error(t('maxExportResolution'))
    const transformer = transformerRef.current
    transformer?.visible(false)
    stageRef.current.draw()
    try {
      const source = stageRef.current.toCanvas({ pixelRatio: 1 })
      const canvas = document.createElement('canvas')
      canvas.width = exportWidth
      canvas.height = exportHeight
      const context = canvas.getContext('2d')
      if (!context) throw new Error(t('exportError'))
      if (exportFormat === 'jpeg') {
        context.fillStyle = '#ffffff'
        context.fillRect(0, 0, canvas.width, canvas.height)
      }
      context.drawImage(source, 0, 0, canvas.width, canvas.height)
      return canvas
    } finally {
      transformer?.visible(true)
      stageRef.current?.draw()
    }
  }

  const exportImage = async (copy = false) => {
    setExportError('')
    setCopySuccess(false)
    try {
      if (exportFormat === 'svg' && !copy) {
        const canvas = await getExportCanvas()
        if (!canvas) return
        const png = canvas.toDataURL('image/png')
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${exportWidth}" height="${exportHeight}" viewBox="0 0 ${exportWidth} ${exportHeight}"><image width="${exportWidth}" height="${exportHeight}" href="${png}"/></svg>`
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.download = `${projectName || 'design'}.svg`
        link.href = url
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        return
      }
      const canvas = await getExportCanvas()
      if (!canvas) return
      if (copy) {
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
          throw new Error(t('clipboardUnsupported'))
        }
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((result) => result ? resolve(result) : reject(new Error(t('exportError'))), 'image/png')
        })
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
        setCopySuccess(true)
        return
      }
      const mime = exportFormat === 'jpeg' ? 'image/jpeg' : exportFormat === 'webp' ? 'image/webp' : 'image/png'
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => result ? resolve(result) : reject(new Error(t('exportError'))), mime, exportQuality / 100)
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.download = `${projectName || 'design'}.${exportFormat === 'jpeg' ? 'jpg' : exportFormat}`
      link.href = url
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      setExportError(error instanceof Error ? error.message : t('exportError'))
    }
  }

  const deleteSelected = () => {
    if (!selectedId) return
    commit((current) => current.filter((layer) => layer.id !== selectedId))
    setSelectedId(null)
  }

  const saveProject = async () => {
    setSaved(false)
    setFileError('')
    try {
      await set('active-project', {
        name: projectName,
        width: canvasWidth,
        height: canvasHeight,
        backgroundColor,
        layers,
      })
      setSaved(true)
    } catch (error) {
      setFileError(error instanceof Error ? error.message : t('saveError'))
    }
  }

  useEffect(() => {
    shortcutActionsRef.current = { undo, redo, deleteSelected }
  })

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      if (target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable="true"]')) return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) shortcutActionsRef.current.redo()
        else shortcutActionsRef.current.undo()
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        shortcutActionsRef.current.redo()
      } else if (event.key === 'Delete') {
        event.preventDefault()
        shortcutActionsRef.current.deleteSelected()
      } else if (event.key === 'Escape') {
        setSelectedId(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const selected = layers.find((layer) => layer.id === selectedId)

  return (
    <div className="editor-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><Shapes size={18} /></div>
          <span>{t('brand')}</span>
        </div>
        <button className="icon-button mobile-menu" title={t('menu')}><Menu size={19} /></button>
        <input
          className="project-name"
          value={projectName}
          onChange={(event) => setProjectName(event.target.value)}
          aria-label={t('projectName')}
        />
        <div className="save-state">
          <span className={saved ? 'saved-dot' : 'saving-dot'} />
          {saved ? t('saved') : t('saving')}
        </div>
        <div className="top-actions">
          <button className="icon-button" onClick={() => setSettingsOpen(true)} title={t('settings')}>
            <Settings size={18} />
          </button>
          <button className="icon-button" title={t('save')} onClick={() => void saveProject()}>
            <Save size={18} />
          </button>
        </div>
      </header>

      {settingsOpen && (
        <div className="settings-backdrop" onMouseDown={() => setSettingsOpen(false)}>
          <div className="settings-dialog" onMouseDown={(event) => event.stopPropagation()}>
            <div className="settings-header">
              <div>
                <b>{t('settings')}</b>
                <span>{t('settingsDescription')}</span>
              </div>
              <button className="icon-button" onClick={() => setSettingsOpen(false)}>×</button>
            </div>
            <label className="settings-field">
              <span>{t('language')}</span>
              <select
                value={i18n.language === 'si' ? 'si' : 'en'}
                onChange={(event) => changeLanguage(event.target.value as 'en' | 'si')}
              >
                <option value="en">English</option>
                <option value="si">සිංහල</option>
              </select>
            </label>
          </div>
        </div>
      )}

      {downloadOpen && (
        <div className="download-backdrop" onMouseDown={() => setDownloadOpen(false)}>
          <section className="download-dialog" role="dialog" aria-modal="true" aria-labelledby="download-title" onMouseDown={(event) => event.stopPropagation()}>
            <header>
              <div><h2 id="download-title">{t('download')}</h2><span>{t('downloadDescription')}</span></div>
              <button className="icon-button" aria-label={t('close')} onClick={() => setDownloadOpen(false)}>×</button>
            </header>
            <label className="download-field">
              <span>{t('resolution')}</span>
              <select value={exportResolution} onChange={(event) => setResolution(event.target.value as typeof exportResolution)}>
                <option value="original">{t('original')}</option>
                <option value="1080p">1080P</option>
                <option value="2k">2K</option>
                <option value="4k">4K</option>
                <option value="custom">{t('custom')}</option>
              </select>
            </label>
            {exportResolution === 'custom' && (
              <div className="custom-dimensions">
                <label><span>{t('width')}</span><input type="number" min="1" max="12000" value={exportWidth} onChange={(event) => setExportWidth(Math.max(1, Math.min(12000, Number(event.target.value))))} /></label>
                <span>×</span>
                <label><span>{t('height')}</span><input type="number" min="1" max="12000" value={exportHeight} onChange={(event) => setExportHeight(Math.max(1, Math.min(12000, Number(event.target.value))))} /></label>
              </div>
            )}
            <div className="pixel-dimensions">
              <span>{t('imageSize')}</span>
              <b>{exportWidth.toLocaleString()} × {exportHeight.toLocaleString()} px</b>
            </div>
            <label className="download-field">
              <span>{t('format')}</span>
              <select value={exportFormat} onChange={(event) => setExportFormat(event.target.value as typeof exportFormat)}>
                <option value="png">PNG</option>
                <option value="jpeg">JPEG</option>
                <option value="webp">WebP</option>
                <option value="svg">SVG</option>
              </select>
            </label>
            {exportFormat === 'svg' && <p className="format-hint">{t('svgRasterNote')}</p>}
            <label className="quality-field">
              <span>{t('quality')} <b>{exportQuality}%</b></span>
              <input type="range" min="10" max="100" step="1" value={exportQuality} disabled={exportFormat === 'png' || exportFormat === 'svg'} onChange={(event) => setExportQuality(Number(event.target.value))} />
              <small>{t('qualityHint')}</small>
            </label>
            {exportError && <p className="editor-error">{exportError}</p>}
            {copySuccess && <p className="copy-success">{t('copiedImage')}</p>}
            <div className="download-buttons">
              <button className="export-button" onClick={() => void exportImage()}><Download size={16} /> {t('download')}</button>
              <button className="copy-image-button" onClick={() => void exportImage(true)}>{t('copyImage')}</button>
            </div>
          </section>
        </div>
      )}

      <nav className="modebar">
        <button className="mode-photo active"><Grid3X3 size={16} /> {t('photo')}</button>
        <select
          className="top-canvas-preset"
          aria-label={t('canvasSize')}
          value={`${canvasWidth}x${canvasHeight}`}
          onChange={(event) => {
            const [width, height] = event.target.value.split('x').map(Number)
            setCanvasPreset(width, height)
          }}
        >
          <option value="760x560">{t('canvasOriginal')}</option>
          <option value="1080x1080">{t('canvasSquare')}</option>
          <option value="1080x1350">{t('canvasPortrait')}</option>
          <option value="1080x1920">{t('canvasStory')}</option>
          <option value="1920x1080">{t('canvasLandscape')}</option>
        </select>
        <span className="canvas-dimensions" title={t('aspectRatio')}>
          {canvasWidth} × {canvasHeight} px <small>{aspectRatio(canvasWidth, canvasHeight)}</small>
        </span>
        <div className="toolbar-divider" />
        <button className="icon-button" onClick={undo} disabled={!history.length} title={t('undo')}><Undo2 size={17} /></button>
        <button className="icon-button" onClick={redo} disabled={!future.length} title={t('redo')}><Redo2 size={17} /></button>
        <div className="toolbar-divider" />
        <button className="toolbar-action" onClick={() => { setUploadOpen(true); setReplaceImageId(null); fileRef.current?.click() }}><Plus size={15} /> {t('addPhoto')}</button>
        <button className="toolbar-action" onClick={addText}><Plus size={15} /> {t('addText')}</button>
        <button className="toolbar-download" onClick={() => setDownloadOpen(true)}><Download size={16} /> {t('download')}</button>
        <div className="language-switch">
          <button className={i18n.language === 'si' ? 'active' : ''} onClick={() => changeLanguage('si')}>සිං</button>
          <button className={i18n.language === 'en' ? 'active' : ''} onClick={() => changeLanguage('en')}>EN</button>
        </div>
      </nav>

      <main className={`workspace ${uploadOpen ? 'upload-open' : ''}`}>
        <aside className="toolrail">
          <button className="tool" title={t('select')}><MousePointer2 size={20} /><span>{t('select')}</span></button>
          <button className={`tool ${uploadOpen ? 'active' : ''}`} title={t('upload')} onClick={() => setUploadOpen((open) => !open)}>
            <Upload size={20} /><span>{t('upload')}</span>
          </button>
          <button className="tool" title={t('text')} onClick={addText}><TextCursorInput size={20} /><span>{t('text')}</span></button>
          <button className="tool" title={t('shapes')} onClick={addRect}><Shapes size={20} /><span>{t('shapes')}</span></button>
          <button className={`tool ${uploadOpen ? 'active' : ''}`} title={t('layers')} onClick={() => setUploadOpen(true)}><Layers3 size={20} /><span>{t('layers')}</span></button>
          <input ref={fileRef} className="hidden" type="file" accept="image/*" multiple onChange={importImage} />
        </aside>

        <section className="canvas-area">
          <div className="canvas-toolbar">
            <button className="icon-button" title={t('zoomOut')} onClick={() => setZoom((value) => Math.max(25, value - 10))}><ZoomOut size={17} /></button>
            <span>{zoom}%</span>
            <button className="icon-button" title={t('zoomIn')} onClick={() => setZoom((value) => Math.min(150, value + 10))}><ZoomIn size={17} /></button>
            <div className="canvas-color-control" title={t('canvasBackground')}>
              <span>BG</span>
              <input type="color" aria-label={t('canvasBackground')} value={backgroundColor || '#ffffff'} onChange={(event) => setBackgroundColor(event.target.value)} />
              <button type="button" className={`transparent-toggle ${backgroundColor === null ? 'active' : ''}`} title={t('transparentBackground')} onClick={() => setBackgroundColor((color) => color === null ? '#ffffff' : null)}>
                <EyeOff size={14} />
              </button>
            </div>
          </div>
          <div className="canvas-scroll">
            <div
              className={`canvas-frame ${backgroundColor === null ? 'canvas-transparent' : ''}`}
              style={{
                width: canvasWidth,
                height: canvasHeight,
                transform: `scale(${zoom / 100})`,
              }}
            >
              <Stage
                ref={stageRef}
                width={canvasWidth}
                height={canvasHeight}
                onMouseDown={(event) => {
                  if (event.target === event.target.getStage()) setSelectedId(null)
                }}
              >
                <Layer>
                  {backgroundColor && (
                    <Rect
                      width={canvasWidth}
                      height={canvasHeight}
                      fill={backgroundColor}
                      onClick={() => setSelectedId(null)}
                      onTap={() => setSelectedId(null)}
                    />
                  )}
                  {layers.map((layer) => {
                    if (!layer.visible) return null
                    if (layer.type === 'text') {
                      return (
                        <Text
                          key={layer.id}
                          id={layer.id}
                          name={layer.name}
                          text={layer.text}
                          x={layer.x}
                          y={layer.y}
                          fill={layer.fill}
                          fontSize={layer.fontSize}
                          fontFamily={layer.fontFamily || 'Noto Sans Sinhala'}
                          fontStyle={layer.fontStyle || 'normal'}
                          letterSpacing={layer.letterSpacing || 0}
                          lineHeight={layer.lineHeight || 1.2}
                          stroke={layer.stroke}
                          strokeWidth={layer.strokeWidth || 0}
                          shadowColor={layer.shadowBlur ? '#000000' : undefined}
                          shadowBlur={layer.shadowBlur || 0}
                          shadowOffsetX={layer.shadowBlur ? 3 : 0}
                          shadowOffsetY={layer.shadowBlur ? 3 : 0}
                          opacity={layer.opacity}
                          rotation={layer.rotation}
                          scaleX={layer.scaleX}
                          scaleY={layer.scaleY}
                          align={layer.align}
                          width={260}
                          draggable={!layer.locked}
                          onClick={() => selectLayer(layer.id)}
                          onTap={() => selectLayer(layer.id)}
                          onDragEnd={(event) => onNodeChange(layer.id, event.target)}
                          onTransformEnd={(event) => onNodeChange(layer.id, event.target)}
                        />
                      )
                    }
                    if (layer.type === 'rect') {
                      return (
                        <Rect
                          key={layer.id}
                          id={layer.id}
                          name={layer.name}
                          x={layer.x}
                          y={layer.y}
                          width={layer.width}
                          height={layer.height}
                          fill={layer.fill}
                          cornerRadius={18}
                          opacity={layer.opacity}
                          rotation={layer.rotation}
                          scaleX={layer.scaleX}
                          scaleY={layer.scaleY}
                          draggable={!layer.locked}
                          onClick={() => selectLayer(layer.id)}
                          onTap={() => selectLayer(layer.id)}
                          onDragEnd={(event) => onNodeChange(layer.id, event.target)}
                          onTransformEnd={(event) => onNodeChange(layer.id, event.target)}
                        />
                      )
                    }
                    if (layer.type === 'line') {
                      return (
                        <Line
                          key={layer.id}
                          id={layer.id}
                          name={layer.name}
                          x={layer.x}
                          y={layer.y}
                          points={[0, 0, layer.width || 220, 0]}
                          stroke={layer.fill}
                          strokeWidth={8}
                          lineCap="round"
                          opacity={layer.opacity}
                          rotation={layer.rotation}
                          scaleX={layer.scaleX}
                          scaleY={layer.scaleY}
                          draggable={!layer.locked}
                          onClick={() => selectLayer(layer.id)}
                          onTap={() => selectLayer(layer.id)}
                          onDragEnd={(event) => onNodeChange(layer.id, event.target)}
                          onTransformEnd={(event) => onNodeChange(layer.id, event.target)}
                        />
                      )
                    }
                    if (layer.type === 'circle') {
                      return (
                        <Circle
                          key={layer.id}
                          id={layer.id}
                          name={layer.name}
                          x={layer.x}
                          y={layer.y}
                          radius={layer.radius}
                          fill={layer.fill}
                          opacity={layer.opacity}
                          rotation={layer.rotation}
                          scaleX={layer.scaleX}
                          scaleY={layer.scaleY}
                          draggable={!layer.locked}
                          onClick={() => selectLayer(layer.id)}
                          onTap={() => selectLayer(layer.id)}
                          onDragEnd={(event) => onNodeChange(layer.id, event.target)}
                          onTransformEnd={(event) => onNodeChange(layer.id, event.target)}
                        />
                      )
                    }
                    if (layer.type === 'image' && layer.src) {
                      return (
                        <ImportedImage
                          key={layer.id}
                          layer={layer}
                          onSelect={() => selectLayer(layer.id)}
                          onNodeChange={(node) => onNodeChange(layer.id, node)}
                        />
                      )
                    }
                    return null
                  })}
                  {selectedId && <Transformer ref={transformerRef} rotateEnabled={!selected?.locked} />}
                </Layer>
              </Stage>
            </div>
          </div>

        </section>

        <aside className={`inspector upload-drawer ${uploadOpen ? 'open' : ''}`}>
          <div className="upload-drawer-header">
            <div><b>{t('uploadAndLayers')}</b><span>{t('manageAssets')}</span></div>
            <button className="icon-button" aria-label={t('close')} onClick={() => setUploadOpen(false)}>×</button>
          </div>
          <button
            className={`upload-dropzone ${isDraggingFiles ? 'dragging' : ''}`}
            onClick={() => { setReplaceImageId(null); fileRef.current?.click() }}
            onDragOver={(event) => { event.preventDefault(); setIsDraggingFiles(true) }}
            onDragLeave={() => setIsDraggingFiles(false)}
            onDrop={(event) => {
              event.preventDefault()
              setIsDraggingFiles(false)
              loadImageFiles(Array.from(event.dataTransfer.files))
            }}
          >
            <ImagePlus size={24} />
            <b>{t('uploadPhotos')}</b>
            <span>{t('dragDropPhotos')}</span>
          </button>
          {fileError && <p className="editor-error">{fileError}</p>}
          <div className="layer-panel" ref={layerPanelRef}>
            <div className="drawer-section-title"><b>{t('layers')}</b><span>{layers.length}</span></div>
            {[...layers].reverse().map((layer) => (
              <div key={layer.id} className={`layer-row ${selectedId === layer.id ? 'active' : ''}`}>
                <button className="layer-select" title={layer.name} onClick={() => setSelectedId(layer.id)}>
                  <span className="layer-thumbnail">
                    {layer.type === 'image' && layer.src
                      ? <img src={layer.src} alt="" />
                      : layer.type === 'text'
                        ? <span className="text-thumbnail">{layer.text?.slice(0, 2) || 'T'}</span>
                        : <span className="shape-thumbnail" style={{ backgroundColor: layer.fill || '#aaa' }}>{layer.type === 'line' ? '━' : ''}</span>}
                  </span>
                  <span className="layer-name">{layer.name}<small>{layer.type === 'rect' ? t('rectangle') : t(layer.type)}</small></span>
                </button>
                <div className="layer-row-actions">
                  <button type="button" aria-label={layer.visible ? t('hide') : t('show')} title={layer.visible ? t('hide') : t('show')} onClick={() => commit((current) => current.map((item) => item.id === layer.id ? { ...item, visible: !item.visible } : item))}>
                    {layer.visible ? <Eye size={15} /> : <EyeOff size={15} />}
                  </button>
                  <button type="button" aria-label={layer.locked ? t('unlock') : t('lock')} title={layer.locked ? t('unlock') : t('lock')} onClick={() => commit((current) => current.map((item) => item.id === layer.id ? { ...item, locked: !item.locked } : item))}>
                    {layer.locked ? <Lock size={15} /> : <Unlock size={15} />}
                  </button>
                  <button type="button" className="delete-layer" aria-label={t('deleteLayer')} title={t('deleteLayer')} onClick={() => {
                    commit((current) => current.filter((item) => item.id !== layer.id))
                    if (selectedId === layer.id) setSelectedId(null)
                  }}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
            {!layers.length && <div className="empty-layers">{t('noLayersYet')}</div>}
          </div>
          <div className="quick-add">
            <b>{t('quickAdd')}</b>
            <button onClick={() => { setReplaceImageId(null); fileRef.current?.click() }}><ImagePlus size={18} /><span>{t('addPhoto')}</span></button>
            <button onClick={addText}><TextCursorInput size={18} /><span>{t('addText')}</span></button>
            <button onClick={addRect}><Square size={18} /><span>{t('rectangle')}</span></button>
            <button onClick={addCircle}><CircleIcon size={18} /><span>{t('circle')}</span></button>
            <button onClick={addLine}><Minus size={18} /><span>{t('line')}</span></button>
          </div>
          {selected ? (
            <div className="properties">
              <div className="property-title">
                <input
                  aria-label={t('layerName')}
                  value={selected.name}
                  onChange={(event) => updateSelected({ name: event.target.value })}
                />
                <div className="property-actions">
                  <button onClick={duplicateSelected}>{t('duplicate')}</button>
                  <button onClick={deleteSelected}>{t('delete')}</button>
                </div>
              </div>
              <div className="layer-actions">
                <button onClick={() => moveSelected('up')}>{t('moveUp')}</button>
                <button onClick={() => moveSelected('down')}>{t('moveDown')}</button>
                <button onClick={() => updateSelected({ scaleX: (selected.scaleX || 1) * -1 })}>{t('flipHorizontal')}</button>
                <button onClick={() => updateSelected({ scaleY: (selected.scaleY || 1) * -1 })}>{t('flipVertical')}</button>
                <button
                  onClick={() => updateSelected({ visible: !selected.visible })}
                >
                  {selected.visible ? t('hide') : t('show')}
                </button>
                <button
                  onClick={() => updateSelected({ locked: !selected.locked })}
                >
                  {selected.locked ? t('unlock') : t('lock')}
                </button>
              </div>
              {selected.type === 'text' && (
                <>
                  <label>
                    <span>{t('text')}</span>
                    <textarea value={selected.text} onChange={(event) => updateSelected({ text: event.target.value })} />
                  </label>
                  <label>
                    <span>{t('font')}</span>
                    <select
                      value={selected.fontFamily || 'Noto Sans Sinhala'}
                      onChange={(event) => updateSelected({ fontFamily: event.target.value })}
                    >
                      <option value="Noto Sans Sinhala">Noto Sans Sinhala</option>
                      <option value="Arial">Arial</option>
                      <option value="Georgia">Georgia</option>
                      <option value="Times New Roman">Times New Roman</option>
                      <option value="Verdana">Verdana</option>
                      {[...new Set([
                        ...localFonts,
                        ...layers.filter((layer) => layer.fontData).map((layer) => layer.fontFamily || ''),
                        selected.fontFamily || '',
                      ])].filter((family) => family && !['Noto Sans Sinhala', 'Arial', 'Georgia', 'Times New Roman', 'Verdana'].includes(family)).map((family) => (
                        <option key={family} value={family}>{family}</option>
                      ))}
                    </select>
                  </label>
                  <div className="font-upload-row">
                    <button onClick={() => fontRef.current?.click()}>{t('uploadFont')}</button>
                    <button onClick={loadSystemFonts}>{t('loadSystemFonts')}</button>
                    <input ref={fontRef} className="hidden" type="file" accept=".ttf,.otf,.woff,.woff2" onChange={importFont} />
                  </div>
                  {fontError && <p className="editor-error">{fontError}</p>}
                  <label>
                    <span>{t('fontSize')}</span>
                    <input type="range" min="12" max="120" value={selected.fontSize} onChange={(event) => updateSelected({ fontSize: Number(event.target.value) })} />
                  </label>
                  <label>
                    <span>{t('letterSpacing')}</span>
                    <input type="range" min="-5" max="20" value={selected.letterSpacing || 0} onChange={(event) => updateSelected({ letterSpacing: Number(event.target.value) })} />
                  </label>
                  <label>
                    <span>{t('lineHeight')}</span>
                    <input type="range" min="0.8" max="2" step="0.1" value={selected.lineHeight || 1.2} onChange={(event) => updateSelected({ lineHeight: Number(event.target.value) })} />
                  </label>
                  <label>
                    <span>{t('fontStyle')}</span>
                    <select
                      value={selected.fontStyle || 'normal'}
                      onChange={(event) => updateSelected({ fontStyle: event.target.value })}
                    >
                      <option value="normal">{t('regular')}</option>
                      <option value="bold">{t('bold')}</option>
                      <option value="italic">{t('italic')}</option>
                      <option value="bold italic">{t('boldItalic')}</option>
                    </select>
                  </label>
                  <label>
                    <span>{t('textStroke')}</span>
                    <input type="color" value={selected.stroke || '#000000'} onChange={(event) => updateSelected({ stroke: event.target.value })} />
                  </label>
                  <label>
                    <span>{t('strokeWidth')}</span>
                    <input type="range" min="0" max="20" value={selected.strokeWidth || 0} onChange={(event) => updateSelected({ strokeWidth: Number(event.target.value) })} />
                  </label>
                  <label>
                    <span>{t('shadow')}</span>
                    <input type="range" min="0" max="30" value={selected.shadowBlur || 0} onChange={(event) => updateSelected({ shadowBlur: Number(event.target.value) })} />
                  </label>
                  <div className="align-row">
                    <button className={selected.align === 'left' ? 'active' : ''} onClick={() => updateSelected({ align: 'left' })}><AlignLeft size={16} /></button>
                    <button className={selected.align === 'center' ? 'active' : ''} onClick={() => updateSelected({ align: 'center' })}><AlignCenter size={16} /></button>
                    <button className={selected.align === 'right' ? 'active' : ''} onClick={() => updateSelected({ align: 'right' })}><AlignRight size={16} /></button>
                  </div>
                </>
              )}
              {selected.type === 'image' && (
                <>
                  <div className="layer-actions">
                    <button onClick={() => {
                      setReplaceImageId(selected.id)
                      fileRef.current?.click()
                    }}>{t('replaceImage')}</button>
                    <button onClick={cropImageToSquare}>{t('cropSquare')}</button>
                    <button onClick={resetImageCrop}>{t('resetCrop')}</button>
                  </div>
                  <label>
                    <span>{t('brightness')}</span>
                    <input type="range" min="-1" max="1" step="0.05" value={selected.brightness || 0} onChange={(event) => updateSelected({ brightness: Number(event.target.value) })} />
                  </label>
                  <label>
                    <span>{t('contrast')}</span>
                    <input type="range" min="-100" max="100" value={selected.contrast || 0} onChange={(event) => updateSelected({ contrast: Number(event.target.value) })} />
                  </label>
                  <label>
                    <span>{t('saturation')}</span>
                    <input type="range" min="-1" max="1" step="0.05" value={selected.saturation || 0} onChange={(event) => updateSelected({ saturation: Number(event.target.value) })} />
                  </label>
                  <label>
                    <span>{t('blur')}</span>
                    <input type="range" min="0" max="20" value={selected.blur || 0} onChange={(event) => updateSelected({ blur: Number(event.target.value) })} />
                  </label>
                  <div className="filter-presets">
                    <button onClick={() => updateSelected({ brightness: 0.15, contrast: 12, saturation: 0.12 })}>{t('warm')}</button>
                    <button onClick={() => updateSelected({ brightness: 0.05, contrast: 30, saturation: -0.75 })}>{t('mono')}</button>
                    <button onClick={() => updateSelected({ brightness: 0.2, contrast: -10, saturation: -0.15, blur: 0 })}>{t('soft')}</button>
                    <button onClick={() => updateSelected({ brightness: 0, contrast: 0, saturation: 0, blur: 0 })}>{t('reset')}</button>
                  </div>
                </>
              )}
              {selected.type !== 'image' && (
                <label>
                  <span>{t('color')}</span>
                  <input type="color" value={selected.fill || '#ffffff'} onChange={(event) => updateSelected({ fill: event.target.value })} />
                </label>
              )}
              <label>
                <span>{t('opacity')}</span>
                <input type="range" min="0" max="1" step="0.01" value={selected.opacity} onChange={(event) => updateSelected({ opacity: Number(event.target.value) })} />
              </label>
            </div>
          ) : (
            <div className="property-empty">
              <div className="empty-icon"><MousePointer2 size={22} /></div>
              <b>{t('selectedLayer')}</b>
              <span>{t('selectedLayerHelp')}</span>
            </div>
          )}
          {exportError && <p className="editor-error">{exportError}</p>}
        </aside>
      </main>
    </div>
  )
}

function ImportedImage({
  layer,
  onSelect,
  onNodeChange,
}: {
  layer: EditorLayer
  onSelect: () => void
  onNodeChange: (node: Konva.Node) => void
}) {
  const [image, setImage] = useState<HTMLImageElement>()
  const imageRef = useRef<Konva.Image>(null)
  useEffect(() => {
    if (!layer.src) return
    const nextImage = new window.Image()
    nextImage.onload = () => setImage(nextImage)
    nextImage.src = layer.src
  }, [layer.src])

  useEffect(() => {
    const node = imageRef.current
    if (!node) return
    node.cache()
  }, [layer.brightness, layer.contrast, layer.saturation, layer.blur, image])

  if (!image) return null
  return (
    <KonvaImage
      ref={imageRef}
      id={layer.id}
      name={layer.name}
      image={image}
      x={layer.x}
      y={layer.y}
      width={layer.cropWidth || layer.width}
      height={layer.cropHeight || layer.height}
      crop={{
        x: layer.cropX || 0,
        y: layer.cropY || 0,
        width: layer.cropWidth || layer.width || 0,
        height: layer.cropHeight || layer.height || 0,
      }}
      scaleX={layer.scaleX}
      scaleY={layer.scaleY}
      opacity={layer.opacity}
      rotation={layer.rotation}
      filters={[
        Konva.Filters.Brighten,
        Konva.Filters.Contrast,
        Konva.Filters.HSL,
        Konva.Filters.Blur,
      ]}
      brightness={layer.brightness || 0}
      contrast={layer.contrast || 0}
      saturation={layer.saturation || 0}
      blurRadius={layer.blur || 0}
      draggable={!layer.locked}
      onClick={onSelect}
      onTap={onSelect}
      onDragEnd={(event) => onNodeChange(event.target)}
      onTransformEnd={(event) => onNodeChange(event.target)}
    />
  )
}

export default App
