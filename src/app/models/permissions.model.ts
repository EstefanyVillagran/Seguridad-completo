export interface UserPermissions {
  userId: string;
  username: string;
  email: string;
  permissions: string[]; // Ej: ['groups_view', 'groups_edit', 'users_view', ...]
}
