export const validar=(esquema,origen='body')=>(req,res,next)=>{
  const resultado=esquema.safeParse(req[origen]);
  if(!resultado.success)return res.status(400).json({exito:false,codigo:'DATOS_INVALIDOS',mensaje:'Revise los datos enviados.',detalles:resultado.error.issues.map(i=>({campo:i.path.join('.'),mensaje:i.message}))});
  req.datosValidados ??= {};
  req.datosValidados[origen]=resultado.data;
  next();
};
