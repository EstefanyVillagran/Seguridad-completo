'use strict';

const ROLE_PERMISSIONS = {
  admin: [
    'users:manage', 'users:view', 'users:add', 'users:edit', 'users:edit:profile', 'users:delete',
    'groups:manage', 'groups:view', 'groups:add', 'groups:edit', 'groups:delete',
    'tickets:view', 'tickets:add', 'tickets:edit', 'tickets:delete', 'tickets:move', 'tickets:comment',
    'user:view', 'user:add', 'user:edit', 'user:edit:profile', 'user:delete', 'user:manage',
    'group:view', 'group:add', 'group:edit', 'group:delete', 'group:manage',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:delete', 'ticket:edit:state', 'ticket:edit:comment', 'ticket:manage',
  ],
  pm: [
    'users:view', 'users:edit:profile',
    'groups:manage', 'groups:view', 'groups:add', 'groups:edit', 'groups:delete',
    'tickets:view', 'tickets:add', 'tickets:edit', 'tickets:delete', 'tickets:move', 'tickets:comment',
    'user:view', 'user:edit:profile',
    'group:view', 'group:add', 'group:edit', 'group:delete', 'group:manage',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:delete', 'ticket:edit:state', 'ticket:edit:comment', 'ticket:manage',
  ],
  dev: [
    'users:view', 'users:edit:profile',
    'groups:view',
    'tickets:view', 'tickets:add', 'tickets:edit', 'tickets:move', 'tickets:comment',
    'user:view', 'user:edit:profile',
    'group:view',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:edit:state', 'ticket:edit:comment',
  ],
  support: [
    'users:view', 'users:edit:profile',
    'groups:view',
    'tickets:view', 'tickets:add', 'tickets:comment',
    'user:view', 'user:edit:profile',
    'group:view',
    'ticket:view', 'ticket:add', 'ticket:edit:comment',
  ],
};

module.exports = {
  ROLE_PERMISSIONS,
};
