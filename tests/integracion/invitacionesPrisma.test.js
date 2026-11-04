import 'dotenv/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { InvitacionArrendamiento } from '../../src/dominio/entidades/InvitacionArrendamiento.js';
import { RepositorioInvitacionesPrisma } from '../../src/infraestructura/repositorios/RepositorioInvitacionesPrisma.js';

test('Prisma impide dos reservas de invitación concurrentes para la misma unidad', async () => {
  const prisma = new PrismaClient();
  const sufijo = randomUUID();
  const arrendadorId = randomUUID();
  const otroArrendadorId = randomUUID();
  const propiedadId = randomUUID();
  const unidadId = randomUUID();
  const ahora = new Date('2026-11-04T15:00:00.000Z');
  try {
    await prisma.usuario.create({
      data: { id: arrendadorId, nombre: 'Prueba', apellido: 'Integración', correo: `arrendador-${sufijo}@example.com`, rol: 'ARRENDADOR' }
    });
    await prisma.usuario.create({
      data: { id: otroArrendadorId, nombre: 'Otro', apellido: 'Arrendador', correo: `otro-${sufijo}@example.com`, rol: 'ARRENDADOR' }
    });
    await prisma.propiedad.create({
      data: { id: propiedadId, arrendadorId, nombre: 'Propiedad prueba integración', tipo: 'CASA', direccion: 'Dirección de prueba' }
    });
    await prisma.unidadArrendable.create({
      data: { id: unidadId, propiedadId, codigo: 'TEST-1', tipo: 'CASA_COMPLETA', canonBase: '100.00' }
    });

    const repositorio = new RepositorioInvitacionesPrisma(prisma);
    const crearEntidad = (hashToken, correo) => InvitacionArrendamiento.crear({
      unidadId,
      arrendadorId,
      nombreDestinatario: 'Destino',
      apellidoDestinatario: 'Prueba',
      correo,
      hashToken
    }, ahora);
    await assert.rejects(
      () => repositorio.crearReservando(InvitacionArrendamiento.crear({
        unidadId,
        arrendadorId: otroArrendadorId,
        nombreDestinatario: 'Destino',
        apellidoDestinatario: 'Ajeno',
        correo: `ajeno-${sufijo}@example.com`,
        hashToken: `hash-ajeno-${sufijo}`
      }, ahora), ahora),
      { codigo: 'UNIDAD_NO_ENCONTRADA' }
    );
    const resultados = await Promise.allSettled([
      repositorio.crearReservando(crearEntidad(`hash-a-${sufijo}`, `a-${sufijo}@example.com`), ahora),
      repositorio.crearReservando(crearEntidad(`hash-b-${sufijo}`, `b-${sufijo}@example.com`), ahora)
    ]);

    const diagnostico = resultados.map((resultado) => resultado.status === 'fulfilled'
      ? { estado: resultado.status }
      : { estado: resultado.status, codigo: resultado.reason?.code ?? resultado.reason?.codigo, mensaje: resultado.reason?.message });
    assert.equal(resultados.filter((resultado) => resultado.status === 'fulfilled').length, 1, JSON.stringify(diagnostico));
    const rechazo = resultados.find((resultado) => resultado.status === 'rejected');
    assert.equal(rechazo.reason.codigo, 'INVITACION_DUPLICADA');
    assert.equal(await prisma.invitacion.count({ where: { unidadId, estado: 'PENDIENTE' } }), 1);
    assert.equal(await prisma.contrato.count({ where: { unidadId } }), 0);
  } finally {
    await prisma.invitacion.deleteMany({ where: { unidadId } }).catch(() => {});
    await prisma.unidadArrendable.deleteMany({ where: { id: unidadId } }).catch(() => {});
    await prisma.propiedad.deleteMany({ where: { id: propiedadId } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: arrendadorId } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: otroArrendadorId } }).catch(() => {});
    await prisma.$disconnect();
  }
});
