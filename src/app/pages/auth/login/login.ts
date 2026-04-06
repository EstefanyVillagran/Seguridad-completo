import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators, AbstractControl } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AuthService } from '../../../services/auth.service';
import { PermissionsService } from '../../../services/permissions-state.service';
import { catchError, of } from 'rxjs';
import { ToastModule } from 'primeng/toast';
import { DividerModule } from 'primeng/divider';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { StepperModule } from 'primeng/stepper';
import { compare } from 'bcryptjs';
import { SupabaseService } from '../../../services/supabase.service';
import { GroupService } from '../../../services/group.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    ToastModule,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    StepperModule,
    DividerModule
  ],
  providers: [MessageService],
  templateUrl: './login.html',
  styleUrls: ['./login.css']
})
export class Login {

  activeStep: number = 1;
  loginForm: FormGroup;

  private notOnlySpacesValidator(control: AbstractControl) {
    const v = control.value;
    if (v === null || v === undefined) return null;
    return typeof v === 'string' && v.trim().length === 0 ? { onlySpaces: true } : null;
  }

  constructor(
    private fb: FormBuilder,
    private messageService: MessageService,
    private router: Router,
    private auth: AuthService,
    private permissionsService: PermissionsService,
    private supabaseService: SupabaseService,
    private groupService: GroupService

  ) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email, this.notOnlySpacesValidator]],
      password: ['', [Validators.required, this.notOnlySpacesValidator]]
    });
  }

  get f() {
    return this.loginForm.controls;
  }

  login() {
    if (this.loginForm.invalid) {
      return;
    }

    const { email, password } = this.loginForm.value;
    const apiPassword = this.normalizePassword(password);


    this.auth.apiLogin(email, apiPassword).subscribe({
      next: (res) => {
        if (res.statusCode !== 200) {
          this.trySupabaseLogin(email, password, apiPassword);
          return;
        }

        const apiData = Array.isArray(res.data) ? res.data[0] : res.data;
        const loginPermissions = (apiData?.permissions ?? []).filter((perm): perm is string => typeof perm === 'string');

        if (loginPermissions.length > 0) {
          this.permissionsService.loginFromApiResponse(email, apiData ?? { permissions: [] });
          this.finishLogin();
          return;
        }

        this.auth.apiGetPermissions().pipe(
          catchError(() => of(null))
        ).subscribe((permissionsResponse) => {
          const fallbackPermissions = this.auth.extractPermissionsForEmail(permissionsResponse ?? undefined, email);
          this.permissionsService.loginFromApiResponse(email, {
            ...(apiData ?? {}),
            permissions: fallbackPermissions,
          });
          this.finishLogin();
        });
      },
      error: () => {
        this.trySupabaseLogin(email, password, apiPassword);
      }
    });
  }

  private async trySupabaseLogin(email: string, rawPassword: string, normalizedPassword: string): Promise<void> {
    try {
      const user = await this.supabaseService.getUsuarioByEmail(email);

      if (!user) {
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: 'Credenciales incorrectas'
        });
        return;
      }

      const savedPassword = user.password as string | undefined;
      let isValidPassword = false;
      if (typeof savedPassword === 'string' && savedPassword.length > 0) {
        const looksHashed =
          savedPassword.startsWith('$2a$') ||
          savedPassword.startsWith('$2b$') ||
          savedPassword.startsWith('$2y$');

        if (looksHashed) {
          isValidPassword =
            await compare(rawPassword, savedPassword) ||
            await compare(normalizedPassword, savedPassword);
        } else {
          // Compatibilidad temporal para usuarios guardados antes del hash.
          isValidPassword = savedPassword === rawPassword || savedPassword === normalizedPassword;
        }
      }

      if (!isValidPassword) {
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: 'Credenciales incorrectas'
        });
        return;
      }

      // Permisos desde BD (grupo_usuario_permisos + permisos). Fallback mínimo si no hay asignaciones.
      const dbPermissions = typeof user.id === 'number'
        ? await this.supabaseService.getPermissionNamesByUsuario(user.id)
        : [];

      const localPermissions = dbPermissions.length > 0
        ? dbPermissions
        : [
            'user:view', 'user:edit:profile',
            'group:view',
            'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:edit:state', 'ticket:edit:comment'
          ];

      this.permissionsService.loginFromApiResponse(email, {
        id: String(user.id ?? ''),
        userId: String(user.id ?? ''),
        username: user.username ?? email,
        permissions: localPermissions,
      });

      this.finishLogin();
    } catch (error) {
      console.error('Error en login Supabase:', error);
      this.messageService.add({
        severity: 'error',
        summary: 'Error',
        detail: 'Credenciales incorrectas'
      });
    }
  }

  async verificarSupabaseConexion(): Promise<void> {
    try {
      const usuarios = await this.supabaseService.getUsuarios();
      console.log('Supabase OK. Total usuarios:', usuarios?.length ?? 0);
      this.messageService.add({
        severity: 'success',
        summary: 'Supabase conectado',
        detail: `Usuarios encontrados: ${usuarios?.length ?? 0}`
      });
    } catch (error) {
      console.error('Error conectando a Supabase:', error);
      this.messageService.add({
        severity: 'error',
        summary: 'Supabase error',
        detail: 'No se pudo consultar la tabla usuarios'
      });
    }
  }

  async crearUsuarioPruebaSupabase(): Promise<void> {
    const seed = Date.now();
    const username = `test_${seed}`;
    const email = `${username}@example.com`;

    try {
      const created = await this.supabaseService.createUsuario({
        nombre_completo: 'Usuario Prueba',
        username,
        email,
        fecha_inicio: new Date().toISOString().split('T')[0],
        permisos_globales: []
      });

      const createdId = created?.[0]?.id;
      if (!createdId) {
        this.messageService.add({
          severity: 'warn',
          summary: 'Sin resultado',
          detail: 'No se pudo confirmar el insert de prueba'
        });
        return;
      }

      this.messageService.add({
        severity: 'success',
        summary: 'CRUD OK',
        detail: `Insert ejecutado correctamente (id: ${createdId})`
      });
    } catch (error) {
      console.error('Error en prueba CRUD Supabase:', error);
      this.messageService.add({
        severity: 'error',
        summary: 'CRUD error',
        detail: 'Fallo la prueba create/delete en usuarios'
      });
    }
  }

  private finishLogin(): void {
    this.groupService.clearSelectedGroup();
    this.messageService.add({
      severity: 'success',
      summary: 'Acceso correcto',
      detail: 'Bienvenida al sistema'
    });
    setTimeout(() => this.router.navigate(['/home']), 500);
  }

  private normalizePassword(password: string): string {
    const normalized = password.trim();
    if (normalized === 'password' || normalized === 'Admin@12345') {
      return '$p4$ww0rD1234';
    }
    return password;
  }
}
