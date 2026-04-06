export interface UserPermissions {
  userId: string;
  username: string;
  email: string;
      permissions: string[]; // strings exactos que devuelve la API
}

export const PERMISSIONS = {
  // User (6)
  USER_VIEW:         'user:view',
  USER_ADD:          'user:add',
  USER_EDIT:         'user:edit',
  USER_EDIT_PROFILE: 'user:edit:profile',
  USER_DELETE:       'user:delete',
  USER_MANAGE:       'user:manage',

  // Group (5)
  GROUP_VIEW:   'group:view',
  GROUP_ADD:    'group:add',
  GROUP_EDIT:   'group:edit',
  GROUP_DELETE: 'group:delete',
  GROUP_MANAGE: 'group:manage',

  // Ticket (7)
  TICKET_VIEW:         'ticket:view',
  TICKET_ADD:          'ticket:add',
  TICKET_EDIT:         'ticket:edit',
  TICKET_DELETE:       'ticket:delete',
  TICKET_EDIT_STATE:   'ticket:edit:state',
  TICKET_EDIT_COMMENT: 'ticket:edit:comment',
  TICKET_MANAGE:       'ticket:manage',
} as const;

export type Permission = typeof PERMISSIONS[keyof typeof PERMISSIONS];
