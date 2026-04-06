'use strict';

const Fastify = require('fastify');
const { success, failure } = require('../shared/response');
const { envelopeSchema } = require('../shared/schema');

const PORT = Number(process.env.GROUPS_PORT || 3003);

const groups = [];
let groupIdSequence = 1;

async function buildServer() {
  const app = Fastify({ logger: true });

  app.get('/health', {
    schema: { response: { 200: envelopeSchema } },
  }, async (_req, reply) => {
    return reply.code(200).send(success(200, 3000, [{ service: 'groups', status: 'ok' }]));
  });

  app.get('/groups', {
    schema: { response: { 200: envelopeSchema } },
  }, async (_req, reply) => {
    return reply.code(200).send(success(200, 3001, groups));
  });

  app.post('/groups', {
    schema: {
      body: {
        type: 'object',
        required: ['name', 'ownerEmail'],
        properties: {
          name: { type: 'string', minLength: 3 },
          description: { type: 'string' },
          ownerEmail: { type: 'string', format: 'email' },
        },
        additionalProperties: false,
      },
      response: {
        201: envelopeSchema,
        409: envelopeSchema,
      },
    },
  }, async (req, reply) => {
    const { name, description, ownerEmail } = req.body;
    const exists = groups.some((g) => g.name.toLowerCase() === name.toLowerCase());

    if (exists) {
      return reply.code(409).send(failure(409, 3409, 'El grupo ya existe.'));
    }

    const group = {
      id: groupIdSequence++,
      name,
      description: description ?? '',
      ownerEmail,
      members: [ownerEmail],
      createdAt: new Date().toISOString(),
    };

    groups.push(group);
    return reply.code(201).send(success(201, 3101, [group]));
  });

  return app;
}

buildServer()
  .then((app) => app.listen({ port: PORT, host: '0.0.0.0' }))
  .then(() => {
    console.log(`Groups service running on port ${PORT}`);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
