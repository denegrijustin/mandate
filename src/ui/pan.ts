import { useEffect, useRef, useState } from 'react';
/** Dragging, pinching and zooming for a flat map of W by H units. A press that moved is a drag and never a tap. */
export function usePan(W: number, H: number, max: number, first = 1) {
  const box = useRef<HTMLDivElement>(null), [v, setV] = useState({ x: W / 2, y: H / 2, z: first }), [size, setSize] = useState({ w: 360, h: 400 }), drag = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0);
  useEffect(() => { const el = box.current?.querySelector('svg') ?? box.current; if (!el || typeof ResizeObserver === 'undefined') return; const o = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setSize({ w: r.width || 360, h: r.height || 400 }); }); o.observe(el); return () => o.disconnect(); }, []);
  const fit = Math.min(size.w / W, size.h / H), k = fit * v.z, vw = size.w / k, vh = size.h / k, u = 1 / k;
  const clampV = (n: typeof v) => { const z = Math.min(max, Math.max(1, n.z)), f = fit * z, hw = size.w / f / 2, hh = size.h / f / 2; return { z, x: hw * 2 >= W ? W / 2 : Math.min(W - hw, Math.max(hw, n.x)), y: hh * 2 >= H ? H / 2 : Math.min(H - hh, Math.max(hh, n.y)) }; };
  const zoom = (m: number) => setV((o) => clampV({ ...o, z: o.z * m }));
  const down = (e: React.PointerEvent) => { drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (drag.current.size === 1) moved.current = 0; };
  const move = (e: React.PointerEvent) => { const p = drag.current.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; moved.current += Math.abs(dx) + Math.abs(dy); if (moved.current > 6 && !e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId); const o = [...drag.current].find(([id]) => id !== e.pointerId)?.[1];
    if (o) { const was = Math.hypot(p.x - o.x, p.y - o.y), now = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (was > 0) zoom(now / was); } else setV((s) => clampV({ ...s, x: s.x - dx * u, y: s.y - dy * u })); drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const up = (e: React.PointerEvent) => { drag.current.delete(e.pointerId); };
  return { box, v, setV, size, u, vw, vh, zoom, reset: () => setV({ x: W / 2, y: H / 2, z: 1 }), tapped: () => moved.current < 8, on: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, onWheel: (e: React.WheelEvent) => zoom(e.deltaY < 0 ? 1.18 : 0.85) } };
}
