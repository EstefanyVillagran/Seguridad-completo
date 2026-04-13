import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { DialogModule } from 'primeng/dialog';
import { ToastModule } from 'primeng/toast';
import { CardModule } from 'primeng/card';
import { MessageService } from 'primeng/api';
import { HasPermissionDirective } from '../../directives/has-permission.directive';
import { Group, GroupService } from '../../services/group.service';
import { PermissionsService } from '../../services/permissions-state.service';
import { CheckboxModule } from 'primeng/checkbox';
import { GroupUser } from '../../services/group.service';
import { Ticket } from '../tickets/tickets';

@Component({
  selector: 'app-groups',
  standalone: true,
  imports: [CommonModule, FormsModule, TableModule, ButtonModule, InputTextModule, DialogModule, ToastModule, CardModule, HasPermissionDirective, CheckboxModule, Ticket],
  templateUrl: './groups.html',
  styleUrls: ['./groups.css'],
  providers: [MessageService],
})
export class Groups implements OnInit {
  groups: Group[] = [];
  selectedGroup: Group | null = null;
  displayGroupDialog = false;
  isNew = false;
  currentUser = 'Usuario Demo';
  currentUserEmail = 'user@example.com';
  currentPermissions: string[] = [];

  groupNameEdit = '';
  userEmailToAdd = '';

  // Permisos por usuario por grupo
  displayPermissionsDialog = false;
  selectedUserForPermissions: GroupUser | null = null;
  userGroupPermissions: string[] = [];

  readonly availableGroupPermissions: Array<{ label: string; value: string }> = [
    { label: 'Ver tickets', value: 'ticket:view' },
    { label: 'Agregar tickets', value: 'ticket:add' },
    { label: 'Editar tickets', value: 'ticket:edit' },
    { label: 'Eliminar tickets', value: 'ticket:delete' },
    { label: 'Mover estado (tickets:move)', value: 'ticket:edit:state' },
    { label: 'Comentar tickets', value: 'ticket:edit:comment' },
    { label: 'Gestionar tickets', value: 'ticket:manage' },
  ];

  private readonly groupUserPermsKey = 'groupUserPerms';

  formData: Group = {
    id: 0,
    name: '',
    description: '',
    llmModel: 'GPT-5.4',
    color: '#2563eb',
    createdBy: '',
    users: [],
  };

  constructor(
    private messageService: MessageService,
    private groupService: GroupService,
    private permissionsService: PermissionsService
  ) {}

  ngOnInit(): void {
    this.permissionsService.getCurrentUser().subscribe((user) => {
      if (user?.username) {
        this.currentUser = user.username;
      }

      if (user?.email) {
        this.currentUserEmail = user.email;
      }
    });

    this.permissionsService.getPermissions().subscribe((permissions) => {
      this.currentPermissions = permissions;
    });

    this.groupService.selectedGroup$.subscribe((group) => {
      this.selectedGroup = group;
      this.groupNameEdit = group?.name ?? '';
    });

    void this.loadGroups(true);
  }

  private syncGroupsFromState(): void {
    this.groups = this.groupService.getGroupsForCurrentUser();

    if (!this.selectedGroup && this.groups.length) {
      this.selectGroup(this.groups[0]);
      return;
    }

    if (this.selectedGroup) {
      const refreshedSelected = this.groups.find((group) => group.id === this.selectedGroup?.id) || null;
      this.selectedGroup = refreshedSelected;
      this.groupNameEdit = refreshedSelected?.name ?? '';
    }
  }

  async loadGroups(forceRefresh = false): Promise<void> {
    if (forceRefresh) {
      await this.groupService.refreshGroups();
    }

    this.syncGroupsFromState();
  }

  selectGroup(group: Group): void {
    this.groupService.setSelectedGroup(group);
    this.selectedGroup = this.groupService.getSelectedGroup();
    this.groupNameEdit = this.selectedGroup?.name ?? '';
  }

  openNew(): void {
    this.formData = {
      id: 0,
      name: '',
      description: '',
      llmModel: 'GPT-5.4',
      color: '#2563eb',
      createdBy: this.currentUser,
      users: [{ id: 1, name: this.currentUser, email: this.currentUserEmail, role: 'Owner' }],
    };
    this.isNew = true;
    this.displayGroupDialog = true;
  }

  editGroup(group: Group): void {
    if (!this.canEditGroup(group)) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para editar este grupo.',
      });
      return;
    }

    this.formData = {
      ...group,
      users: group.users.map((user) => ({ ...user })),
    };
    this.isNew = false;
    this.displayGroupDialog = true;
  }

  async deleteGroup(group: Group): Promise<void> {
    try {
      await this.groupService.deleteGroup(group.id);
      await this.loadGroups(false);
      this.messageService.add({
        severity: 'success',
        summary: 'Éxito',
        detail: 'Grupo eliminado correctamente',
      });
    } catch (error) {
      console.error('Error eliminando grupo:', error);
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'No se pudo eliminar el grupo.',
      });
    }
  }

  async saveGroup(): Promise<void> {
    if (!this.formData.name.trim()) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Campo requerido',
        detail: 'El nombre del grupo es obligatorio.',
      });
      return;
    }

    try {
      if (this.isNew) {
        const createdGroup = await this.groupService.createGroup({
          ...this.formData,
          users: this.formData.users.map((user) => ({ ...user })),
        });
        await this.loadGroups(false);
        this.selectGroup(createdGroup);
        this.messageService.add({
          severity: 'success',
          summary: 'Éxito',
          detail: 'Grupo creado correctamente',
        });
      } else {
        if (!this.canEditGroup(this.formData)) {
          this.messageService.add({
            severity: 'warn',
            summary: 'Sin permisos',
            detail: 'No tienes permisos para editar este grupo.',
          });
          return;
        }

        await this.groupService.updateGroup({
          ...this.formData,
          users: this.formData.users.map((user) => ({ ...user })),
        });
        await this.loadGroups(false);
        this.messageService.add({
          severity: 'success',
          summary: 'Éxito',
          detail: 'Grupo actualizado correctamente',
        });
      }
      this.displayGroupDialog = false;
    } catch (error) {
      console.error('Error guardando grupo:', error);
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: error instanceof Error ? error.message : 'No se pudo guardar el grupo.',
      });
    }
  }

  async saveGroupNameConfig(): Promise<void> {
    if (!this.selectedGroup) {
      return;
    }

    if (!this.canEditGroup(this.selectedGroup)) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Sin permisos',
        detail: 'No tienes permisos para editar este grupo.',
      });
      return;
    }

    const name = this.groupNameEdit.trim();
    if (!name) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Campo requerido',
        detail: 'El nombre del grupo no puede estar vacio.',
      });
      return;
    }

    try {
      await this.groupService.updateGroup({
        ...this.selectedGroup,
        name,
      });
      await this.loadGroups(false);
      this.messageService.add({
        severity: 'success',
        summary: 'Configuración guardada',
        detail: 'Nombre del grupo actualizado.',
      });
    } catch (error) {
      console.error('Error actualizando grupo:', error);
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'No se pudo actualizar el grupo.',
      });
    }
  }

  async addUserByEmail(): Promise<void> {
    if (!this.selectedGroup) {
      return;
    }

    const email = this.userEmailToAdd.trim().toLowerCase();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (!isEmail) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Email inválido',
        detail: 'Ingresa un correo válido para agregar al grupo.',
      });
      return;
    }

    try {
      await this.groupService.addUserToGroupByEmail(this.selectedGroup.id, email);
      await this.loadGroups(false);
      this.userEmailToAdd = '';

      this.messageService.add({
        severity: 'success',
        summary: 'Usuario agregado',
        detail: `Se agregó ${email} al grupo ${this.selectedGroup.name}.`,
      });
    } catch (error) {
      this.messageService.add({
        severity: 'warn',
        summary: 'No se pudo agregar',
        detail: error instanceof Error ? error.message : 'No se pudo agregar el usuario al grupo.',
      });
    }
  }

  async removeUser(userId: number): Promise<void> {
    if (!this.selectedGroup) {
      return;
    }

    const target = this.selectedGroup.users.find((user) => user.id === userId);
    if (!target) {
      return;
    }

    if (target.role === 'Owner') {
      this.messageService.add({
        severity: 'warn',
        summary: 'Operación no permitida',
        detail: 'No puedes eliminar al propietario del grupo.',
      });
      return;
    }

    try {
      await this.groupService.removeUserFromGroup(this.selectedGroup.id, userId);
      await this.loadGroups(false);
      this.messageService.add({
        severity: 'success',
        summary: 'Usuario eliminado',
        detail: `${target.email} fue removido del grupo.`,
      });
    } catch (error) {
      console.error('Error eliminando usuario del grupo:', error);
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'No se pudo remover el usuario del grupo.',
      });
    }
  }

  hideDialog(): void {
    this.displayGroupDialog = false;
  }

  canEditGroup(group: Group): boolean {
    return this.currentPermissions.includes('group:edit')
      || this.currentPermissions.includes(`group:edit:${group.id}`);
  }

  canAccessGroupManagement(): boolean {
    if (this.currentPermissions.includes('group:manage')
      || this.currentPermissions.includes('group:add')
      || this.currentPermissions.includes('group:edit')
      || this.currentPermissions.includes('group:delete')) {
      return true;
    }

    if (this.selectedGroup) {
      return this.currentPermissions.includes(`group:edit:${this.selectedGroup.id}`);
    }

    return false;
  }

  // --- Permisos por usuario por grupo ---

  openUserPermissions(groupId: number, user: GroupUser): void {
    this.selectedUserForPermissions = user;
    this.userGroupPermissions = this.loadUserGroupPermissions(groupId, user.id);
    this.displayPermissionsDialog = true;
  }

  saveUserGroupPermissions(): void {
    if (!this.selectedGroup || !this.selectedUserForPermissions) {
      return;
    }

    this.persistUserGroupPermissions(
      this.selectedGroup.id,
      this.selectedUserForPermissions.id,
      [...this.userGroupPermissions],
    );
    this.messageService.add({
      severity: 'success',
      summary: 'Permisos guardados',
      detail: `Permisos de ${this.selectedUserForPermissions.name} actualizados en este grupo.`,
    });
    this.displayPermissionsDialog = false;
  }

  loadUserGroupPermissions(groupId: number, userId: number): string[] {
    try {
      const raw = localStorage.getItem(this.groupUserPermsKey);
      const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
      return map[`${groupId}:${userId}`] ?? [];
    } catch {
      return [];
    }
  }

  private persistUserGroupPermissions(groupId: number, userId: number, permissions: string[]): void {
    try {
      const raw = localStorage.getItem(this.groupUserPermsKey);
      const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
      map[`${groupId}:${userId}`] = permissions;
      localStorage.setItem(this.groupUserPermsKey, JSON.stringify(map));
    } catch {
      // silently ignore storage errors
    }
  }
}
