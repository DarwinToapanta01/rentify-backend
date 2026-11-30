# RabbitMQ local

La infraestructura usa una imagen oficial con versión fija, un volumen persistente y una red Docker privada. Los puertos AMQP y de administración se publican únicamente en `127.0.0.1` para desarrollo local.

Variables opcionales: `RABBITMQ_USER`, `RABBITMQ_PASSWORD`, `RABBITMQ_AMQP_PORT` y `RABBITMQ_MANAGEMENT_PORT`. Los valores predeterminados son solo para desarrollo; el vhost interno `rentify` es fijo para que la topología declarada sea reproducible.

```powershell
docker compose config --quiet
docker compose up -d --wait rabbitmq
docker compose stop rabbitmq
```

`stop` conserva el contenedor y el volumen. También puede usarse `docker compose down` para retirar el contenedor y la red conservando el volumen. No use `docker compose down -v`, porque elimina los datos persistentes de RabbitMQ.

El healthcheck importa la topología después de que el nodo responde, por lo que el servicio solo queda saludable si la configuración es válida. La definición inicial crea `rentify.events`, su DLX y la cola durable `notifications.email-requested.q` con su DLQ. No incluye consumidores ni conecta el flujo actual de invitaciones.
