/**
 * Auth0 Post-Login Action. No contiene secretos.
 * Agréguela al flujo Login después de crear la API de Rentify.
 */
exports.onExecutePostLogin = async (event, api) => {
  const namespace = 'https://rentify.app';
  api.accessToken.setCustomClaim(`${namespace}/email`, event.user.email ?? null);
  api.accessToken.setCustomClaim(`${namespace}/email_verified`, event.user.email_verified === true);
  api.accessToken.setCustomClaim(`${namespace}/given_name`, event.user.given_name ?? null);
  api.accessToken.setCustomClaim(`${namespace}/family_name`, event.user.family_name ?? null);
};
