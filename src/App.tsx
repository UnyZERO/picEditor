import { useEffect, useRef, useState } from 'react'
import { Circle, Image as KonvaImage, Layer, Rect, Stage, Text, Transformer } from 'react-konva'
import Konva from 'konva'
import { get, set } from 'idb-keyval'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Circle as CircleIcon,
  Download,
  Film,
  Grid3X3,
  ImagePlus,
  Layers3,
  Menu,
  Minus,
  MousePointer2,
  Plus,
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
import './i18n'
import { useTranslation } from 'react-i18next'

type LayerType = 'image' | 'text' | 'rect' | 'circle'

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
}

type ProjectState = {
  name: string
  width: number
  height: number
  layers: EditorLayer[]
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

function App() {
  const { t, i18n } = useTranslation()
  const stageRef = useRef<Konva.Stage>(null)
  const transformerRef = useRef<Konva.Transformer>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [projectName, setProjectName] = useState(t('untitledProject'))
  const [canvasWidth] = useState(760)
  const [canvasHeight] = useState(560)
  const [layers, setLayers] = useState<EditorLayer[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mode, setMode] = useState<'photo' | 'video'>('photo')
  const [zoom, setZoom] = useState(82)
  const [history, setHistory] = useState<EditorLayer[][]>([])
  const [future, setFuture] = useState<EditorLayer[][]>([])
  const [saved, setSaved] = useState(true)
  const [ready, setReady] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const changeLanguage = (language: 'en' | 'si') => {
    void i18n.changeLanguage(language)
    localStorage.setItem('editor-language', language)
    document.documentElement.lang = language
  }

  useEffect(() => {
    void get<ProjectState>('active-project').then((project) => {
      if (project) {
        setProjectName(project.name)
        setLayers(project.layers)
      }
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
        layers,
      }).then(() => setSaved(true))
    }, 500)
    return () => window.clearTimeout(timeout)
  }, [layers, projectName, ready, canvasWidth, canvasHeight])

  useEffect(() => {
    if (!stageRef.current || !selectedId) {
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
      fill: '#ffffff',
      fontSize: 48,
      opacity: 1,
      rotation: 0,
      visible: true,
      locked: false,
      align: 'center',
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

  const importImage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const src = String(reader.result)
      const image = new window.Image()
      image.onload = () => {
        const scale = Math.min(620 / image.width, 420 / image.height, 1)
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
      image.src = src
    }
    reader.readAsDataURL(file)
  }

  const selectLayer = (id: string) => {
    setSelectedId(id)
  }

  const onNodeChange = (id: string, node: Konva.Node) => {
    setLayers((current) =>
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
    const dataUrl = stageRef.current?.toDataURL({ pixelRatio: 2 })
    if (!dataUrl) return
    const link = document.createElement('a')
    link.download = `${projectName || 'design'}.png`
    link.href = dataUrl
    link.click()
  }

  const deleteSelected = () => {
    if (!selectedId) return
    commit((current) => current.filter((layer) => layer.id !== selectedId))
    setSelectedId(null)
  }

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
          <button className="icon-button" title={t('save')} onClick={() => setSaved(true)}>
            <Save size={18} />
          </button>
          <button className="export-button" onClick={exportImage}>
            <Download size={17} /> {t('export')}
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

      <nav className="modebar">
        <button className={mode === 'photo' ? 'active' : ''} onClick={() => setMode('photo')}>
          <Grid3X3 size={16} /> {t('photo')}
        </button>
        <button className={mode === 'video' ? 'active' : ''} onClick={() => setMode('video')}>
          <Film size={16} /> {t('video')}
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
          <button className="tool" title={t('layers')}><Layers3 size={20} /><span>{t('layers')}</span></button>
          <input ref={fileRef} className="hidden" type="file" accept="image/*" onChange={importImage} />
        </aside>

        <section className="canvas-area">
          <div className="canvas-toolbar">
            <button className="icon-button" title={t('zoomOut')} onClick={() => setZoom((value) => Math.max(25, value - 10))}><ZoomOut size={17} /></button>
            <span>{zoom}%</span>
            <button className="icon-button" title={t('zoomIn')} onClick={() => setZoom((value) => Math.min(150, value + 10))}><ZoomIn size={17} /></button>
            <button className="icon-button" title={t('ruler')}><Minus size={17} /></button>
            <button className="icon-button" title={t('grid')}><Grid3X3 size={17} /></button>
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
                  <Rect width={canvasWidth} height={canvasHeight} fill="#f7f7fb" />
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
                          opacity={layer.opacity}
                          rotation={layer.rotation}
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

          {mode === 'video' && (
            <div className="timeline">
              <div className="timeline-head">
                <button className="icon-button"><Plus size={16} /></button>
                <span>00:00:08:00</span>
              </div>
              <div className="timeline-tracks">
                <div className="track-label">V1</div>
                <div className="video-track"><span>{t('fullVideoClip')}</span></div>
                <div className="track-label">A1</div>
                <div className="audio-track"><span>{t('noAudio')}</span></div>
              </div>
            </div>
          )}
        </section>

        <aside className="inspector">
          <div className="inspector-tabs">
            <button className="active">{t('designTab')}</button>
            <button>{t('text')}</button>
            <button>{t('animateTab')}</button>
          </div>
          {selected ? (
            <div className="properties">
              <div className="property-title">
                <span>{selected.name}</span>
                <button onClick={deleteSelected}>{t('delete')}</button>
              </div>
              {selected.type === 'text' && (
                <>
                  <label>
                    <span>{t('text')}</span>
                    <textarea value={selected.text} onChange={(event) => updateSelected({ text: event.target.value })} />
                  </label>
                  <label>
                    <span>{t('fontSize')}</span>
                    <input type="range" min="12" max="120" value={selected.fontSize} onChange={(event) => updateSelected({ fontSize: Number(event.target.value) })} />
                  </label>
                  <div className="align-row">
                    <button className={selected.align === 'left' ? 'active' : ''} onClick={() => updateSelected({ align: 'left' })}><AlignLeft size={16} /></button>
                    <button className={selected.align === 'center' ? 'active' : ''} onClick={() => updateSelected({ align: 'center' })}><AlignCenter size={16} /></button>
                    <button className={selected.align === 'right' ? 'active' : ''} onClick={() => updateSelected({ align: 'right' })}><AlignRight size={16} /></button>
                  </div>
                </>
              )}
              <label>
                <span>{t('color')}</span>
                <input type="color" value={selected.fill || '#ffffff'} onChange={(event) => updateSelected({ fill: event.target.value })} />
              </label>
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
          <div className="quick-add">
            <b>{t('quickAdd')}</b>
            <button onClick={() => fileRef.current?.click()}><ImagePlus size={18} /><span>{t('image')}</span></button>
            <button onClick={addText}><TextCursorInput size={18} /><span>{t('text')}</span></button>
            <button onClick={addRect}><Square size={18} /><span>{t('rectangle')}</span></button>
            <button onClick={addCircle}><CircleIcon size={18} /><span>{t('circle')}</span></button>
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
  useEffect(() => {
    if (!layer.src) return
    const nextImage = new window.Image()
    nextImage.onload = () => setImage(nextImage)
    nextImage.src = layer.src
  }, [layer.src])

  if (!image) return null
  return (
    <KonvaImage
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
      draggable={!layer.locked}
      onClick={onSelect}
      onTap={onSelect}
      onDragEnd={(event) => onNodeChange(event.target)}
      onTransformEnd={(event) => onNodeChange(event.target)}
    />
  )
}

export default App
