export const opcionesOnboarding = {
  ARRENDADOR: { titulo:'Quiero administrar propiedades', descripcion:'Permite registrar inmuebles y administrar arrendamientos.' },
  ARRENDATARIO: { titulo:'Quiero alquilar un inmueble', descripcion:'Permite recibir invitaciones, revisar contratos y gestionar pagos.' }
};

export function mensajeOnboarding(error) {
  if (error?.status === 401) return 'Su sesión ha expirado. Inicie sesión nuevamente.';
  if (error?.status === 403) return 'Su cuenta no tiene autorización para completar este registro.';
  if (error?.status === 409) return 'Existe una selección incompatible para esta cuenta. No se ha cambiado su rol; contacte a soporte.';
  if (error?.status === 429) return 'Se realizaron demasiados intentos. Espere antes de volver a intentarlo.';
  if (error?.status === 503) return 'No se pudo confirmar el registro. Intente nuevamente con la misma opción.';
  return 'No se pudo completar el registro. Compruebe su conexión e intente nuevamente con la misma opción.';
}
