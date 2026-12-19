'use client';
import { useEffect, useRef } from 'react';
import { RotateCcw } from 'lucide-react';

export default function SignaturePad({ onChange, disabled }) {
  const canvas = useRef(null);
  const trazos = useRef([]);
  const pointer = useRef(null);
  const cambio = useRef(onChange);
  cambio.current = onChange;

  function dibujar() {
    const elemento = canvas.current;
    if (!elemento) return;
    const ctx = elemento.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, elemento.width, elemento.height);
    ctx.strokeStyle = '#172027';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.7 * elemento.width / Math.max(1, elemento.clientWidth);
    for (const trazo of trazos.current) {
      if (trazo.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(trazo[0].x * elemento.width, trazo[0].y * elemento.height);
      for (const punto of trazo.slice(1)) ctx.lineTo(punto.x * elemento.width, punto.y * elemento.height);
      ctx.stroke();
    }
  }

  useEffect(() => {
    const elemento = canvas.current;
    function ajustar() {
      const { width, height } = elemento.getBoundingClientRect();
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2, 1600 / width, 800 / height);
      elemento.width = Math.max(1, Math.round(width * dpr));
      elemento.height = Math.max(1, Math.round(height * dpr));
      dibujar();
    }
    const observer = new ResizeObserver(ajustar);
    observer.observe(elemento);
    ajustar();
    return () => observer.disconnect();
  }, []);

  function punto(event) {
    const bounds = canvas.current.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)), y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) };
  }

  function iniciar(event) {
    if (disabled || pointer.current !== null || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    pointer.current = event.pointerId;
    trazos.current.push([punto(event)]);
    event.currentTarget.setPointerCapture(event.pointerId);
    cambio.current(null);
  }

  function mover(event) {
    if (pointer.current !== event.pointerId) return;
    const trazo = trazos.current.at(-1), actual = punto(event), anterior = trazo.at(-1);
    if (actual.x === anterior.x && actual.y === anterior.y) return;
    trazo.push(actual);
    dibujar();
  }

  function terminar(event) {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    const elemento = canvas.current;
    if (elemento.hasPointerCapture(event.pointerId)) elemento.releasePointerCapture(event.pointerId);
    const hayFirma = trazos.current.some(trazo => trazo.length > 1);
    cambio.current(hayFirma ? elemento.toDataURL('image/png').split(',')[1] : null);
  }

  function limpiar() {
    pointer.current = null;
    trazos.current = [];
    dibujar();
    cambio.current(null);
  }

  return <div className="min-w-0 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2"><span id="firma-instrucciones" className="text-sm font-semibold text-slate-700">Dibuje su firma con el ratón, dedo o lápiz.</span><button type="button" className="btn btn-secondary" disabled={disabled} onClick={limpiar}><RotateCcw size={16}/>Limpiar</button></div>
    <canvas ref={canvas} aria-label="Área para dibujar firma" aria-describedby="firma-instrucciones" className="block w-full h-40 sm:h-48 min-w-0 rounded-lg border border-slate-300 bg-white touch-none cursor-crosshair" style={{ touchAction: 'none' }} onPointerDown={iniciar} onPointerMove={mover} onPointerUp={terminar} onPointerCancel={terminar} onLostPointerCapture={terminar}/>
    <p className="text-xs text-slate-500">Se guarda únicamente la imagen estática de la firma.</p>
  </div>;
}
