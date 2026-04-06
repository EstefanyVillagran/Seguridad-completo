-- =====================================================
-- SUPABASE / POSTGRES QUERIES (CRUD)
-- Proyecto: practica2
-- =====================================================

-- Nota:
-- En Supabase SQL Editor ejecuta cada bloque por separado cuando pruebes.
-- Los valores entre :parametro son de ejemplo para backend/API.

-- =====================================================
-- 1) USERS
-- =====================================================

-- CREATE USER (register)
INSERT INTO usuarios (
  nombre_completo,
  direccion,
  telefono,
  fecha_inicio,
  last_login,
  username,
  email,
  permisos_globales
)
VALUES (
  :nombre_completo,
  :direccion,
  :telefono,
  :fecha_inicio,
  NOW(),
  :username,
  LOWER(TRIM(:email)),
  ARRAY[]::TEXT[]
)
RETURNING *;

-- READ USERS
SELECT
  u.id,
  u.nombre_completo,
  u.username,
  u.email,
  u.telefono,
  u.fecha_inicio,
  u.last_login,
  u.creado_en
FROM usuarios u
ORDER BY u.creado_en DESC;

-- READ USER BY ID
SELECT *
FROM usuarios
WHERE id = :usuario_id;

-- UPDATE USER
UPDATE usuarios
SET
  nombre_completo = COALESCE(:nombre_completo, nombre_completo),
  direccion = COALESCE(:direccion, direccion),
  telefono = COALESCE(:telefono, telefono),
  username = COALESCE(:username, username),
  email = COALESCE(LOWER(TRIM(:email)), email),
  last_login = NOW()
WHERE id = :usuario_id
RETURNING *;

-- DELETE USER
DELETE FROM usuarios
WHERE id = :usuario_id
RETURNING *;


-- =====================================================
-- 2) GROUPS
-- =====================================================

-- CREATE GROUP
INSERT INTO grupos (
  nombre,
  descripcion,
  creador_id
)
VALUES (
  :nombre,
  :descripcion,
  :creador_id
)
RETURNING *;

-- READ GROUPS (con cantidad de miembros)
SELECT
  g.id,
  g.nombre,
  g.descripcion,
  g.creador_id,
  g.creado_en,
  COUNT(gm.usuario_id)::INT AS total_miembros
FROM grupos g
LEFT JOIN grupo_miembros gm ON gm.grupo_id = g.id
GROUP BY g.id
ORDER BY g.creado_en DESC;

-- READ GROUP BY ID
SELECT *
FROM grupos
WHERE id = :grupo_id;

-- UPDATE GROUP
UPDATE grupos
SET
  nombre = COALESCE(:nombre, nombre),
  descripcion = COALESCE(:descripcion, descripcion)
WHERE id = :grupo_id
RETURNING *;

-- DELETE GROUP
DELETE FROM grupos
WHERE id = :grupo_id
RETURNING *;

-- ADD MEMBER TO GROUP
INSERT INTO grupo_miembros (grupo_id, usuario_id)
VALUES (:grupo_id, :usuario_id)
ON CONFLICT (grupo_id, usuario_id) DO NOTHING
RETURNING *;

-- REMOVE MEMBER FROM GROUP
DELETE FROM grupo_miembros
WHERE grupo_id = :grupo_id
  AND usuario_id = :usuario_id
RETURNING *;


-- =====================================================
-- 3) TICKETS
-- =====================================================

-- CREATE TICKET
INSERT INTO tickets (
  grupo_id,
  titulo,
  descripcion,
  autor_id,
  asignado_id,
  estado_id,
  prioridad_id
)
VALUES (
  :grupo_id,
  :titulo,
  :descripcion,
  :autor_id,
  :asignado_id,
  :estado_id,
  :prioridad_id
)
RETURNING *;

-- READ TICKETS (join completo)
SELECT
  t.id,
  t.titulo,
  t.descripcion,
  t.creado_en,
  t.fecha_final,
  g.nombre AS grupo,
  au.nombre_completo AS autor,
  asg.nombre_completo AS asignado,
  e.nombre AS estado,
  e.color AS estado_color,
  p.nombre AS prioridad,
  p.orden AS prioridad_orden
FROM tickets t
JOIN grupos g ON g.id = t.grupo_id
JOIN usuarios au ON au.id = t.autor_id
LEFT JOIN usuarios asg ON asg.id = t.asignado_id
JOIN estados e ON e.id = t.estado_id
JOIN prioridades p ON p.id = t.prioridad_id
ORDER BY t.creado_en DESC;

-- READ TICKET BY ID
SELECT *
FROM tickets
WHERE id = :ticket_id;

-- UPDATE TICKET
UPDATE tickets
SET
  titulo = COALESCE(:titulo, titulo),
  descripcion = COALESCE(:descripcion, descripcion),
  asignado_id = COALESCE(:asignado_id, asignado_id),
  estado_id = COALESCE(:estado_id, estado_id),
  prioridad_id = COALESCE(:prioridad_id, prioridad_id),
  fecha_final = :fecha_final
WHERE id = :ticket_id
RETURNING *;

-- DELETE TICKET
DELETE FROM tickets
WHERE id = :ticket_id
RETURNING *;


-- =====================================================
-- 4) COMMENTS (extra util)
-- =====================================================

-- CREATE COMMENT
INSERT INTO comentarios (ticket_id, autor_id, contenido)
VALUES (:ticket_id, :autor_id, :contenido)
RETURNING *;

-- READ COMMENTS BY TICKET
SELECT
  c.id,
  c.ticket_id,
  c.contenido,
  c.creado_en,
  u.id AS autor_id,
  u.nombre_completo AS autor
FROM comentarios c
JOIN usuarios u ON u.id = c.autor_id
WHERE c.ticket_id = :ticket_id
ORDER BY c.creado_en ASC;


-- =====================================================
-- 5) LOGIN / REGISTER APIs (query base)
-- =====================================================

-- LOGIN (si usas tabla propia de usuarios)
-- Recomendado: usar auth de Supabase en producción.
SELECT
  id,
  nombre_completo,
  username,
  email,
  permisos_globales
FROM usuarios
WHERE LOWER(TRIM(email)) = LOWER(TRIM(:email))
LIMIT 1;

-- REGISTER (version minima)
INSERT INTO usuarios (nombre_completo, username, email, fecha_inicio, permisos_globales)
VALUES (
  :nombre_completo,
  :username,
  LOWER(TRIM(:email)),
  CURRENT_DATE,
  ARRAY[]::TEXT[]
)
RETURNING id, nombre_completo, username, email, creado_en;


-- =====================================================
-- 6) PERMISSIONS BY USER+GROUP
-- =====================================================

-- Obtener permisos efectivos (globales + por grupo)
SELECT DISTINCT p.nombre AS permiso
FROM permisos p
JOIN grupo_usuario_permisos gup ON gup.permiso_id = p.id
WHERE gup.usuario_id = :usuario_id
  AND gup.grupo_id = :grupo_id

UNION

SELECT UNNEST(COALESCE(u.permisos_globales, ARRAY[]::TEXT[])) AS permiso
FROM usuarios u
WHERE u.id = :usuario_id;
