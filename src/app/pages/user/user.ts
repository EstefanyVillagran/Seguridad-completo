import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { FormsModule } from '@angular/forms';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { MessageService, SelectItem } from 'primeng/api';
import { HasPermissionDirective } from '../../directives/has-permission.directive';
import { PermissionsService } from '../../services/permissions-state.service';
import { GroupService } from '../../services/group.service';
import { DuplicateUserError, UsersService } from '../../services/users.service';

interface UserFormModel {
  userId: string;
  nombreCompleto: string;
  username: string;
  email: string;
  password: string;
  rol: 'admin' | 'pm' | 'dev' | 'support';
  status: 'Activo' | 'Inactivo';
}

interface UserRow {
  id: number;
  userId: string;
  nombreCompleto: string;
  username: string;
  email: string;
  status: 'Activo' | 'Inactivo';
  permissionsCount: number;
}

interface GroupPermissionRow {
  groupId: number;
  groupName: string;
  permissions: string[];
  selectedPermissionOption: string;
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
  readonly basePermissionOptions: SelectItem[] = [
    // User (6)
    { label: 'Ver usuarios',          value: 'user:view' },
    { label: 'Crear usuarios',        value: 'user:add' },
    { label: 'Editar usuarios',       value: 'user:edit' },
    { label: 'Editar perfil propio',  value: 'user:edit:profile' },
    { label: 'Eliminar usuarios',     value: 'user:delete' },
    { label: 'Gestionar usuarios',    value: 'user:manage' },
    // Group (5)
    { label: 'Ver grupos',            value: 'group:view' },
    { label: 'Crear grupos',          value: 'group:add' },
    { label: 'Editar grupos',         value: 'group:edit' },
    { label: 'Eliminar grupos',       value: 'group:delete' },
    { label: 'Gestionar miembros',    value: 'group:manage' },
    // Ticket (7)
    { label: 'Ver tickets',           value: 'ticket:view' },
    { label: 'Crear tickets',         value: 'ticket:add' },
    { label: 'Editar tickets',        value: 'ticket:edit' },
    { label: 'Eliminar tickets',      value: 'ticket:delete' },
    { label: 'Cambiar estado',        value: 'ticket:edit:state' },
    { label: 'Comentar tickets',      value: 'ticket:edit:comment' },
    { label: 'Gestionar tickets',     value: 'ticket:manage' },
  ];
  availablePermissionOptions: SelectItem[] = [];
  users: UserRow[] = [];
  groupOptions: SelectItem[] = [];
  selectedGroupIdForPermission: number | null = null;
  groupPermissionRows: GroupPermissionRow[] = [];
  currentSessionEmail = '';

  displayUserDialog = false;
  displayPermissionsDialog = false;
  isNewUser = false;
  selectedUser: UserRow | null = null;

  formModel: UserFormModel = this.createEmptyForm();

  readonly statusOptions: SelectItem[] = [
    { label: 'Activo', value: 'Activo' },
    { label: 'Inactivo', value: 'Inactivo' },
  ];

  readonly roleOptions: SelectItem[] = [
    { label: 'Admin', value: 'admin' },
    { label: 'PM', value: 'pm' },
    { label: 'Dev', value: 'dev' },
    { label: 'Support', value: 'support' },
  ];

  editablePermissions: string[] = [];
  selectedPermissionOption = '';

  constructor(
    private messageService: MessageService,
    private permissionsService: PermissionsService,
    private groupService: GroupService,
    private usersService: UsersService,
  ) {}

  async ngOnInit(): Promise<void> {
    const currentUser = this.permissionsService.getCurrentUserSnapshot();
    if (currentUser?.email) {
      this.currentSessionEmail = currentUser.email.toLowerCase();
    }

    this.permissionsService.getCurrentUser().subscribe((user) => {
      this.currentSessionEmail = user?.email?.toLowerCase() ?? '';
    });

    this.refreshPermissionOptions();
    this.loadGroupOptions();
    await this.loadUsersFromDatabase();

    if (!this.groupService.getAllGroups().length) {
      await this.groupService.refreshGroups().catch((error: unknown) => {
        console.error('No se pudieron cargar grupos:', error);
      });
      this.refreshPermissionOptions();
      this.loadGroupOptions();
      return;
    }

    void this.groupService.refreshGroups()
      .then(() => {
        this.refreshPermissionOptions();
        this.loadGroupOptions();
      })
      .catch((error: unknown) => {
        console.error('No se pudieron refrescar grupos:', error);
      });
  }

  private refreshPermissionOptions(): void {
    const scopedGroupEditOptions: SelectItem[] = this.groupService.getAllGroups().map((group: any) => ({
      label: `Editar grupo: ${group.name}`,
      value: `group:edit:${group.id}`,
    }));

    this.availablePermissionOptions = [
      ...this.basePermissionOptions,
      ...scopedGroupEditOptions,
    ];
  }

  openNewUserDialog(): void {
    this.isNewUser = true;
    this.formModel = this.createEmptyForm();
    this.displayUserDialog = true;
  }

  editUser(user: UserRow): void {
    this.isNewUser = false;
    this.formModel = {
      userId: user.userId,
      nombreCompleto: user.nombreCompleto,
      username: user.username,
      email: user.email,
      password: '',
      rol: 'dev',
      status: user.status,
    };
    this.displayUserDialog = true;
  }

  async saveUser(): Promise<void> {
    const username = this.formModel.username.trim();
    const email = this.formModel.email.trim().toLowerCase();
    const nombreCompleto = this.formModel.nombreCompleto.trim();

    if (!username || !email || !nombreCompleto) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Campos incompletos',
        detail: 'Nombre, usuario y email son obligatorios.',
      });
      return;
    }

    if (this.isNewUser && !this.formModel.password.trim()) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Password requerido',
        detail: 'Para crear un usuario debes definir contraseña.',
      });
      return;
    }

    try {
      if (this.isNewUser) {
        await this.usersService.addUser({
          nombreCompleto,
          usuario: username,
          email,
          password: this.formModel.password.trim(),
          rol: this.formModel.rol,
        });
        this.messageService.add({
          severity: 'success',
          summary: 'Usuario creado',
          detail: `Se creó el usuario ${username} en la base de datos.`,
        });
      } else {
        const userId = Number(this.formModel.userId);
        await this.usersService.updateUser(userId, {
          nombreCompleto,
          usuario: username,
          email,
        });
        this.messageService.add({
          severity: 'success',
          summary: 'Usuario actualizado',
          detail: `Se actualizó el usuario ${username} en la base de datos.`,
        });
      }
    } catch (error) {
      if (error instanceof DuplicateUserError) {
        this.messageService.add({
          severity: 'warn',
          summary: 'Usuario duplicado',
          detail: error.message,
        });
        return;
      }

      console.error('Error guardando usuario:', error);
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'No se pudo guardar el usuario en la base de datos.',
      });
      return;
    }

    await this.loadUsersFromDatabase();
    this.displayUserDialog = false;
  }

  async deleteUser(user: UserRow): Promise<void> {
    if (this.isSuperAdmin(user)) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Operación no permitida',
        detail: 'No puedes eliminar el usuario administrador.',
      });
      return;
    }

    await this.usersService.deleteUser(user.id);
    await this.loadUsersFromDatabase();
    this.messageService.add({
      severity: 'success',
      summary: 'Usuario eliminado',
      detail: `Se eliminó el usuario ${user.username}.`,
    });
  }

  async openPermissionsDialog(user: UserRow): Promise<void> {
    this.selectedUser = user;
    this.groupPermissionRows = [];
    this.selectedGroupIdForPermission = null;
    this.displayPermissionsDialog = true;

    this.groupPermissionRows = await this.loadGroupPermissionRows(user.id);
  }

  async savePermissions(): Promise<void> {
    if (!this.selectedUser) {
      return;
    }

    const userId = this.selectedUser.id;
    await this.usersService.saveUserGroupPermissions(
      userId,
      this.groupPermissionRows.map((row) => ({
        groupId: row.groupId,
        permissions: [...row.permissions],
      })),
    );

    if (this.currentSessionEmail && this.currentSessionEmail === this.selectedUser.email.toLowerCase()) {
      const rows = await this.usersService.getUserGroupPermissions(userId);
      const permissionNames = [...new Set(rows.flatMap((row) => row.permissions || []))];
      this.permissionsService.setUserPermissions({
        userId: String(userId),
        username: this.selectedUser.username,
        email: this.selectedUser.email,
        permissions: permissionNames,
      });
    }

    await this.loadUsersFromDatabase();

    this.messageService.add({
      severity: 'success',
      summary: 'Permisos actualizados',
      detail: `Se actualizaron permisos por grupo para ${this.selectedUser.username}.`,
    });

    this.displayPermissionsDialog = false;
  }

  isSuperAdmin(user: UserRow): boolean {
    return user.username === 'superadmin' || user.email === 'superadmin@marher.com';
  }

  getUserTypeLabel(user: UserRow): string {
    return this.isSuperAdmin(user) ? 'Super Admin' : 'Usuario';
  }

  getUserTypeSeverity(user: UserRow): 'danger' | 'info' {
    return this.isSuperAdmin(user) ? 'danger' : 'info';
  }

  getSelectedPermissionsCount(): number {
    return this.groupPermissionRows.reduce((acc, row) => acc + row.permissions.length, 0);
  }

  getRemainingPermissionOptionsForGroup(groupId: number): SelectItem[] {
    const group = this.groupPermissionRows.find((row) => row.groupId === groupId);
    return this.availablePermissionOptions.filter((option) => {
      return typeof option.value === 'string' && !group?.permissions.includes(option.value);
    });
  }

  addGroupToPermissions(): void {
    if (!this.selectedGroupIdForPermission) {
      return;
    }

    if (this.groupPermissionRows.some((row) => row.groupId === this.selectedGroupIdForPermission)) {
      return;
    }

    const selectedGroup = this.groupService.getAllGroups().find((group: any) => group.id === this.selectedGroupIdForPermission);
    if (!selectedGroup) {
      return;
    }

    this.groupPermissionRows.push({
      groupId: selectedGroup.id,
      groupName: selectedGroup.name,
      permissions: [],
      selectedPermissionOption: '',
    });

    this.selectedGroupIdForPermission = null;
  }

  removeGroupFromPermissions(groupId: number): void {
    this.groupPermissionRows = this.groupPermissionRows.filter((row) => row.groupId !== groupId);
  }

  addPermissionToGroup(groupId: number): void {
    const target = this.groupPermissionRows.find((row) => row.groupId === groupId);
    if (!target) {
      return;
    }

    const perm = target.selectedPermissionOption.trim().toLowerCase();
    if (!perm || target.permissions.includes(perm)) {
      return;
    }

    target.permissions.push(perm);
    target.selectedPermissionOption = '';
  }

  removePermissionFromGroup(groupId: number, permission: string): void {
    const target = this.groupPermissionRows.find((row) => row.groupId === groupId);
    if (!target) {
      return;
    }

    target.permissions = target.permissions.filter((perm) => perm !== permission);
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
      nombreCompleto: '',
      username: '',
      email: '',
      password: '',
      rol: 'dev',
      status: 'Activo',
    };
  }

  private async loadUsersFromDatabase(): Promise<void> {
    const users = await this.usersService.getUsers();

    this.users = (users ?? []).map((user: any) => ({
      id: Number(user.id),
      userId: String(user.id),
      nombreCompleto: user.nombreCompleto ?? user.username ?? '',
      username: user.username ?? '',
      email: user.email ?? '',
      status: user.status === 'Inactivo' ? 'Inactivo' as const : 'Activo' as const,
      permissionsCount: Array.isArray(user.permissions) ? user.permissions.length : 0,
    }));
  }

  private loadGroupOptions(): void {
    this.groupOptions = this.groupService.getAllGroups().map((group: any) => ({
      label: group.name,
      value: group.id,
    }));
  }

  private async loadGroupPermissionRows(userId: number): Promise<GroupPermissionRow[]> {
    const rows = await this.usersService.getUserGroupPermissions(userId);
    return rows.map((row) => ({
      groupId: Number(row.groupId),
      groupName: row.groupName,
      permissions: [...(row.permissions || [])],
      selectedPermissionOption: '',
    }));
  }
}
