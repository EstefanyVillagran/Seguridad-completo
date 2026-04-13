import { Directive, Input, TemplateRef, ViewContainerRef, OnInit, OnDestroy } from '@angular/core';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PermissionsService } from '../services/permissions-state.service';

/**
 * 🔐 DIRECTIVA: HasPermission
 * Uso: *ifHasPermission="'permission_name'" o *ifHasPermission="['perm1', 'perm2']"
 * - Renderiza el contenido solo si el usuario tiene el/los permiso(s)
 * - Soporta verificación de un permiso o múltiples (AND/OR)
 */
@Directive({
  selector: '[ifHasPermission],[appHasPermission]',
  standalone: true,
})
export class HasPermissionDirective implements OnInit, OnDestroy {
  private permissions: string[] = [];
  private logicalOp: 'AND' | 'OR' = 'OR'; // Por defecto OR (cualquiera)
  private destroy$ = new Subject<void>();
  private hasView = false;

  @Input()
  set ifHasPermission(permissions: string | string[]) {
    this.permissions = Array.isArray(permissions) ? permissions : [permissions];
    this.updateView();
  }

  @Input()
  set appHasPermission(permissions: string | string[]) {
    this.permissions = Array.isArray(permissions) ? permissions : [permissions];
    this.updateView();
  }

  @Input()
  set ifHasPermissionOp(op: 'AND' | 'OR') {
    this.logicalOp = op;
    this.updateView();
  }

  @Input()
  set appHasPermissionOp(op: 'AND' | 'OR') {
    this.logicalOp = op;
    this.updateView();
  }

  constructor(
    private permissionsService: PermissionsService,
    private templateRef: TemplateRef<any>,
    private viewContainer: ViewContainerRef
  ) {}

  ngOnInit(): void {
    // Suscribirse a cambios de permisos en tiempo real
    this.permissionsService
      .getPermissions()
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.updateView());
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private updateView(): void {
    const hasPermission = this.checkPermission();
    if (hasPermission && !this.hasView) {
      this.viewContainer.createEmbeddedView(this.templateRef);
      this.hasView = true;
    } else if (!hasPermission && this.hasView) {
      this.viewContainer.clear();
      this.hasView = false;
    }
  }

  private checkPermission(): boolean {
    if (this.logicalOp === 'AND') {
      // Todos los permisos requeridos
      return this.permissionsService.hasAllPermissions(this.permissions);
    } else {
      // Al menos uno de los permisos
      return this.permissionsService.hasAnyPermission(this.permissions);
    }
  }
}
