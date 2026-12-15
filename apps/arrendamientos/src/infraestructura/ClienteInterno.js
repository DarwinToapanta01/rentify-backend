import { randomUUID } from 'node:crypto';
import { crearCabecerasContexto } from '@rentify/service-auth';
import { ErrorDominio } from '../dominio/errores.js';

export class ClienteInterno {
  constructor({ baseUrl, secret, fetchImpl=fetch, timeoutMs=2000 }) { Object.assign(this,{baseUrl,secret,fetchImpl,timeoutMs}); }
  async get(path, identidad) {
    const headers=crearCabecerasContexto({secret:this.secret,method:'GET',path,userId:identidad.id,capabilities:identidad.capacidades,externalSubject:identidad.identidadExterna,nonce:randomUUID()});
    const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),this.timeoutMs);
    try { const response=await this.fetchImpl(`${this.baseUrl}${path}`,{headers,signal:controller.signal}); const body=await response.json();
      if(response.status===404) throw new ErrorDominio('RECURSO_EXTERNO_NO_ENCONTRADO','El recurso externo no existe.',400);
      if(!response.ok) throw new ErrorDominio('SERVICIO_EXTERNO_NO_DISPONIBLE','No se pudo validar el recurso externo.',503);
      return body.datos ?? body;
    } catch(error) { if(error instanceof ErrorDominio) throw error; throw new ErrorDominio('SERVICIO_EXTERNO_NO_DISPONIBLE','Servicio externo no disponible.',503); }
    finally { clearTimeout(timer); }
  }
}
