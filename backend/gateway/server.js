'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const Fastify = require('fastify');
const replyFrom = require('@fastify/reply-from');
const cors = require('@fastify/cors');
const jwt = require('jsonwebtoken');
const rateLimit = require('@fastify/rate-limit');
const { success, failure } = require('../shared/response');
const { envelopeSchema } = require('../shared/schema');
const { registerErrorHandler } = require('../shared/error-handler');
const { getSupabaseClient } = require('../shared/supabase-client');

function requireEnv(name) {
  const value = process.env[name];
  if (!value || !String(value).trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const PORT = Number(process.env.GATEWAY_PORT || 3000);
const HOST = process.env.GATEWAY_HOST || '0.0.0.0';
const JWT_SECRET = requireEnv('JWT_SECRET');
const USERS_UPSTREAM = requireEnv('USERS_UPSTREAM');
const TICKETS_UPSTREAM = requireEnv('TICKETS_UPSTREAM');
const GROUPS_UPSTREAM = requireEnv('GROUPS_UPSTREAM');
const INTERNAL_GATEWAY_KEY = requireEnv('INTERNAL_GATEWAY_KEY');

const gatewayLogs = [];
const endpointMetrics = new Map();

async function persistObservability(logRow, key, metric) {
  const supabase = getSupabaseClient();

  await supabase.from('api_gateway_logs').insert([{
    endpoint: logRow.endpoint,
    method: logRow.method,
    user_email: logRow.user,
    ip: logRow.ip,
    status_code: logRow.statusCode,
    response_ms: logRow.responseMs,
  }]);

  const avg = Number((metric.totalMs / Math.max(metric.count, 1)).toFixed(2));
  await supabase.from('api_gateway_metrics').upsert([
    {
      endpoint: key,
      requests: metric.count,
      total_ms: Number(metric.totalMs.toFixed(2)),
      avg_response_ms: avg,
      updated_at: new Date().toISOString(),
    },
  ], { onConflict: 'endpoint' });
}

function getPermissionRequirement(req) {
  const method = req.method.toUpperCase();
  const url = req.url;

  if (url.match(/^\/tickets-ms\/tickets\/\d+\/comments$/) && method === 'POST') return 'tickets:comment';
  if (url.match(/^\/tickets-ms\/tickets\/\d+\/comments$/) && method === 'GET') return 'tickets:view';
  if (url.startsWith('/tickets-ms/tickets') && method === 'POST') return 'tickets:add';
  if (url.match(/^\/tickets-ms\/tickets\/\d+\/status$/) && method === 'PATCH') return 'tickets:move';
  if (url.match(/^\/tickets-ms\/tickets\/\d+$/) && method === 'PATCH') return 'tickets:edit';
  if (url.startsWith('/tickets-ms/tickets') && method === 'GET') return 'tickets:view';

  if (url.startsWith('/groups-ms/groups') && method === 'GET') return 'groups:view';
  if (url.startsWith('/groups-ms/groups') && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return 'groups:manage';

  if (url.startsWith('/users-ms/users') && method === 'GET') return null;
  if (url.startsWith('/users-ms/users') && ['PUT', 'DELETE'].includes(method)) return 'users:manage';

  return null;
}

function parseBearerToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim();
}

function validatePublicAuthRequest(req) {
  const path = req.url;
  const body = req.body;

  const isObjectBody = typeof body === 'object' && body !== null && !Array.isArray(body);
  if (!isObjectBody) {
    return { message: 'Body invalido. Se esperaba un objeto JSON.' };
  }

  const isLoginPath = path === '/users-ms/auth/login' || path === '/users-ms/login';
  if (isLoginPath) {
    const hasPassword = typeof body.password === 'string' && body.password.trim().length > 0;
    const hasIdentifier = typeof body.identifier === 'string' && body.identifier.trim().length > 0;
    const hasEmail = typeof body.email === 'string' && body.email.trim().length > 0;
    const hasUsername = typeof body.username === 'string' && body.username.trim().length > 0;

    if (!hasPassword || (!hasIdentifier && !hasEmail && !hasUsername)) {
      return { message: 'Request invalido para login. Requiere password y identifier/email/username.' };
    }

    return null;
  }

  const isRegisterPath = path === '/users-ms/auth/register' || path === '/users-ms/users/register';
  if (isRegisterPath) {
    const email = String(body.email || '').trim();
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email) || username.length < 3 || password.length < 8) {
      return { message: 'Request invalido para register. Email valido, username (>=3) y password (>=8) son requeridos.' };
    }

    return null;
  }

  return null;
}

function getPermissionAliases(permission) {
  if (typeof permission !== 'string' || !permission.includes(':')) {
    return [permission];
  }

  const segments = permission.split(':');
  const resource = segments[0];
  const action = segments.slice(1).join(':');
  if (!resource || !action) {
    return [permission];
  }

  const semanticActionAliases = {
    move: 'edit:state',
    'edit:state': 'move',
    comment: 'edit:comment',
    'edit:comment': 'comment',
  };

  const resourceAliases = resource.endsWith('s')
    ? [resource, resource.slice(0, -1)]
    : [resource, `${resource}s`];

  const actionAliases = [action];
  if (semanticActionAliases[action]) {
    actionAliases.push(semanticActionAliases[action]);
  }

  const aliases = new Set();
  for (const resourceAlias of resourceAliases) {
    for (const actionAlias of actionAliases) {
      aliases.add(`${resourceAlias}:${actionAlias}`);
    }
  }

  return [...aliases];
}

function hasPermission(userPermissions, requiredPermission) {
  if (!Array.isArray(userPermissions) || !requiredPermission) {
    return false;
  }

  const permissionSet = new Set(userPermissions);
  for (const alias of getPermissionAliases(requiredPermission)) {
    if (permissionSet.has(alias)) {
      return true;
    }
  }

  return false;
}

async function adminGuard(req, reply) {
  const token = parseBearerToken(req.headers.authorization);
  if (!token) {
    return reply.code(401).send(failure(401, 'SxGW401', 'Token requerido.'));
  }

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return reply.code(401).send(failure(401, 'SxGW401', 'Token invalido o expirado.'));
  }

  const perms = Array.isArray(payload.permissions) ? payload.permissions : [];
  if (!perms.includes('users:manage') && !perms.includes('user:manage')) {
    return reply.code(403).send(failure(403, 'SxGW403', 'Permiso requerido: users:manage'));
  }

  req.user = payload;
  return;
}

async function verifyTicketAssignmentIfNeeded(req, userPayload) {
  const isStatusMove = req.method.toUpperCase() === 'PATCH' && req.url.match(/^\/tickets-ms\/tickets\/\d+\/status$/);
  if (!isStatusMove) {
    return null;
  }

  const ticketId = req.url.split('/')[3];
  const response = await fetch(`${TICKETS_UPSTREAM}/tickets/${ticketId}`);
  if (!response.ok) {
    return failure(404, 'SxGW404', 'Ticket no encontrado.');
  }

  const result = await response.json();
  const ticket = Array.isArray(result?.data) ? result.data[0] : null;
  if (!ticket) {
    return failure(404, 'SxGW404', 'Ticket no encontrado.');
  }

  const currentUserEmail = String(userPayload.email || '').toLowerCase();
  const isAssignedUser = String(ticket.assignedEmail || '').toLowerCase() === currentUserEmail;
  const isCreatorUser = String(ticket.authorEmail || '').toLowerCase() === currentUserEmail;

  if (!isAssignedUser && !isCreatorUser) {
    return failure(403, 'SxGW403', 'Solo el usuario asignado o creador puede mover el ticket.');
  }

  return null;
}

async function authAndPermissionGuard(req, reply) {
  if (req.method.toUpperCase() === 'OPTIONS') {
    return;
  }

  const publicPaths = new Set([
    '/users-ms/auth/login',
    '/users-ms/auth/register',
    '/users-ms/login',
    '/users-ms/users/register',
    '/health',
  ]);

  if (publicPaths.has(req.url)) {
    const validationError = validatePublicAuthRequest(req);
    if (validationError) {
      return reply.code(400).send(failure(400, 'SxGW400', validationError.message));
    }
    return;
  }

  const token = parseBearerToken(req.headers.authorization);
  if (!token) {
    return reply.code(401).send(failure(401, 'SxGW401', 'Token requerido.'));
  }

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return reply.code(401).send(failure(401, 'SxGW401', 'Token invalido o expirado.'));
  }

  req.user = payload;

  let requiredPermission = getPermissionRequirement(req);
  
  // Special handling for group-permissions endpoints: allow users to edit their own
  const groupPermissionsMatch = req.url.match(/^\/users-ms\/users\/(\d+)\/group-permissions$/);
  if (groupPermissionsMatch) {
    const targetUserId = Number(groupPermissionsMatch[1]);
    const currentUserId = Number(payload.userId);
    
    // Allow access if user is editing their own permissions
    if (targetUserId === currentUserId) {
      requiredPermission = null; // No permission required for own permissions
    } else {
      // Editing someone else's permissions requires users:manage
      requiredPermission = 'users:manage';
    }
  }

  const userPermissions = Array.isArray(payload.permissions) ? payload.permissions : [];

  if (requiredPermission === 'tickets:move') {
    const canMoveByPermission = hasPermission(userPermissions, requiredPermission);
    if (canMoveByPermission) {
      return;
    }

    const assignmentError = await verifyTicketAssignmentIfNeeded(req, payload);
    if (assignmentError) {
      return reply.code(403).send(assignmentError);
    }

    return;
  }

  if (!requiredPermission) {
    return;
  }

  if (!hasPermission(userPermissions, requiredPermission)) {
    return reply.code(403).send(failure(403, 'SxGW403', `Permiso requerido: ${requiredPermission}`));
  }

  const assignmentError = await verifyTicketAssignmentIfNeeded(req, payload);
  if (assignmentError) {
    return reply.code(403).send(assignmentError);
  }
}

async function buildServer() {
  const app = Fastify({ logger: true });
  registerErrorHandler(app, 'SxGW');
  await app.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
    maxAge: 86400,
  });
  await app.register(replyFrom);

  const forward = (upstream, prefix) => async (req, reply) => {
    const rawUrl = req.raw.url || req.url;
    const suffix = rawUrl.startsWith(prefix) ? rawUrl.slice(prefix.length) : rawUrl;
    const normalizedSuffix = suffix.startsWith('/') ? suffix : `/${suffix}`;
    const proxiedHeaders = {
      ...req.headers,
      'x-internal-gateway-key': INTERNAL_GATEWAY_KEY,
    };
    delete proxiedHeaders.expect;

    return reply.from(`${upstream}${normalizedSuffix}`, {
      headers: proxiedHeaders,
    });
  };

  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    keyGenerator: function (req) {
      const token = parseBearerToken(req.headers.authorization);
      if (token) {
        try {
          const payload = jwt.verify(token, JWT_SECRET);
          const userKey = String(payload?.userId || payload?.email || payload?.username || '').trim().toLowerCase();
          if (userKey) {
            return `user:${userKey}`;
          }
        } catch {
          // Token invalido o expirado: fallback por IP.
        }
      }

      return `ip:${req.ip}`;
    },
    errorResponseBuilder: function (_req, context) {
      return failure(429, 'SxGW429', 'Too many requests', { retryAfter: context.after });
    },
  });

  app.addHook('onResponse', async (req, reply) => {
    const elapsed = Number(reply.elapsedTime ?? 0);
    const key = `${req.method.toUpperCase()} ${req.routerPath || req.url}`;
    const current = endpointMetrics.get(key) ?? { count: 0, totalMs: 0 };

    current.count += 1;
    current.totalMs += elapsed;
    endpointMetrics.set(key, current);

    const logRow = {
      at: new Date().toISOString(),
      endpoint: req.url,
      method: req.method.toUpperCase(),
      user: req.user?.email ?? 'anonymous',
      ip: req.ip,
      statusCode: reply.statusCode,
      responseMs: Number(elapsed.toFixed(2)),
    };

    gatewayLogs.push(logRow);

    if (gatewayLogs.length > 1000) {
      gatewayLogs.shift();
    }

    void persistObservability(logRow, key, current).catch(() => {
      // Fallback en memoria cuando las tablas aun no existen o no hay permisos.
    });
  });

  app.get('/health', {
    schema: { response: { 200: envelopeSchema } },
  }, async (_req, reply) => {
    return reply.code(200).send(success(200, 'SxGW200', [{ service: 'gateway', status: 'ok' }]));
  });

  app.get('/admin/metrics', {
    schema: { response: { 200: envelopeSchema } },
    preHandler: adminGuard,
  }, async (_req, reply) => {
    const data = [...endpointMetrics.entries()].map(([endpoint, metric]) => ({
      endpoint,
      requests: metric.count,
      avgResponseMs: Number((metric.totalMs / Math.max(metric.count, 1)).toFixed(2)),
    }));

    return reply.code(200).send(success(200, 'SxGW210', data));
  });

  app.get('/admin/logs', {
    schema: { response: { 200: envelopeSchema } },
    preHandler: adminGuard,
  }, async (_req, reply) => {
    const data = gatewayLogs.slice(-200).reverse();
    return reply.code(200).send(success(200, 'SxGW211', data));
  });

  const proxiedMethods = ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'];

  app.route({
    method: proxiedMethods,
    url: '/users-ms/*',
    preHandler: authAndPermissionGuard,
    handler: forward(USERS_UPSTREAM, '/users-ms'),
  });

  app.route({
    method: proxiedMethods,
    url: '/tickets-ms/*',
    preHandler: authAndPermissionGuard,
    handler: forward(TICKETS_UPSTREAM, '/tickets-ms'),
  });

  app.route({
    method: proxiedMethods,
    url: '/groups-ms/*',
    preHandler: authAndPermissionGuard,
    handler: forward(GROUPS_UPSTREAM, '/groups-ms'),
  });

  return app;
}

buildServer()
  .then((app) => app.listen({ port: PORT, host: HOST }))
  .then(() => {
    console.log(`API Gateway running on ${HOST}:${PORT}`);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
