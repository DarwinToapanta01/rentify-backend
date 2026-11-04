# Rentify Backend v0.4.0

API para administrar propiedades, unidades e invitaciones de arrendamiento, construida con Node.js, Express, PostgreSQL, Prisma y arquitectura de cebolla.

## Instalación

1. Instale dependencias con `npm install`.
2. Copie `.env.example` a `.env` únicamente si todavía no existe y configure PostgreSQL, Auth0 y correo.
3. Genere Prisma Client con `npm run db:generate`.
4. Aplique migraciones con `npx prisma migrate deploy`.
5. Inicie la API con `npm run dev`.

No almacene tokens, contraseñas SMTP ni secretos de Auth0 en el repositorio.

## Autenticación y roles

Rentify valida access tokens Auth0 mediante JWKS. Cada usuario tiene exactamente un rol: `ARRENDADOR` o `ARRENDATARIO`. En desarrollo local puede usarse `x-usuario-demo`; este modo y el correo simulado se rechazan cuando `NODE_ENV=production`.

Consulte [docs/AUTENTICACION.md](docs/AUTENTICACION.md) y [docs/INVITACIONES.md](docs/INVITACIONES.md).

## Invitaciones

Un arrendador puede invitar a un futuro arrendatario para una unidad propia. El token aleatorio dura 24 horas, solo se almacena como SHA-256 y es de un solo uso. Una clave única por unidad y un bloqueo transaccional evitan invitaciones pendientes incompatibles.

Aceptar una invitación vincula al destinatario, pero no crea ni activa contratos. Esa transición queda reservada para v0.5.0.

## Pruebas

```powershell
npm test
npm run test:unit
npm run test:integration
npm run test:api
```

La prueba de integración usa la base configurada en `DATABASE_URL`, crea registros aislados y los elimina al finalizar. La colección está en `postman/Rentify.postman_collection.json`.
