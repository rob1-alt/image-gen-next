"use client";

import { useCallback, useRef, useState } from "react";
import Image from "next/image";

type Status = "idle" | "running" | "done" | "error";

export default function Home() {
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [prompt, setPrompt]           = useState("");
  const [steps, setSteps]             = useState(28);
  const [guidance, setGuidance]       = useState(3.5);
  const [width, setWidth]             = useState(1024);
  const [height, setHeight]           = useState(1024);

  const [status, setStatus]       = useState<Status>("idle");
  const [statusMsg, setStatusMsg] = useState("");
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [blobUrl, setBlobUrl]     = useState<string | null>(null);
  const [error, setError]         = useState<string | null>(null);
  const [dragOver, setDragOver]   = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- Image loading ---
  const loadFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => setImageBase64(e.target?.result as string);
    reader.readAsDataURL(file);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) loadFile(file);
    },
    [loadFile]
  );

  // --- Generate ---
  async function generate() {
    if (!prompt.trim()) {
      setError("Le prompt est requis.");
      return;
    }
    setError(null);
    setOutputUrl(null);
    setBlobUrl(null);
    setStatus("running");
    setStatusMsg("Envoi de la requête...");

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, imageBase64, steps, guidance, width, height }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Erreur inconnue");
      }

      setOutputUrl(data.url);
      setStatus("done");
      setStatusMsg("Génération terminée");

      // Pre-fetch as blob for reliable download
      fetch(data.url)
        .then((r) => r.blob())
        .then((blob) => setBlobUrl(URL.createObjectURL(blob)))
        .catch(() => {});
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      setStatus("error");
      setStatusMsg("Erreur");
    }
  }

  const isRunning = status === "running";

  return (
    <div className="flex flex-col min-h-screen" style={{ background: "#0f0f11", color: "#e8e8ed" }}>
      {/* HEADER */}
      <header
        className="flex items-center gap-3 px-8 py-4 border-b"
        style={{ background: "#13131a", borderColor: "#222" }}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
            stroke="#6c63ff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <h1 className="font-semibold text-white tracking-tight">
          Image Generator — Replicate
        </h1>
      </header>

      {/* MAIN LAYOUT */}
      <main className="flex flex-1 overflow-hidden">
        {/* LEFT PANEL */}
        <aside
          className="flex flex-col gap-6 p-6 overflow-y-auto border-r"
          style={{ width: 380, minWidth: 320, background: "#13131a", borderColor: "#222" }}
        >
          {/* Section: Image */}
          <SectionTitle>Image source</SectionTitle>

          <div
            className="relative rounded-xl border-2 border-dashed flex flex-col items-center justify-center cursor-pointer overflow-hidden transition-colors"
            style={{
              height: 200,
              borderColor: dragOver ? "#6c63ff" : imageBase64 ? "#6c63ff" : "#2e2e3e",
              background: dragOver ? "#1a1a2a" : "transparent",
            }}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => !imageBase64 && fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && loadFile(e.target.files[0])}
            />
            {imageBase64 ? (
              <>
                <Image
                  src={imageBase64}
                  alt="Source"
                  fill
                  className="object-cover rounded-xl"
                />
                <button
                  onClick={(e) => { e.stopPropagation(); setImageBase64(null); }}
                  className="absolute top-2 right-2 z-10 flex items-center justify-center w-7 h-7 rounded-full text-white text-sm"
                  style={{ background: "rgba(0,0,0,.7)" }}
                >
                  ✕
                </button>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 pointer-events-none">
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#444" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="3" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
                <span className="text-sm" style={{ color: "#555" }}>
                  Glisser une image ou cliquer
                </span>
              </div>
            )}
          </div>

          {/* Section: Prompt */}
          <SectionTitle>Prompt</SectionTitle>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe the transformation or generation you want…"
            rows={5}
            className="w-full rounded-xl px-4 py-3 text-sm resize-y outline-none transition-colors"
            style={{
              background: "#1e1e28",
              border: "1px solid #2e2e3e",
              color: "#e8e8ed",
              lineHeight: 1.6,
            }}
            onFocus={(e) => (e.target.style.borderColor = "#6c63ff")}
            onBlur={(e) => (e.target.style.borderColor = "#2e2e3e")}
          />

          {/* Section: Params */}
          <SectionTitle>Paramètres</SectionTitle>
          <div className="flex flex-col gap-4">
            <SliderParam
              label="Steps"
              value={steps}
              min={1} max={50}
              onChange={setSteps}
            />
            <SliderParam
              label="Guidance scale"
              value={guidance}
              min={1} max={20} step={0.5}
              onChange={setGuidance}
            />
            <div className="flex gap-4">
              <NumberParam label="Width" value={width} onChange={setWidth} />
              <NumberParam label="Height" value={height} onChange={setHeight} />
            </div>
          </div>

          {/* Generate button */}
          <button
            onClick={generate}
            disabled={isRunning}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-white transition-all"
            style={{
              background: "linear-gradient(135deg, #6c63ff, #8b5cf6)",
              opacity: isRunning ? 0.5 : 1,
              cursor: isRunning ? "not-allowed" : "pointer",
            }}
          >
            {isRunning && <Spinner />}
            {isRunning ? "Génération..." : "Générer"}
          </button>
        </aside>

        {/* RIGHT PANEL */}
        <section className="flex-1 flex flex-col items-center justify-center gap-5 p-10">
          {!outputUrl && !error && (
            <div className="flex flex-col items-center gap-4" style={{ color: "#333" }}>
              <svg width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
              <p className="text-sm">L&apos;image générée apparaîtra ici</p>
            </div>
          )}

          {outputUrl && (
            <div className="flex flex-col items-center gap-4 w-full max-w-2xl">
              <div className="relative w-full rounded-2xl overflow-hidden shadow-2xl" style={{ border: "1px solid #222" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={outputUrl}
                  alt="Generated"
                  className="w-full object-contain rounded-2xl"
                  style={{ maxHeight: "70vh" }}
                />
              </div>
              <a
                href={blobUrl ?? outputUrl}
                download="generated.png"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-colors"
                style={{ background: "#1e1e28", border: "1px solid #2e2e3e", color: "#e8e8ed" }}
                onMouseEnter={(e) => (e.currentTarget.style.borderColor = "#6c63ff")}
                onMouseLeave={(e) => (e.currentTarget.style.borderColor = "#2e2e3e")}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Télécharger
              </a>
            </div>
          )}

          {error && (
            <div
              className="max-w-xl w-full rounded-xl px-5 py-4 text-sm leading-relaxed"
              style={{ background: "#2a1519", border: "1px solid #6b2d35", color: "#f87171" }}
            >
              Erreur : {error}
            </div>
          )}

          {status !== "idle" && (
            <div className="flex items-center gap-2 text-xs" style={{ color: "#555" }}>
              <span
                className="w-2 h-2 rounded-full"
                style={{
                  background:
                    status === "running" ? "#f59e0b" :
                    status === "done"    ? "#22c55e" :
                    status === "error"   ? "#ef4444" : "#555",
                  animation: status === "running" ? "pulse 1s infinite" : undefined,
                }}
              />
              {statusMsg}
            </div>
          )}
        </section>
      </main>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:.4; } }
      `}</style>
    </div>
  );
}

// --- Sub-components ---

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: "#555" }}>
      {children}
    </p>
  );
}

function SliderParam({
  label, value, min, max, step = 1, onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between text-xs" style={{ color: "#888" }}>
        <span>{label}</span>
        <span style={{ color: "#6c63ff", fontWeight: 600 }}>{value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}

function NumberParam({
  label, value, onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5 flex-1">
      <label className="text-xs" style={{ color: "#888" }}>{label}</label>
      <input
        type="number"
        value={value}
        min={256}
        max={2048}
        step={64}
        onChange={(e) => onChange(parseInt(e.target.value))}
        className="rounded-lg px-3 py-1.5 text-sm outline-none w-full"
        style={{ background: "#1e1e28", border: "1px solid #2e2e3e", color: "#e8e8ed" }}
      />
    </div>
  );
}

function Spinner() {
  return (
    <span
      className="w-4 h-4 rounded-full border-2 inline-block"
      style={{
        borderColor: "rgba(255,255,255,.3)",
        borderTopColor: "#fff",
        animation: "spin .7s linear infinite",
      }}
    />
  );
}
