# picEditor

A browser-based photo editor built with React, TypeScript, Konva, and Vite.

## Editing features

- Add or replace images; select, transform, square-crop, reorder, duplicate, hide, lock, rename, and delete image/text/shape layers.
- Edit text with Sinhala-capable Noto Sans Sinhala, uploaded font files, or browser-supported local system fonts.
- Adjust image brightness, contrast, saturation, blur, opacity, and use simple filter presets.
- Add rectangles, circles, and lines; set common social canvas sizes and background colors, then export PNG, JPG, or WebP.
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
