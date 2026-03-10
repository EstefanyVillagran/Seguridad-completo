import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { CheckboxModule } from 'primeng/checkbox';
import { FormsModule } from '@angular/forms';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { MessageService, SelectItem } from 'primeng/api';
import { HasPermissionDirective } from '../../directives/has-permission.directive';
import { PERMISSIONS_CATALOG } from '../../models/permissions.model';
import { ManagedUser, PermissionsService } from '../../services/permissions-state.service';

interface UserFormModel {
  userId: string;
  username: string;
  email: string;
  status: 'Activo' | 'Inactivo';
}

@Component({
  selector: 'app-user',
  standalone: true,
  imports: [
    CommonModule,
    ButtonModule,
    TableModule,
    TagModule,
    DialogModule,
    InputTextModule,
    SelectModule,
    CheckboxModule,
    FormsModule,
    ToastModule,
    TooltipModule,
    HasPermissionDirective,
  ],
  templateUrl: './user.html',
  styleUrl: './user.css',
  providers: [MessageService],
})
export class User implements OnInit {
  permissions = PERMISSIONS_CATALOG;
  users: ManagedUser[] = [];

  displayUserDialog = false;
  displayPermissionsDialog = false;
  isNewUser = false;
  selectedUser: ManagedUser | null = null;

  formModel: UserFormModel = this.createEmptyForm();

  readonly statusOptions: SelectItem[] = [
    { label: 'Activo', value: 'Activo' },
    { label: 'Inactivo', value: 'Inactivo' },
  ];

  readonly allPermissions = Object.values(PERMISSIONS_CATALOG);
  permissionToggles: Record<string, boolean> = {};

  constructor(
    private messageService: MessageService,
    private permissionsService: PermissionsService
  ) {}

  ngOnInit(): void {
    this.permissionsService.getManagedUsers().subscribe((users) => {
      this.users = users;
    });
  }

  openNewUserDialog(): void {
    this.isNewUser = true;
    this.formModel = this.createEmptyForm();
    this.displayUserDialog = true;
  }

  editUser(user: ManagedUser): void {
    this.isNewUser = false;
    this.formModel = {
      userId: user.userId,
      username: user.username,
      email: user.email,
      status: user.status,
    };
    this.displayUserDialog = true;
  }

  saveUser(): void {
    const username = this.formModel.username.trim();
    const email = this.formModel.email.trim();

    if (!username || !email) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Campos incompletos',
        detail: 'Usuario y email son obligatorios.',
      });
      return;
    }

    if (this.isNewUser) {
      this.permissionsService.createManagedUser(username, email, this.formModel.status);
      this.messageService.add({
        severity: 'success',
        summary: 'Usuario creado',
        detail: `Se creo el usuario ${username}.`,
      });
    } else {
      this.permissionsService.updateManagedUser(this.formModel.userId, username, email, this.formModel.status);
      this.messageService.add({
        severity: 'success',
        summary: 'Usuario actualizado',
        detail: `Se actualizó el usuario ${username}.`,
      });
    }

    this.displayUserDialog = false;
  }

  deleteUser(user: ManagedUser): void {
    if (user.username === 'superAdmin') {
      this.messageService.add({
        severity: 'warn',
        summary: 'Operación no permitida',
        detail: 'No puedes eliminar el usuario superAdmin.',
      });
      return;
    }

    this.permissionsService.deleteManagedUser(user.userId);
    this.messageService.add({
      severity: 'success',
      summary: 'Usuario eliminado',
      detail: `Se eliminó el usuario ${user.username}.`,
    });
  }

  openPermissionsDialog(user: ManagedUser): void {
    this.selectedUser = user;
    this.permissionToggles = {};

    this.allPermissions.forEach((perm) => {
      this.permissionToggles[perm] = user.permissions.includes(perm);
    });

    this.displayPermissionsDialog = true;
  }

  savePermissions(): void {
    if (!this.selectedUser) {
      return;
    }

    const updatedPermissions = this.allPermissions.filter((perm) => this.permissionToggles[perm]);
    this.permissionsService.updateManagedUserPermissions(this.selectedUser.userId, updatedPermissions);

    this.messageService.add({
      severity: 'success',
      summary: 'Permisos actualizados',
      detail: `Se actualizaron los permisos para ${this.selectedUser.username}.`,
    });

    this.displayPermissionsDialog = false;
  }

  isSuperAdmin(user: ManagedUser): boolean {
    return user.username === 'superAdmin';
  }

  getUserTypeLabel(user: ManagedUser): string {
    return this.isSuperAdmin(user) ? 'Super Admin' : 'Usuario';
  }

  getUserTypeSeverity(user: ManagedUser): 'danger' | 'info' {
    return this.isSuperAdmin(user) ? 'danger' : 'info';
  }

  getSelectedPermissionsCount(): number {
    return this.allPermissions.filter((perm) => this.permissionToggles[perm]).length;
  }

  hideDialog(): void {
    this.displayUserDialog = false;
  }

  hidePermissionsDialog(): void {
    this.displayPermissionsDialog = false;
  }

  private createEmptyForm(): UserFormModel {
    return {
      userId: '',
      username: '',
      email: '',
      status: 'Activo',
    };
  }
}
