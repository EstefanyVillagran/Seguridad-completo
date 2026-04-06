'use strict';

const Fastify = require('fastify');
const proxy = require('@fastify/http-proxy');
const { success } = require('../shared/response');
const { envelopeSchema } = require('../shared/schema');

const PORT = Number(process.env.GATEWAY_PORT || 3000);
const USERS_UPSTREAM = process.env.USERS_UPSTREAM || 'http://localhost:3001';
const TICKETS_UPSTREAM = process.env.TICKETS_UPSTREAM || 'http://localhost:3002';
const GROUPS_UPSTREAM = process.env.GROUPS_UPSTREAM || 'http://localhost:3003';

async function buildServer() {
  const app = Fastify({ logger: true });

  app.get('/health', {
    schema: { response: { 200: envelopeSchema } },
  }, async (_req, reply) => {
    return reply.code(200).send(success(200, 4000, [{ service: 'gateway', status: 'ok' }]));
  });

  await app.register(proxy, {
    upstream: USERS_UPSTREAM,
    prefix: '/users-ms',
    rewritePrefix: '',
  });

  await app.register(proxy, {
    upstream: TICKETS_UPSTREAM,
    prefix: '/tickets-ms',
    rewritePrefix: '',
  });

  await app.register(proxy, {
    upstream: GROUPS_UPSTREAM,
    prefix: '/groups-ms',
    rewritePrefix: '',
  });

  return app;
}

buildServer()
  .then((app) => app.listen({ port: PORT, host: '0.0.0.0' }))
  .then(() => {
    console.log(`API Gateway running on port ${PORT}`);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
