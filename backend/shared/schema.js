'use strict';

const envelopeSchema = {
  type: 'object',
  required: ['statusCode', 'intOperationCode', 'data'],
  properties: {
    statusCode: { type: 'integer' },
    intOperationCode: { type: 'integer' },
    data: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: true,
      },
    },
  },
  additionalProperties: false,
};

module.exports = {
  envelopeSchema,
};
