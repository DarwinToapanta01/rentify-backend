import { ErrorDominio } from './errores.js';

/** Valida información contractual ya obtenida de fuentes autorizadas. */
export function validarSnapshotContrato(snapshot) {
  const campos = [
    ['arrendador.nombre', snapshot?.arrendador?.nombre],
    ['arrendador.apellido', snapshot?.arrendador?.apellido],
    ['arrendador.tipoDocumento', snapshot?.arrendador?.tipoDocumento],
    ['arrendador.numeroIdentificacion', snapshot?.arrendador?.numeroIdentificacion],
    ['arrendatario.nombre', snapshot?.arrendatario?.nombre],
    ['arrendatario.apellido', snapshot?.arrendatario?.apellido],
    ['arrendatario.tipoDocumento', snapshot?.arrendatario?.tipoDocumento],
    ['arrendatario.numeroIdentificacion', snapshot?.arrendatario?.numeroIdentificacion],
    ['propiedad.direccion', snapshot?.propiedad?.direccion],
    ['propiedad.descripcion', snapshot?.propiedad?.descripcion],
    ['unidad.codigo', snapshot?.unidad?.codigo],
    ['unidad.tipo', snapshot?.unidad?.tipo],
    ['contrato.id', snapshot?.contrato?.id],
    ['contrato.inicio', snapshot?.contrato?.inicio],
    ['contrato.fin', snapshot?.contrato?.fin],
    ['contrato.canonMensual', snapshot?.contrato?.canonMensual],
    ['contrato.montoGarantia', snapshot?.contrato?.montoGarantia],
    ['contrato.diaVencimiento', snapshot?.contrato?.diaVencimiento],
  ];
  const faltantes = campos.filter(([, valor]) => valor === null || valor === undefined || String(valor).trim() === '').map(([campo]) => campo);
  if (faltantes.length) {
    const error = new ErrorDominio('DATOS_CONTRACTUALES_INCOMPLETOS', 'Complete los datos requeridos antes de generar el documento.', 422);
    error.faltantes = faltantes;
    throw error;
  }
  return snapshot;
}
