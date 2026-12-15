import { useEffect, useRef, useState } from 'react'
import { Circle, Image as KonvaImage, Layer, Line, Rect, Stage, Text, Transformer } from 'react-konva'
import Konva from 'konva'
import { get, set } from 'idb-keyval'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Circle as CircleIcon,
  Download,
  Grid3X3,
  ImagePlus,
  Layers3,
  Menu,
  Minus,
  MousePointer2,
  Redo2,
  Save,
  Settings,
  Shapes,
  Square,
  TextCursorInput,
  Undo2,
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
  backgroundColor?: string
  layers: EditorLayer[]
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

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
  const [backgroundColor, setBackgroundColor] = useState('#f7f7fb')
  const [layers, setLayers] = useState<EditorLayer[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(82)
  const [history, setHistory] = useState<EditorLayer[][]>([])
  const [future, setFuture] = useState<EditorLayer[][]>([])
  const [saved, setSaved] = useState(true)
  const [ready, setReady] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [exportFormat, setExportFormat] = useState<'png' | 'jpeg' | 'webp'>('png')
  const [localFonts, setLocalFonts] = useState<string[]>([])
  const [fontError, setFontError] = useState('')
  const [fileError, setFileError] = useState('')
  const [exportError, setExportError] = useState('')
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
        setBackgroundColor(project.backgroundColor || '#f7f7fb')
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
    if (node) transformerRef.current?.nodes([node])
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
  }

  const importImage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) {
      setReplaceImageId(null)
      return
    }
    const targetId = replaceImageId
    setReplaceImageId(null)
    const reader = new FileReader()
    reader.onload = () => {
      const src = String(reader.result)
      const image = new window.Image()
      image.onload = () => {
        setFileError('')
        const scale = Math.min(620 / image.width, 420 / image.height, 1)
        const currentTarget = targetId ? layers.find((layer) => layer.id === targetId) : undefined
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
      }
      image.onerror = () => setFileError(t('imageLoadError'))
      image.src = src
    }
    reader.onerror = () => setFileError(t('imageReadError'))
    reader.readAsDataURL(file)
    event.target.value = ''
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

  const exportImage = () => {
    if (!stageRef.current) return
    const mime = exportFormat === 'png' ? 'image/png' : exportFormat === 'jpeg' ? 'image/jpeg' : 'image/webp'
    setExportError('')
    const transformer = transformerRef.current
    transformer?.visible(false)
    stageRef.current.draw()
    stageRef.current.toBlob({
      mimeType: mime,
      quality: exportFormat === 'png' ? 1 : 0.92,
      pixelRatio: 2,
      callback: (blob) => {
        transformer?.visible(true)
        stageRef.current?.draw()
        if (!blob) {
          setExportError(t('exportError'))
          return
        }
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.download = `${projectName || 'design'}.${exportFormat === 'jpeg' ? 'jpg' : exportFormat}`
        link.href = url
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      },
    })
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
          <button className="icon-button" onClick={undo} disabled={!history.length} title={t('undo')}>
            <Undo2 size={18} />
          </button>
          <button className="icon-button" onClick={redo} disabled={!future.length} title={t('redo')}>
            <Redo2 size={18} />
          </button>
          <button className="icon-button" title={t('save')} onClick={() => void saveProject()}>
            <Save size={18} />
          </button>
          <div className="export-actions">
            <select
              aria-label="Export format"
              value={exportFormat}
              onChange={(event) => setExportFormat(event.target.value as 'png' | 'jpeg' | 'webp')}
            >
              <option value="png">PNG</option>
              <option value="jpeg">JPG</option>
              <option value="webp">WEBP</option>
            </select>
            <button className="export-button" onClick={exportImage}>
              <Download size={17} /> {t('export')}
            </button>
          </div>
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

      <nav className="modebar">
        <button className="active">
          <Grid3X3 size={16} /> {t('photo')}
        </button>
        <div className="language-switch">
          <button className={i18n.language === 'si' ? 'active' : ''} onClick={() => changeLanguage('si')}>සිං</button>
          <button className={i18n.language === 'en' ? 'active' : ''} onClick={() => changeLanguage('en')}>EN</button>
        </div>
      </nav>

      <main className="workspace">
        <aside className="toolrail">
          <button className="tool active" title={t('select')}><MousePointer2 size={20} /><span>{t('select')}</span></button>
          <button className="tool" title={t('upload')} onClick={() => fileRef.current?.click()}>
            <Upload size={20} /><span>{t('upload')}</span>
          </button>
          <button className="tool" title={t('text')} onClick={addText}>
            <TextCursorInput size={20} /><span>{t('text')}</span>
          </button>
          <button className="tool" title={t('shapes')} onClick={addRect}>
            <Shapes size={20} /><span>{t('shapes')}</span>
          </button>
          <button className="tool" title={t('layers')} onClick={() => layerPanelRef.current?.scrollIntoView({ behavior: 'smooth' })}><Layers3 size={20} /><span>{t('layers')}</span></button>
          <input ref={fileRef} className="hidden" type="file" accept="image/*" onChange={importImage} />
        </aside>

        <section className="canvas-area">
          <div className="canvas-toolbar">
            <button className="icon-button" title={t('zoomOut')} onClick={() => setZoom((value) => Math.max(25, value - 10))}><ZoomOut size={17} /></button>
            <span>{zoom}%</span>
            <button className="icon-button" title={t('zoomIn')} onClick={() => setZoom((value) => Math.min(150, value + 10))}><ZoomIn size={17} /></button>
            <select
              className="canvas-preset"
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
            <label className="canvas-color-control" title={t('canvasBackground')}>
              <span>BG</span>
              <input
                type="color"
                aria-label={t('canvasBackground')}
                value={backgroundColor}
                onChange={(event) => setBackgroundColor(event.target.value)}
              />
            </label>
          </div>
          <div className="canvas-scroll">
            <div
              className="canvas-frame"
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
                  <Rect
                    width={canvasWidth}
                    height={canvasHeight}
                    fill={backgroundColor}
                    onClick={() => setSelectedId(null)}
                    onTap={() => setSelectedId(null)}
                  />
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
                          width={layer.cropWidth || layer.width}
                          height={layer.cropHeight || layer.height}
                          crop={{
                            x: layer.cropX || 0,
                            y: layer.cropY || 0,
                            width: layer.cropWidth || layer.width || 0,
                            height: layer.cropHeight || layer.height || 0,
                          }}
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

        <aside className="inspector">
          <div className="inspector-tabs">
            <button className="active">{t('designTab')}</button>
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
          <div className="layer-panel" ref={layerPanelRef}>
            <b>Layers</b>
            {[...layers].reverse().map((layer) => (
              <div
                key={layer.id}
                className={`layer-row ${selectedId === layer.id ? 'active' : ''}`}
              >
                <button className="layer-select" onClick={() => setSelectedId(layer.id)}>
                  <span>{layer.name}</span>
                  <small>
                    {layer.visible
                      ? t(layer.type === 'rect' ? 'rectangle' : layer.type)
                      : t('layerHidden')}
                  </small>
                </button>
                <button
                  className="layer-visibility"
                  type="button"
                  title={layer.visible ? t('hide') : t('show')}
                  aria-label={layer.visible ? t('hide') : t('show')}
                  onClick={(event) => {
                    event.stopPropagation()
                    commit((current) => current.map((item) =>
                      item.id === layer.id ? { ...item, visible: !item.visible } : item,
                    ))
                  }}
                >
                  {layer.visible ? '●' : '○'}
                </button>
              </div>
            ))}
          </div>
          {fileError && <p className="editor-error">{fileError}</p>}
          {exportError && <p className="editor-error">{exportError}</p>}
          <div className="quick-add">
            <b>{t('quickAdd')}</b>
            <button onClick={() => fileRef.current?.click()}><ImagePlus size={18} /><span>{t('image')}</span></button>
            <button onClick={addText}><TextCursorInput size={18} /><span>{t('text')}</span></button>
            <button onClick={addRect}><Square size={18} /><span>{t('rectangle')}</span></button>
            <button onClick={addCircle}><CircleIcon size={18} /><span>{t('circle')}</span></button>
            <button onClick={addLine}><Minus size={18} /><span>{t('line')}</span></button>
          </div>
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
      width={layer.width}
      height={layer.height}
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
