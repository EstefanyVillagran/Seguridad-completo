'use strict';

function toDataArray(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (payload === undefined || payload === null) {
    return [];
  }
  return [payload];
}

function success(statusCode, intOpCode, payload) {
  return {
    statusCode,
    intOpCode,
    data: toDataArray(payload),
  };
}

function failure(statusCode, intOpCode, message, extra) {
  return {
    statusCode,
    intOpCode,
    data: [
      {
        message,
        ...(extra ?? {}),
      },
    ],
  };
}

module.exports = {
  success,
  failure,
};
