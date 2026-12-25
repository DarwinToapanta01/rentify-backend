'use client';
import { useEffect, useRef } from 'react';

// One request per view. Explicit refreshes supersede older reads after mutations.
export function useSincronizacion(consultar, { clave, intervalo = 8000, activo = true } = {}) {
  const lectura = useRef(consultar);
  const ciclo = useRef(null);
  lectura.current = consultar;

  useEffect(() => {
    if (!activo) return;
    let timer, actual, pausado = false, fallos = 0, cerrado = false, manualEnCurso = false;
    const disponible = () => !cerrado && !pausado && !document.hidden && navigator.onLine;
    function detener() {
      clearTimeout(timer);
      actual?.abort();
      actual = null;
      manualEnCurso = false;
    }
    function programar() {
      clearTimeout(timer);
      if (disponible()) timer = setTimeout(() => ejecutar(false), Math.min(60000, intervalo * 2 ** fallos));
    }
    async function ejecutar(manual) {
      if (cerrado || manualEnCurso || (!manual && (!disponible() || actual))) return;
      detener();
      const controller = new AbortController();
      actual = controller;
      manualEnCurso = manual;
      try {
        await lectura.current(controller.signal, manual);
        if (!controller.signal.aborted) fallos = 0;
      } catch {
        if (!controller.signal.aborted) {
          fallos++;
          controller.abort();
        }
      } finally {
        if (actual === controller) {
          actual = null;
          manualEnCurso = false;
          programar();
        }
      }
    }
    function cambiarConexion() {
      if (!disponible()) detener();
      else if (!actual) ejecutar(false);
    }
    ciclo.current = {
      actualizar: () => ejecutar(true),
      pausar: () => { pausado = true; detener(); },
      reanudar: () => { pausado = false; programar(); }
    };
    document.addEventListener('visibilitychange', cambiarConexion);
    window.addEventListener('online', cambiarConexion);
    window.addEventListener('offline', cambiarConexion);
    cambiarConexion();
    return () => {
      cerrado = true;
      detener();
      ciclo.current = null;
      document.removeEventListener('visibilitychange', cambiarConexion);
      window.removeEventListener('online', cambiarConexion);
      window.removeEventListener('offline', cambiarConexion);
    };
  }, [clave, intervalo, activo]);

  return {
    actualizar: () => ciclo.current?.actualizar(),
    pausar: () => ciclo.current?.pausar(),
    reanudar: () => ciclo.current?.reanudar()
  };
}
