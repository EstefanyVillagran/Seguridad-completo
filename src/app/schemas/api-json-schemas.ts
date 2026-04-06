export const loginRequestSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'LoginRequest',
  type: 'object',
  required: ['email', 'password'],
  properties: {
    email: { type: 'string', format: 'email' },
    password: { type: 'string', minLength: 1 },
  },
  additionalProperties: false,
};

export const loginResponseSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'LoginResponse',
  type: 'object',
  required: ['statusCode', 'intOpCode', 'data'],
  properties: {
    statusCode: { type: 'integer' },
    intOpCode: { type: 'integer' },
    data: {
      oneOf: [
        {
          type: 'object',
          required: ['permissions'],
          properties: {
            id: { type: ['string', 'null'] },
            userId: { type: ['string', 'null'] },
            email: { type: ['string', 'null'] },
            username: { type: ['string', 'null'] },
            name: { type: ['string', 'null'] },
            permissions: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          additionalProperties: true,
        },
        {
          type: 'array',
          items: {
            type: 'object',
            required: ['permissions'],
            properties: {
              id: { type: ['string', 'null'] },
              userId: { type: ['string', 'null'] },
              email: { type: ['string', 'null'] },
              username: { type: ['string', 'null'] },
              name: { type: ['string', 'null'] },
              permissions: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            additionalProperties: true,
          },
        },
      ],
    },
  },
  additionalProperties: true,
};

export const permissionsResponseSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'PermissionsResponse',
  oneOf: [
    {
      type: 'array',
      items: { type: 'string' },
    },
    {
      type: 'array',
      items: {
        type: 'object',
        required: ['email', 'permissions'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: ['string', 'null'] },
          permissions: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        additionalProperties: true,
      },
    },
    {
      type: 'object',
      properties: {
        permissions: {
          type: 'array',
          items: { type: 'string' },
        },
        data: {
          oneOf: [
            {
              type: 'array',
              items: { type: 'string' },
            },
            {
              type: 'object',
              properties: {
                permissions: {
                  type: 'array',
                  items: { type: 'string' },
                },
              },
              additionalProperties: true,
            },
          ],
        },
      },
      additionalProperties: true,
    },
  ],
};

export const registerUserSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'RegisterUserInput',
  type: 'object',
  required: ['nombreCompleto', 'usuario', 'email', 'password', 'rol'],
  properties: {
    nombreCompleto: { type: 'string', minLength: 1 },
    usuario: { type: 'string', minLength: 1 },
    email: { type: 'string', format: 'email' },
    password: { type: 'string', minLength: 1 },
    rol: { type: 'string', enum: ['admin', 'pm', 'dev', 'support'] },
    direccion: { type: ['string', 'null'] },
    telefono: { type: ['string', 'null'] },
    fechaInicio: { type: ['string', 'null'], format: 'date' },
  },
  additionalProperties: false,
};
