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
import { SupabaseService } from '../../services/supabase.service';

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
    private supabaseService: SupabaseService,
  ) {}

  async ngOnInit(): Promise<void> {
    // Captura el email de sesión inmediatamente desde el valor actual del BehaviorSubject
    const currentUser = this.permissionsService.getCurrentUserSnapshot();
    if (currentUser?.email) {
      this.currentSessionEmail = currentUser.email.toLowerCase();
    }
    // También actualiza si cambia en tiempo real
    this.permissionsService.getCurrentUser().subscribe((user) => {
      this.currentSessionEmail = user?.email?.toLowerCase() ?? '';
    });

    // Carga en paralelo grupos y usuarios para no bloquear ninguno
    const [, ] = await Promise.all([
      this.groupService.refreshGroups().catch((error) => {
        console.error('No se pudieron cargar grupos:', error);
      }),
      this.loadUsersFromDatabase(),
    ]);

    this.refreshPermissionOptions();
    this.loadGroupOptions();
  }

  private refreshPermissionOptions(): void {
    const scopedGroupEditOptions: SelectItem[] = this.groupService.getAllGroups().map((group) => ({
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
    this.groupPermissionRows = await this.loadGroupPermissionRows(user.id);
    this.selectedGroupIdForPermission = null;
    this.displayPermissionsDialog = true;
  }

  async savePermissions(): Promise<void> {
    if (!this.selectedUser) {
      return;
    }

    const userId = this.selectedUser.id;
    const allPermisos = await this.supabaseService.getPermisos();
    const permisosByName = new Map<string, any>((allPermisos ?? []).map((permiso: any) => [permiso.nombre, permiso]));

    const rowsToInsert: Array<{ grupo_id: number; usuario_id: number; permiso_id: number }> = [];

    for (const assignment of this.groupPermissionRows) {
      const members = await this.supabaseService.getMiembrosByGrupo(assignment.groupId);
      const isMember = (members ?? []).some((member: any) => member.usuario_id === userId);

      if (!isMember) {
        await this.supabaseService.addMiembroToGrupo(assignment.groupId, userId);
      }

      for (const permissionName of assignment.permissions) {
        let permiso = permisosByName.get(permissionName);
        if (!permiso) {
          permiso = await this.supabaseService.ensurePermiso(permissionName, `Permiso gestionado desde UI: ${permissionName}`);
          if (permiso) {
            permisosByName.set(permissionName, permiso);
          }
        }

        if (permiso?.id) {
          rowsToInsert.push({
            grupo_id: assignment.groupId,
            usuario_id: userId,
            permiso_id: permiso.id,
          });
        }
      }
    }

    await this.supabaseService.deleteGrupoUsuarioPermisosByUsuario(userId);
    await this.supabaseService.addGrupoUsuarioPermisos(rowsToInsert);

    if (this.currentSessionEmail && this.currentSessionEmail === this.selectedUser.email.toLowerCase()) {
      const permissionNames = await this.supabaseService.getPermissionNamesByUsuario(userId);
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

    const selectedGroup = this.groupService.getAllGroups().find((group) => group.id === this.selectedGroupIdForPermission);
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
    const [users, allAssignments] = await Promise.all([
      this.supabaseService.getUsuarios(),
      this.supabaseService.getGrupoUsuarioPermisos(),
    ]);

    let sourceUsers = users ?? [];
    if (!sourceUsers.length && this.currentSessionEmail) {
      const currentUser = await this.supabaseService.getUsuarioByEmail(this.currentSessionEmail);
      if (currentUser) {
        sourceUsers = [currentUser];
      }
    }

    const permissionsCountByUser = new Map<number, number>();
    for (const assignment of allAssignments ?? []) {
      const userId = assignment?.usuario_id as number;
      if (typeof userId !== 'number') {
        continue;
      }

      const currentCount = permissionsCountByUser.get(userId) ?? 0;
      permissionsCountByUser.set(userId, currentCount + 1);
    }

    this.users = sourceUsers.map((user: any) => ({
      id: user.id,
      userId: String(user.id),
      nombreCompleto: user.nombre_completo ?? '',
      username: user.username ?? '',
      email: user.email ?? '',
      status: user.activo === false ? 'Inactivo' as const : 'Activo' as const,
      permissionsCount: permissionsCountByUser.get(user.id) ?? 0,
    }));
  }

  private loadGroupOptions(): void {
    this.groupOptions = this.groupService.getAllGroups().map((group) => ({
      label: group.name,
      value: group.id,
    }));
  }

  private async loadGroupPermissionRows(userId: number): Promise<GroupPermissionRow[]> {
    const [assignments, permisos] = await Promise.all([
      this.supabaseService.getGrupoUsuarioPermisosByUsuario(userId),
      this.supabaseService.getPermisos(),
    ]);

    const permisoNameById = new Map<number, string>((permisos ?? []).map((permiso: any) => [permiso.id, permiso.nombre]));
    const groupById = new Map<number, string>(this.groupService.getAllGroups().map((group) => [group.id, group.name]));
    const grouped = new Map<number, Set<string>>();

    for (const row of assignments ?? []) {
      const groupId = row.grupo_id as number;
      const permissionName = permisoNameById.get(row.permiso_id as number);
      if (!permissionName) {
        continue;
      }

      const bucket = grouped.get(groupId) ?? new Set<string>();
      bucket.add(permissionName);
      grouped.set(groupId, bucket);
    }

    return [...grouped.entries()].map(([groupId, permissions]) => ({
      groupId,
      groupName: groupById.get(groupId) ?? `Grupo ${groupId}`,
      permissions: [...permissions],
      selectedPermissionOption: '',
    }));
  }
}
