import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { PERMISSIONS_CATALOG, UserPermissions } from '../models/permissions.model';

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

  constructor() {
    this.initializeState();
  }

  private initializeState(): void {
    const users = this.loadManagedUsers();
    this.managedUsers$.next(users);

    const storedUserId = localStorage.getItem(this.currentUserIdStorageKey);
    const fallbackUserId = users[0]?.userId ?? null;
    this.currentUserId$.next(storedUserId || fallbackUserId);

    this.syncCurrentUserFromState();
  }

  private buildDefaultUsers(): ManagedUser[] {
    const allPermissions = Object.values(PERMISSIONS_CATALOG);

    return [
      {
        userId: '1',
        username: 'superAdmin',
        email: 'superadmin@empresa.com',
        status: 'Activo',
        permissions: allPermissions,
      },
      {
        userId: '2',
        username: 'usuario',
        email: 'usuario@empresa.com',
        status: 'Activo',
        permissions: [
          PERMISSIONS_CATALOG.GROUPS_VIEW,
          PERMISSIONS_CATALOG.TICKETS_VIEW,
          PERMISSIONS_CATALOG.TICKETS_ADD,
          PERMISSIONS_CATALOG.TICKETS_EDIT,
        ],
      },
    ];
  }

  private loadManagedUsers(): ManagedUser[] {
    const raw = localStorage.getItem(this.managedUsersStorageKey);
    if (!raw) {
      const defaults = this.buildDefaultUsers();
      localStorage.setItem(this.managedUsersStorageKey, JSON.stringify(defaults));
      return defaults;
    }

    try {
      const parsed = JSON.parse(raw) as ManagedUser[];
      if (!Array.isArray(parsed) || parsed.length === 0) {
        const defaults = this.buildDefaultUsers();
        localStorage.setItem(this.managedUsersStorageKey, JSON.stringify(defaults));
        return defaults;
      }
      return parsed;
    } catch {
      const defaults = this.buildDefaultUsers();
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
    const allPermissions = Object.values(PERMISSIONS_CATALOG);

    const users = this.managedUsers$.value.map((user) => {
      if (user.userId !== userId) {
        return user;
      }

      if (user.username === 'superAdmin') {
        return {
          ...user,
          permissions: allPermissions,
        };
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
        permissions: users[idx].username === 'superAdmin'
          ? Object.values(PERMISSIONS_CATALOG)
          : [...user.permissions],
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
