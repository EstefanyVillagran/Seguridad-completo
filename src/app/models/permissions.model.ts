/**
 * 📌 CATÁLOGO DE PERMISOS
 * Estructura: [recurso]_[acción]
 * Recursos: groups, users, tickets
 * Acciones: view, add, edit, delete
 */

export const PERMISSIONS_CATALOG = {
  // Groups
  GROUPS_VIEW: 'groups_view',
  GROUPS_ADD: 'groups_add',
  GROUPS_EDIT: 'groups_edit',
  GROUPS_DELETE: 'groups_delete',

  // Users
  USERS_VIEW: 'users_view',
  USERS_ADD: 'users_add',
  USERS_EDIT: 'users_edit',
  USERS_DELETE: 'users_delete',

  // Tickets
  TICKETS_VIEW: 'tickets_view',
  TICKETS_ADD: 'tickets_add',
  TICKETS_EDIT: 'tickets_edit',
  TICKETS_DELETE: 'tickets_delete',
};

export interface UserPermissions {
  userId: string;
  username: string;
  email: string;
  permissions: string[]; // Ej: ['groups_view', 'groups_edit', 'users_view', ...]
}
