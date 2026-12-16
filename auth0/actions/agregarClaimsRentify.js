/**
 * Auth0 Post-Login Action.
 * Agrega claims de identidad verificados por Auth0.
 */
exports.onExecutePostLogin = async (event, api) => {
  const namespace = 'https://rentify.app';
  const rolesPermitidos = new Set(['ARRENDADOR', 'ARRENDATARIO']);
  const roles = [...new Set((event.authorization?.roles ?? [])
    .map((rol) => String(rol).trim().toUpperCase())
    .filter((rol) => rolesPermitidos.has(rol)))].sort();

  api.accessToken.setCustomClaim(`${namespace}/email`, event.user.email ?? null);
  api.accessToken.setCustomClaim(`${namespace}/email_verified`, event.user.email_verified === true);
  api.accessToken.setCustomClaim(`${namespace}/given_name`, event.user.given_name ?? null);
  api.accessToken.setCustomClaim(`${namespace}/family_name`, event.user.family_name ?? null);
  api.accessToken.setCustomClaim(`${namespace}/roles`, roles);
};
