'use strict';

const { failure } = require('./response');
const { getSupabaseClient } = require('./supabase-client');

function getServiceName(codePrefix) {
  const map = {
    SxGW: 'gateway',
    SxUS: 'users-service',
    SxGR: 'groups-service',
    SxTK: 'tickets-service',
  };

  return map[codePrefix] || codePrefix;
}

function buildStackTrace(error) {
  if (!error?.stack) {
    return null;
  }

  // Stack basico para observabilidad (primeras lineas utiles).
  return String(error.stack)
    .split('\n')
    .slice(0, 8)
    .join('\n')
    .trim();
}

async function persistErrorLog(codePrefix, req, statusCode, message, stackTrace) {
  try {
    const supabase = getSupabaseClient();
    await supabase.from('api_gateway_errors').insert([{
      service: getServiceName(codePrefix),
      endpoint: req?.url || 'unknown',
      method: req?.method || 'UNKNOWN',
      user_email: req?.user?.email || req?.headers?.['x-user-email'] || 'anonymous',
      ip: req?.ip || null,
      status_code: statusCode,
      error_message: message,
      stack_trace: stackTrace,
    }]);
  } catch {
    // Best effort: no romper el flujo de respuesta por errores de observabilidad.
  }
}

function registerErrorHandler(app, defaultCodePrefix) {
  app.setNotFoundHandler((req, reply) => {
    reply.code(404).send(
      failure(404, `${defaultCodePrefix}404`, `Route ${req.method}:${req.url} not found`),
    );
  });

  app.setErrorHandler(async (error, req, reply) => {
    const statusCode = Number(error.statusCode || 500);
    const message = error.validation ? error.message : 'Internal Server Error';
    const stackTrace = buildStackTrace(error);

    const intOpCode =
      statusCode === 400 ? `${defaultCodePrefix}400` :
      statusCode === 401 ? `${defaultCodePrefix}401` :
      statusCode === 403 ? `${defaultCodePrefix}403` :
      statusCode === 404 ? `${defaultCodePrefix}404` :
      `${defaultCodePrefix}500`;

    await persistErrorLog(defaultCodePrefix, req, statusCode, message, stackTrace);

    reply.code(statusCode).send(failure(statusCode, intOpCode, message));
  });
}

module.exports = {
  registerErrorHandler,
};
