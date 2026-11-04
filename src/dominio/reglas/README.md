# Reglas del dominio

Las cinco reglas principales se expresan mediante servicios de dominio y la
invariante de `Cuota`. La carpeta se reserva para especificaciones o políticas
adicionales que no pertenezcan a una entidad ni a un servicio.

1. Puntualidad consecutiva: `CalculadorDescuentoPuntualidad`.
2. Mora simple diaria: `CalculadorMora`.
3. Inmutabilidad: `Cuota.asegurarEditable()`.
4. Disponibilidad: `ValidadorDisponibilidad` y futura restricción en PostgreSQL.
5. Liquidación de garantía: `CalculadorLiquidacionGarantia`.
