export const unidadesHabilitadas = unidades => (Array.isArray(unidades) ? unidades : []).filter(unidad => unidad.habilitada === true);
export const puedeConfirmarInvitacion = ({ unitId, tenant }) => Boolean(unitId && tenant?.id);
