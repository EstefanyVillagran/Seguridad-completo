import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { PermissionsService } from './permissions-state.service';

export interface GroupUser {
  id: number;
  name: string;
  email: string;
  role: 'Owner' | 'Member';
}

export interface Group {
  id: number;
  name: string;
  description: string;
  llmModel: string;
  color: string;
  createdBy: string;
  users: GroupUser[];
}

@Injectable({
  providedIn: 'root'
})
export class GroupService {
  private readonly groupsStorageKey = 'managedGroups';
  private readonly groupsSubject = new BehaviorSubject<Group[]>([]);
  private selectedGroupSubject = new BehaviorSubject<Group | null>(null);
  public selectedGroup$: Observable<Group | null> = this.selectedGroupSubject.asObservable();
  private currentUsername = '';
  private currentUserEmail = '';

  constructor(private permissionsService: PermissionsService) {
    this.groupsSubject.next(this.loadGroups());

    this.permissionsService.getCurrentUser().subscribe((user) => {
      this.currentUsername = user?.username ?? '';
      this.currentUserEmail = user?.email?.toLowerCase() ?? '';
      this.ensureSelectedGroupForCurrentUser();
    });
  }

  private buildDefaultGroups(): Group[] {
    return [
      {
        id: 1,
        name: 'Equipo Dev',
        description: 'Equipo de desarrollo',
        llmModel: 'GPT-4',
        color: '#2563eb',
        createdBy: 'superAdmin',
        users: [
          { id: 1, name: 'superAdmin', email: 'superadmin@empresa.com', role: 'Owner' },
          { id: 2, name: 'Ana Ruiz', email: 'ana@empresa.com', role: 'Member' },
          { id: 3, name: 'Luis Mena', email: 'luis@empresa.com', role: 'Member' },
        ],
      },
      {
        id: 2,
        name: 'Soporte',
        description: 'Equipo de soporte tecnico',
        llmModel: 'Claude',
        color: '#16a34a',
        createdBy: 'superAdmin',
        users: [
          { id: 1, name: 'superAdmin', email: 'superadmin@empresa.com', role: 'Owner' },
          { id: 2, name: 'usuario', email: 'usuario@empresa.com', role: 'Member' },
          { id: 3, name: 'Mario Silva', email: 'mario@empresa.com', role: 'Member' },
        ],
      },
      {
        id: 3,
        name: 'UX',
        description: 'Equipo de experiencia de usuario',
        llmModel: 'Gemini',
        color: '#dc2626',
        createdBy: 'superAdmin',
        users: [
          { id: 1, name: 'superAdmin', email: 'superadmin@empresa.com', role: 'Owner' },
          { id: 2, name: 'Sofia Paz', email: 'sofia@empresa.com', role: 'Member' },
        ],
      },
    ];
  }

  private loadGroups(): Group[] {
    const raw = localStorage.getItem(this.groupsStorageKey);
    if (!raw) {
      const defaults = this.buildDefaultGroups();
      localStorage.setItem(this.groupsStorageKey, JSON.stringify(defaults));
      return defaults;
    }

    try {
      const parsed = JSON.parse(raw) as Group[];
      if (!Array.isArray(parsed) || parsed.length === 0) {
        const defaults = this.buildDefaultGroups();
        localStorage.setItem(this.groupsStorageKey, JSON.stringify(defaults));
        return defaults;
      }
      return parsed;
    } catch {
      const defaults = this.buildDefaultGroups();
      localStorage.setItem(this.groupsStorageKey, JSON.stringify(defaults));
      return defaults;
    }
  }

  private persistGroups(groups: Group[]): void {
    this.groupsSubject.next(groups);
    localStorage.setItem(this.groupsStorageKey, JSON.stringify(groups));
    this.ensureSelectedGroupForCurrentUser();
  }

  private isCurrentUserSuperAdmin(): boolean {
    return this.currentUsername === 'superAdmin';
  }

  private isCurrentUserInGroup(group: Group): boolean {
    if (this.isCurrentUserSuperAdmin()) {
      return true;
    }

    const normalizedName = this.currentUsername.toLowerCase();
    return group.users.some((member) => {
      return member.email.toLowerCase() === this.currentUserEmail
        || member.name.toLowerCase() === normalizedName;
    });
  }

  getGroupsForCurrentUser(): Group[] {
    return this.groupsSubject.value
      .filter((group) => this.isCurrentUserInGroup(group))
      .map((group) => ({
        ...group,
        users: group.users.map((user) => ({ ...user })),
      }));
  }

  getAllGroups(): Group[] {
    return this.groupsSubject.value.map((group) => ({
      ...group,
      users: group.users.map((user) => ({ ...user })),
    }));
  }

  ensureSelectedGroupForCurrentUser(): void {
    const accessibleGroups = this.getGroupsForCurrentUser();
    const currentSelected = this.selectedGroupSubject.value;

    if (currentSelected) {
      const updatedSelected = accessibleGroups.find((group) => group.id === currentSelected.id) || null;
      if (updatedSelected) {
        this.selectedGroupSubject.next(updatedSelected);
        return;
      }
    }

    if (accessibleGroups.length === 1) {
      this.selectedGroupSubject.next(accessibleGroups[0]);
      return;
    }

    if (!accessibleGroups.length) {
      this.selectedGroupSubject.next(null);
    }
  }

  setSelectedGroup(group: Group) {
    const selected = this.getGroupsForCurrentUser().find((item) => item.id === group.id) || null;
    this.selectedGroupSubject.next(selected);
  }

  getSelectedGroup(): Group | null {
    return this.selectedGroupSubject.value;
  }

  clearSelectedGroup(): void {
    this.selectedGroupSubject.next(null);
  }

  createGroup(group: Omit<Group, 'id'>): Group {
    const groups = this.getAllGroups();
    const newGroup: Group = {
      ...group,
      id: Math.max(...groups.map((item) => item.id), 0) + 1,
      users: group.users.map((user) => ({ ...user })),
    };

    groups.push(newGroup);
    this.persistGroups(groups);
    return newGroup;
  }

  updateGroup(updatedGroup: Group): void {
    const groups = this.getAllGroups().map((group) => {
      if (group.id !== updatedGroup.id) {
        return group;
      }

      return {
        ...updatedGroup,
        users: updatedGroup.users.map((user) => ({ ...user })),
      };
    });

    this.persistGroups(groups);
  }

  deleteGroup(groupId: number): void {
    const groups = this.getAllGroups().filter((group) => group.id !== groupId);
    this.persistGroups(groups);
  }
}