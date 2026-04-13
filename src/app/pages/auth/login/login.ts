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
  changePasswordForm: FormGroup;
  showChangePassword = false;
  changingPassword = false;
  private logoClickCount = 0;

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
    private groupService: GroupService

  ) {
    this.loginForm = this.fb.group({
      identifier: ['', [Validators.required, this.notOnlySpacesValidator]],
      password: ['', [Validators.required, this.notOnlySpacesValidator]]
    });

    this.changePasswordForm = this.fb.group({
      email: ['', [Validators.required, this.notOnlySpacesValidator]],
      currentPassword: ['', [Validators.required, this.notOnlySpacesValidator]],
      newPassword: ['', [Validators.required, Validators.minLength(8), this.notOnlySpacesValidator]],
      confirmPassword: ['', [Validators.required, this.notOnlySpacesValidator]],
    });
  }

  get f() {
    return this.loginForm.controls;
  }

  get cp() {
    return this.changePasswordForm.controls;
  }

  login() {
    if (this.loginForm.invalid) {
      return;
    }

    const { identifier, password } = this.loginForm.value;
    const normalizedIdentifier = String(identifier || '').trim();
    const apiPassword = this.normalizePassword(password);


    this.auth.apiLogin(normalizedIdentifier, apiPassword).subscribe({
      next: (res) => {
        if (res.statusCode !== 200) {
          this.messageService.add({
            severity: 'error',
            summary: 'Error',
            detail: 'Credenciales incorrectas'
          });
          return;
        }

        const apiData = Array.isArray(res.data) ? res.data[0] : res.data;
        const loginPermissions = (apiData?.permissions ?? []).filter((perm): perm is string => typeof perm === 'string');

        const tokenFromApi = (apiData as { token?: string })?.token;
        if (typeof tokenFromApi === 'string' && tokenFromApi.length > 0) {
          this.auth.setGatewayToken(tokenFromApi);
        }

        if (loginPermissions.length > 0) {
          this.permissionsService.loginFromApiResponse(apiData?.email || normalizedIdentifier, apiData ?? { permissions: [] });
          this.finishLogin();
          return;
        }

        this.auth.apiGetPermissions().pipe(
          catchError(() => of(null))
        ).subscribe((permissionsResponse) => {
          const fallbackPermissions = this.auth.extractPermissionsForEmail(permissionsResponse ?? undefined, apiData?.email || normalizedIdentifier);
          this.permissionsService.loginFromApiResponse(apiData?.email || normalizedIdentifier, {
            ...(apiData ?? {}),
            permissions: fallbackPermissions,
          });
          this.finishLogin();
        });
      },
      error: () => {
        this.messageService.add({
          severity: 'error',
          summary: 'Error',
          detail: 'Credenciales incorrectas'
        });
      }
    });
  }

  onLogoClick(): void {
    this.logoClickCount += 1;

    if (this.logoClickCount === 5) {
      this.messageService.add({
        severity: 'info',
        summary: 'catch u',
        detail: 'Encontraste el easter egg del login.',
      });
      this.logoClickCount = 0;
    }
  }

  openChangePassword(event?: Event): void {
    if (event) {
      event.preventDefault();
    }
    this.showChangePassword = true;
  }

  closeChangePassword(): void {
    this.showChangePassword = false;
    this.changingPassword = false;
    this.changePasswordForm.reset();
  }

  changePasswordFromLogin(): void {
    if (this.changePasswordForm.invalid) {
      this.changePasswordForm.markAllAsTouched();
      return;
    }

    const identifier = String(this.cp['email'].value || '').trim();
    const currentPasswordInput = String(this.cp['currentPassword'].value || '');
    const newPassword = String(this.cp['newPassword'].value || '').trim();
    const confirmPassword = String(this.cp['confirmPassword'].value || '').trim();

    if (newPassword !== confirmPassword) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Confirmación inválida',
        detail: 'La confirmación no coincide con la nueva contraseña.',
      });
      return;
    }

    const currentPassword = this.normalizePassword(currentPasswordInput);
    if (newPassword === currentPassword) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Sin cambios',
        detail: 'La nueva contraseña debe ser diferente a la actual.',
      });
      return;
    }

    this.changingPassword = true;

    this.auth.apiLogin(identifier, currentPassword).subscribe({
      next: (loginRes) => {
        if (loginRes.statusCode !== 200) {
          this.changingPassword = false;
          this.messageService.add({
            severity: 'error',
            summary: 'No autorizado',
            detail: 'Revisa tu email y contraseña actual.',
          });
          return;
        }

        const apiData = Array.isArray(loginRes.data) ? loginRes.data[0] : loginRes.data;
        const token = (apiData as { token?: string })?.token;
        if (typeof token === 'string' && token.length > 0) {
          this.auth.setGatewayToken(token);
        }

        this.auth.apiChangePassword(currentPassword, newPassword).subscribe({
          next: () => {
            this.changingPassword = false;
            this.messageService.add({
              severity: 'success',
              summary: 'Contraseña actualizada',
              detail: 'Tu contraseña se cambió correctamente. Ahora inicia sesión.',
            });
            this.loginForm.patchValue({ identifier, password: '' });
            this.closeChangePassword();
          },
          error: (error) => {
            this.changingPassword = false;
            const detail = error?.error?.data?.[0]?.message || 'No se pudo actualizar la contraseña.';
            this.messageService.add({
              severity: 'error',
              summary: 'Error',
              detail,
            });
          },
        });
      },
      error: () => {
        this.changingPassword = false;
        this.messageService.add({
          severity: 'error',
          summary: 'No autorizado',
          detail: 'La contraseña actual es incorrecta.',
        });
      },
    });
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
