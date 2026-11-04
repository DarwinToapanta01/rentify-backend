import { Router } from 'express';
import { obtenerSalud } from '../controladores/ControladorSalud.js';

export const rutasSalud = Router();
rutasSalud.get('/', obtenerSalud);
