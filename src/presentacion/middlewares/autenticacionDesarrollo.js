import { obtenerPrisma } from '../../infraestructura/persistencia/clientePrisma.js';
// SOLO para desarrollo local y Postman. Nunca habilitar en producción.
// No confía en roles enviados en headers; consulta al usuario registrado en DB.
export const exigirArrendador=async(req,res,next)=>{
  try{
    if(process.env.NODE_ENV==='production'||process.env.AUTH_MODO!=='desarrollo'){
      return res.status(503).json({exito:false,codigo:'OIDC_PENDIENTE',mensaje:'La autenticación OIDC todavía no está configurada.'});
    }
    const id=req.get('x-usuario-demo');
    if(!id||! /^[0-9a-fA-F-]{36}$/.test(id))return res.status(401).json({exito:false,codigo:'NO_AUTENTICADO',mensaje:'Indique un usuario de desarrollo válido.'});
    const usuario=await obtenerPrisma().usuario.findUnique({where:{id}});
    if(!usuario||usuario.rol!=='ARRENDADOR')return res.status(403).json({exito:false,codigo:'ACCESO_DENEGADO',mensaje:'Solo puede acceder un arrendador autorizado.'});
    req.usuario={id:usuario.id,rol:usuario.rol};next();
  }catch(error){next(error);}
};
