'use strict';

const envelopeSchema = {
  type: 'object',
  required: ['statusCode', 'intOpCode', 'data'],
  properties: {
    statusCode: { type: 'integer' },
    intOpCode: { type: 'string' },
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
