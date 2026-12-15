const images = new Map();

function requestImage(url, viewport) {
  let resource = images.get(url);
  if (!resource) {
    const img = new Image();
    resource = { img, status: 'loading', listeners: new Set() };
    images.set(url, resource);
    const finish = status => {
      resource.status = status;
      for (const listener of resource.listeners) listener.invalidate();
      resource.listeners.clear();
    };
    img.onload = () => finish('ready');
    img.onerror = () => finish('error');
    img.src = url;
  }
  if (resource.status === 'loading') resource.listeners.add(viewport);
  return resource;
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class RasterViewport {
  constructor(canvas, render, onCursor) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.render = render;
    this.onCursor = onCursor;
    this.center = { x: 0, y: 0 };
    this.width = 0;
    this.height = 0;
    this.scale = 1;
    this.dpr = 1;
    this.pointers = new Map();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.bindGestures();
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (width === this.width && height === this.height && dpr === this.dpr) return;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.invalidate();
  }

  setHome(bounds, pixelSize) {
    this.homeBounds = bounds;
    this.maxScale = 4 / pixelSize;
  }

  toScreen(x, y) {
    return {
      x: this.width / 2 + (x - this.center.x) * this.scale,
      y: this.height / 2 - (y - this.center.y) * this.scale
    };
  }

  toWorld(x, y) {
    return {
      x: this.center.x + (x - this.width / 2) / this.scale,
      y: this.center.y - (y - this.height / 2) / this.scale
    };
  }

  fit(bounds = this.homeBounds, padding = .89) {
    if (!bounds || !this.width || !this.height) return;
    this.center = { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 };
    this.scale = Math.min(this.width / (bounds.right - bounds.left), this.height / (bounds.top - bounds.bottom)) * padding;
    this.invalidate();
  }

  zoom(factor, x = this.width / 2, y = this.height / 2) {
    if (!this.homeBounds) return;
    this.moveAnchor(this.toWorld(x, y), x, y, this.scale * factor);
    this.invalidate();
  }

  moveAnchor(anchor, x, y, scale) {
    const bounds = this.homeBounds;
    const minScale = .2 * Math.min(this.width / (bounds.right - bounds.left), this.height / (bounds.top - bounds.bottom));
    this.scale = clamp(scale, minScale, Math.max(this.maxScale, minScale * 5));
    this.center = { x: anchor.x - (x - this.width / 2) / this.scale, y: anchor.y + (y - this.height / 2) / this.scale };
  }

  invalidate() {
    if (this.frame || !this.width || !this.height || !this.homeBounds) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      if (!this.width || !this.height) return;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.clearRect(0, 0, this.width, this.height);
      this.ctx.imageSmoothingEnabled = true;
      this.ctx.imageSmoothingQuality = 'high';
      this.render(this);
      this.reportCursor();
    });
  }

  reportCursor() {
    if (!this.onCursor) return;
    const { x, y } = this.cursor ?? { x: this.width / 2, y: this.height / 2 };
    this.onCursor(this.toWorld(x, y));
  }

  paint(raster, clipStart = 0, clipEnd = this.width) {
    const { ctx, scale, height } = this;
    const b = raster.bounds;
    const { x, y } = this.toScreen(b.left, b.top);
    const width = (b.right - b.left) * scale;
    const imageHeight = (b.top - b.bottom) * scale;
    if (clipEnd <= clipStart || x + width <= clipStart || x >= clipEnd || y + imageHeight <= 0 || y >= height) return 'offscreen';

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipStart, 0, clipEnd - clipStart, height);
    ctx.clip();
    const status = raster.tilePath
      ? this.paintTiles(raster, x, y, width, imageHeight, clipStart, clipEnd)
      : this.paintImage(raster, x, y, width, imageHeight);
    ctx.restore();
    return status;
  }

  paintImage(raster, x, y, width, height) {
    const resource = requestImage(raster.image ?? raster.preview, this);
    if (resource.status === 'ready') this.ctx.drawImage(resource.img, x, y, width, height);
    return resource.status;
  }

  paintTiles(raster, x, y, width, height, clipStart, clipEnd) {
    const { ctx } = this;
    const ratio = raster.pixelSize * this.scale * this.dpr;
    const level = clamp(raster.maxLevel + Math.ceil(Math.log2(ratio)), 0, raster.maxLevel);
    const levelSize = raster.levels[level];
    const tileSize = raster.tileSize;
    const pixelX = width / levelSize.width;
    const pixelY = height / levelSize.height;
    const col0 = Math.max(0, Math.floor((clipStart - x) / (tileSize * pixelX)));
    const col1 = Math.min(Math.ceil(levelSize.width / tileSize) - 1, Math.floor((clipEnd - x) / (tileSize * pixelX)));
    const row0 = Math.max(0, Math.floor(-y / (tileSize * pixelY)));
    const row1 = Math.min(Math.ceil(levelSize.height / tileSize) - 1, Math.floor((this.height - y) / (tileSize * pixelY)));
    let drawn = false;
    let loading = false;
    let fallback;
    const snap = position => Math.round(position * this.dpr) / this.dpr;

    for (let row = row0; row <= row1; row++) {
      for (let col = col0; col <= col1; col++) {
        const tile = requestImage(raster.tilePath + '/' + level + '/' + col + '_' + row + '.webp', this);
        const tileX = col * tileSize;
        const tileY = row * tileSize;
        const tileW = Math.min(tileSize, levelSize.width - tileX);
        const tileH = Math.min(tileSize, levelSize.height - tileY);
        // Shared tile edges land on the same device pixels at every zoom.
        const dx = snap(x + tileX * pixelX);
        const dy = snap(y + tileY * pixelY);
        const dw = snap(x + (tileX + tileW) * pixelX) - dx;
        const dh = snap(y + (tileY + tileH) * pixelY) - dy;
        if (tile.status === 'ready') {
          ctx.drawImage(tile.img, dx, dy, dw, dh);
          drawn = true;
          continue;
        }
        if (tile.status === 'loading') loading = true;
        if (!raster.preview) continue;
        fallback ??= requestImage(raster.preview, this);
        if (fallback.status === 'loading') loading = true;
        if (fallback.status !== 'ready') continue;
        const px = fallback.img.naturalWidth / levelSize.width;
        const py = fallback.img.naturalHeight / levelSize.height;
        ctx.drawImage(fallback.img, tileX * px, tileY * py, tileW * px, tileH * py, dx, dy, dw, dh);
        drawn = true;
      }
    }

    if (drawn) return 'ready';
    return loading ? 'loading' : 'error';
  }

  paintGrid(grid, bounds) {
    if (!grid || !(grid.spacing > 0)) return;
    const { width, height, ctx } = this;
    const { x, y } = this.toScreen(grid.origin.x, grid.origin.y);
    const angle = -(grid.rotationDeg ?? 0) * Math.PI / 180;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const corners = [[0, 0], [width, 0], [0, height], [width, height]].map(([px, py]) => ({
      u: (px - x) * cos + (py - y) * sin,
      v: -(px - x) * sin + (py - y) * cos
    }));
    const minU = Math.min(...corners.map(p => p.u)), maxU = Math.max(...corners.map(p => p.u));
    const minV = Math.min(...corners.map(p => p.v)), maxV = Math.max(...corners.map(p => p.v));
    let step = grid.spacing * this.scale;
    while (step < 14) step *= 2;

    const first = this.toScreen(bounds.left, bounds.top);
    const last = this.toScreen(bounds.right, bounds.bottom);
    ctx.save();
    ctx.beginPath();
    ctx.rect(first.x, first.y, last.x - first.x, last.y - first.y);
    ctx.clip();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = '#18585670';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let u = Math.ceil(minU / step) * step; u <= maxU; u += step) {
      ctx.moveTo(u, minV);
      ctx.lineTo(u, maxV);
    }
    for (let v = Math.ceil(minV / step) * step; v <= maxV; v += step) {
      ctx.moveTo(minU, v);
      ctx.lineTo(maxU, v);
    }
    ctx.stroke();
    ctx.restore();
  }

  localPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  snapshot() {
    const [a, b] = this.pointers.values();
    if (!a) return null;
    if (!b) return { anchor: this.toWorld(a.x, a.y), scale: this.scale };
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    return { anchor: this.toWorld(x, y), scale: this.scale, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  }

  bindGestures() {
    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', event => {
      if (!this.homeBounds || event.button > 0) return;
      canvas.setPointerCapture(event.pointerId);
      this.pointers.set(event.pointerId, this.localPoint(event));
      this.gesture = this.snapshot();
      canvas.classList.add('dragging');
    });
    canvas.addEventListener('pointermove', event => {
      if (!this.homeBounds) return;
      this.cursor = this.localPoint(event);
      if (!this.pointers.has(event.pointerId)) return this.reportCursor();
      this.pointers.set(event.pointerId, this.cursor);
      const [a, b] = this.pointers.values();
      const { anchor, scale, distance } = this.gesture;
      if (b) {
        const nextDistance = Math.hypot(a.x - b.x, a.y - b.y);
        this.moveAnchor(anchor, (a.x + b.x) / 2, (a.y + b.y) / 2, scale * nextDistance / Math.max(distance, 1));
      } else {
        this.moveAnchor(anchor, a.x, a.y, scale);
      }
      this.invalidate();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, event => {
        this.pointers.delete(event.pointerId);
        this.gesture = this.snapshot();
        if (!this.gesture) canvas.classList.remove('dragging');
      });
    }
    canvas.addEventListener('wheel', event => {
      if (!this.homeBounds) return;
      event.preventDefault();
      const { x, y } = this.localPoint(event);
      this.zoom(Math.exp(-clamp(event.deltaY, -120, 120) * .002), x, y);
    }, { passive: false });
    canvas.addEventListener('dblclick', event => {
      const { x, y } = this.localPoint(event);
      this.zoom(1.7, x, y);
    });
    canvas.addEventListener('keydown', event => {
      if (!this.homeBounds) return;
      const step = 65 / this.scale;
      switch (event.key) {
        case '+':
        case '=': this.zoom(1.4); break;
        case '-': this.zoom(1 / 1.4); break;
        case 'ArrowLeft': this.center.x -= step; break;
        case 'ArrowRight': this.center.x += step; break;
        case 'ArrowUp': this.center.y += step; break;
        case 'ArrowDown': this.center.y -= step; break;
        case 'f':
        case 'F': this.fit(); break;
        default: return;
      }
      event.preventDefault();
      this.invalidate();
    });
  }
}
