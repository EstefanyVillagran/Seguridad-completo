-- =====================================================
-- VERIFICACION COMPLETA CRUD: USER, GROUP, TICKET
-- Ejecutar en Supabase SQL Editor
-- =====================================================

-- Limpieza previa para poder re-ejecutar sin errores de duplicado
DELETE FROM tickets WHERE titulo LIKE 'TMP CRUD %';
DELETE FROM grupos WHERE nombre LIKE 'TMP CRUD %';
DELETE FROM usuarios WHERE email IN (
  'tmp.crud.user@demo.com',
  'tmp.crud.creator@demo.com',
  'tmp.crud.author@demo.com'
);

-- =====================================================
-- 1) CRUD USER
-- =====================================================

-- CREATE USER
INSERT INTO usuarios (nombre_completo, email, username, fecha_inicio, permisos_globales)
VALUES (
  'TMP CRUD User',
  'tmp.crud.user@demo.com',
  'tmp_crud_user',
  CURRENT_DATE,
  ARRAY[]::TEXT[]
)
RETURNING 'USER_CREATE' AS paso, id, nombre_completo, email, username;

-- READ USER
SELECT 'USER_READ' AS paso, id, nombre_completo, email, username
FROM usuarios
WHERE email = 'tmp.crud.user@demo.com';

-- UPDATE USER
UPDATE usuarios
SET nombre_completo = 'TMP CRUD User Editado'
WHERE email = 'tmp.crud.user@demo.com'
RETURNING 'USER_UPDATE' AS paso, id, nombre_completo, email, username;

-- DELETE USER
DELETE FROM usuarios
WHERE email = 'tmp.crud.user@demo.com'
RETURNING 'USER_DELETE' AS paso, id, nombre_completo, email, username;

-- VERIFY USER DELETE
SELECT 'USER_VERIFY_DELETE' AS paso, COUNT(*)::INT AS total
FROM usuarios
WHERE email = 'tmp.crud.user@demo.com';


-- =====================================================
-- 2) CRUD GROUP
-- =====================================================

-- Usuario base para creador de grupo
INSERT INTO usuarios (nombre_completo, email, username, fecha_inicio, permisos_globales)
VALUES (
  'TMP CRUD Creator',
  'tmp.crud.creator@demo.com',
  'tmp_crud_creator',
  CURRENT_DATE,
  ARRAY[]::TEXT[]
)
RETURNING 'GROUP_BASE_USER_CREATE' AS paso, id, nombre_completo, email;

-- CREATE GROUP
INSERT INTO grupos (nombre, descripcion, creador_id)
VALUES (
  'TMP CRUD Group',
  'Grupo temporal para prueba CRUD',
  (SELECT id FROM usuarios WHERE email = 'tmp.crud.creator@demo.com' LIMIT 1)
)
RETURNING 'GROUP_CREATE' AS paso, id, nombre, descripcion, creador_id;

-- READ GROUP
SELECT 'GROUP_READ' AS paso, id, nombre, descripcion, creador_id
FROM grupos
WHERE nombre = 'TMP CRUD Group';

-- UPDATE GROUP
UPDATE grupos
SET descripcion = 'Grupo temporal editado OK'
WHERE nombre = 'TMP CRUD Group'
RETURNING 'GROUP_UPDATE' AS paso, id, nombre, descripcion, creador_id;

-- DELETE GROUP
DELETE FROM grupos
WHERE nombre = 'TMP CRUD Group'
RETURNING 'GROUP_DELETE' AS paso, id, nombre, descripcion, creador_id;

-- VERIFY GROUP DELETE
SELECT 'GROUP_VERIFY_DELETE' AS paso, COUNT(*)::INT AS total
FROM grupos
WHERE nombre = 'TMP CRUD Group';


-- =====================================================
-- 3) CRUD TICKET
-- =====================================================

-- Usuario autor para ticket
INSERT INTO usuarios (nombre_completo, email, username, fecha_inicio, permisos_globales)
VALUES (
  'TMP CRUD Author',
  'tmp.crud.author@demo.com',
  'tmp_crud_author',
  CURRENT_DATE,
  ARRAY[]::TEXT[]
)
RETURNING 'TICKET_BASE_USER_CREATE' AS paso, id, nombre_completo, email;

-- Grupo base para ticket
INSERT INTO grupos (nombre, descripcion, creador_id)
VALUES (
  'TMP CRUD Group Ticket',
  'Grupo temporal para ticket CRUD',
  (SELECT id FROM usuarios WHERE email = 'tmp.crud.author@demo.com' LIMIT 1)
)
RETURNING 'TICKET_BASE_GROUP_CREATE' AS paso, id, nombre, creador_id;

-- CREATE TICKET
INSERT INTO tickets (grupo_id, titulo, descripcion, autor_id, estado_id, prioridad_id)
VALUES (
  (SELECT id FROM grupos WHERE nombre = 'TMP CRUD Group Ticket' LIMIT 1),
  'TMP CRUD Ticket',
  'Ticket temporal para prueba CRUD',
  (SELECT id FROM usuarios WHERE email = 'tmp.crud.author@demo.com' LIMIT 1),
  1,
  2
)
RETURNING 'TICKET_CREATE' AS paso, id, grupo_id, titulo, estado_id, prioridad_id;

-- READ TICKET
SELECT 'TICKET_READ' AS paso, id, grupo_id, titulo, descripcion, autor_id, estado_id, prioridad_id
FROM tickets
WHERE titulo = 'TMP CRUD Ticket';

-- UPDATE TICKET
UPDATE tickets
SET titulo = 'TMP CRUD Ticket Editado', estado_id = 2
WHERE titulo = 'TMP CRUD Ticket'
RETURNING 'TICKET_UPDATE' AS paso, id, grupo_id, titulo, estado_id, prioridad_id;

-- DELETE TICKET
DELETE FROM tickets
WHERE titulo = 'TMP CRUD Ticket Editado'
RETURNING 'TICKET_DELETE' AS paso, id, grupo_id, titulo;

-- VERIFY TICKET DELETE
SELECT 'TICKET_VERIFY_DELETE' AS paso, COUNT(*)::INT AS total
FROM tickets
WHERE titulo IN ('TMP CRUD Ticket', 'TMP CRUD Ticket Editado');


-- =====================================================
-- Limpieza final (opcional, para dejar BD limpia)
-- =====================================================
DELETE FROM grupos WHERE nombre = 'TMP CRUD Group Ticket';
DELETE FROM usuarios WHERE email IN ('tmp.crud.creator@demo.com', 'tmp.crud.author@demo.com');

-- Estado final
SELECT 'DONE' AS paso, 'Verificacion CRUD ejecutada' AS detalle;
