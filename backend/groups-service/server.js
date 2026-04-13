'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const Fastify = require('fastify');
const { success, failure } = require('../shared/response');
const { envelopeSchema } = require('../shared/schema');
const { registerErrorHandler } = require('../shared/error-handler');
const { getSupabaseClient } = require('../shared/supabase-client');

const PORT = Number(process.env.GROUPS_PORT || 3003);
const HOST = process.env.GROUPS_HOST || '127.0.0.1';

const groups = [];
let groupIdSequence = 1;
const serviceLogs = [];
const serviceMetrics = new Map();

async function persistObservability(logRow, key, metric) {
  const supabase = getSupabaseClient();

  await supabase.from('api_gateway_logs').insert([{
    endpoint: `[groups-service] ${logRow.endpoint}`,
    method: logRow.method,
    user_email: logRow.user,
    ip: logRow.ip,
    status_code: logRow.statusCode,
    response_ms: logRow.responseMs,
  }]);

  const avg = Number((metric.totalMs / Math.max(metric.count, 1)).toFixed(2));
  await supabase.from('api_gateway_metrics').upsert([
    {
      endpoint: `[groups-service] ${key}`,
      requests: metric.count,
      total_ms: Number(metric.totalMs.toFixed(2)),
      avg_response_ms: avg,
      updated_at: new Date().toISOString(),
    },
  ], { onConflict: 'endpoint' });
}

async function getGroupUsers(groupId, creatorId) {
  const supabase = getSupabaseClient();
  const { data } = await supabase
    .from('grupo_miembros')
    .select('usuario_id,usuarios!grupo_miembros_usuario_id_fkey(id,email,username,nombre_completo)')
    .eq('grupo_id', groupId);

  const users = (data || [])
    .map((row) => row.usuarios)
    .filter(Boolean)
    .map((user) => ({
      id: user.id,
      name: user.username || user.nombre_completo || user.email,
      email: user.email,
      role: user.id === creatorId ? 'Owner' : 'Member',
    }));

  return users;
}

async function mapGroupRow(row) {
  const users = await getGroupUsers(row.id, row.creador_id);
  const ownerEmail = row.usuarios?.email || users.find((u) => u.role === 'Owner')?.email || 'unknown@local';

  return {
    id: row.id,
    name: row.nombre,
    description: row.descripcion || '',
    ownerEmail,
    users,
    members: users.map((u) => u.email),
    createdAt: row.creado_en || new Date().toISOString(),
  };
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

async function refreshGroupsCache() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('grupos')
    .select('id,nombre,descripcion,creador_id,creado_en,usuarios!grupos_creador_id_fkey(email)')
    .order('id', { ascending: true });

  if (error) {
    return;
  }

  groups.length = 0;
  for (const row of data || []) {
    groups.push(await mapGroupRow(row));
  }

  groupIdSequence = Math.max(...groups.map((g) => Number(g.id) || 0), 0) + 1;
}

async function buildServer() {
  const app = Fastify({ logger: true });
  registerErrorHandler(app, 'SxGR');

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
    return reply.code(200).send(success(200, 'SxGR200', [{ service: 'groups', status: 'ok' }]));
  });

  app.get('/groups', {
    schema: { response: { 200: envelopeSchema } },
  }, async (_req, reply) => {
    await refreshGroupsCache();
    return reply.code(200).send(success(200, 'SxGR201', groups));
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
    await refreshGroupsCache();

    const exists = groups.some((g) => g.name.toLowerCase() === name.toLowerCase());

    if (exists) {
      return reply.code(409).send(failure(409, 'SxGR409', 'El grupo ya existe.'));
    }

    const supabase = getSupabaseClient();
    const normalizedEmail = normalizeEmail(ownerEmail);

    const { data: owner, error: ownerError } = await supabase
      .from('usuarios')
      .select('id,email')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (ownerError || !owner?.id) {
      return reply.code(404).send(failure(404, 'SxGR404', 'Owner no encontrado.'));
    }

    const { data: inserted, error: createError } = await supabase
      .from('grupos')
      .insert([{
        nombre: name,
        descripcion: description ?? '',
        creador_id: owner.id,
      }])
      .select('id,nombre,descripcion,creado_en')
      .single();

    if (createError || !inserted) {
      const fallbackGroup = {
        id: groupIdSequence++,
        name,
        description: description ?? '',
        ownerEmail: normalizedEmail,
        members: [normalizedEmail],
        createdAt: new Date().toISOString(),
      };

      groups.push(fallbackGroup);
      return reply.code(201).send(success(201, 'SxGR210', [fallbackGroup]));
    }

    await supabase
      .from('grupo_miembros')
      .insert([{ grupo_id: inserted.id, usuario_id: owner.id }]);

    const group = {
      id: inserted.id,
      name: inserted.nombre,
      description: inserted.descripcion || '',
      ownerEmail: normalizedEmail,
      members: [normalizedEmail],
      users: [{ id: owner.id, name: owner.email, email: owner.email, role: 'Owner' }],
      createdAt: inserted.creado_en || new Date().toISOString(),
    };

    await refreshGroupsCache();
    return reply.code(201).send(success(201, 'SxGR210', [group]));
  });

  app.patch('/groups/:id', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'integer' } },
      },
      body: {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 3 },
          description: { type: 'string' },
        },
        additionalProperties: false,
      },
    },
  }, async (req, reply) => {
    const groupId = Number(req.params.id);
    const { name, description } = req.body;
    const supabase = getSupabaseClient();

    const payload = {};
    if (typeof name === 'string') payload.nombre = name;
    if (typeof description === 'string') payload.descripcion = description;

    const { error } = await supabase.from('grupos').update(payload).eq('id', groupId);
    if (error) {
      return reply.code(500).send(failure(500, 'SxGR500', 'No se pudo actualizar el grupo.'));
    }

    await refreshGroupsCache();
    const updated = groups.find((group) => group.id === groupId);
    return reply.code(200).send(success(200, 'SxGR220', updated ? [updated] : []));
  });

  app.delete('/groups/:id', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'integer' } },
      },
    },
  }, async (req, reply) => {
    const groupId = Number(req.params.id);
    const supabase = getSupabaseClient();

    await supabase.from('grupo_usuario_permisos').delete().eq('grupo_id', groupId);
    await supabase.from('grupo_miembros').delete().eq('grupo_id', groupId);

    const { error } = await supabase.from('grupos').delete().eq('id', groupId);
    if (error) {
      return reply.code(500).send(failure(500, 'SxGR500', 'No se pudo eliminar el grupo.'));
    }

    await refreshGroupsCache();
    return reply.code(200).send(success(200, 'SxGR230', [{ id: groupId }]));
  });

  app.post('/groups/:id/users', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'integer' } },
      },
      body: {
        type: 'object',
        required: ['email'],
        properties: {
          email: { type: 'string', format: 'email' },
        },
        additionalProperties: false,
      },
    },
  }, async (req, reply) => {
    const groupId = Number(req.params.id);
    const email = normalizeEmail(req.body.email);
    const supabase = getSupabaseClient();

    const { data: user } = await supabase
      .from('usuarios')
      .select('id,email,username,nombre_completo')
      .eq('email', email)
      .maybeSingle();

    if (!user?.id) {
      return reply.code(404).send(failure(404, 'SxGR404', 'Usuario no encontrado.'));
    }

    const { data: exists } = await supabase
      .from('grupo_miembros')
      .select('id')
      .eq('grupo_id', groupId)
      .eq('usuario_id', user.id)
      .maybeSingle();

    if (!exists) {
      await supabase.from('grupo_miembros').insert([{ grupo_id: groupId, usuario_id: user.id }]);
    }

    await refreshGroupsCache();
    return reply.code(200).send(success(200, 'SxGR240', [{
      id: user.id,
      email: user.email,
      name: user.username || user.nombre_completo || user.email,
    }]));
  });

  app.delete('/groups/:id/users/:userId', {
    schema: {
      params: {
        type: 'object',
        required: ['id', 'userId'],
        properties: { id: { type: 'integer' }, userId: { type: 'integer' } },
      },
    },
  }, async (req, reply) => {
    const groupId = Number(req.params.id);
    const userId = Number(req.params.userId);
    const supabase = getSupabaseClient();

    await supabase.from('grupo_usuario_permisos').delete().eq('grupo_id', groupId).eq('usuario_id', userId);
    const { error } = await supabase.from('grupo_miembros').delete().eq('grupo_id', groupId).eq('usuario_id', userId);

    if (error) {
      return reply.code(500).send(failure(500, 'SxGR500', 'No se pudo eliminar el usuario del grupo.'));
    }

    await refreshGroupsCache();
    return reply.code(200).send(success(200, 'SxGR250', [{ groupId, userId }]));
  });

  return app;
}

buildServer()
  .then((app) => app.listen({ port: PORT, host: HOST }))
  .then(() => {
    console.log(`Groups service running on ${HOST}:${PORT}`);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
