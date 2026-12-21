import { useEffect, useRef, useState } from "react";

const SIZE = 512;

function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Synthetic axial chest-CT phantom. Clearly a reference phantom, never a real scan. */
function drawPhantom(canvas, { slice, total, seed, lesion }) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const rnd = rng((seed || 7) * 131 + slice * 17 + 3);
  const t = total > 1 ? slice / (total - 1) : 0.5;

  ctx.fillStyle = "#04070c";
  ctx.fillRect(0, 0, W, H);

  const g = 0.8 + 0.2 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
  const cx = W * 0.5;
  const cy = H * 0.52;
  const rx = W * 0.34 * g;
  const ry = H * 0.29 * g;

  const body = ctx.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.2, cx, cy, Math.max(rx, ry) * 1.05);
  body.addColorStop(0, "#8f959e");
  body.addColorStop(0.72, "#787e88");
  body.addColorStop(1, "#464b53");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  const lungScale = 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.02) / 0.96)));
  [[0.345, 0], [0.655, 1]].forEach(([lx]) => {
    const ex = W * lx;
    const ey = H * 0.5;
    const erx = W * 0.125 * g * lungScale;
    const ery = H * 0.185 * g * lungScale;
    const grad = ctx.createRadialGradient(ex, ey, erx * 0.1, ex, ey, Math.max(erx, ery));
    grad.addColorStop(0, "#0a0f16");
    grad.addColorStop(0.78, "#131a23");
    grad.addColorStop(1, "#222a34");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(ex, ey, erx, ery, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(198,210,224,0.34)";
    ctx.lineWidth = Math.max(1, W * 0.0035);
    for (let v = 0; v < 5; v++) {
      const a = -0.9 + v * 0.45 + rnd() * 0.2;
      ctx.beginPath();
      ctx.moveTo(W * 0.5, H * 0.5);
      ctx.quadraticCurveTo(
        ex + Math.cos(a) * erx * 0.55,
        ey + Math.sin(a) * ery * 0.55,
        ex + Math.cos(a) * erx * 0.92,
        ey + Math.sin(a) * ery * 0.92,
      );
      ctx.stroke();
    }
  });

  ctx.fillStyle = "#8c929b";
  ctx.beginPath();
  ctx.ellipse(W * 0.5, H * 0.47, W * 0.055 * g, H * 0.15 * g, 0, 0, Math.PI * 2);
  ctx.fill();

  if (t > 0.4) {
    const heart = ctx.createRadialGradient(W * 0.455, H * 0.585, W * 0.01, W * 0.465, H * 0.585, W * 0.12);
    heart.addColorStop(0, "#9aa1ab");
    heart.addColorStop(1, "#7c838d");
    ctx.fillStyle = heart;
    ctx.beginPath();
    ctx.ellipse(W * 0.465, H * 0.585, W * 0.095 * g, H * 0.105 * g, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#d6dae0";
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.815, W * 0.045 * g, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#4a4f57";
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.815, W * 0.018 * g, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#dfe3e9";
  ctx.fillRect(W * 0.485, H * 0.115, W * 0.03, H * 0.042);

  for (let k = 0; k < 15; k++) {
    const ang = (k / 15) * Math.PI * 2;
    const x = cx + Math.cos(ang) * rx * 0.91;
    const y = cy + Math.sin(ang) * ry * 0.91;
    if (y > cy + ry * 0.55) continue;
    ctx.fillStyle = "rgba(228,234,242,0.5)";
    ctx.beginPath();
    ctx.ellipse(x, y, W * 0.013, H * 0.008, ang, 0, Math.PI * 2);
    ctx.fill();
  }

  if (lesion && Math.abs(slice - lesion.slice_index) <= 1) {
    const falloff = slice === lesion.slice_index ? 1 : 0.6;
    const lx = (lesion.pos_x ?? 0.62) * W;
    const ly = (lesion.pos_y ?? 0.47) * H;
    const rad = Math.max(6, (lesion.pos_r ?? 0.05) * W * falloff);
    const ng = ctx.createRadialGradient(lx, ly, rad * 0.12, lx, ly, rad);
    ng.addColorStop(0, "#f4f8fd");
    ng.addColorStop(0.5, "#cbd3dd");
    ng.addColorStop(1, "rgba(120,130,145,0)");
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(lx, ly, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 2400; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    ctx.fillStyle = `rgba(210,220,232,${(rnd() * 0.05).toFixed(3)})`;
    ctx.fillRect(x, y, 1, 1);
  }

  const vig = ctx.createRadialGradient(cx, cy, Math.max(rx, ry) * 0.7, cx, cy, Math.max(W, H) * 0.75);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

const WINDOWS = [
  { id: "lung", label: "Lung", bright: 128, contrast: 132 },
  { id: "soft", label: "Soft tissue", bright: 104, contrast: 96 },
  { id: "bone", label: "Bone", bright: 158, contrast: 168 },
];

export default function ScanViewer({ study, lesion, comparisonLabel = "" }) {
  const total = study?.slice_count || 1;
  const canvasRef = useRef(null);
  const frameRef = useRef(null);
  const drag = useRef(null);

  const [slice, setSlice] = useState(0);
  const [brightness, setBrightness] = useState(128);
  const [contrast, setContrast] = useState(132);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showOverlay, setShowOverlay] = useState(true);

  useEffect(() => {
    setSlice(lesion?.slice_index ?? Math.floor(total / 2));
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [study?.id, lesion?.id, lesion?.slice_index, total]);

  useEffect(() => {
    if (study?.render_mode !== "synthetic" || !canvasRef.current) return;
    drawPhantom(canvasRef.current, {
      slice,
      total,
      seed: study.seed || 7,
      lesion,
    });
  }, [slice, total, study?.render_mode, study?.seed, lesion]);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const onWheel = (e) => {
      e.preventDefault();
      setZoom((z) => Math.min(6, Math.max(1, z - e.deltaY * 0.0016)));
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (e) => {
    drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    setPan({
      x: drag.current.px + (e.clientX - drag.current.x),
      y: drag.current.py + (e.clientY - drag.current.y),
    });
  };
  const onPointerUp = () => { drag.current = null; };

  const onKeyDown = (e) => {
    if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); setSlice((s) => Math.min(total - 1, s + 1)); }
    if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); setSlice((s) => Math.max(0, s - 1)); }
  };

  const lesionHere = lesion && Math.abs(slice - lesion.slice_index) <= 1;

  return (
    <div className="flex flex-col" style={{ minHeight: 0, height: "100%", flex: "1 1 auto" }}>
      <div
        ref={frameRef}
        tabIndex={0}
        role="application"
        aria-label={`Image viewer, slice ${slice + 1} of ${total}`}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        className="relative flex-1 overflow-hidden"
        style={{
          background: "#02050a",
          cursor: zoom > 1 ? "grab" : "default",
          touchAction: "none",
          minHeight: 0,
          outline: "none",
        }}
      >
        {study?.render_mode === "synthetic" && (
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transition: drag.current ? "none" : "transform 120ms ease-out",
            }}
          >
            <div className="relative" style={{ height: "100%", maxWidth: "100%", aspectRatio: "1 / 1" }}>
              <canvas
                ref={canvasRef}
                width={SIZE}
                height={SIZE}
                className="absolute inset-0 h-full w-full"
                style={{ filter: `brightness(${brightness}%) contrast(${contrast}%)` }}
              />
              {showOverlay && lesionHere && (
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                  <line x1={(lesion.pos_x ?? 0.62) * 100} y1="0" x2={(lesion.pos_x ?? 0.62) * 100} y2="100" stroke="#00e5ff" strokeWidth="0.15" strokeDasharray="1.4 1.6" opacity="0.55" />
                  <line x1="0" y1={(lesion.pos_y ?? 0.47) * 100} x2="100" y2={(lesion.pos_y ?? 0.47) * 100} stroke="#00e5ff" strokeWidth="0.15" strokeDasharray="1.4 1.6" opacity="0.55" />
                  <ellipse
                    cx={(lesion.pos_x ?? 0.62) * 100}
                    cy={(lesion.pos_y ?? 0.47) * 100}
                    rx={(lesion.pos_r ?? 0.05) * 100 * 1.18}
                    ry={(lesion.pos_r ?? 0.05) * 100 * 1.18}
                    fill="rgba(0,229,255,0.07)"
                    stroke="#00e5ff"
                    strokeWidth="0.42"
                  />
                  <ellipse
                    cx={(lesion.pos_x ?? 0.62) * 100}
                    cy={(lesion.pos_y ?? 0.47) * 100}
                    rx={(lesion.pos_r ?? 0.05) * 100 * 1.55}
                    ry={(lesion.pos_r ?? 0.05) * 100 * 1.55}
                    fill="none"
                    stroke="#00e5ff"
                    strokeWidth="0.18"
                    strokeDasharray="2 2"
                    opacity="0.6"
                  />
                </svg>
              )}
            </div>
          </div>
        )}

        {study?.render_mode === "dicomweb" && study?.viewer_url && (
          <iframe
            title="DICOMweb viewer"
            src={study.viewer_url}
            className="absolute inset-0 h-full w-full border-0"
            // Empty sandbox: no scripts, forms, popups, or top navigation.
            // DICOMweb / OHIF stay unwired, so a stored viewer URL cannot run in this page.
            sandbox=""
            referrerPolicy="no-referrer"
          />
        )}

        {study?.render_mode !== "synthetic" && !(study?.render_mode === "dicomweb" && study?.viewer_url) && (
          <div className="absolute inset-0 grid place-content-center gap-3 p-8 text-center">
            <p className="ol-mono" style={{ fontSize: 11, letterSpacing: "0.12em", color: "var(--as1-warn)" }}>
              NO RENDERABLE PIXEL DATA
            </p>
            <p style={{ fontSize: 13, color: "var(--as1-text-2)", maxWidth: 360, lineHeight: 1.6 }}>
              This study&rsquo;s DICOM pixel data is stored privately and referenced by URI. Connect a DICOMweb
              endpoint or an OHIF viewer in Settings to render it here.
            </p>
          </div>
        )}

        {/* corner brackets + HUD */}
        <div className="pointer-events-none absolute inset-3" aria-hidden="true">
          <span className="absolute left-0 top-0 h-4 w-4 border-l border-t" style={{ borderColor: "rgba(0,229,255,0.45)" }} />
          <span className="absolute right-0 top-0 h-4 w-4 border-r border-t" style={{ borderColor: "rgba(0,229,255,0.45)" }} />
          <span className="absolute bottom-0 left-0 h-4 w-4 border-b border-l" style={{ borderColor: "rgba(0,229,255,0.45)" }} />
          <span className="absolute bottom-0 right-0 h-4 w-4 border-b border-r" style={{ borderColor: "rgba(0,229,255,0.45)" }} />
        </div>

        <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1" aria-hidden="true">
          <span className="ol-mono" style={{ fontSize: 10, letterSpacing: "0.12em", color: "var(--as1-accent)" }}>
            {study?.modality || "CT"} · AXIAL
          </span>
          <span className="ol-mono" style={{ fontSize: 10, color: "var(--as1-text-2)" }}>
            {study?.deidentified_id || "—"}
          </span>
          {comparisonLabel && (
            <span className="ol-mono" style={{ fontSize: 10, color: "var(--as1-icy)" }}>{comparisonLabel}</span>
          )}
        </div>

        <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-3" aria-hidden="true">
          <span className="ol-mono" style={{ fontSize: 10, color: "var(--as1-text-2)" }}>
            IMG {String(slice + 1).padStart(3, "0")}/{String(total).padStart(3, "0")}
          </span>
          <span className="ol-mono" style={{ fontSize: 10, color: "var(--as1-text-2)" }}>Z {Math.round(zoom * 100)}%</span>
        </div>

        {lesionHere && showOverlay && (
          <div
            className="pointer-events-none absolute"
            style={{
              left: `${16 + (lesion.pos_x ?? 0.62) * 64}%`,
              top: `${18 + (lesion.pos_y ?? 0.47) * 56}%`,
            }}
          >
            <div className="flex items-center gap-2">
              <span style={{ width: 14, height: 1, background: "var(--as1-accent)" }} />
              <span
                className="ol-mono"
                style={{
                  fontSize: 10,
                  letterSpacing: "0.04em",
                  color: "var(--as1-accent)",
                  background: "rgba(3,18,26,0.85)",
                  padding: "2px 5px",
                  borderRadius: 3,
                  border: "1px solid rgba(0,229,255,0.35)",
                  whiteSpace: "nowrap",
                }}
              >
                {lesion.label || "Lesion"} · {Number(lesion.diameter_mm).toFixed(1)} mm
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-3 py-2" style={{ borderColor: "var(--as1-hairline)" }}>
        <div className="flex min-w-[150px] flex-1 items-center gap-2">
          <button className="ol-btn ol-btn--sm ol-btn--ghost" type="button" aria-label="Previous slice" onClick={() => setSlice((s) => Math.max(0, s - 1))}>−</button>
          <input
            className="ol-range flex-1"
            type="range"
            min={0}
            max={Math.max(0, total - 1)}
            value={slice}
            aria-label="Slice"
            onChange={(e) => setSlice(Number(e.target.value))}
          />
          <button className="ol-btn ol-btn--sm ol-btn--ghost" type="button" aria-label="Next slice" onClick={() => setSlice((s) => Math.min(total - 1, s + 1))}>+</button>
        </div>

        <div className="flex items-center gap-1">
          {WINDOWS.map((w) => (
            <button
              key={w.id}
              type="button"
              className="ol-btn ol-btn--sm"
              style={{
                borderColor: brightness === w.bright && contrast === w.contrast ? "rgba(0,229,255,0.5)" : undefined,
                color: brightness === w.bright && contrast === w.contrast ? "var(--as1-accent)" : undefined,
              }}
              onClick={() => { setBrightness(w.bright); setContrast(w.contrast); }}
            >
              {w.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label className="ol-mono flex items-center gap-1" style={{ fontSize: 9.5, color: "var(--as1-text-muted)" }}>
            B
            <input className="ol-range w-14" type="range" min={40} max={220} value={brightness} aria-label="Brightness" onChange={(e) => setBrightness(Number(e.target.value))} />
          </label>
          <label className="ol-mono flex items-center gap-1" style={{ fontSize: 9.5, color: "var(--as1-text-muted)" }}>
            C
            <input className="ol-range w-14" type="range" min={40} max={260} value={contrast} aria-label="Contrast" onChange={(e) => setContrast(Number(e.target.value))} />
          </label>
        </div>

        <div className="flex items-center gap-1">
          <button type="button" className="ol-btn ol-btn--sm" onClick={() => setZoom((z) => Math.min(6, z + 0.25))} aria-label="Zoom in">Zoom +</button>
          <button type="button" className="ol-btn ol-btn--sm" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} aria-label="Reset view">Reset</button>
          <button
            type="button"
            className="ol-btn ol-btn--sm"
            aria-pressed={showOverlay}
            style={{ color: showOverlay ? "var(--as1-accent)" : undefined, borderColor: showOverlay ? "rgba(0,229,255,0.45)" : undefined }}
            onClick={() => setShowOverlay((v) => !v)}
          >
            AI overlay
          </button>
        </div>
      </div>
    </div>
  );
}