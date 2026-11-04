import { Router } from 'express';
import { obtenerUsuarioActual } from '../controladores/ControladorUsuarios.js';
import { autenticar } from '../middlewares/autenticar.js';

export const rutasUsuarios = Router();
rutasUsuarios.get('/usuarios/me', autenticar, obtenerUsuarioActual);
