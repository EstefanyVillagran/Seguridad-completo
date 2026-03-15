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

      this.loadGroups();
    });

    this.groupService.selectedGroup$.subscribe((group) => {
      this.selectedGroup = group;
      this.groupNameEdit = group?.name ?? '';
    });

    this.loadGroups();
  }

  loadGroups(): void {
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
    this.formData = {
      ...group,
      users: group.users.map((user) => ({ ...user })),
    };
    this.isNew = false;
    this.displayGroupDialog = true;
  }

  deleteGroup(group: Group): void {
    this.groupService.deleteGroup(group.id);
    this.loadGroups();
    this.messageService.add({
      severity: 'success',
      summary: 'Éxito',
      detail: 'Grupo eliminado correctamente',
    });
  }

  saveGroup(): void {
    if (!this.formData.name.trim()) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Campo requerido',
        detail: 'El nombre del grupo es obligatorio.',
      });
      return;
    }

    if (this.isNew) {
      const createdGroup = this.groupService.createGroup({
        ...this.formData,
        users: this.formData.users.map((user) => ({ ...user })),
      });
      this.loadGroups();
      this.selectGroup(createdGroup);
      this.messageService.add({
        severity: 'success',
        summary: 'Éxito',
        detail: 'Grupo creado correctamente',
      });
    } else {
      this.groupService.updateGroup({
        ...this.formData,
        users: this.formData.users.map((user) => ({ ...user })),
      });
      this.loadGroups();
      this.messageService.add({
        severity: 'success',
        summary: 'Éxito',
        detail: 'Grupo actualizado correctamente',
      });
    }
    this.displayGroupDialog = false;
  }

  saveGroupNameConfig(): void {
    if (!this.selectedGroup) {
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

    this.groupService.updateGroup({
      ...this.selectedGroup,
      name,
    });
    this.loadGroups();
    this.messageService.add({
      severity: 'success',
      summary: 'Configuración guardada',
      detail: 'Nombre del grupo actualizado.',
    });
  }

  addUserByEmail(): void {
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

    const alreadyExists = this.selectedGroup.users.some((user) => user.email.toLowerCase() === email);
    if (alreadyExists) {
      this.messageService.add({
        severity: 'info',
        summary: 'Usuario existente',
        detail: 'Ese usuario ya pertenece al grupo.',
      });
      return;
    }

    const nextId = Math.max(...this.selectedGroup.users.map((user) => user.id), 0) + 1;
    const userName = email.split('@')[0];
    this.groupService.updateGroup({
      ...this.selectedGroup,
      users: [
        ...this.selectedGroup.users,
        { id: nextId, name: userName, email, role: 'Member' },
      ],
    });
    this.loadGroups();
    this.userEmailToAdd = '';

    this.messageService.add({
      severity: 'success',
      summary: 'Usuario agregado',
      detail: `Se agregó ${email} al grupo ${this.selectedGroup.name}.`,
    });
  }

  removeUser(userId: number): void {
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

    this.groupService.updateGroup({
      ...this.selectedGroup,
      users: this.selectedGroup.users.filter((user) => user.id !== userId),
    });
    this.loadGroups();
    this.messageService.add({
      severity: 'success',
      summary: 'Usuario eliminado',
      detail: `${target.email} fue removido del grupo.`,
    });
  }

  hideDialog(): void {
    this.displayGroupDialog = false;
  }
}
