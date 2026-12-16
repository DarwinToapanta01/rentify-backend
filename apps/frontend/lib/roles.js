export const tieneCapacidad = (perfil, capacidad) => Array.isArray(perfil?.capacidades) && perfil.capacidades.includes(capacidad);
export const experiencia = (perfil) => tieneCapacidad(perfil, 'ARRENDADOR') ? 'ARRENDADOR' : 'ARRENDATARIO';

export const seccionesPorPerfil = (perfil) => experiencia(perfil) === 'ARRENDADOR'
  ? ['inicio', 'perfil', 'propiedades', 'arrendamientos', 'finanzas']
  : ['inicio', 'perfil', 'arrendamientos', 'finanzas'];
