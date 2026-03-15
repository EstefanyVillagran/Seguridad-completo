import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { UserPermissions } from '../models/permissions.model';
import { AuthService } from './auth.service';

export interface ManagedUser extends UserPermissions {
  status: 'Activo' | 'Inactivo';
}

@Injectable({
  providedIn: 'root',
})
export class PermissionsService {
  private readonly managedUsersStorageKey = 'managedUsers';
  private readonly currentUserIdStorageKey = 'currentUserId';

  private currentUser$ = new BehaviorSubject<UserPermissions | null>(null);
  private permissions$ = new BehaviorSubject<string[]>([]);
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
        username: 'superAdmin',
        email: 'superadmin@empresa.com',
        status: 'Activo',
        permissions: [
          'groups_view', 'groups_add', 'groups_edit', 'groups_delete',
          'users_view', 'users_add', 'users_edit', 'users_delete',
          'tickets_view', 'tickets_add', 'tickets_edit', 'tickets_delete',
        ],
      },
      {
        userId: '2',
        username: 'usuario',
        email: 'usuario@empresa.com',
        status: 'Activo',
        permissions: [
          'groups_view',
          'tickets_view',
          'tickets_edit',
          'tickets_add',
          

        ],
      },
    ];
  }

  private loadManagedUsers(): ManagedUser[] {
    const defaults = this.buildDefaultUsers();
    const defaultIds = new Set(defaults.map((u) => u.userId));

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

      // Los usuarios por defecto (definidos en código) siempre usan los permisos
      // que están en buildDefaultUsers(), ignorando lo que haya en localStorage.
      // Los usuarios creados desde la UI se conservan tal cual.
      const merged = parsed.map((stored) => {
        const codeVersion = defaults.find((d) => d.userId === stored.userId);
        if (codeVersion) {
          return { ...stored, permissions: [...codeVersion.permissions] };
        }
        return stored;
      });

      // Asegura que todos los defaults existan (por si se borraron del localStorage)
      for (const d of defaults) {
        if (!merged.find((u) => u.userId === d.userId)) {
          merged.unshift(d);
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
    this.managedUsers$.next(users);
    localStorage.setItem(this.managedUsersStorageKey, JSON.stringify(users));
    this.syncCurrentUserFromState();
  }

  private syncCurrentUserFromState(): void {
    const userId = this.currentUserId$.value;
    const users = this.managedUsers$.value;

    const selected = users.find((u) => u.userId === userId && u.status === 'Activo') || null;

    if (!selected) {
      this.currentUser$.next(null);
      this.permissions$.next([]);
      localStorage.removeItem(this.currentUserIdStorageKey);
      return;
    }

    const user: UserPermissions = {
      userId: selected.userId,
      username: selected.username,
      email: selected.email,
      permissions: [...selected.permissions],
    };

    this.currentUser$.next(user);
    this.permissions$.next([...selected.permissions]);
    localStorage.setItem(this.currentUserIdStorageKey, selected.userId);
    localStorage.setItem('currentUser', JSON.stringify(user));

    // Genera el token local con los permisos del usuario activo
    this.authService.generateToken({
      userId: user.userId,
      username: user.username,
      email: user.email,
      permissions: user.permissions,
    });
  }

  getCurrentUser(): Observable<UserPermissions | null> {
    return this.currentUser$.asObservable();
  }

  getPermissions(): Observable<string[]> {
    return this.permissions$.asObservable();
  }

  getManagedUsers(): Observable<ManagedUser[]> {
    return this.managedUsers$.asObservable();
  }

  getManagedUsersSnapshot(): ManagedUser[] {
    return this.managedUsers$.value;
  }

  hasPermission(permission: string): boolean {
    return this.permissions$.value.includes(permission);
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
    const nextId = String(Math.max(...users.map((u) => Number(u.userId)), 0) + 1);

    const newUser: ManagedUser = {
      userId: nextId,
      username,
      email,
      status,
      permissions: [],
    };

    users.push(newUser);
    this.persistManagedUsers(users);
    return newUser;
  }

  updateManagedUser(userId: string, username: string, email: string, status: 'Activo' | 'Inactivo'): void {
    const users = this.managedUsers$.value.map((user) => {
      if (user.userId !== userId) {
        return user;
      }

      if (user.username === 'superAdmin') {
        return {
          ...user,
          username: 'superAdmin',
          email,
          status,
        };
      }

      return {
        ...user,
        username,
        email,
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
      return user.username === 'superAdmin';
    });

    this.persistManagedUsers(users);
  }

  clearPermissions(): void {
    this.currentUser$.next(null);
    this.permissions$.next([]);
    this.currentUserId$.next(null);
    localStorage.removeItem('currentUser');
    localStorage.removeItem(this.currentUserIdStorageKey);
    this.authService.removeToken();
  }

  loginAsAdmin(): void {
    const admin = this.managedUsers$.value.find((user) => user.username === 'superAdmin');
    if (admin) {
      this.switchSessionUser(admin.userId);
    }
  }

  loginAsUser(): void {
    const appUser = this.managedUsers$.value.find((user) => user.username === 'usuario');
    if (appUser) {
      this.switchSessionUser(appUser.userId);
    }
  }

  setUserPermissions(user: UserPermissions): void {
    const users = [...this.managedUsers$.value];
    const idx = users.findIndex((u) => u.userId === user.userId);

    if (idx >= 0) {
      users[idx] = {
        ...users[idx],
        username: users[idx].username === 'superAdmin' ? 'superAdmin' : user.username,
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
}
