# @rentify/event-contracts

Contratos ejecutables v1 para los eventos de integración de Rentify. El paquete usa Zod porque el backend ya depende de esta biblioteca, permite validar en tiempo de ejecución en los límites de publicación/consumo y evita mantener una segunda representación manual del contrato.

## Eventos

- `rentify.invitations.email-requested`
- `rentify.notifications.email-delivered`
- `rentify.notifications.email-failed`

Todos los objetos son estrictos: se rechazan propiedades desconocidas. La solicitud de correo solo admite una credencial cifrada como JWE compacto y una referencia pública `keyId`; nunca admite un token en texto plano ni contiene claves criptográficas.

El paquete únicamente define y valida contratos. En esta entrega el monolito no lo importa ni publica eventos.
