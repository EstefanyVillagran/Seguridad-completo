import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { UserPermissions, PERMISSIONS } from '../models/permissions.model';
import { AuthService } from './auth.service';

export interface ManagedUser extends UserPermissions {
  status: 'Activo' | 'Inactivo';
}

export interface GroupPermissionSummary {
  groupId: number;
  groupName: string;
  role: 'Owner' | 'Member';
  permissions: string[];
}

export interface PermissionBreakdown {
  directPermissions: string[];
  groupPermissions: GroupPermissionSummary[];
  effectivePermissions: string[];
}

export class ManagedUserDuplicateError extends Error {
  constructor(public readonly field: 'email' | 'username') {
    super(field === 'email' ? 'Ya existe un usuario con ese correo.' : 'Ya existe un usuario con ese nombre de usuario.');
    this.name = 'ManagedUserDuplicateError';
  }
}

@Injectable({
  providedIn: 'root',
})
export class PermissionsService {
  private readonly managedUsersStorageKey = 'managedUsers';
  private readonly currentUserIdStorageKey = 'currentUserId';
  private readonly groupsStorageKey = 'managedGroups';
  private readonly fallbackPermissionsByEmail: Record<string, string[]> = {
    'superadmin@marher.com': [
      PERMISSIONS.USER_VIEW,
      PERMISSIONS.USER_ADD,
      PERMISSIONS.USER_EDIT,
      PERMISSIONS.USER_EDIT_PROFILE,
      PERMISSIONS.USER_DELETE,
      PERMISSIONS.USER_MANAGE,
      PERMISSIONS.GROUP_VIEW,
      PERMISSIONS.GROUP_ADD,
      PERMISSIONS.GROUP_EDIT,
      PERMISSIONS.GROUP_DELETE,
      PERMISSIONS.GROUP_MANAGE,
      PERMISSIONS.TICKET_VIEW,
      PERMISSIONS.TICKET_ADD,
      PERMISSIONS.TICKET_EDIT,
      PERMISSIONS.TICKET_DELETE,
      PERMISSIONS.TICKET_EDIT_STATE,
      PERMISSIONS.TICKET_EDIT_COMMENT,
      PERMISSIONS.TICKET_MANAGE,
    ],
    'admin@marher.com': [
      PERMISSIONS.USER_VIEW,
      PERMISSIONS.USER_ADD,
      PERMISSIONS.USER_EDIT,
      PERMISSIONS.USER_EDIT_PROFILE,
      PERMISSIONS.USER_DELETE,
      PERMISSIONS.USER_MANAGE,
      PERMISSIONS.GROUP_VIEW,
      PERMISSIONS.GROUP_ADD,
      PERMISSIONS.GROUP_EDIT,
      PERMISSIONS.GROUP_DELETE,
      PERMISSIONS.GROUP_MANAGE,
      PERMISSIONS.TICKET_VIEW,
      PERMISSIONS.TICKET_ADD,
      PERMISSIONS.TICKET_EDIT,
      PERMISSIONS.TICKET_DELETE,
      PERMISSIONS.TICKET_EDIT_STATE,
      PERMISSIONS.TICKET_EDIT_COMMENT,
      PERMISSIONS.TICKET_MANAGE,
    ],
    'pm@marher.com': [
      PERMISSIONS.USER_VIEW,
      PERMISSIONS.USER_EDIT_PROFILE,
      PERMISSIONS.GROUP_VIEW,
      PERMISSIONS.GROUP_ADD,
      PERMISSIONS.GROUP_EDIT,
      PERMISSIONS.GROUP_DELETE,
      PERMISSIONS.GROUP_MANAGE,
      PERMISSIONS.TICKET_VIEW,
      PERMISSIONS.TICKET_ADD,
      PERMISSIONS.TICKET_EDIT,
      PERMISSIONS.TICKET_DELETE,
      PERMISSIONS.TICKET_EDIT_STATE,
      PERMISSIONS.TICKET_EDIT_COMMENT,
      PERMISSIONS.TICKET_MANAGE,
    ],
    'dev@marher.com': [
      PERMISSIONS.USER_VIEW,
      PERMISSIONS.USER_EDIT_PROFILE,
      PERMISSIONS.GROUP_VIEW,
      PERMISSIONS.TICKET_VIEW,
      PERMISSIONS.TICKET_ADD,
      PERMISSIONS.TICKET_EDIT,
      PERMISSIONS.TICKET_EDIT_STATE,
      PERMISSIONS.TICKET_EDIT_COMMENT,
    ],
    'support@marher.com': [
      PERMISSIONS.USER_VIEW,
      PERMISSIONS.USER_EDIT_PROFILE,
      PERMISSIONS.GROUP_VIEW,
      PERMISSIONS.TICKET_VIEW,
      PERMISSIONS.TICKET_ADD,
      PERMISSIONS.TICKET_EDIT_COMMENT,
    ],
  };

  private currentUser$ = new BehaviorSubject<UserPermissions | null>(null);
  private permissions$ = new BehaviorSubject<string[]>([]);
  private permissionBreakdown$ = new BehaviorSubject<PermissionBreakdown>({
    directPermissions: [],
    groupPermissions: [],
    effectivePermissions: [],
  });
  private managedUsers$ = new BehaviorSubject<ManagedUser[]>([]);
  private currentUserId$ = new BehaviorSubject<string | null>(null);

  constructor(private authService: AuthService) {
    this.initializeState();
  }

  private initializeState(): void {
    const users = this.loadManagedUsers();
    this.managedUsers$.next(users);

    // El token es la fuente de verdad para restaurar la sesión al recargar
    const token = this.authService.getDecodedToken();
    if (token) {
      this.currentUserId$.next(token.userId);
      this.syncCurrentUserFromState();
    }
    // Sin token = sin sesión activa, el usuario debe hacer login
  }

  private buildDefaultUsers(): ManagedUser[] {
    return [
      {
        userId: '1',
        username: 'admin',
        email: 'admin@marher.com',
        status: 'Activo',
        permissions: [
          // User (6)
          PERMISSIONS.USER_VIEW, PERMISSIONS.USER_ADD, PERMISSIONS.USER_EDIT,
          PERMISSIONS.USER_EDIT_PROFILE, PERMISSIONS.USER_DELETE, PERMISSIONS.USER_MANAGE,
          // Group (5)
          PERMISSIONS.GROUP_VIEW, PERMISSIONS.GROUP_ADD, PERMISSIONS.GROUP_EDIT,
          PERMISSIONS.GROUP_DELETE, PERMISSIONS.GROUP_MANAGE,
          // Ticket (7)
          PERMISSIONS.TICKET_VIEW, PERMISSIONS.TICKET_ADD, PERMISSIONS.TICKET_EDIT,
          PERMISSIONS.TICKET_DELETE, PERMISSIONS.TICKET_EDIT_STATE,
          PERMISSIONS.TICKET_EDIT_COMMENT, PERMISSIONS.TICKET_MANAGE,
        ],
      },
      {
        userId: '2',
        username: 'developer',
        email: 'dev@marher.com',
        status: 'Activo',
        permissions: [
          PERMISSIONS.USER_VIEW, PERMISSIONS.USER_EDIT_PROFILE,
          PERMISSIONS.GROUP_VIEW,
          PERMISSIONS.TICKET_VIEW, PERMISSIONS.TICKET_ADD, PERMISSIONS.TICKET_EDIT,
          PERMISSIONS.TICKET_EDIT_STATE, PERMISSIONS.TICKET_EDIT_COMMENT,
        ],
      },
    ];
  }

  private loadManagedUsers(): ManagedUser[] {
    const defaults = this.buildDefaultUsers();

    const raw = localStorage.getItem(this.managedUsersStorageKey);
    if (!raw) {
      localStorage.setItem(this.managedUsersStorageKey, JSON.stringify(defaults));
      return defaults;
    }

    try {
      const parsed = JSON.parse(raw) as ManagedUser[];
      if (!Array.isArray(parsed) || parsed.length === 0) {
        localStorage.setItem(this.managedUsersStorageKey, JSON.stringify(defaults));
        return defaults;
      }

      // Se respeta lo que el admin configuró desde la UI en localStorage
      // y se corrigen duplicados por email.
      const merged = this.normalizeManagedUsers(parsed);

      // Asegura que todos los defaults existan (por si se borraron del localStorage).
      // Se valida por email para evitar duplicados con IDs distintos.
      for (const d of defaults) {
        const defaultEmail = this.normalizeEmail(d.email);
        if (!merged.find((u) => this.normalizeEmail(u.email) === defaultEmail)) {
          merged.unshift({ ...d, email: defaultEmail });
        }
      }

      localStorage.setItem(this.managedUsersStorageKey, JSON.stringify(merged));
      return merged;
    } catch {
      localStorage.setItem(this.managedUsersStorageKey, JSON.stringify(defaults));
      return defaults;
    }
  }

  private persistManagedUsers(users: ManagedUser[]): void {
    const normalizedUsers = this.normalizeManagedUsers(users);
    this.managedUsers$.next(normalizedUsers);
    localStorage.setItem(this.managedUsersStorageKey, JSON.stringify(normalizedUsers));
    this.syncCurrentUserFromState();
  }

  private normalizeEmail(email: string): string {
    return (email ?? '').trim().toLowerCase();
  }

  private normalizeManagedUsers(users: ManagedUser[]): ManagedUser[] {
    const defaults = this.buildDefaultUsers();
    const defaultIds = new Set(defaults.map((u) => u.userId));
    const byEmail = new Map<string, ManagedUser>();
    const byFallbackKey = new Map<string, ManagedUser>();

    for (const user of users) {
      const normalizedUser: ManagedUser = {
        ...user,
        email: this.normalizeEmail(user.email),
        permissions: [...(user.permissions ?? [])],
      };

      const emailKey = normalizedUser.email;
      if (emailKey) {
        const existing = byEmail.get(emailKey);
        if (!existing) {
          byEmail.set(emailKey, normalizedUser);
          continue;
        }

        const currentIsDefault = defaultIds.has(existing.userId);
        const incomingIsDefault = defaultIds.has(normalizedUser.userId);

        // Preferimos el registro con userId base para mantener identidad estable.
        if (!currentIsDefault && incomingIsDefault) {
          byEmail.set(emailKey, normalizedUser);
        }
        continue;
      }

      const fallbackKey = normalizedUser.userId || normalizedUser.username;
      if (fallbackKey && !byFallbackKey.has(fallbackKey)) {
        byFallbackKey.set(fallbackKey, normalizedUser);
      }
    }

    return [...byEmail.values(), ...byFallbackKey.values()];
  }

  private syncCurrentUserFromState(): void {
    const userId = this.currentUserId$.value;
    const users = this.managedUsers$.value;

    const selected = users.find((u) => u.userId === userId && u.status === 'Activo') || null;

    if (!selected) {
      this.currentUser$.next(null);
      this.permissions$.next([]);
      this.permissionBreakdown$.next({
        directPermissions: [],
        groupPermissions: [],
        effectivePermissions: [],
      });
      localStorage.removeItem(this.currentUserIdStorageKey);
      return;
    }

    const groupPermissions = this.deriveGroupPermissions(selected);
    const effectivePermissions = this.mergePermissions(
      selected.permissions,
      ...groupPermissions.map((group) => group.permissions),
    );

    const user: UserPermissions = {
      userId: selected.userId,
      username: selected.username,
      email: selected.email,
      permissions: [...effectivePermissions],
    };

    this.currentUser$.next(user);
    this.permissions$.next([...effectivePermissions]);
    this.permissionBreakdown$.next({
      directPermissions: [...selected.permissions],
      groupPermissions,
      effectivePermissions: [...effectivePermissions],
    });
    localStorage.setItem(this.currentUserIdStorageKey, selected.userId);
    localStorage.setItem('currentUser', JSON.stringify(user));

    // Genera el token local con los permisos del usuario activo
    this.authService.generateToken({
      userId: user.userId,
      username: user.username,
      email: user.email,
      permissions: effectivePermissions,
    });
  }

  getCurrentUser(): Observable<UserPermissions | null> {
    return this.currentUser$.asObservable();
  }

  getCurrentUserSnapshot(): UserPermissions | null {
    return this.currentUser$.value;
  }

  getPermissions(): Observable<string[]> {
    return this.permissions$.asObservable();
  }

  getPermissionBreakdown(): Observable<PermissionBreakdown> {
    return this.permissionBreakdown$.asObservable();
  }

  getPermissionBreakdownSnapshot(): PermissionBreakdown {
    return this.permissionBreakdown$.value;
  }

  getManagedUsers(): Observable<ManagedUser[]> {
    return this.managedUsers$.asObservable();
  }

  getManagedUsersSnapshot(): ManagedUser[] {
    return this.managedUsers$.value;
  }

  hasPermission(permission: string): boolean {
    const normalized = this.normalizePermission(permission);
    if (!normalized) {
      return false;
    }

    const current = this.permissions$.value;
    return current.includes(permission) || current.includes(normalized);
  }

  refreshPermissionsForGroup(_groupId: string): void {
    // Mantiene contrato solicitado por la especificacion y reutiliza estado actual.
    this.syncCurrentUserFromState();
  }

  hasAnyPermission(permissions: string[]): boolean {
    return permissions.some((perm) => this.hasPermission(perm));
  }

  hasAllPermissions(permissions: string[]): boolean {
    return permissions.every((perm) => this.hasPermission(perm));
  }

  switchSessionUser(userId: string): void {
    this.currentUserId$.next(userId);
    this.syncCurrentUserFromState();
  }

  createManagedUser(username: string, email: string, status: 'Activo' | 'Inactivo'): ManagedUser {
    const users = [...this.managedUsers$.value];
    const normalizedEmail = this.normalizeEmail(email);
    const normalizedUsername = username.trim().toLowerCase();

    if (users.some((user) => this.normalizeEmail(user.email) === normalizedEmail)) {
      throw new ManagedUserDuplicateError('email');
    }

    if (users.some((user) => user.username.trim().toLowerCase() === normalizedUsername)) {
      throw new ManagedUserDuplicateError('username');
    }

    const nextId = String(Math.max(...users.map((u) => Number(u.userId)), 0) + 1);

    const newUser: ManagedUser = {
      userId: nextId,
      username: username.trim(),
      email: normalizedEmail,
      status,
      permissions: [],
    };

    users.push(newUser);
    this.persistManagedUsers(users);
    return newUser;
  }

  updateManagedUser(userId: string, username: string, email: string, status: 'Activo' | 'Inactivo'): void {
    const normalizedEmail = this.normalizeEmail(email);
    const normalizedUsername = username.trim().toLowerCase();

    const duplicatedEmail = this.managedUsers$.value.some((user) => {
      return user.userId !== userId && this.normalizeEmail(user.email) === normalizedEmail;
    });

    if (duplicatedEmail) {
      throw new ManagedUserDuplicateError('email');
    }

    const duplicatedUsername = this.managedUsers$.value.some((user) => {
      return user.userId !== userId && user.username.trim().toLowerCase() === normalizedUsername;
    });

    if (duplicatedUsername) {
      throw new ManagedUserDuplicateError('username');
    }

    const users = this.managedUsers$.value.map((user) => {
      if (user.userId !== userId) {
        return user;
      }

      if (user.email === 'admin@marher.com') {
        return {
          ...user,
          username: 'admin',
          email: normalizedEmail,
          status,
        };
      }

      return {
        ...user,
        username: username.trim(),
        email: normalizedEmail,
        status,
      };
    });

    this.persistManagedUsers(users);
  }

  updateManagedUserPermissions(userId: string, permissions: string[]): void {
    const users = this.managedUsers$.value.map((user) => {
      if (user.userId !== userId) {
        return user;
      }

      return {
        ...user,
        permissions: [...permissions],
      };
    });

    this.persistManagedUsers(users);
  }

  deleteManagedUser(userId: string): void {
    const users = this.managedUsers$.value.filter((user) => {
      if (user.userId !== userId) {
        return true;
      }
      return user.email === 'admin@marher.com';
    });

    this.persistManagedUsers(users);
  }

  clearPermissions(): void {
    this.currentUser$.next(null);
    this.permissions$.next([]);
    this.permissionBreakdown$.next({
      directPermissions: [],
      groupPermissions: [],
      effectivePermissions: [],
    });
    this.currentUserId$.next(null);
    localStorage.removeItem('currentUser');
    localStorage.removeItem(this.currentUserIdStorageKey);
    this.authService.removeToken();
  }

  refreshCurrentPermissions(): void {
    this.syncCurrentUserFromState();
  }

  loginAsAdmin(): void {
    const admin = this.managedUsers$.value.find((user) => user.email === 'admin@marher.com');
    if (admin) {
      this.switchSessionUser(admin.userId);
    }
  }

  loginAsUser(): void {
    const appUser = this.managedUsers$.value.find((user) => user.email === 'dev@marher.com');
    if (appUser) {
      this.switchSessionUser(appUser.userId);
    }
  }

  /**
   * Registra/actualiza el usuario que llega del response de la API real
   * y lo establece como sesión activa.
   */
  loginFromApiResponse(email: string, apiData: { id?: string; userId?: string; username?: string; name?: string; permissions?: string[] }): void {
    const normalizedEmail = this.normalizeEmail(email);
    const users = [...this.managedUsers$.value];
    const existingIdx = users.findIndex((u) => this.normalizeEmail(u.email) === normalizedEmail);
    const existingPermissions = existingIdx >= 0 ? users[existingIdx].permissions : [];

    const userId = apiData.id ?? apiData.userId ?? btoa(normalizedEmail);
    const username = apiData.username ?? apiData.name ?? normalizedEmail.split('@')[0];
    const normalizedPermissions = this.resolvePermissions(normalizedEmail, apiData.permissions ?? [], existingPermissions);

    const managedUser: ManagedUser = {
      userId,
      username,
      email: normalizedEmail,
      status: 'Activo',
      permissions: normalizedPermissions,
    };

    if (existingIdx >= 0) {
      users[existingIdx] = { ...users[existingIdx], ...managedUser };
    } else {
      users.push(managedUser);
    }

    this.persistManagedUsers(users);
    this.currentUserId$.next(userId);
    this.syncCurrentUserFromState();
  }

  setUserPermissions(user: UserPermissions): void {
    const users = [...this.managedUsers$.value];
    const idx = users.findIndex((u) => u.userId === user.userId);

    if (idx >= 0) {
      users[idx] = {
        ...users[idx],
        username: users[idx].email === 'admin@marher.com' ? 'admin' : user.username,
        email: user.email,
        permissions: [...user.permissions],
      };
    } else {
      users.push({
        ...user,
        status: 'Activo',
      });
    }

    this.persistManagedUsers(users);
    this.switchSessionUser(user.userId);
  }

  private resolvePermissions(email: string, incoming: string[], existing: string[] = []): string[] {
    // Si el usuario ya fue gestionado desde la UI, respetamos esa configuración.
    if (existing.length > 0) {
      return [...existing];
    }

    const normalized = incoming
      .map((perm) => this.normalizePermission(perm))
      .filter((perm): perm is string => Boolean(perm));

    if (normalized.length > 0) {
      return [...new Set(normalized)];
    }

    const fallback = this.fallbackPermissionsByEmail[email.toLowerCase()] ?? [];
    return [...fallback];
  }

  private normalizePermission(permission: string): string | null {
    const aliases: Record<string, string> = {
      'groups:view': 'group:view',
      'groups:add': 'group:add',
      'groups:edit': 'group:edit',
      'groups:delete': 'group:delete',
      'groups:manage': 'group:manage',
      'users:view': 'user:view',
      'users:add': 'user:add',
      'users:edit': 'user:edit',
      'users:delete': 'user:delete',
      'users:manage': 'user:manage',
      'users:edit:profile': 'user:edit:profile',
      'tickets:view': 'ticket:view',
      'tickets:add': 'ticket:add',
      'tickets:edit': 'ticket:edit',
      'tickets:delete': 'ticket:delete',
      'tickets:move': 'ticket:edit:state',
      'tickets:comment': 'ticket:edit:comment',
      'group:remove': 'group:delete',
      'group:create': 'group:add',
      'ticket:create': 'ticket:add',
      'user:profile': 'user:edit:profile',
      'groups_view': 'group:view',
      'groups_add': 'group:add',
      'groups_edit': 'group:edit',
      'groups_delete': 'group:delete',
      'users_view': 'user:view',
      'users_add': 'user:add',
      'users_edit': 'user:edit',
      'users_delete': 'user:delete',
      'tickets_view': 'ticket:view',
      'tickets_add': 'ticket:add',
      'tickets_edit': 'ticket:edit',
      'tickets_delete': 'ticket:delete',
    };

    const value = (aliases[permission] ?? permission)?.trim();
    return value.length ? value : null;
  }

  private mergePermissions(...permissionSets: string[][]): string[] {
    return [...new Set(permissionSets.flat().filter((permission) => permission.trim().length > 0))];
  }

  private deriveGroupPermissions(user: ManagedUser): GroupPermissionSummary[] {
    const groups = this.loadStoredGroups();
    const normalizedEmail = this.normalizeEmail(user.email);
    const normalizedUsername = (user.username ?? '').trim().toLowerCase();
    const isAdmin = normalizedEmail === 'admin@marher.com' || normalizedUsername === 'admin' || normalizedUsername === 'superadmin';

    return groups.flatMap((group) => {
      const matchedMember = group.users.find((member) => {
        return this.normalizeEmail(member.email) === normalizedEmail
          || member.name.trim().toLowerCase() === normalizedUsername;
      });

      const role: 'Owner' | 'Member' | null = isAdmin
        ? 'Owner'
        : matchedMember?.role ?? null;

      if (!role) {
        return [];
      }

      return [{
        groupId: group.id,
        groupName: group.name,
        role,
        permissions: this.buildPermissionsForGroupRole(group.id, role),
      }];
    });
  }

  private loadStoredGroups(): Array<{
    id: number;
    name: string;
    users: Array<{ name: string; email: string; role: 'Owner' | 'Member' }>;
  }> {
    const raw = localStorage.getItem(this.groupsStorageKey);
    if (!raw) {
      return [];
    }

    try {
      const parsed = JSON.parse(raw) as Array<{
        id: number;
        name: string;
        users?: Array<{ name: string; email: string; role: 'Owner' | 'Member' }>;
      }>;

      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed
        .filter((group) => typeof group?.id === 'number' && typeof group?.name === 'string')
        .map((group) => ({
          id: group.id,
          name: group.name,
          users: Array.isArray(group.users) ? group.users : [],
        }));
    } catch {
      return [];
    }
  }

  private buildPermissionsForGroupRole(groupId: number, role: 'Owner' | 'Member'): string[] {
    if (role === 'Owner') {
      return [
        PERMISSIONS.GROUP_VIEW,
        PERMISSIONS.GROUP_MANAGE,
        PERMISSIONS.TICKET_VIEW,
        PERMISSIONS.TICKET_ADD,
        PERMISSIONS.TICKET_EDIT,
        PERMISSIONS.TICKET_EDIT_STATE,
        PERMISSIONS.TICKET_EDIT_COMMENT,
        `group:edit:${groupId}`,
      ];
    }

    return [
      PERMISSIONS.GROUP_VIEW,
      PERMISSIONS.TICKET_VIEW,
      PERMISSIONS.TICKET_ADD,
      PERMISSIONS.TICKET_EDIT_COMMENT,
    ];
  }
}
