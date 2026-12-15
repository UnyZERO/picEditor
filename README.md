# picEditor

A browser-based photo editor built with React, TypeScript, Konva, and Vite.

## Editing features

- Add or replace images; select, transform, square-crop, reorder, duplicate, hide, lock, rename, and delete image/text/shape layers.
- Open the Upload panel to drop in photos, browse layer previews, toggle visibility/locking, remove layers, and add common elements.
- Edit text with Sinhala-capable Noto Sans Sinhala, uploaded font files, or browser-supported local system fonts.
- Adjust image brightness, contrast, saturation, blur, opacity, and use simple filter presets.
- Add rectangles, circles, and lines; set common social canvas sizes and backgrounds (including transparency).
- Export PNG, JPEG, WebP, or SVG at original, 1080p, 2K, 4K, or custom dimensions; set lossy-image quality and copy PNG to the clipboard.
- Projects autosave locally in the browser with IndexedDB.

System font enumeration uses the browser's Local Font Access API where available (permission and secure-context restrictions apply). Upload a font file to use custom fonts in browsers that do not support that API.

## Development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
```

The deployable static files are generated in `dist/`.
