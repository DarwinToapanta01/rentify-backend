import { Auth0Client } from '@auth0/nextjs-auth0/server';

export const auth0Options = {
  authorizationParameters: {
    audience: process.env.AUTH0_AUDIENCE,
    scope: 'openid profile email offline_access'
  },
  enableAccessTokenEndpoint: false,
  tokenRefreshBuffer: 60
};
export const auth0 = new Auth0Client(auth0Options);
