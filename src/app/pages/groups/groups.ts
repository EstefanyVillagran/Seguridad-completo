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

@Component({
  selector: 'app-groups',
  standalone: true,
  imports: [CommonModule, FormsModule, TableModule, ButtonModule, InputTextModule, DialogModule, ToastModule, CardModule, HasPermissionDirective],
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

      void this.loadGroups();
    });

    this.permissionsService.getPermissions().subscribe((permissions) => {
      this.currentPermissions = permissions;
    });

    this.groupService.selectedGroup$.subscribe((group) => {
      this.selectedGroup = group;
      this.groupNameEdit = group?.name ?? '';
    });

    void this.loadGroups();
  }

  async loadGroups(): Promise<void> {
    await this.groupService.refreshGroups();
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
      await this.loadGroups();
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
        await this.loadGroups();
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
        await this.loadGroups();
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
      await this.loadGroups();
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
      await this.loadGroups();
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
      await this.loadGroups();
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
}
