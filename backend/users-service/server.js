'use strict';

const Fastify = require('fastify');
const bcrypt = require('bcryptjs');
const { success, failure } = require('../shared/response');
const { envelopeSchema } = require('../shared/schema');

const PORT = Number(process.env.USERS_PORT || 3001);
const NORMALIZED_PASSWORD = '$p4$ww0rD1234';
const HASH_ROUNDS = 10;

const ROLE_PERMISSIONS = {
  admin: [
    'user:view', 'user:add', 'user:edit', 'user:edit:profile', 'user:delete', 'user:manage',
    'group:view', 'group:add', 'group:edit', 'group:delete', 'group:manage',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:delete', 'ticket:edit:state', 'ticket:edit:comment', 'ticket:manage',
  ],
  pm: [
    'user:view', 'user:edit:profile',
    'group:view', 'group:add', 'group:edit', 'group:delete', 'group:manage',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:delete', 'ticket:edit:state', 'ticket:edit:comment', 'ticket:manage',
  ],
  dev: [
    'user:view', 'user:edit:profile',
    'group:view',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:edit:state', 'ticket:edit:comment',
  ],
  support: [
    'user:view', 'user:edit:profile',
    'group:view',
    'ticket:view', 'ticket:add', 'ticket:edit:comment',
  ],
};

const users = [];
let userIdSequence = 1;

function buildPermissionsResponse() {
  return users.map((u) => ({
    email: u.email,
    password: NORMALIZED_PASSWORD,
    permissions: ROLE_PERMISSIONS[u.role] || [],
  }));
}

async function seedUsers() {
  const seeded = [
    { email: 'admin@marher.com', username: 'admin', role: 'admin' },
    { email: 'pm@marher.com', username: 'pm', role: 'pm' },
    { email: 'dev@marher.com', username: 'dev', role: 'dev' },
    { email: 'support@marher.com', username: 'support', role: 'support' },
  ];

  for (const item of seeded) {
    const passwordHash = await bcrypt.hash(NORMALIZED_PASSWORD, HASH_ROUNDS);
    users.push({
      id: userIdSequence++,
      email: item.email,
      username: item.username,
      role: item.role,
      passwordHash,
      createdAt: new Date().toISOString(),
    });
  }
}

async function buildServer() {
  const app = Fastify({ logger: true });

  await seedUsers();

  app.get('/health', {
    schema: {
      response: { 200: envelopeSchema },
    },
  }, async (_req, reply) => {
    return reply.code(200).send(success(200, 1000, [{ service: 'users', status: 'ok' }]));
  });

  app.get('/users', {
    schema: {
      response: { 200: envelopeSchema },
    },
  }, async (_req, reply) => {
    const data = users.map((u) => ({
      id: u.id,
      email: u.email,
      username: u.username,
      role: u.role,
      permissions: ROLE_PERMISSIONS[u.role] || [],
    }));

    return reply.code(200).send(success(200, 1001, data));
  });

  app.get('/permissions', {
    schema: {
      response: { 200: envelopeSchema },
    },
  }, async (_req, reply) => {
    return reply.code(200).send(success(200, 1002, buildPermissionsResponse()));
  });

  app.post('/users/register', {
    schema: {
      body: {
        type: 'object',
        required: ['email', 'username', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          username: { type: 'string', minLength: 3 },
          password: { type: 'string', minLength: 8 },
          role: { type: 'string', enum: ['admin', 'pm', 'dev', 'support'] },
        },
        additionalProperties: false,
      },
      response: {
        201: envelopeSchema,
        409: envelopeSchema,
      },
    },
  }, async (req, reply) => {
    const { email, username, password, role = 'dev' } = req.body;

    const exists = users.some((u) => u.email.toLowerCase() === email.toLowerCase());
    if (exists) {
      return reply.code(409).send(failure(409, 1409, 'El email ya existe.'));
    }

    const passwordHash = await bcrypt.hash(password, HASH_ROUNDS);
    const user = {
      id: userIdSequence++,
      email,
      username,
      role,
      passwordHash,
      createdAt: new Date().toISOString(),
    };

    users.push(user);

    return reply.code(201).send(success(201, 1101, [{
      id: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      permissions: ROLE_PERMISSIONS[user.role] || [],
    }]));
  });

  app.post('/login', {
    schema: {
      body: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 1 },
        },
        additionalProperties: false,
      },
      response: {
        200: envelopeSchema,
        401: envelopeSchema,
      },
    },
  }, async (req, reply) => {
    const { email, password } = req.body;
    const user = users.find((u) => u.email.toLowerCase() === email.toLowerCase());

    if (!user) {
      return reply.code(401).send(failure(401, 1401, 'Credenciales invalidas.'));
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return reply.code(401).send(failure(401, 1402, 'Credenciales invalidas.'));
    }

    return reply.code(200).send(success(200, 1102, [{
      id: user.id,
      email: user.email,
      username: user.username,
      role: user.role,
      permissions: ROLE_PERMISSIONS[user.role] || [],
    }]));
  });

  return app;
}

buildServer()
  .then((app) => app.listen({ port: PORT, host: '0.0.0.0' }))
  .then(() => {
    console.log(`Users service running on port ${PORT}`);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
