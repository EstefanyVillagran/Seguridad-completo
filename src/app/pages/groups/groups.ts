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
import { PERMISSIONS_CATALOG } from '../../models/permissions.model';

interface GroupUser {
  id: number;
  name: string;
  email: string;
  role: 'Owner' | 'Member';
}

interface Group {
  id: number;
  name: string;
  description: string;
  createdBy: string;
  users: GroupUser[];
}

@Component({
  selector: 'app-groups',
  standalone: true,
  imports: [CommonModule, FormsModule, TableModule, ButtonModule, InputTextModule, DialogModule, ToastModule, CardModule, HasPermissionDirective],
  templateUrl: './groups.html',
  styleUrls: ['./groups.css'],
  providers: [MessageService],
})
export class Groups implements OnInit {
  permissions = PERMISSIONS_CATALOG;

  groups: Group[] = [];
  selectedGroup: Group | null = null;
  displayGroupDialog = false;
  isNew = false;
  currentUser = 'Usuario Demo';

  groupNameEdit = '';
  userEmailToAdd = '';

  formData: Group = {
    id: 0,
    name: '',
    description: '',
    createdBy: '',
    users: [],
  };

  constructor(private messageService: MessageService) {}

  ngOnInit(): void {
    this.loadGroups();
    this.selectedGroup = this.groups[0] ?? null;
    this.groupNameEdit = this.selectedGroup?.name ?? '';
  }

  loadGroups(): void {
    this.groups = [
      {
        id: 1,
        name: 'Equipo Dev',
        description: 'Espacio para desarrollo frontend y backend.',
        createdBy: 'Usuario Demo',
        users: [
          { id: 1, name: 'Usuario Demo', email: 'user@example.com', role: 'Owner' },
          { id: 2, name: 'Ana Ruiz', email: 'ana@empresa.com', role: 'Member' },
          { id: 3, name: 'Luis Mena', email: 'luis@empresa.com', role: 'Member' },
        ],
      },
      {
        id: 2,
        name: 'Soporte',
        description: 'Gestion de incidencias y soporte del sistema.',
        createdBy: 'Usuario Demo',
        users: [
          { id: 1, name: 'Usuario Demo', email: 'user@example.com', role: 'Owner' },
          { id: 4, name: 'Mario Silva', email: 'mario@empresa.com', role: 'Member' },
        ],
      },
      {
        id: 3,
        name: 'UX',
        description: 'Investigacion y diseno de experiencia de usuario.',
        createdBy: 'Usuario Demo',
        users: [
          { id: 1, name: 'Usuario Demo', email: 'user@example.com', role: 'Owner' },
          { id: 5, name: 'Sofia Paz', email: 'sofia@empresa.com', role: 'Member' },
        ],
      },
    ];
  }

  selectGroup(group: Group): void {
    this.selectedGroup = group;
    this.groupNameEdit = group.name;
  }

  openNew(): void {
    this.formData = {
      id: 0,
      name: '',
      description: '',
      createdBy: this.currentUser,
      users: [{ id: 1, name: this.currentUser, email: 'user@example.com', role: 'Owner' }],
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
    const index = this.groups.indexOf(group);
    if (index > -1) {
      this.groups.splice(index, 1);

      if (this.selectedGroup?.id === group.id) {
        this.selectedGroup = this.groups[0] ?? null;
        this.groupNameEdit = this.selectedGroup?.name ?? '';
      }

      this.messageService.add({
        severity: 'success',
        summary: 'Éxito',
        detail: 'Grupo eliminado correctamente',
      });
    }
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
      this.formData.id = Math.max(...this.groups.map((g: Group) => g.id), 0) + 1;
      this.groups.push({
        ...this.formData,
        users: this.formData.users.map((user) => ({ ...user })),
      });
      this.selectedGroup = this.groups[this.groups.length - 1];
      this.groupNameEdit = this.selectedGroup.name;
      this.messageService.add({
        severity: 'success',
        summary: 'Éxito',
        detail: 'Grupo creado correctamente',
      });
    } else {
      const index = this.groups.findIndex((g: Group) => g.id === this.formData.id);
      if (index > -1) {
        this.groups[index] = {
          ...this.formData,
          users: this.formData.users.map((user) => ({ ...user })),
        };
        this.messageService.add({
          severity: 'success',
          summary: 'Éxito',
          detail: 'Grupo actualizado correctamente',
        });

        if (this.selectedGroup?.id === this.formData.id) {
          this.selectedGroup = this.groups[index];
          this.groupNameEdit = this.selectedGroup.name;
        }
      }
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

    this.selectedGroup.name = name;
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
    this.selectedGroup.users.push({
      id: nextId,
      name: userName,
      email,
      role: 'Member',
    });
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

    this.selectedGroup.users = this.selectedGroup.users.filter((user) => user.id !== userId);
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
