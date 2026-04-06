import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { PermissionsService } from './permissions-state.service';
import { SupabaseService } from './supabase.service';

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
  private currentPermissions: string[] = [];

  constructor(
    private permissionsService: PermissionsService,
    private supabaseService: SupabaseService,
  ) {
    this.groupsSubject.next(this.loadCachedGroups());
    this.refreshGroups().catch((error) => {
      console.error('Error cargando grupos desde Supabase:', error);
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

  async refreshGroups(): Promise<Group[]> {
    const [groups, memberships, users] = await Promise.all([
      this.supabaseService.getGrupos(),
      this.supabaseService.getGrupoMiembros(),
      this.supabaseService.getUsuarios(),
    ]);

    const usersById = new Map<number, any>((users ?? []).map((user: any) => [user.id, user]));
    const membershipsByGroup = new Map<number, any[]>();

    for (const membership of memberships ?? []) {
      const groupId = membership.grupo_id as number;
      const items = membershipsByGroup.get(groupId) ?? [];
      items.push(membership);
      membershipsByGroup.set(groupId, items);
    }

    const mappedGroups = (groups ?? []).map((group: any, index: number) => {
      const creator = usersById.get(group.creador_id);
      const members = (membershipsByGroup.get(group.id) ?? [])
        .map((membership: any) => {
          const member = usersById.get(membership.usuario_id);
          if (!member) {
            return null;
          }

          return {
            id: member.id,
            name: member.username ?? member.nombre_completo ?? `usuario_${member.id}`,
            email: member.email ?? '',
            role: member.id === group.creador_id ? 'Owner' as const : 'Member' as const,
          };
        })
        .filter((member): member is GroupUser => Boolean(member));

      if (creator && !members.some((member) => member.id === creator.id)) {
        members.unshift({
          id: creator.id,
          name: creator.username ?? creator.nombre_completo ?? `usuario_${creator.id}`,
          email: creator.email ?? '',
          role: 'Owner',
        });
      }

      const palette = ['#2563eb', '#16a34a', '#dc2626', '#ea580c', '#7c3aed'];
      const models = ['GPT-5.4', 'Claude 3.5', 'Gemini 2.0', 'GPT-4o'];

      return {
        id: group.id,
        name: group.nombre,
        description: group.descripcion ?? '',
        llmModel: models[index % models.length],
        color: palette[index % palette.length],
        createdBy: creator?.username ?? creator?.nombre_completo ?? 'admin',
        users: members,
      } satisfies Group;
    });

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
    const creator = await this.supabaseService.getUsuarioByEmail(this.currentUserEmail);
    if (!creator?.id) {
      throw new Error('No se encontró el usuario creador en la base de datos.');
    }

    const created = await this.supabaseService.createGrupo({
      nombre: group.name.trim(),
      descripcion: group.description?.trim() ?? null,
      creador_id: creator.id,
    });

    const createdGroupId = created?.[0]?.id;
    if (!createdGroupId) {
      throw new Error('No se pudo crear el grupo en Supabase.');
    }

    await this.supabaseService.addMiembroToGrupo(createdGroupId, creator.id);
    const refreshed = await this.refreshGroups();
    const newGroup = refreshed.find((item) => item.id === createdGroupId);
    if (!newGroup) {
      throw new Error('No se pudo recargar el grupo creado.');
    }
    return newGroup;
  }

  async updateGroup(updatedGroup: Group): Promise<void> {
    await this.supabaseService.updateGrupo(updatedGroup.id, {
      nombre: updatedGroup.name.trim(),
      descripcion: updatedGroup.description?.trim() ?? null,
    });

    await this.refreshGroups();
  }

  async deleteGroup(groupId: number): Promise<void> {
    await this.supabaseService.deleteGrupo(groupId);
    await this.refreshGroups();
  }

  async addUserToGroupByEmail(groupId: number, email: string): Promise<void> {
    const user = await this.supabaseService.getUsuarioByEmail(email);
    if (!user?.id) {
      throw new Error('No existe un usuario registrado con ese correo.');
    }

    const existingMembers = this.getAllGroups().find((group) => group.id === groupId)?.users ?? [];
    if (existingMembers.some((member) => member.id === user.id || member.email.toLowerCase() === email.toLowerCase())) {
      throw new Error('Ese usuario ya pertenece al grupo.');
    }

    await this.supabaseService.addMiembroToGrupo(groupId, user.id);
    await this.refreshGroups();
  }

  async removeUserFromGroup(groupId: number, userId: number): Promise<void> {
    await this.supabaseService.removeMiembroFromGrupo(groupId, userId);
    await this.refreshGroups();
  }
}