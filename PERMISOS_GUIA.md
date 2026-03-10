# 🔐 GUÍA: SISTEMA DE PERMISOS PROFESIONAL EN ANGULAR

## 📋 RESUMEN

Has implementado un sistema de permisos modular y escalable basado en:
- **Catálogo de Permisos**: lista centralizada de permisos (PERMISSIONS_CATALOG)
- **Roles Predefinidos**: mapping rápido rol → permisos
- **PermissionsService**: gestión de permisos con BehaviorSubject
- **HasPermissionDirective**: renderizado condicional de elementos
- **PermissionsGuard**: protección de rutas
- **Sidebar dinámico**: botones visibles/ocultos según permisos

---

## 🗂️ ESTRUCTURA DE ARCHIVOS CREADOS

```
src/app/
├── models/
│   └── permissions.model.ts          # 🔑 Catálogo de permisos + interfaces
├── services/
│   └── permissions.service.ts        # 🛡️ Gestión de permisos
├── directives/
│   └── has-permission.directive.ts   # ✨ Renderizado condicional
├── guards/
│   └── permissions.guard.ts          # 🚪 Protección de rutas
├── components/
│   └── sidebar/
│       ├── sidebar.ts                # (ACTUALIZADO) - Usa PermissionsService
│       ├── sidebar.html              # (ACTUALIZADO) - Directiva *ifHasPermission
│       └── sidebar.css               # (Sin cambios)
├── app.routes.ts                     # (ACTUALIZADO) - Rutas con guardias
└── app.ts                            # (ACTUALIZADO) - Inicializa PermissionsService
```

---

## 🚀 PASO A PASO: CÓMO FUNCIONA

### 1️⃣ CATÁLOGO DE PERMISOS (`permissions.model.ts`)

Define todos los permisos de la app de manera centralizada:

```typescript
export const PERMISSIONS_CATALOG = {
  GROUPS_VIEW: 'groups_view',
  GROUPS_ADD: 'groups_add',
  GROUPS_EDIT: 'groups_edit',
  GROUPS_DELETE: 'groups_delete',
  // ... más permisos
};
```

**Ventajas:**
- ✅ Un solo lugar para cambiar nombres de permisos
- ✅ Evita typos (autocomplete en IDE)
- ✅ Fácil de auditar

---

### 2️⃣ ROLES PREDEFINIDOS (`permissions.model.ts`)

Mapping de roles a permisos para asignación rápida:

```typescript
export const ROLE_PERMISSIONS: Record<string, string[]> = {
  admin: [/* todos los permisos */],
  user: [/* permisos limitados */],
  guest: [/* solo lectura */],
};
```

---

### 3️⃣ PermissionsService (`services/permissions.service.ts`)

**Responsabilidades:**
- Almacenar permisos del usuario actual (BehaviorSubject)
- Verificar si un usuario tiene permiso(s)
- Cargar/guardar permisos desde localStorage
- Notificar cambios en tiempo real (Observables)

**Métodos principales:**
```typescript
// Verificar UN permiso
hasPermission(permission: string): boolean

// Verificar ALGUNO de los permisos (OR)
hasAnyPermission(permissions: string[]): boolean

// Verificar TODOS los permisos (AND)
hasAllPermissions(permissions: string[]): boolean

// Agregar/remover permisos dinámicamente
addPermission(permission: string): void
removePermission(permission: string): void

// Limpiar permisos (logout)
clearPermissions(): void
```

**¿Por qué BehaviorSubject?**
- Reactivo: cualquier cambio de permisos actualiza automáticamente la UI
- Observable: componentes pueden suscribirse y reaccionar
- Multicast: varios componentes "ven" el mismo cambio

---

### 4️⃣ HasPermissionDirective (`directives/has-permission.directive.ts`)

**Uso en templates:**
```html
<!-- Mostrar si tiene permiso GROUPS_VIEW -->
<button *ifHasPermission="'groups_view'">Ver Grupos</button>

<!-- Mostrar si tiene CUALQUIERA de los permisos (OR) -->
<button *ifHasPermission="['groups_add', 'groups_edit']">Crear/Editar</button>

<!-- Mostrar si tiene TODOS (AND) -->
<div *ifHasPermission="['groups_edit', 'groups_delete']"
     ifHasPermissionOp="AND">
  Editar y Eliminar disponible
</div>
```

**¿Por qué una directiva?**
- ✅ Sintaxis limpia y legible
- ✅ Renderizado condicional (no solo CSS `display:none`)
- ✅ Mejora seguridad (contenido no llega al navegador)
- ✅ Reutilizable en cualquier parte del código

---

### 5️⃣ PermissionsGuard (`guards/permissions.guard.ts`)

**Protege rutas que requieren permisos específicos:**

```typescript
export const permissionsGuard = (requiredPermission: string): CanActivateFn
```

**Uso en rutas:**
```typescript
{
  path: 'groups',
  component: Groups,
  canActivate: [permissionsGuard(PERMISSIONS_CATALOG.GROUPS_VIEW)]
}
```

**¿Qué hace?**
1. Usuario intenta acceder a `/groups`
2. Guard verifica si tiene el permiso `groups_view`
3. ✅ Si tiene → acceso permitido
4. ❌ Si no tiene → redirige a `/login`

---

### 6️⃣ SIDEBAR DINÁMICO

**Actualización (`sidebar.ts` y `sidebar.html`):**

```typescript
export class Sidebar {
  permissions = PERMISSIONS_CATALOG; // Exposer catálogo al template
  
  logout() {
    this.permissionsService.clearPermissions(); // Limpiar al logout
    this.router.navigate(['/']);
  }
}
```

**Template:**
```html
<!-- Siempre visible -->
<button label="Home">Home</button>

<!-- Solo si tiene grupos_view -->
<button *ifHasPermission="permissions.GROUPS_VIEW" label="Grupos"></button>

<!-- Solo si tiene usuarios_view (admin) -->
<button *ifHasPermission="permissions.USERS_VIEW" label="Usuarios"></button>
```

---

## 💡 CASOS DE USO REALES

### Caso 1: Admin vs Usuario

```typescript
// Cuando admin se loguea
const adminUser: UserPermissions = {
  userId: '1',
  username: 'Juan Admin',
  role: 'admin',
  permissions: ROLE_PERMISSIONS['admin'] // TODOS los permisos
};

// Cuando usuario regular se loguea
const regularUser: UserPermissions = {
  userId: '2',
  username: 'Carlos User',
  role: 'user',
  permissions: ROLE_PERMISSIONS['user'] // Permisos limitados
};
```

**Resultado:**
- Admin ve: Home, Grupos, Usuarios, Tickets (todos los botones)
- User ve: Home, Grupos, Tickets (sin botón de Usuarios)

---

### Caso 2: Agregar permiso dinámicamente

```typescript
// Usuario recibe permiso adicional en tiempo real
permissionsService.addPermission(PERMISSIONS_CATALOG.USERS_EDIT);

// Resultado: botón "Editar Usuarios" aparece instantáneamente en sidebar
// (no requiere reload)
```

---

### Caso 3: Proteger operaciones CRUD

```html
<!-- En el template de Groups -->

<!-- Botón CREAR: requiere permiso -->
<button *ifHasPermission="permissions.GROUPS_ADD">
  + Nuevo Grupo
</button>

<!-- Botón EDITAR: requiere permiso -->
<button *ifHasPermission="permissions.GROUPS_EDIT">
  Editar
</button>

<!-- Botón ELIMINAR: requiere permiso -->
<button *ifHasPermission="permissions.GROUPS_DELETE">
  Eliminar
</button>
```

---

## 🔄 FLUJO COMPLETO DE LOGIN

```
1. Usuario ingresa credenciales en /login
2. AuthService valida credenciales ✅
3. Genera UserPermissions según rol
4. Llama: permissionsService.setUserPermissions(user)
5. PermissionsService:
   - Guarda en BehaviorSubject
   - Guarda en localStorage
   - Notifica a todos los suscriptores (sidebar, rutas, etc.)
6. Sidebar se actualiza: botones aparecen/desaparecen
7. Usuario puede navegar según permisos
8. Guard verifica antes de cada ruta protected
```

---

## 🛠️ EXTENSIONES FUTURAS

### Agregar más permisos
```typescript
// En permissions.model.ts
export const PERMISSIONS_CATALOG = {
  // ... existentes
  REPORTS_VIEW: 'reports_view',
  REPORTS_EXPORT: 'reports_export',
};
```

### Permisos dinámicos desde API
```typescript
// En PermissionsService
async loadUserPermissionsFromAPI(userId: string) {
  const user = await this.http.get(`/api/users/${userId}`).toPromise();
  this.setUserPermissions(user);
}
```

### Auditoría de accesos
```typescript
// En permissionsGuard
if (!hasPermission) {
  console.warn(`❌ ${user} intentó acceder sin permisos: ${requiredPermission}`);
  this.auditService.log('denied_access', { userId, resource });
}
```

---

## 📊 MATRIZ PERMISOS (según diagrama de pizarrón)

| Recurso  | Acción | Permiso       | Admin | User | Guest |
|----------|--------|---------------|-------|------|-------|
| Groups   | Ver    | groups_view   | ✅    | ✅   | ✅    |
| Groups   | Crear  | groups_add    | ✅    | ✅   | ❌    |
| Groups   | Editar | groups_edit   | ✅    | ✅   | ❌    |
| Groups   | Borrar | groups_delete | ✅    | ❌   | ❌    |
| Users    | Ver    | users_view    | ✅    | ❌   | ❌    |
| Users    | Crear  | users_add     | ✅    | ❌   | ❌    |
| Tickets  | Ver    | tickets_view  | ✅    | ✅   | ✅    |
| Tickets  | Crear  | tickets_add   | ✅    | ✅   | ❌    |

---

## ✅ CHECKLIST: PRÓXIMOS PASOS

- [ ] Integrar login con PermissionsService (`login.ts`)
- [ ] Crear componente `Users` (página de usuarios)
- [ ] Crear componente `Tickets` (página de tickets)
- [ ] Agregar botones dinámicos en cada página (Crear, Editar, Eliminar)
- [ ] Integrar API real para cargar permisos desde JWT
- [ ] Agregar tests unitarios para PermissionsService
- [ ] Implementar auditoría de accesos

---

## 🎯 BENEFICIOS DEL DISEÑO

✅ **Modular**: cada responsabilidad en su archivo  
✅ **Reutilizable**: directives y guards aplicables a cualquier ruta/componente  
✅ **Escalable**: agregar permisos es solo agregar strings a CATALOG  
✅ **Reactivo**: cambios en tiempo real sin reload  
✅ **Seguro**: renderizado condicional (no solo CSS)  
✅ **Profesional**: estructura similar a apps enterprise  
