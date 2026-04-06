-- =====================================================
-- CRUD QUERIES - USUARIOS, GRUPOS, TICKETS
-- Proyecto: practica2
-- Ejecutar en: Supabase SQL Editor
-- =====================================================

-- ========== USUARIOS ==========

-- CREATE (Insertar usuario)
INSERT INTO usuarios (nombre_completo, email, username, direccion, telefono, fecha_inicio)
VALUES ('Juan Pérez', 'juan@example.com', 'juan123', 'Calle 123', '+34666555444', CURRENT_DATE)
RETURNING id, nombre_completo, email, username, creado_en;

-- READ (Obtener todos los usuarios)
SELECT id, nombre_completo, email, username, telefono, fecha_inicio, last_login, creado_en
FROM usuarios
ORDER BY creado_en DESC;

-- READ (Obtener usuario por ID)
SELECT *
FROM usuarios
WHERE id = 1;

-- UPDATE (Actualizar usuario)
UPDATE usuarios
SET nombre_completo = 'Juan Pérez Actualizado', email = 'juan.nuevo@example.com'
WHERE id = 1
RETURNING *;

-- DELETE (Eliminar usuario)
DELETE FROM usuarios
WHERE id = 1
RETURNING id, nombre_completo;


-- ========== GRUPOS ==========

-- CREATE (Insertar grupo)
INSERT INTO grupos (nombre, descripcion, creador_id)
VALUES ('Equipo Dev', 'Equipo de desarrollo', 1)
RETURNING id, nombre, descripcion, creador_id, creado_en;

-- READ (Obtener todos los grupos con cantidad de miembros)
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

-- READ (Obtener grupo por ID)
SELECT *
FROM grupos
WHERE id = 1;

-- UPDATE (Actualizar grupo)
UPDATE grupos
SET nombre = 'Equipo Frontend', descripcion = 'Equipo especializado en frontend'
WHERE id = 1
RETURNING *;

-- DELETE (Eliminar grupo)
DELETE FROM grupos
WHERE id = 1
RETURNING id, nombre;

-- AGREGAR MIEMBRO A GRUPO
INSERT INTO grupo_miembros (grupo_id, usuario_id)
VALUES (1, 2)
RETURNING *;

-- ELIMINAR MIEMBRO DE GRUPO
DELETE FROM grupo_miembros
WHERE grupo_id = 1 AND usuario_id = 2;

-- OBTENER MIEMBROS DE UN GRUPO
SELECT 
  gm.usuario_id,
  u.nombre_completo,
  u.email,
  gm.fecha_unido
FROM grupo_miembros gm
JOIN usuarios u ON u.id = gm.usuario_id
WHERE gm.grupo_id = 1;


-- ========== TICKETS ==========

-- CREATE (Insertar ticket)
INSERT INTO tickets (grupo_id, titulo, descripcion, autor_id, asignado_id, estado_id, prioridad_id)
VALUES (
  1,
  'Implementar login',
  'Se necesita implementar el módulo de login con validaciones',
  1,
  2,
  2,  -- En Progreso
  3   -- Alta
)
RETURNING id, titulo, descripcion, creado_en;

-- READ (Obtener todos los tickets con información completa)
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

-- READ (Obtener tickets de un grupo específico)
SELECT
  t.id,
  t.titulo,
  t.descripcion,
  t.creado_en,
  au.nombre_completo AS autor,
  asg.nombre_completo AS asignado,
  e.nombre AS estado,
  p.nombre AS prioridad
FROM tickets t
JOIN usuarios au ON au.id = t.autor_id
LEFT JOIN usuarios asg ON asg.id = t.asignado_id
JOIN estados e ON e.id = t.estado_id
JOIN prioridades p ON p.id = t.prioridad_id
WHERE t.grupo_id = 1
ORDER BY t.creado_en DESC;

-- READ (Obtener ticket por ID)
SELECT *
FROM tickets
WHERE id = 1;

-- UPDATE (Actualizar ticket - cambiar estado, prioridad, asignado)
UPDATE tickets
SET 
  titulo = 'Implementar login con 2FA',
  descripcion = 'Se necesita implementar el módulo de login con 2FA',
  estado_id = 3,  -- Completado
  prioridad_id = 2,  -- Normal
  asignado_id = 3,
  fecha_final = CURRENT_DATE + INTERVAL '7 days'
WHERE id = 1
RETURNING *;

-- DELETE (Eliminar ticket)
DELETE FROM tickets
WHERE id = 1
RETURNING id, titulo;

-- CONTAR TICKETS POR ESTADO EN UN GRUPO
SELECT
  e.nombre AS estado,
  COUNT(t.id)::INT AS total
FROM tickets t
JOIN estados e ON e.id = t.estado_id
WHERE t.grupo_id = 1
GROUP BY e.id, e.nombre
ORDER BY e.id;

-- TICKETS ASIGNADOS A UN USUARIO EN UN GRUPO
SELECT
  t.id,
  t.titulo,
  e.nombre AS estado,
  p.nombre AS prioridad,
  t.creado_en
FROM tickets t
JOIN estados e ON e.id = t.estado_id
JOIN prioridades p ON p.id = t.prioridad_id
WHERE t.grupo_id = 1 AND t.asignado_id = 2
ORDER BY t.creado_en DESC;


-- ========== COMENTARIOS (BONUS) ==========

-- CREATE (Insertar comentario)
INSERT INTO comentarios (ticket_id, autor_id, contenido)
VALUES (1, 1, 'He iniciado con la implementación del login')
RETURNING *;

-- READ (Obtener comentarios de un ticket)
SELECT
  c.id,
  c.contenido,
  c.creado_en,
  u.nombre_completo AS autor
FROM comentarios c
JOIN usuarios u ON u.id = c.autor_id
WHERE c.ticket_id = 1
ORDER BY c.creado_en ASC;
