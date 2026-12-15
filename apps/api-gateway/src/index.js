import { crearApp } from './app.js';
import { VerificadorAuth0 } from './auth0.js';

const config = { port: Number(process.env.PORT ?? 3000), issuer: process.env.AUTH0_ISSUER_BASE_URL, audience: process.env.AUTH0_AUDIENCE,
  claimsNamespace: process.env.AUTH0_CLAIMS_NAMESPACE ?? 'https://rentify.app', internalSecret: process.env.INTERNAL_IDENTITY_SECRET,
  identityNamespace: process.env.IDENTITY_UUID_NAMESPACE, usuariosUrl: process.env.USERS_SERVICE_URL ?? 'http://usuarios:8000',
  propiedadesUrl: process.env.PROPERTIES_SERVICE_URL ?? 'http://propiedades:3002', arrendamientosUrl: process.env.LEASES_SERVICE_URL ?? 'http://arrendamientos:3003',
  finanzasUrl: process.env.FINANCE_SERVICE_URL ?? 'http://finanzas:3004', timeoutMs: Number(process.env.GATEWAY_TIMEOUT_MS ?? 3000) };
const app = crearApp({ verificador: new VerificadorAuth0(config), config });
const server = app.listen(config.port, () => console.log(`API Gateway escuchando en ${config.port}`));
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
