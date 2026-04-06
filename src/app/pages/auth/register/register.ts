import { Component } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, AbstractControl } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';

/* PrimeNG */
import { CardModule } from 'primeng/card';
import { StepperModule } from 'primeng/stepper';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { DatePickerModule } from 'primeng/datepicker';
import { DividerModule } from 'primeng/divider';
import { DuplicateUserError, UsersService } from '../../../services/users.service';

@Component({
  selector: 'app-register',
  standalone: true,
  templateUrl: './register.html',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    CardModule,
    StepperModule,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    DatePickerModule,
    DividerModule
  ],
  providers: [MessageService]
})
export class Register {

  activeStep: number = 0;
  registerForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private messageService: MessageService,
    private usersService: UsersService,
    private router: Router,
  ) {
    this.registerForm = this.fb.group({
      nombreCompleto: ['', [Validators.required, this.notOnlySpacesValidator]],
      fechaNacimiento: [null, Validators.required],
      direccion: ['', [Validators.required, this.notOnlySpacesValidator]],
      telefono: ['', [Validators.required, Validators.pattern(/^[0-9]{10}$/)]],
      usuario: ['', [Validators.required, this.noSpacesValidator]],
      email: ['', [Validators.required, Validators.email, this.noSpacesValidator]],
      password: ['', [
        Validators.required,
        Validators.minLength(10),
        Validators.pattern(/^(?=.*[!@#$%^&*])\S+$/), // al menos un símbolo especial y sin espacios
        this.noSpacesValidator
      ]],
      confirmPassword: ['', [Validators.required, this.noSpacesValidator]]
    }, { validators: this.passwordsMatchValidator });
  }

  // Validador personalizado: no permite espacios
  private noSpacesValidator(control: AbstractControl) {
    const hasSpace = (control.value || '').includes(' ');
    return hasSpace ? { noSpaces: true } : null;
  }

  // Validador personalizado: no acepta sólo espacios en blanco (permite espacios dentro)
  private notOnlySpacesValidator(control: AbstractControl) {
    const val = (control.value || '');
    return typeof val === 'string' && val.trim().length === 0 ? { onlySpaces: true } : null;
  }

  esMayorDeEdad(): boolean {
    const fecha = this.registerForm.get('fechaNacimiento')?.value;
    if (!fecha) return false;

    const hoy = new Date();
    const nacimiento = new Date(fecha);

    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const mes = hoy.getMonth() - nacimiento.getMonth();

    if (mes < 0 || (mes === 0 && hoy.getDate() < nacimiento.getDate())) {
      edad--;
    }

    return edad >= 18;
  }

  // Validador a nivel de grupo, comprueba que password y confirmPassword coinciden
  private passwordsMatchValidator(group: FormGroup) {
    const pass = group.get('password')?.value;
    const confirm = group.get('confirmPassword')?.value;
    return pass && confirm && pass === confirm ? null : { notMatching: true };
  }

  // accesores rápidos
  get f() {
    return this.registerForm.controls;
  }

  async registrar() {
    if (this.registerForm.valid && this.esMayorDeEdad()) {
      const form = this.registerForm.value;
      const fecha = form.fechaNacimiento instanceof Date
        ? form.fechaNacimiento.toISOString().split('T')[0]
        : null;

      try {
        const created = await this.usersService.addUser({
          nombreCompleto: form.nombreCompleto,
          usuario: form.usuario,
          email: form.email,
          password: form.password,
          rol: 'dev',
          direccion: form.direccion,
          telefono: form.telefono,
          fechaInicio: fecha ?? undefined,
        });

        if (created?.[0]?.id) {
          this.messageService.add({
            severity: 'success',
            summary: 'Registro correcto',
            detail: `Usuario creado en BD con id ${created[0].id}`
          });
          
          // Redirige al login después de 2 segundos
          setTimeout(() => {
            this.router.navigate(['/login']);
          }, 2000);
          this.registerForm.reset();
          return;
        }

        this.messageService.add({
          severity: 'warn',
          summary: 'Registro sin confirmacion',
          detail: 'No se pudo confirmar el id del usuario creado'
        });
      } catch (error) {
        console.error('Error creando usuario en Supabase:', error);

        if (error instanceof DuplicateUserError) {
          this.messageService.add({
            severity: 'warn',
            summary: 'Registro duplicado',
            detail: error.message,
          });
          return;
        }

        this.messageService.add({
          severity: 'error',
          summary: 'Error de registro',
          detail: 'No se pudo crear el usuario en Supabase'
        });
      }
    } else {
      this.messageService.add({
        severity: 'error',
        summary: 'Formulario inválido',
        detail: 'Revise los campos marcados'
      });
    }
  }
}