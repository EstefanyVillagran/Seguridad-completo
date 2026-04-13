'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const Fastify = require('fastify');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { success, failure } = require('../shared/response');
const { envelopeSchema } = require('../shared/schema');
const { registerErrorHandler } = require('../shared/error-handler');
const { getSupabaseClient } = require('../shared/supabase-client');

const PORT = Number(process.env.USERS_PORT || 3001);
const HOST = process.env.USERS_HOST || '127.0.0.1';
const JWT_SECRET = process.env.JWT_SECRET || 'erp-dev-secret';
const NORMALIZED_PASSWORD = '$p4$ww0rD1234';
const HASH_ROUNDS = 10;

const users = [];
let userIdSequence = 1;
const serviceLogs = [];
const serviceMetrics = new Map();
const BOOTSTRAP_PERMISSIONS_BY_EMAIL = {
  'admin@marher.com': [
    'users:manage', 'users:view', 'users:add', 'users:edit', 'users:edit:profile', 'users:delete',
    'groups:manage', 'groups:view', 'groups:add', 'groups:edit', 'groups:delete',
    'tickets:view', 'tickets:add', 'tickets:edit', 'tickets:delete', 'tickets:move', 'tickets:comment',
    'user:view', 'user:add', 'user:edit', 'user:edit:profile', 'user:delete', 'user:manage',
    'group:view', 'group:add', 'group:edit', 'group:delete', 'group:manage',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:delete', 'ticket:edit:state', 'ticket:edit:comment', 'ticket:manage',
  ],
  'pm@marher.com': [
    'users:view', 'users:edit:profile',
    'groups:manage', 'groups:view', 'groups:add', 'groups:edit', 'groups:delete',
    'tickets:view', 'tickets:add', 'tickets:edit', 'tickets:delete', 'tickets:move', 'tickets:comment',
    'user:view', 'user:edit:profile',
    'group:view', 'group:add', 'group:edit', 'group:delete', 'group:manage',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:delete', 'ticket:edit:state', 'ticket:edit:comment', 'ticket:manage',
  ],
  'dev@marher.com': [
    'users:view', 'users:edit:profile',
    'groups:view',
    'tickets:view', 'tickets:add', 'tickets:edit', 'tickets:move', 'tickets:comment',
    'user:view', 'user:edit:profile',
    'group:view',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:edit:state', 'ticket:edit:comment',
  ],
  'support@marher.com': [
    'users:view', 'users:edit:profile',
    'groups:view',
    'tickets:view', 'tickets:add', 'tickets:comment',
    'user:view', 'user:edit:profile',
    'group:view',
    'ticket:view', 'ticket:add', 'ticket:edit:comment',
  ],
};

async function persistObservability(logRow, key, metric) {
  const supabase = getSupabaseClient();

  await supabase.from('api_gateway_logs').insert([{
    endpoint: `[users-service] ${logRow.endpoint}`,
    method: logRow.method,
    user_email: logRow.user,
    ip: logRow.ip,
    status_code: logRow.statusCode,
    response_ms: logRow.responseMs,
  }]);

  const avg = Number((metric.totalMs / Math.max(metric.count, 1)).toFixed(2));
  await supabase.from('api_gateway_metrics').upsert([
    {
      endpoint: `[users-service] ${key}`,
      requests: metric.count,
      total_ms: Number(metric.totalMs.toFixed(2)),
      avg_response_ms: avg,
      updated_at: new Date().toISOString(),
    },
  ], { onConflict: 'endpoint' });
}

async function seedInMemoryDefaults() {
  const defaults = [
    { email: 'admin@marher.com', username: 'admin' },
    { email: 'pm@marher.com', username: 'pmteam' },
    { email: 'dev@marher.com', username: 'devteam' },
    { email: 'support@marher.com', username: 'supportteam' },
  ];

  users.length = 0;
  userIdSequence = 1;
  for (const item of defaults) {
    const passwordHash = await bcrypt.hash(NORMALIZED_PASSWORD, HASH_ROUNDS);
    users.push({
      id: userIdSequence++,
      email: item.email,
      username: item.username,
      passwordHash,
      createdAt: new Date().toISOString(),
    });
  }
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

async function readUsersFromDb() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('usuarios')
    .select('id,email,username,nombre_completo,telefono,direccion,fecha_inicio,password,creado_en')
    .order('id', { ascending: true });

  if (error) {
    return null;
  }

  return data || [];
}

async function ensureDefaultUsers() {
  const defaults = [
    { email: 'admin@marher.com', username: 'admin' },
    { email: 'pm@marher.com', username: 'pmteam' },
    { email: 'dev@marher.com', username: 'devteam' },
    { email: 'support@marher.com', username: 'supportteam' },
  ];

  const supabase = getSupabaseClient();
  for (const entry of defaults) {
    const passwordHash = await bcrypt.hash(NORMALIZED_PASSWORD, HASH_ROUNDS);
    await supabase.from('usuarios').upsert([{
      nombre_completo: entry.username,
      username: entry.username,
      email: entry.email,
      password: passwordHash,
      fecha_inicio: new Date().toISOString().split('T')[0],
      permisos_globales: null,
    }], { onConflict: 'email' });
  }
}

async function refreshUsersCache() {
  const fromDb = await readUsersFromDb();
  if (!fromDb) {
    return;
  }

  users.length = 0;
  for (const item of fromDb) {
    const normalized = normalizeEmail(item.email);
    users.push({
      id: item.id,
      email: normalized,
      username: item.username,
      nombreCompleto: item.nombre_completo || item.username,
      telefono: item.telefono || '',
      direccion: item.direccion || '',
      fechaInicio: item.fecha_inicio || null,
      passwordHash: item.password || '',
      createdAt: item.creado_en || new Date().toISOString(),
    });
  }

  userIdSequence = Math.max(...users.map((u) => Number(u.id) || 0), 0) + 1;
}

async function getPermissionsSnapshotForUser(userId) {
  const user = users.find((item) => Number(item.id) === Number(userId));
  const normalizedEmail = normalizeEmail(user?.email);
  const supabase = getSupabaseClient();
  const { data } = await supabase
    .from('grupo_usuario_permisos')
    .select('grupo_id,permisos!grupo_usuario_permisos_permiso_id_fkey(nombre)')
    .eq('usuario_id', userId);

  const permissions = new Set();
  const permissionsByGroup = {};

  for (const row of data || []) {
    const rawPermission = String(row.permisos?.nombre || '').trim().toLowerCase();
    if (!rawPermission) continue;

    const normalizedPermissions = rawPermission
      .split(/[\s,;]+/)
      .map((perm) => perm.trim())
      .filter((perm) => perm.includes(':'));

    for (const permission of normalizedPermissions) {
      permissions.add(permission);
      const groupKey = `group_${row.grupo_id}`;
      permissionsByGroup[groupKey] = permissionsByGroup[groupKey] || [];
      if (!permissionsByGroup[groupKey].includes(permission)) {
        permissionsByGroup[groupKey].push(permission);
      }
    }
  }

  const fallbackPermissions = BOOTSTRAP_PERMISSIONS_BY_EMAIL[normalizedEmail] || [];
  if (fallbackPermissions.length) {
    for (const permission of fallbackPermissions) {
      permissions.add(permission);
    }

    if (!permissionsByGroup.default) {
      permissionsByGroup.default = [];
    }

    for (const permission of fallbackPermissions) {
      if (!permissionsByGroup.default.includes(permission)) {
        permissionsByGroup.default.push(permission);
      }
    }
  }

  if (!permissions.size) {
    return {
      permissions: [...fallbackPermissions],
      permissionsByGroup: fallbackPermissions.length ? { default: [...fallbackPermissions] } : {},
    };
  }

  return {
    permissions: [...permissions],
    permissionsByGroup,
  };
}

async function signToken(user) {
  const snapshot = await getPermissionsSnapshotForUser(user.id);
  const payload = {
    userId: user.id,
    email: user.email,
    username: user.username,
    permissions: snapshot.permissions,
    permissionsByGroup: snapshot.permissionsByGroup,
  };

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: '8h',
    issuer: 'erp-users-service',
  });
}

function serializeUser(user, permissions = []) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    nombreCompleto: user.nombreCompleto || user.username,
    telefono: user.telefono || '',
    direccion: user.direccion || '',
    fechaInicio: user.fechaInicio || null,
    status: 'Activo',
    permissions,
  };
}

async function ensurePermissionIds(permissionNames = []) {
  const supabase = getSupabaseClient();
  const ids = [];

  for (const name of permissionNames) {
    const permName = String(name || '').trim().toLowerCase();
    if (!permName) continue;

    let { data } = await supabase
      .from('permisos')
      .select('id,nombre')
      .eq('nombre', permName)
      .maybeSingle();

    if (!data?.id) {
      const created = await supabase
        .from('permisos')
        .insert([{ nombre: permName, descripcion: `Permiso ${permName}` }])
        .select('id,nombre')
        .single();
      data = created.data;
    }

    if (data?.id) ids.push(data.id);
  }

  return ids;
}

function parseBearerToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim();
}

async function buildPermissionsResponse() {
  const rows = [];
  for (const user of users) {
    const snapshot = await getPermissionsSnapshotForUser(user.id);
    rows.push({
      email: user.email,
      permissions: snapshot.permissions,
    });
  }
  return rows;
}

async function seedUsers() {
  await ensureDefaultUsers();
  await refreshUsersCache();

  if (!users.length) {
    await seedInMemoryDefaults();
  }
}

async function buildServer() {
  const app = Fastify({ logger: true });
  registerErrorHandler(app, 'SxUS');

  await seedUsers();

  app.addHook('onResponse', async (req, reply) => {
    const elapsed = Number(reply.elapsedTime ?? 0);
    const key = `${req.method.toUpperCase()} ${req.routerPath || req.url}`;
    const current = serviceMetrics.get(key) ?? { count: 0, totalMs: 0 };

    current.count += 1;
    current.totalMs += elapsed;
    serviceMetrics.set(key, current);

    const logRow = {
      endpoint: req.url,
      method: req.method.toUpperCase(),
      user: req.headers['x-user-email'] || 'anonymous',
      ip: req.ip,
      statusCode: reply.statusCode,
      responseMs: Number(elapsed.toFixed(2)),
    };

    serviceLogs.push(logRow);
    if (serviceLogs.length > 1000) {
      serviceLogs.shift();
    }

    void persistObservability(logRow, key, current).catch(() => {
      // Best effort observability persistence.
    });
  });

  app.get('/health', {
    schema: { response: { 200: envelopeSchema } },
  }, async (_req, reply) => {
    return reply.code(200).send(success(200, 'SxUS200', [{ service: 'users', status: 'ok' }]));
  });

  app.get('/users', {
    schema: { response: { 200: envelopeSchema } },
  }, async (_req, reply) => {
    const data = [];
    for (const user of users) {
      const snapshot = await getPermissionsSnapshotForUser(user.id);
      data.push(serializeUser(user, snapshot.permissions));
    }
    return reply.code(200).send(success(200, 'SxUS201', data));
  });

  app.get('/permissions', {
    schema: { response: { 200: envelopeSchema } },
  }, async (_req, reply) => {
    const data = await buildPermissionsResponse();
    return reply.code(200).send(success(200, 'SxUS202', data));
  });

  const registerRouteSchema = {
    body: {
      type: 'object',
      required: ['email', 'username', 'password'],
      properties: {
        email: { type: 'string', format: 'email' },
        username: { type: 'string', minLength: 3 },
        password: { type: 'string', minLength: 8 },
      },
      additionalProperties: false,
    },
    response: {
      201: envelopeSchema,
      409: envelopeSchema,
    },
  };

  async function registerHandler(req, reply) {
    const { email, username, password } = req.body;
    const normalizedEmail = normalizeEmail(email);

    const exists = users.some((u) => normalizeEmail(u.email) === normalizedEmail);
    if (exists) {
      return reply.code(409).send(failure(409, 'SxUS409', 'El email ya existe.'));
    }

    const passwordHash = await bcrypt.hash(password, HASH_ROUNDS);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('usuarios')
      .insert([{
        nombre_completo: username,
        username,
        email: normalizedEmail,
        password: passwordHash,
        fecha_inicio: new Date().toISOString().split('T')[0],
        permisos_globales: null,
      }])
      .select('id,email,username,password,creado_en')
      .single();

    if (error || !data) {
      return reply.code(500).send(failure(500, 'SxUS500', 'No se pudo crear el usuario.'));
    }

    await refreshUsersCache();

    const user = users.find((item) => item.id === data.id) || {
      id: data.id,
      email: normalizedEmail,
      username,
      passwordHash,
      createdAt: data.creado_en || new Date().toISOString(),
    };

    return reply.code(201).send(success(201, 'SxUS210', [serializeUser(user)]));
  }

  app.post('/auth/register', { schema: registerRouteSchema }, registerHandler);
  app.post('/users/register', { schema: registerRouteSchema }, registerHandler);

  const loginRouteSchema = {
    body: {
      type: 'object',
      required: ['password'],
      properties: {
        email: { type: 'string', format: 'email' },
        username: { type: 'string', minLength: 1 },
        identifier: { type: 'string', minLength: 1 },
        password: { type: 'string', minLength: 1 },
      },
      additionalProperties: false,
    },
    response: {
      200: envelopeSchema,
      401: envelopeSchema,
    },
  };

  async function loginHandler(req, reply) {
    const { email, username, identifier, password } = req.body;
    await refreshUsersCache();

    if (!users.length) {
      await seedInMemoryDefaults();
    }

    const normalizedIdentifier = normalizeEmail(identifier || email || username);
    const user = users.find((u) => {
      return normalizeEmail(u.email) === normalizedIdentifier
        || String(u.username || '').trim().toLowerCase() === normalizedIdentifier;
    });

    if (!user) {
      return reply.code(401).send(failure(401, 'SxUS401', 'Credenciales invalidas.'));
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return reply.code(401).send(failure(401, 'SxUS401', 'Credenciales invalidas.'));
    }

    const token = await signToken(user);
    const snapshot = await getPermissionsSnapshotForUser(user.id);

    return reply.code(200).send(success(200, 'SxUS200', [{
      ...serializeUser(user, snapshot.permissions),
      token,
      tokenType: 'Bearer',
    }]));
  }

  app.post('/auth/login', { schema: loginRouteSchema }, loginHandler);
  app.post('/login', { schema: loginRouteSchema }, loginHandler);

  app.post('/auth/change-password', {
    schema: {
      body: {
        type: 'object',
        required: ['currentPassword', 'newPassword'],
        properties: {
          currentPassword: { type: 'string', minLength: 1 },
          newPassword: { type: 'string', minLength: 8 },
        },
        additionalProperties: false,
      },
      response: {
        200: envelopeSchema,
        400: envelopeSchema,
        401: envelopeSchema,
      },
    },
  }, async (req, reply) => {
    const token = parseBearerToken(req.headers.authorization);
    if (!token) {
      return reply.code(401).send(failure(401, 'SxUS401', 'Token requerido.'));
    }

    let payload;
    try {
      payload = jwt.verify(token, JWT_SECRET);
    } catch {
      return reply.code(401).send(failure(401, 'SxUS401', 'Token invalido o expirado.'));
    }

    const email = normalizeEmail(payload?.email);
    if (!email) {
      return reply.code(401).send(failure(401, 'SxUS401', 'Token invalido.'));
    }

    const { currentPassword, newPassword } = req.body;
    if (currentPassword === newPassword) {
      return reply.code(400).send(failure(400, 'SxUS400', 'La nueva contraseña debe ser diferente a la actual.'));
    }

    await refreshUsersCache();
    if (!users.length) {
      await seedInMemoryDefaults();
    }

    const user = users.find((u) => normalizeEmail(u.email) === email);
    if (!user) {
      return reply.code(401).send(failure(401, 'SxUS401', 'Usuario no encontrado.'));
    }

    const validCurrent = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!validCurrent) {
      return reply.code(401).send(failure(401, 'SxUS401', 'La contraseña actual es incorrecta.'));
    }

    const newHash = await bcrypt.hash(newPassword, HASH_ROUNDS);
    user.passwordHash = newHash;

    const supabase = getSupabaseClient();
    await supabase
      .from('usuarios')
      .update({ password: newHash })
      .eq('email', email);

    return reply.code(200).send(success(200, 'SxUS220', [{ message: 'Contrasena actualizada correctamente.' }]));
  });

  app.put('/users/:id', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'integer' } },
      },
      body: {
        type: 'object',
        properties: {
          username: { type: 'string', minLength: 1 },
          email: { type: 'string', format: 'email' },
          nombreCompleto: { type: 'string' },
          telefono: { type: 'string' },
          direccion: { type: 'string' },
          fechaInicio: { type: 'string' },
        },
        additionalProperties: false,
      },
    },
  }, async (req, reply) => {
    const id = Number(req.params.id);
    const { username, email, nombreCompleto, telefono, direccion, fechaInicio } = req.body;
    const supabase = getSupabaseClient();

    const payload = {};
    if (typeof username === 'string') payload.username = username;
    if (typeof email === 'string') payload.email = normalizeEmail(email);
    if (typeof nombreCompleto === 'string') payload.nombre_completo = nombreCompleto;
    if (typeof telefono === 'string') payload.telefono = telefono;
    if (typeof direccion === 'string') payload.direccion = direccion;
    if (typeof fechaInicio === 'string') payload.fecha_inicio = fechaInicio;

    const { error } = await supabase.from('usuarios').update(payload).eq('id', id);
    if (error) {
      return reply.code(500).send(failure(500, 'SxUS500', 'No se pudo actualizar el usuario.'));
    }

    await refreshUsersCache();
    const updated = users.find((item) => item.id === id);
    const snapshot = updated ? await getPermissionsSnapshotForUser(updated.id) : { permissions: [] };
    return reply.code(200).send(success(200, 'SxUS230', updated ? [serializeUser(updated, snapshot.permissions)] : []));
  });

  app.delete('/users/:id', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'integer' } },
      },
    },
  }, async (req, reply) => {
    const id = Number(req.params.id);
    const supabase = getSupabaseClient();

    await supabase.from('grupo_usuario_permisos').delete().eq('usuario_id', id);
    await supabase.from('grupo_miembros').delete().eq('usuario_id', id);
    const { error } = await supabase.from('usuarios').delete().eq('id', id);

    if (error) {
      return reply.code(500).send(failure(500, 'SxUS500', 'No se pudo eliminar el usuario.'));
    }

    await refreshUsersCache();
    return reply.code(200).send(success(200, 'SxUS240', [{ id }]));
  });

  app.get('/users/:id/group-permissions', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'integer' } },
      },
    },
  }, async (req, reply) => {
    const id = Number(req.params.id);
    const supabase = getSupabaseClient();

    const { data } = await supabase
      .from('grupo_usuario_permisos')
      .select('grupo_id,permiso_id')
      .eq('usuario_id', id);

    const permissionIds = [...new Set((data || []).map((row) => row.permiso_id))];
    const groupIds = [...new Set((data || []).map((row) => row.grupo_id))];

    const { data: permissions } = await supabase.from('permisos').select('id,nombre').in('id', permissionIds.length ? permissionIds : [-1]);
    const { data: groupsRows } = await supabase.from('grupos').select('id,nombre').in('id', groupIds.length ? groupIds : [-1]);

    const permissionNameById = new Map((permissions || []).map((perm) => [perm.id, perm.nombre]));
    const groupNameById = new Map((groupsRows || []).map((group) => [group.id, group.nombre]));
    const grouped = new Map();

    for (const row of data || []) {
      const permissionName = permissionNameById.get(row.permiso_id);
      if (!permissionName) continue;
      const item = grouped.get(row.grupo_id) || {
        groupId: row.grupo_id,
        groupName: groupNameById.get(row.grupo_id) || `Grupo ${row.grupo_id}`,
        permissions: [],
      };
      item.permissions.push(permissionName);
      grouped.set(row.grupo_id, item);
    }

    return reply.code(200).send(success(200, 'SxUS250', [...grouped.values()]));
  });

  app.put('/users/:id/group-permissions', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'integer' } },
      },
      body: {
        type: 'object',
        required: ['assignments'],
        properties: {
          assignments: {
            type: 'array',
            items: {
              type: 'object',
              required: ['groupId', 'permissions'],
              properties: {
                groupId: { type: 'integer' },
                permissions: { type: 'array', items: { type: 'string' } },
              },
              additionalProperties: false,
            },
          },
        },
      },
    },
  }, async (req, reply) => {
    const userId = Number(req.params.id);
    const assignments = Array.isArray(req.body.assignments) ? req.body.assignments : [];
    const supabase = getSupabaseClient();

    await supabase.from('grupo_usuario_permisos').delete().eq('usuario_id', userId);

    const rows = [];
    for (const assignment of assignments) {
      const groupId = Number(assignment.groupId);
      await supabase.from('grupo_miembros').upsert([{ grupo_id: groupId, usuario_id: userId }], { onConflict: 'grupo_id,usuario_id' });

      const permIds = await ensurePermissionIds(assignment.permissions || []);
      for (const permId of permIds) {
        rows.push({ grupo_id: groupId, usuario_id: userId, permiso_id: permId });
      }
    }

    if (rows.length) {
      await supabase.from('grupo_usuario_permisos').insert(rows);
    }

    return reply.code(200).send(success(200, 'SxUS260', [{ userId, assignments: assignments.length }]));
  });

  return app;
}

buildServer()
  .then((app) => app.listen({ port: PORT, host: HOST }))
  .then(() => {
    console.log(`Users service running on ${HOST}:${PORT}`);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
