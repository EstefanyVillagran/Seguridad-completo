# 📋 Guía PASO A PASO - Postman Testing

## PREPARACIÓN INICIAL (1 vez)

### Paso 0: Abre Postman
1. Abre la aplicación **Postman**
2. Crea una nueva colección llamada "ERP Testing"
3. Listo, sigue al Paso 1

---

## PASO 1: LOGIN CON ADMIN (sin token aún)

### Acción:
1. En Postman, haz clic en **+** para crear un nuevo request
2. Cambia de **GET** a **POST**
3. En la URL pon exactamente esto:
   ```
   http://localhost:3000/users-ms/auth/login
   ```
4. Haz clic en tab **Body**
5. Selecciona **raw** y **JSON**
6. Copia esto:
   ```json
   {
     "email": "admin@marher.com",
     "password": "$p4$ww0rD1234"
   }
   ```
7. Haz clic en **Send**

### Qué ves:
```json
{
  "statusCode": 200,
  "intOpCode": "SxUS200",
  "data": {
    "token": "eyJhbGc...",
    "userId": 1,
    "email": "admin@marher.com"
  }
}
```

###👉 Próximo paso:
Copia todo ese token (la parte larga que empieza con `eyJ...`). Lo necesitarás en los siguientes pasos.

---

## PASO 2: VER GRUPOS (con token)

### Acción:
1. Crea un nuevo request **GET**
2. URL:
   ```
   http://localhost:3000/groups-ms/groups
   ```
3. Haz clic en tab **Headers**
4. En la primera fila, pon:
   - **Key:** Authorization
   - **Value:** Bearer eyJ... (pega el token del Paso 1)
5. Haz clic en **Send**

### Qué ves:
```json
{
  "statusCode": 200,
  "intOpCode": "SxGR201",
  "data": [
    {
      "id": 1,
      "name": "Grupo Desarrollo",
      "description": "Workspace de dev",
      "ownerEmail": "admin@marher.com"
    }
  ]
}
```

### 👉 Próximo paso:
Anota un **groupId** de la respuesta (ejemplo: 1). Lo usaremos después.

---

## PASO 3: VER TICKETS

### Acción:
1. Crea un nuevo request **GET**
2. URL:
   ```
   http://localhost:3000/tickets-ms/tickets
   ```
3. En **Headers**, pon el mismo token:
   - **Key:** Authorization
   - **Value:** Bearer eyJ...
4. Haz clic en **Send**

### Qué ves:
```json
{
  "statusCode": 200,
  "intOpCode": "SxTK201",
  "data": [
    {
      "id": 1,
      "title": "Incidencia 1",
      "description": "Descripción del ticket",
      "statusId": 1,
      "priorityId": 1,
      "groupId": 1,
      "assignedTo": 1
    }
  ]
}
```

### 👉 Próximo paso:
Anota un **ticketId** (ejemplo: 1). Lo usaremos después.

---

## PASO 4: CREAR UN GRUPO NUEVO

### Acción:
1. Crea un nuevo request **POST**
2. URL:
   ```
   http://localhost:3000/groups-ms/groups
   ```
3. En **Headers**, pon:
   - **Key:** Authorization
   - **Value:** Bearer eyJ...
4. Haz clic en tab **Body**
5. Selecciona **raw** y **JSON**
6. Copia esto:
   ```json
   {
     "name": "Grupo QA Prueba",
     "description": "Workspace para testing",
     "ownerEmail": "admin@marher.com"
   }
   ```
7. Haz clic en **Send**

### Qué ves:
```json
{
  "statusCode": 200,
  "intOpCode": "SxGR210",
  "data": {
    "id": 15,
    "name": "Grupo QA Prueba",
    "description": "Workspace para testing",
    "ownerEmail": "admin@marher.com"
  }
}
```

### ✅ Verificación:
- Si ves `statusCode: 200` → **CORRECTO**
- Si ves `statusCode: 403` → Sin permiso (no deberías, eres admin)

---

## PASO 5: CREAR UN TICKET

### Acción:
1. Crea un nuevo request **POST**
2. URL:
   ```
   http://localhost:3000/tickets-ms/tickets
   ```
3. En **Headers**, pon:
   - **Key:** Authorization
   - **Value:** Bearer eyJ...
4. Haz clic en tab **Body** → **raw** → **JSON**
5. Copia esto (reemplaza `groupId` con el que anotaste antes):
   ```json
   {
     "title": "Ticket de prueba",
     "description": "Descripción del ticket",
     "groupId": 15,
     "authorEmail": "admin@marher.com",
     "assignedEmail": "admin@marher.com",
     "status": "Pendiente",
     "priority": "Normal"
   }
   ```
6. Haz clic en **Send**

### Qué ves:
```json
{
  "statusCode": 201,
  "intOpCode": "SxTK210",
  "data": [
    {
    "id": 20,
    "title": "Ticket de prueba",
    "status": "Pendiente",
    "priority": "Normal",
    "groupId": 1,
    "assignedEmail": "admin@marher.com"
    }
  ]
}
```

### ✅ Verificación:
- `statusCode: 201` → **CORRECTO**

---

## PASO 6: MOVER TICKET A OTRO ESTADO (ticket:move)

### Acción:
1. Crea un nuevo request **PATCH**
2. URL (reemplaza `ticketId` con el del paso anterior, ejemplo 20):
   ```
   http://localhost:3000/tickets-ms/tickets/20/status
   ```
3. En **Headers**, pon:
   - **Key:** Authorization
   - **Value:** Bearer eyJ...
4. Haz clic en tab **Body** → **raw** → **JSON**
5. Copia esto:
   ```json
   {
     "status": "En Progreso"
   }
   ```
6. Haz clic en **Send**

### Qué ves:
```json
{
  "statusCode": 200,
  "intOpCode": "SxTK220",
  "data": [
    {
      "id": 20,
      "status": "En Progreso"
    }
  ]
}
```

### ✅ Verificación:
- `statusCode: 200` → **CORRECTO, permiso + asignación OK**

---

## PASO 7: PRUEBA DE SEGURIDAD - SIN PERMISO

### Acción:
1. Primero, haz login con otro usuario (support - sin muchos permisos)
2. Crea un nuevo request **POST**
3. URL:
   ```
   http://localhost:3000/users-ms/auth/login
   ```
4. En **Body** (raw JSON):
   ```json
   {
     "email": "support@marher.com",
     "password": "$p4$ww0rD1234"
   }
   ```
5. Haz clic en **Send**
6. **Copia el nuevo token**

### Siguente:
1. Crea un nuevo request **GET**
2. URL:
   ```
   http://localhost:3000/users-ms/users
   ```
3. En **Headers**, pon:
   - **Key:** Authorization
   - **Value:** Bearer [token del support]
4. Haz clic en **Send**

### Qué ves:
```json
{
  "statusCode": 403,
  "intOpCode": "",
  "data": "Acceso denegado: No tienes permisos para esta acción"
}
```

### ✅ Verificación:
- `statusCode: 403` → **CORRECTO, security working!**

---

## PASO 8: VER MÉTRICAS (admin)

### Acción:
1. Crea un nuevo request **GET**
2. URL:
   ```
   http://localhost:3000/admin/metrics
   ```
3. En **Headers**, pon (con token admin):
   - **Key:** Authorization
   - **Value:** Bearer eyJ... (token admin)
4. Haz clic en **Send**

### Qué ves:
```json
{
  "statusCode": 200,
  "intOpCode": "SxGW210",
  "data": [
    {
      "endpoint": "/groups-ms/groups",
      "method": "GET",
      "requestCount": 5,
      "averageResponseTime": 45.32
    }
  ]
}
```

### ✅ Verificación:
- `statusCode: 200` → **CORRECTO**

---

## PASO 9: VER LOGS (admin)

### Acción:
1. Crea un nuevo request **GET**
2. URL:
   ```
   http://localhost:3000/admin/logs
   ```
3. En **Headers**, pon:
   - **Key:** Authorization
   - **Value:** Bearer eyJ... (token admin)
4. Haz clic en **Send**

### Qué ves:
```json
{
  "statusCode": 200,
  "intOpCode": "SxGW211",
  "data": [
    {
      "timestamp": "2026-04-11T10:30:22.123Z",
      "endpoint": "/groups-ms/groups",
      "method": "GET",
      "userId": 1,
      "statusCode": 200,
      "responseTime": 45
    }
  ]
}
```

### ✅ Verificación:
- `statusCode: 200` → **CORRECTO**

---

## RESUMEN DE TODOS LOS USUARIOS (credenciales para probar)

| Email | Password | Permisos |
|-------|----------|----------|
| admin@marher.com | $p4$ww0rD1234 | Todos |
| pm@marher.com | $p4$ww0rD1234 | tickets:add, tickets:move, tickets:view, groups:view |
| dev@marher.com | $p4$ww0rD1234 | tickets:add, tickets:view, groups:view |
| support@marher.com | $p4$ww0rD1234 | tickets:view (solo ver, no crear ni mover) |

---

## ✅ CHECKLIST FINAL (todo debe estar en verde)

- [ ] Paso 1: Login admin - Status 200
- [ ] Paso 2: Ver grupos - Status 200
- [ ] Paso 3: Ver tickets - Status 200
- [ ] Paso 4: Crear grupo - Status 200
- [ ] Paso 5: Crear ticket - Status 200
- [ ] Paso 6: Mover ticket - Status 200
- [ ] Paso 7: Support sin permiso - Status 403
- [ ] Paso 8: Ver métricas - Status 200
- [ ] Paso 9: Ver logs - Status 200

**Si todos pasan → TODO FUNCIONA CORRECTAMENTE ✅**

