/**
 * Chart Drawing Tools - Canvas Overlay approach
 * For lightweight-charts v4.1.x (no Plugin API)
 * Renders drawings on a separate canvas that overlays the chart.
 */

import type { IChartApi, Time } from "lightweight-charts";

/* ─── Types ─── */

export type DrawingType = "line" | "trend" | "pen" | "text" | "measure";

export interface DrawingPoint {
  time: number; // unix seconds
  price: number;
}

export interface DrawingData {
    id: string;
    type: DrawingType;
    points: DrawingPoint[];
    color: string;
    lineWidth: number;
    text?: string;
    selected?: boolean;
    barInterval?: number; // seconds per bar, used for measure tool
  }

/* ─── Drawing Manager ─── */

export class DrawingManager {
  private _drawings: Map<string, DrawingData> = new Map();
  private _canvas: HTMLCanvasElement | null = null;
  private _chart: IChartApi | null = null;
  private _series: any = null; // ISeriesApi
  private _idCounter = 0;
  private _rafId = 0;
  private _unsubscribe: (() => void) | null = null;

  /** Attach to a chart + series + overlay canvas */
  attach(chart: IChartApi, series: any, canvas: HTMLCanvasElement): void {
    this.detach();
    this._chart = chart;
    this._series = series;
    this._canvas = canvas;

    // Redraw on scroll/zoom
    const handler = () => this._scheduleRedraw();
    chart.timeScale().subscribeVisibleLogicalRangeChange(handler);
    this._unsubscribe = () => {
      try {
        chart.timeScale().unsubscribeVisibleLogicalRangeChange(handler);
      } catch { /* chart may be disposed */ }
    };
    this._scheduleRedraw();
  }

  detach(): void {
    this._unsubscribe?.();
    this._unsubscribe = null;
    this._chart = null;
    this._series = null;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
    // Clear canvas to remove stale drawing pixels
    if (this._canvas) {
      const ctx = this._canvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, this._canvas.width, this._canvas.height);
      this._canvas = null;
    }
  }

  /* ── Drawing CRUD ── */

  addDrawing(data: Omit<DrawingData, "id">): string {
    const id = `d_${++this._idCounter}_${Date.now()}`;
    this._drawings.set(id, { ...data, id });
    this._scheduleRedraw();
    return id;
  }

  updateDrawing(id: string, update: Partial<DrawingData>): void {
    const d = this._drawings.get(id);
    if (d) {
      Object.assign(d, update);
      this._scheduleRedraw();
    }
  }

  removeDrawing(id: string): void {
    this._drawings.delete(id);
    this._scheduleRedraw();
  }

  selectDrawing(id: string | null): void {
    for (const [, d] of this._drawings) {
      d.selected = d.id === id;
    }
    this._scheduleRedraw();
  }

  getSelectedId(): string | null {
    for (const [, d] of this._drawings) {
      if (d.selected) return d.id;
    }
    return null;
  }

  deleteSelected(): boolean {
    const id = this.getSelectedId();
    if (id) {
      this.removeDrawing(id);
      return true;
    }
    return false;
  }

  clearAll(): void {
    this._drawings.clear();
    this._scheduleRedraw();
  }

  getDrawingCount(): number {
    return this._drawings.size;
  }

  /* ── Hit Test ── */

  hitTest(pixelX: number, pixelY: number, threshold = 8): string | null {
    if (!this._chart || !this._series) return null;

    for (const [id, drawing] of this._drawings) {
      const pts = this._toPixel(drawing.points);
      if (pts.length === 0) continue;

      // Text: bounding box
      if (drawing.type === "text" && pts.length >= 1) {
        const p = pts[0];
        if (pixelX >= p.x - 5 && pixelX <= p.x + 120 && pixelY >= p.y - 18 && pixelY <= p.y + 4) {
          return id;
        }
        continue;
      }

      // Segments
      for (let i = 0; i < pts.length - 1; i++) {
        if (ptSegDist(pixelX, pixelY, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) < threshold) {
          return id;
        }
      }

      // Endpoints
      for (const pp of pts) {
        if (Math.hypot(pixelX - pp.x, pixelY - pp.y) < threshold) return id;
      }
    }
    return null;
  }

  /* ── Coordinate Conversion ── */

  toChartCoords(pixelX: number, pixelY: number): { time: number; price: number } | null {
    if (!this._chart || !this._series) return null;
    const t = this._chart.timeScale().coordinateToTime(pixelX);
    const p = this._series.coordinateToPrice(pixelY);
    if (t == null || p == null) return null;
    return { time: t as number, price: p as number };
  }

  /* ── Rendering ── */

  private _scheduleRedraw(): void {
    if (this._rafId) return;
    this._rafId = requestAnimationFrame(() => {
      this._rafId = 0;
      this._redraw();
    });
  }

  redraw(): void {
    this._scheduleRedraw();
  }

  private _toPixel(points: DrawingPoint[]): { x: number; y: number }[] {
    if (!this._chart || !this._series) return [];
    const result: { x: number; y: number }[] = [];
    for (const p of points) {
      const x = this._chart.timeScale().timeToCoordinate(p.time as Time);
      const y = this._series.priceToCoordinate(p.price);
      if (x !== null && y !== null) result.push({ x, y });
    }
    return result;
  }

  private _redraw(): void {
    const canvas = this._canvas;
    if (!canvas || !this._chart || !this._series) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;

    // Ensure canvas resolution matches display
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(dpr, dpr);

    for (const [, drawing] of this._drawings) {
      const pts = this._toPixel(drawing.points);
      if (pts.length === 0) continue;

      const { color, lineWidth: lw, selected, type } = drawing;

      ctx.save();

      switch (type) {
        case "line":
          drawLine(ctx, pts, color, lw, selected);
          break;
        case "trend":
          drawTrendLine(ctx, pts, color, lw, selected, w);
          break;
        case "pen":
          drawPen(ctx, pts, color, lw, selected);
          break;
        case "text":
          drawText(ctx, pts, color, drawing.text || "", selected);
          break;
        case "measure":
            drawMeasure(ctx, pts, color, lw, selected, drawing.points, drawing.barInterval);
            break;
      }

      // Control points when selected
      if (selected && type !== "pen") {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        for (const pp of pts) {
          ctx.beginPath();
          ctx.arc(pp.x, pp.y, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    ctx.restore();
  }
}

/* ─── Draw Functions ─── */

function drawLine(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  color: string, lw: number, selected?: boolean
) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[1].x, pts[1].y);
  ctx.strokeStyle = color;
  ctx.lineWidth = selected ? lw + 1 : lw;
  ctx.stroke();
}

function drawTrendLine(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  color: string, lw: number, selected?: boolean, canvasW = 2000
) {
  if (pts.length < 2) return;
  const dx = pts[1].x - pts[0].x;
  const dy = pts[1].y - pts[0].y;
  if (dx === 0 && dy === 0) return;

  // Extend
  const ext = canvasW * 2;
  let x1: number, y1: number, x2: number, y2: number;
  if (Math.abs(dx) > Math.abs(dy)) {
    const s = dy / dx;
    x1 = -ext; y1 = pts[0].y + s * (-ext - pts[0].x);
    x2 = ext;  y2 = pts[0].y + s * (ext - pts[0].x);
  } else {
    const s = dx / dy;
    y1 = -ext; x1 = pts[0].x + s * (-ext - pts[0].y);
    y2 = ext;  x2 = pts[0].x + s * (ext - pts[0].y);
  }

  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = selected ? lw + 1 : lw;
  ctx.setLineDash([6, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Solid segment
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[1].x, pts[1].y);
  ctx.strokeStyle = color;
  ctx.lineWidth = selected ? lw + 1 : lw;
  ctx.stroke();
}

function drawPen(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  color: string, lw: number, selected?: boolean
) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.strokeStyle = color;
  ctx.lineWidth = selected ? lw + 1 : lw;
  ctx.stroke();
}

function drawText(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  color: string, text: string, selected?: boolean
) {
  if (pts.length === 0 || !text) return;
  const p = pts[0];
  ctx.font = "12px sans-serif";
  ctx.fillStyle = color;
  ctx.textBaseline = "bottom";
  ctx.fillText(text, p.x, p.y);
  if (selected) {
    const m = ctx.measureText(text);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 2]);
    ctx.strokeRect(p.x - 2, p.y - 14, m.width + 4, 16);
    ctx.setLineDash([]);
  }
}

function drawMeasure(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  color: string, lw: number, selected?: boolean,
  dataPoints?: DrawingPoint[],
  barInterval?: number,
) {
  if (pts.length < 2 || !dataPoints || dataPoints.length < 2) return;
  const [p1, p2] = pts;

  // Dashed rect
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = color;
  ctx.lineWidth = selected ? lw + 0.5 : lw;
  ctx.strokeRect(
    Math.min(p1.x, p2.x), Math.min(p1.y, p2.y),
    Math.abs(p2.x - p1.x), Math.abs(p2.y - p1.y)
  );
  ctx.setLineDash([]);

  // Diagonal
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y);
  ctx.lineWidth = 1;
  ctx.stroke();

  // Label
  const diff = dataPoints[1].price - dataPoints[0].price;
  const pct = dataPoints[0].price ? ((diff / dataPoints[0].price) * 100).toFixed(2) : "0.00";
  const barSec = barInterval || 60;
  const bars = Math.round(Math.abs(dataPoints[1].time - dataPoints[0].time) / barSec);
  const label = `${diff >= 0 ? "+" : ""}${diff.toFixed(2)} (${pct}%) | ${bars}根`;

  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;

  ctx.font = "11px monospace";
  const tm = ctx.measureText(label);
  const pad = 4;
  ctx.fillStyle = "rgba(11,14,17,0.85)";
  ctx.fillRect(mx - tm.width / 2 - pad, my - 8 - pad, tm.width + pad * 2, 16 + pad);
  ctx.fillStyle = diff >= 0 ? "#0ecb81" : "#f6465d";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(label, mx, my);
  ctx.textAlign = "start";
}

/* ─── Utility ─── */

function ptSegDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1, dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
