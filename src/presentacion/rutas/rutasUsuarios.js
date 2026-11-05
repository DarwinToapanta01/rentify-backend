import { Router } from 'express';
import { obtenerUsuarioActual } from '../controladores/ControladorUsuarios.js';

export function crearRutasUsuarios({ middlewareAutenticacion }) {
  const rutas = Router();
  rutas.get('/usuarios/me', middlewareAutenticacion, obtenerUsuarioActual);
  return rutas;
}
