import { randomUUID } from 'node:crypto';
import { crearCabecerasServicio } from '@rentify/service-auth';
import { ErrorDominio } from '../dominio/errores.js';

export class ObtenerSnapshotsContrato {
  constructor({ usuariosUrl, propiedadesUrl, secret, fetchImpl = fetch }) {
    Object.assign(this, { usuariosUrl, propiedadesUrl, secret, fetchImpl });
  }
  async consultar(baseUrl, path) {
    try {
      const headers = crearCabecerasServicio({ secret: this.secret, path, nonce: randomUUID() });
      const respuesta = await this.fetchImpl(`${baseUrl}${path}`, { headers, signal: AbortSignal.timeout(5000) });
      if (respuesta.status === 404) throw new ErrorDominio('DATOS_CONTRACTUALES_INCOMPLETOS', 'Faltan datos contractuales.', 422);
      if (!respuesta.ok) throw new Error();
      return (await respuesta.json()).datos;
    } catch (error) {
      if (error instanceof ErrorDominio) throw error;
      throw new ErrorDominio('SERVICIO_EXTERNO_NO_DISPONIBLE', 'No se pudieron obtener los datos contractuales.', 503);
    }
  }
  async obtener(contrato) {
    const perfil = id => this.consultar(this.usuariosUrl, `/interno/v1/usuarios/${id}/snapshot-contractual`);
    const [arrendador, arrendatario, inmueble] = await Promise.all([
      perfil(contrato.arrendadorId), perfil(contrato.inquilinoId),
      this.consultar(this.propiedadesUrl, `/interno/v1/propietarios/${contrato.arrendadorId}/unidades/${contrato.unidadId}/snapshot-contractual`)
    ]);
    return { arrendador, arrendatario, ...inmueble, contrato };
  }
}
