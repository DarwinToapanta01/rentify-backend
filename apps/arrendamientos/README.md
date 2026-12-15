# Arrendamientos

Servicio autónomo de invitaciones dirigidas por UUID, contratos, renovaciones y ocupación. Usa PostgreSQL propio y referencias externas sin claves foráneas a Usuarios o Propiedades.

RN-04 se aplica en PostgreSQL mediante una exclusión GiST sobre unidad y período `[inicio, fin)`, además de las transiciones de aplicación. La creación de invitaciones valida la unidad por la API de Propiedades. La activación consulta la garantía confirmada por la API de Finanzas.

La compatibilidad de invitaciones por token/correo del monolito todavía no está migrada: este bloque implementa invitaciones entre usuarios ya identificados por UUID. No se envían correos.
