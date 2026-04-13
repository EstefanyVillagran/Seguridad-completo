import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, firstValueFrom } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { PermissionsService } from './permissions-state.service';
import { environment } from '../../environments/environment';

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

const API_URL = environment.apiGatewayUrl;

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
  private currentPermissions: string[] = [];

  constructor(
    private permissionsService: PermissionsService,
    private http: HttpClient,
  ) {
    this.groupsSubject.next(this.loadCachedGroups());
    this.refreshGroups().catch((error) => {
      console.error('Error cargando grupos desde gateway:', error);
    });

    this.permissionsService.getCurrentUser().subscribe((user) => {
      this.currentUsername = user?.username ?? '';
      this.currentUserEmail = user?.email?.toLowerCase() ?? '';
      this.ensureSelectedGroupForCurrentUser();
    });

    this.permissionsService.getPermissions().subscribe((permissions) => {
      this.currentPermissions = permissions;
      this.ensureSelectedGroupForCurrentUser();
    });
  }

  private buildDefaultGroups(): Group[] {
    return [];
  }

  private loadCachedGroups(): Group[] {
    const raw = localStorage.getItem(this.groupsStorageKey);
    if (!raw) {
      return this.buildDefaultGroups();
    }

    try {
      const parsed = JSON.parse(raw) as Group[];
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return this.buildDefaultGroups();
      }
      return parsed;
    } catch {
      return this.buildDefaultGroups();
    }
  }

  private persistGroups(groups: Group[]): void {
    this.groupsSubject.next(groups);
    localStorage.setItem(this.groupsStorageKey, JSON.stringify(groups));
    this.permissionsService.refreshCurrentPermissions();
    this.ensureSelectedGroupForCurrentUser();
  }

  private mapApiGroups(items: any[]): Group[] {
    const palette = ['#2563eb', '#16a34a', '#dc2626', '#ea580c', '#7c3aed'];
    const models = ['GPT-5.4', 'Claude 3.5', 'Gemini 2.0', 'GPT-4o'];

    return (items || []).map((item: any, index: number) => {
      const users: GroupUser[] = Array.isArray(item?.users)
        ? item.users.map((user: any) => ({
            id: Number(user.id || 0),
            name: String(user.name || user.email || 'usuario'),
            email: String(user.email || '').toLowerCase(),
            role: user.role === 'Owner' ? 'Owner' : 'Member',
          }))
        : [];

      const owner = users.find((user) => user.role === 'Owner');
      return {
        id: Number(item.id),
        name: String(item.name || `Grupo ${item.id}`),
        description: String(item.description || ''),
        llmModel: models[index % models.length],
        color: palette[index % palette.length],
        createdBy: owner?.name || String(item.ownerEmail || 'admin'),
        users,
      };
    });
  }

  async refreshGroups(): Promise<Group[]> {
    const response = await firstValueFrom(this.http.get<any>(`${API_URL}/groups-ms/groups`));
    const mappedGroups = this.mapApiGroups(Array.isArray(response?.data) ? response.data : []);
    this.persistGroups(mappedGroups);
    return mappedGroups;
  }

  private isCurrentUserSuperAdmin(): boolean {
    const normalizedUsername = this.currentUsername.toLowerCase();
    return normalizedUsername === 'superadmin'
      || normalizedUsername === 'admin'
      || this.currentUserEmail === 'superadmin@marher.com'
      || this.currentUserEmail === 'admin@marher.com';
  }

  private isCurrentUserInGroup(group: Group): boolean {
    if (this.isCurrentUserSuperAdmin()) {
      return true;
    }

    if (this.currentPermissions.includes(`group:edit:${group.id}`)) {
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

  async createGroup(group: Omit<Group, 'id'>): Promise<Group> {
    const response = await firstValueFrom(this.http.post<any>(`${API_URL}/groups-ms/groups`, {
      name: group.name.trim(),
      description: group.description?.trim() ?? '',
      ownerEmail: this.currentUserEmail,
    }));

    await this.refreshGroups();
    const createdId = Number(response?.data?.[0]?.id || 0);
    const newGroup = this.getAllGroups().find((item) => item.id === createdId);
    if (!newGroup) {
      throw new Error('No se pudo recargar el grupo creado.');
    }
    return newGroup;
  }

  async updateGroup(updatedGroup: Group): Promise<void> {
    await firstValueFrom(this.http.patch<any>(`${API_URL}/groups-ms/groups/${updatedGroup.id}`, {
      name: updatedGroup.name.trim(),
      description: updatedGroup.description?.trim() ?? '',
    }));

    await this.refreshGroups();
  }

  async deleteGroup(groupId: number): Promise<void> {
    await firstValueFrom(this.http.delete<any>(`${API_URL}/groups-ms/groups/${groupId}`));
    await this.refreshGroups();
  }

  async addUserToGroupByEmail(groupId: number, email: string): Promise<void> {
    await firstValueFrom(this.http.post<any>(`${API_URL}/groups-ms/groups/${groupId}/users`, {
      email: email.trim().toLowerCase(),
    }));

    await this.refreshGroups();
  }

  async removeUserFromGroup(groupId: number, userId: number): Promise<void> {
    await firstValueFrom(this.http.delete<any>(`${API_URL}/groups-ms/groups/${groupId}/users/${userId}`));
    await this.refreshGroups();
  }
}
