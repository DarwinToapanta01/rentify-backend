export function obtenerSalud(_req, res) {
  res.json({ exito: true, aplicacion: 'Rentify', estado: 'operativo', version: '0.4.0' });
}
