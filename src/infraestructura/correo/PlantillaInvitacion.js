const escapar = (valor) => String(valor ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

export function crearContenidoInvitacion({ invitacion, token, urlBase }) {
  const enlace = new URL('/invitaciones', urlBase);
  enlace.searchParams.set('token', token);
  const nombre = `${invitacion.nombreDestinatario} ${invitacion.apellidoDestinatario}`;
  const html = `<!doctype html>
<html lang="es"><body style="font-family:Arial,sans-serif;color:#202124">
  <h1>Invitación a Rentify</h1>
  <p>Hola ${escapar(nombre)},</p>
  <p>Has recibido una invitación para vincularte como arrendatario de una unidad en Rentify.</p>
  <p><a href="${escapar(enlace.toString())}" style="background:#2457d6;color:#fff;padding:12px 18px;text-decoration:none;border-radius:6px">Revisar invitación</a></p>
  <p>Este enlace vence el ${escapar(invitacion.venceEn.toISOString())} y solo puede utilizarse una vez.</p>
  <p>Si no esperabas esta invitación, puedes ignorar este correo.</p>
</body></html>`;
  return { enlace: enlace.toString(), asunto: 'Invitación a Rentify', html };
}
