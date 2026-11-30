import { z } from 'zod';

export const EVENT_NAMES = Object.freeze({
  INVITATION_EMAIL_REQUESTED: 'rentify.invitations.email-requested',
  NOTIFICATION_EMAIL_DELIVERED: 'rentify.notifications.email-delivered',
  NOTIFICATION_EMAIL_FAILED: 'rentify.notifications.email-failed'
});

const identifier = z.string().trim().min(1).max(128);
const eventId = z.uuid();
const timestamp = z.iso.datetime({ offset: true });
const recipientSchema = z.object({
  email: z.email().max(254)
}).strict();

const eventEnvelopeShape = {
  eventId,
  schemaVersion: z.literal(1),
  occurredAt: timestamp,
  producer: identifier,
  correlationId: eventId,
  causationId: eventId.nullable(),
  aggregateId: eventId,
  aggregateVersion: z.int().positive(),
  deliveryId: eventId
};

const compactJwe = z.string().regex(
  /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/,
  'Debe ser una credencial cifrada en serialización JWE compacta'
);

export const invitationEmailRequestedV1Schema = z.object({
  ...eventEnvelopeShape,
  eventName: z.literal(EVENT_NAMES.INVITATION_EMAIL_REQUESTED),
  aggregateType: z.literal('invitation'),
  data: z.object({
    recipient: recipientSchema,
    template: z.object({
      id: z.literal('rental-invitation'),
      version: z.int().positive(),
      locale: z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/)
    }).strict(),
    expiresAt: timestamp,
    encryptedCredential: z.object({
      format: z.literal('compact-jwe'),
      keyId: identifier,
      value: compactJwe
    }).strict()
  }).strict()
}).strict().superRefine((event, context) => {
  if (Date.parse(event.data.expiresAt) <= Date.parse(event.occurredAt)) {
    context.addIssue({
      code: 'custom',
      path: ['data', 'expiresAt'],
      message: 'La expiración debe ser posterior a la ocurrencia del evento'
    });
  }
});

export const notificationEmailDeliveredV1Schema = z.object({
  ...eventEnvelopeShape,
  eventName: z.literal(EVENT_NAMES.NOTIFICATION_EMAIL_DELIVERED),
  aggregateType: z.literal('notification'),
  data: z.object({
    recipient: recipientSchema,
    requestedEventId: eventId,
    deliveredAt: timestamp,
    providerMessageId: identifier
  }).strict()
}).strict();

export const notificationEmailFailedV1Schema = z.object({
  ...eventEnvelopeShape,
  eventName: z.literal(EVENT_NAMES.NOTIFICATION_EMAIL_FAILED),
  aggregateType: z.literal('notification'),
  data: z.object({
    recipient: recipientSchema,
    requestedEventId: eventId,
    failedAt: timestamp,
    attempt: z.int().positive(),
    retryable: z.boolean(),
    errorCode: z.string().trim().min(1).max(64)
  }).strict()
}).strict();

export const rentifyEventV1Schema = z.discriminatedUnion('eventName', [
  notificationEmailDeliveredV1Schema,
  notificationEmailFailedV1Schema
]).or(invitationEmailRequestedV1Schema);

export function parseRentifyEventV1(event) {
  return rentifyEventV1Schema.parse(event);
}

export function safeParseRentifyEventV1(event) {
  return rentifyEventV1Schema.safeParse(event);
}
