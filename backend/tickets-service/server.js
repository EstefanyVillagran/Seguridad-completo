'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const Fastify = require('fastify');
const { success, failure } = require('../shared/response');
const { envelopeSchema } = require('../shared/schema');
const { registerErrorHandler } = require('../shared/error-handler');
const { getSupabaseClient } = require('../shared/supabase-client');

const PORT = Number(process.env.TICKETS_PORT || 3002);
const HOST = process.env.TICKETS_HOST || '127.0.0.1';

const tickets = [];
let ticketIdSequence = 1;
const serviceLogs = [];
const serviceMetrics = new Map();

async function persistObservability(logRow, key, metric) {
  const supabase = getSupabaseClient();

  await supabase.from('api_gateway_logs').insert([{
    endpoint: `[tickets-service] ${logRow.endpoint}`,
    method: logRow.method,
    user_email: logRow.user,
    ip: logRow.ip,
    status_code: logRow.statusCode,
    response_ms: logRow.responseMs,
  }]);

  const avg = Number((metric.totalMs / Math.max(metric.count, 1)).toFixed(2));
  await supabase.from('api_gateway_metrics').upsert([
    {
      endpoint: `[tickets-service] ${key}`,
      requests: metric.count,
      total_ms: Number(metric.totalMs.toFixed(2)),
      avg_response_ms: avg,
      updated_at: new Date().toISOString(),
    },
  ], { onConflict: 'endpoint' });
}

function findTicket(ticketId) {
  return tickets.find((t) => t.id === Number(ticketId));
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

async function loadCommentsForTicket(ticketId) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('comentarios')
    .select('id,contenido,creado_en,autor:usuarios!comentarios_autor_id_fkey(id,username,email)')
    .eq('ticket_id', Number(ticketId))
    .order('creado_en', { ascending: true });

  if (error) {
    return [];
  }

  return (data || []).map((row) => ({
    id: row.id,
    authorId: row.autor?.id || null,
    author: row.autor?.username || row.autor?.email || 'Usuario',
    message: row.contenido || '',
    createdAt: row.creado_en || new Date().toISOString(),
  }));
}

function normalizeStatusName(status) {
  const map = {
    'To-Do': 'Pendiente',
    'In Progress': 'En Progreso',
    Done: 'Completado',
    Cancelled: 'Cancelado',
    Pendiente: 'Pendiente',
    'En Progreso': 'En Progreso',
    Hecho: 'Completado',
    Bloqueado: 'Cancelado',
    Completado: 'Completado',
    Cancelado: 'Cancelado',
  };

  return map[status] || 'Pendiente';
}

function normalizePriorityName(priority) {
  const map = {
    Low: 'Baja',
    Medium: 'Normal',
    High: 'Alta',
    Critical: 'Urgente',
    Baja: 'Baja',
    Media: 'Normal',
    Normal: 'Normal',
    Alta: 'Alta',
    Urgente: 'Urgente',
  };

  return map[priority] || 'Normal';
}

async function resolveUserIdByEmail(email) {
  const supabase = getSupabaseClient();
  const { data } = await supabase
    .from('usuarios')
    .select('id')
    .eq('email', normalizeEmail(email))
    .maybeSingle();

  return data?.id || null;
}

async function resolveEstadoId(status) {
  const supabase = getSupabaseClient();
  const normalized = normalizeStatusName(status);
  const { data } = await supabase
    .from('estados')
    .select('id')
    .eq('nombre', normalized)
    .maybeSingle();
  return data?.id || 1;
}

async function resolvePrioridadId(priority) {
  const supabase = getSupabaseClient();
  const normalized = normalizePriorityName(priority);
  const { data } = await supabase
    .from('prioridades')
    .select('id')
    .eq('nombre', normalized)
    .maybeSingle();
  return data?.id || 2;
}

async function refreshTicketsCache() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('tickets')
    .select('id,grupo_id,titulo,descripcion,creado_en,fecha_final,estado_id,prioridad_id,autor:usuarios!tickets_autor_id_fkey(email),asignado:usuarios!tickets_asignado_id_fkey(email),estado:estados(nombre),prioridad:prioridades(nombre)')
    .order('id', { ascending: true });

  if (error) {
    return;
  }

  tickets.length = 0;
  for (const row of data || []) {
    tickets.push({
      id: row.id,
      title: row.titulo,
      description: row.descripcion || '',
      groupId: row.grupo_id,
      authorEmail: row.autor?.email || 'unknown@local',
      assignedEmail: row.asignado?.email || null,
      status: row.estado?.nombre || 'Pendiente',
      priority: row.prioridad?.nombre || 'Normal',
      createdAt: row.creado_en || new Date().toISOString(),
      updatedAt: row.fecha_final || null,
    });
  }

  ticketIdSequence = Math.max(...tickets.map((t) => Number(t.id) || 0), 0) + 1;
}

async function buildServer() {
  const app = Fastify({ logger: true });
  registerErrorHandler(app, 'SxTK');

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
    return reply.code(200).send(success(200, 'SxTK200', [{ service: 'tickets', status: 'ok' }]));
  });

  app.get('/tickets', {
    schema: { response: { 200: envelopeSchema } },
  }, async (_req, reply) => {
    await refreshTicketsCache();
    return reply.code(200).send(success(200, 'SxTK201', tickets));
  });

  app.get('/tickets/:id', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'integer' } },
      },
      response: {
        200: envelopeSchema,
        404: envelopeSchema,
      },
    },
  }, async (req, reply) => {
    await refreshTicketsCache();
    const ticket = findTicket(req.params.id);
    if (!ticket) {
      return reply.code(404).send(failure(404, 'SxTK404', 'Ticket no encontrado.'));
    }

    return reply.code(200).send(success(200, 'SxTK202', [ticket]));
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
          status: { type: 'string', enum: ['To-Do', 'In Progress', 'Done', 'Cancelled', 'Pendiente', 'En Progreso', 'Completado', 'Cancelado', 'Hecho', 'Bloqueado'] },
          priority: { type: 'string', enum: ['Low', 'Medium', 'High', 'Critical', 'Baja', 'Media', 'Normal', 'Alta', 'Urgente'] },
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

    const autorId = await resolveUserIdByEmail(body.authorEmail);
    if (!autorId) {
      return reply.code(404).send(failure(404, 'SxTK404', 'Autor no encontrado.'));
    }

    const asignadoId = await resolveUserIdByEmail(body.assignedEmail ?? body.authorEmail);
    const estadoId = await resolveEstadoId(body.status ?? 'Pendiente');
    const prioridadId = await resolvePrioridadId(body.priority ?? 'Normal');

    const supabase = getSupabaseClient();
    const { data: inserted, error } = await supabase
      .from('tickets')
      .insert([{
        grupo_id: body.groupId,
        titulo: body.title,
        descripcion: body.description ?? '',
        autor_id: autorId,
        asignado_id: asignadoId,
        estado_id: estadoId,
        prioridad_id: prioridadId,
      }])
      .select('id')
      .single();

    if (error || !inserted?.id) {
      const fallbackTicket = {
        id: ticketIdSequence++,
        title: body.title,
        description: body.description ?? '',
        groupId: body.groupId,
        authorEmail: body.authorEmail,
        assignedEmail: body.assignedEmail ?? body.authorEmail,
        status: normalizeStatusName(body.status ?? 'Pendiente'),
        priority: normalizePriorityName(body.priority ?? 'Normal'),
        createdAt: new Date().toISOString(),
      };

      tickets.push(fallbackTicket);
      return reply.code(201).send(success(201, 'SxTK210', [fallbackTicket]));
    }

    await refreshTicketsCache();
    const created = findTicket(inserted.id);
    if (!created) {
      return reply.code(500).send(failure(500, 'SxTK500', 'Ticket creado pero no fue posible recuperarlo.'));
    }

    return reply.code(201).send(success(201, 'SxTK210', [created]));
  });

  app.patch('/tickets/:id/status', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'integer' } },
      },
      body: {
        type: 'object',
        required: ['status'],
        properties: {
          status: { type: 'string', minLength: 2 },
        },
        additionalProperties: false,
      },
      response: {
        200: envelopeSchema,
        404: envelopeSchema,
      },
    },
  }, async (req, reply) => {
    await refreshTicketsCache();
    const ticket = findTicket(req.params.id);
    if (!ticket) {
      return reply.code(404).send(failure(404, 'SxTK404', 'Ticket no encontrado.'));
    }

    const estadoId = await resolveEstadoId(req.body.status);
    const supabase = getSupabaseClient();

    const { error } = await supabase
      .from('tickets')
      .update({ estado_id: estadoId, fecha_final: new Date().toISOString() })
      .eq('id', ticket.id);

    if (error) {
      ticket.status = normalizeStatusName(req.body.status);
      ticket.updatedAt = new Date().toISOString();
      return reply.code(200).send(success(200, 'SxTK220', [ticket]));
    }

    await refreshTicketsCache();
    const updated = findTicket(req.params.id);
    if (!updated) {
      return reply.code(404).send(failure(404, 'SxTK404', 'Ticket no encontrado.'));
    }

    return reply.code(200).send(success(200, 'SxTK220', [updated]));
  });

  app.get('/tickets/:id/comments', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'integer' } },
      },
      response: {
        200: envelopeSchema,
        404: envelopeSchema,
      },
    },
  }, async (req, reply) => {
    await refreshTicketsCache();
    const ticket = findTicket(req.params.id);
    if (!ticket) {
      return reply.code(404).send(failure(404, 'SxTK404', 'Ticket no encontrado.'));
    }

    const comments = await loadCommentsForTicket(ticket.id);
    return reply.code(200).send(success(200, 'SxTK230', comments));
  });

  app.post('/tickets/:id/comments', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'integer' } },
      },
      body: {
        type: 'object',
        required: ['authorId', 'message'],
        properties: {
          authorId: { type: 'integer' },
          message: { type: 'string', minLength: 1 },
        },
        additionalProperties: false,
      },
      response: {
        201: envelopeSchema,
        404: envelopeSchema,
      },
    },
  }, async (req, reply) => {
    await refreshTicketsCache();
    const ticket = findTicket(req.params.id);
    if (!ticket) {
      return reply.code(404).send(failure(404, 'SxTK404', 'Ticket no encontrado.'));
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('comentarios')
      .insert([{ ticket_id: ticket.id, autor_id: req.body.authorId, contenido: req.body.message.trim() }])
      .select('id')
      .single();

    if (error || !data?.id) {
      return reply.code(500).send(failure(500, 'SxTK500', 'No se pudo guardar el comentario.'));
    }

    const comments = await loadCommentsForTicket(ticket.id);
    const created = comments.find((comment) => comment.id === data.id);
    return reply.code(201).send(success(201, 'SxTK231', created ? [created] : []));
  });

  app.patch('/tickets/:id', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'integer' } },
      },
      body: {
        type: 'object',
        properties: {
          title: { type: 'string', minLength: 3 },
          description: { type: 'string' },
          assignedEmail: { type: 'string', format: 'email' },
          status: { type: 'string' },
          priority: { type: 'string' },
          dueDate: { type: 'string' },
        },
        additionalProperties: false,
      },
      response: {
        200: envelopeSchema,
        404: envelopeSchema,
      },
    },
  }, async (req, reply) => {
    await refreshTicketsCache();
    const ticket = findTicket(req.params.id);
    if (!ticket) {
      return reply.code(404).send(failure(404, 'SxTK404', 'Ticket no encontrado.'));
    }

    const payload = {};
    if (typeof req.body.title === 'string') payload.titulo = req.body.title;
    if (typeof req.body.description === 'string') payload.descripcion = req.body.description;
    if (typeof req.body.dueDate === 'string') payload.fecha_final = req.body.dueDate || null;

    if (typeof req.body.status === 'string') {
      payload.estado_id = await resolveEstadoId(req.body.status);
    }

    if (typeof req.body.priority === 'string') {
      payload.prioridad_id = await resolvePrioridadId(req.body.priority);
    }

    if (typeof req.body.assignedEmail === 'string') {
      payload.asignado_id = await resolveUserIdByEmail(req.body.assignedEmail);
    }

    const supabase = getSupabaseClient();
    const { error } = await supabase.from('tickets').update(payload).eq('id', ticket.id);
    if (error) {
      return reply.code(500).send(failure(500, 'SxTK500', 'No se pudo actualizar el ticket.'));
    }

    await refreshTicketsCache();
    const updated = findTicket(req.params.id);
    return reply.code(200).send(success(200, 'SxTK221', updated ? [updated] : []));
  });

  return app;
}

buildServer()
  .then((app) => app.listen({ port: PORT, host: HOST }))
  .then(() => {
    console.log(`Tickets service running on ${HOST}:${PORT}`);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
