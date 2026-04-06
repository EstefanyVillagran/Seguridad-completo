'use strict';

const Fastify = require('fastify');
const { success, failure } = require('../shared/response');
const { envelopeSchema } = require('../shared/schema');

const PORT = Number(process.env.TICKETS_PORT || 3002);

const tickets = [];
let ticketIdSequence = 1;

async function buildServer() {
  const app = Fastify({ logger: true });

  app.get('/health', {
    schema: { response: { 200: envelopeSchema } },
  }, async (_req, reply) => {
    return reply.code(200).send(success(200, 2000, [{ service: 'tickets', status: 'ok' }]));
  });

  app.get('/tickets', {
    schema: { response: { 200: envelopeSchema } },
  }, async (_req, reply) => {
    return reply.code(200).send(success(200, 2001, tickets));
  });

  app.post('/tickets', {
    schema: {
      body: {
        type: 'object',
        required: ['title', 'groupId', 'authorEmail'],
        properties: {
          title: { type: 'string', minLength: 3 },
          description: { type: 'string' },
          groupId: { type: 'integer' },
          authorEmail: { type: 'string', format: 'email' },
          assignedEmail: { type: 'string', format: 'email' },
          status: { type: 'string', enum: ['Pendiente', 'En Progreso', 'Completado', 'Cancelado'] },
          priority: { type: 'string', enum: ['Baja', 'Normal', 'Alta', 'Urgente'] },
        },
        additionalProperties: false,
      },
      response: {
        201: envelopeSchema,
        400: envelopeSchema,
      },
    },
  }, async (req, reply) => {
    const body = req.body;

    if (!body.title || body.title.trim().length < 3) {
      return reply.code(400).send(failure(400, 2400, 'Titulo invalido.'));
    }

    const ticket = {
      id: ticketIdSequence++,
      title: body.title,
      description: body.description ?? '',
      groupId: body.groupId,
      authorEmail: body.authorEmail,
      assignedEmail: body.assignedEmail ?? null,
      status: body.status ?? 'Pendiente',
      priority: body.priority ?? 'Normal',
      createdAt: new Date().toISOString(),
    };

    tickets.push(ticket);
    return reply.code(201).send(success(201, 2101, [ticket]));
  });

  return app;
}

buildServer()
  .then((app) => app.listen({ port: PORT, host: '0.0.0.0' }))
  .then(() => {
    console.log(`Tickets service running on port ${PORT}`);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
