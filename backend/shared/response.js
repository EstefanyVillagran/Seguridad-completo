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

function success(statusCode, intOperationCode, payload) {
  return {
    statusCode,
    intOperationCode,
    data: toDataArray(payload),
  };
}

function failure(statusCode, intOperationCode, message, extra) {
  return {
    statusCode,
    intOperationCode,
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
