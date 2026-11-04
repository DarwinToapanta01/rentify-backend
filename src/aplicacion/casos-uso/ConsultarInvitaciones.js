import { ErrorDominio } from '../../dominio/errores/ErrorDominio.js';
import { CorreoElectronico } from '../../dominio/objetos-valor/CorreoElectronico.js';

export class ConsultarInvitaciones {
  constructor(repositorio) {
    this.repositorio = repositorio;
  }

  porArrendador(arrendadorId) {
    return this.repositorio.listarPorArrendador(arrendadorId);
  }

  porArrendatario({ usuarioId, correo, correoVerificado }) {
    if (!correoVerificado) {
      throw new ErrorDominio('CORREO_NO_VERIFICADO', 'El proveedor de identidad debe confirmar el correo electrónico.');
    }
    return this.repositorio.listarPorDestinatario(usuarioId, new CorreoElectronico(correo).toString());
  }
}
