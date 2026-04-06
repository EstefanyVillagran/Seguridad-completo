-- ===================================
-- DATABASE SCHEMA - SUPABASE
-- ===================================

-- 1. TABLA: permisos
CREATE TABLE permisos (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE,
  descripcion TEXT,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. TABLA: estados
CREATE TABLE estados (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(50) NOT NULL UNIQUE,
  color VARCHAR(7)
);

-- 3. TABLA: prioridades
CREATE TABLE prioridades (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(50) NOT NULL UNIQUE,
  orden INT
);

-- 4. TABLA: usuarios
CREATE TABLE usuarios (
  id SERIAL PRIMARY KEY,
  nombre_completo VARCHAR(255) NOT NULL,
  direccion TEXT,
  telefono VARCHAR(20),
  fecha_inicio DATE,
  last_login TIMESTAMP,
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  permisos_globales UUID[],
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. TABLA: grupos
CREATE TABLE grupos (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(255) NOT NULL,
  descripcion TEXT,
  creador_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. TABLA: grupo_miembros
CREATE TABLE grupo_miembros (
  grupo_id INT NOT NULL REFERENCES grupos(id) ON DELETE CASCADE,
  usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  fecha_unido TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (grupo_id, usuario_id)
);

-- 7. TABLA: grupo_usuario_permisos
CREATE TABLE grupo_usuario_permisos (
  grupo_id INT NOT NULL REFERENCES grupos(id) ON DELETE CASCADE,
  usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  permiso_id INT NOT NULL REFERENCES permisos(id) ON DELETE CASCADE,
  PRIMARY KEY (grupo_id, usuario_id, permiso_id)
);

-- 8. TABLA: tickets
CREATE TABLE tickets (
  id SERIAL PRIMARY KEY,
  grupo_id INT NOT NULL REFERENCES grupos(id) ON DELETE CASCADE,
  titulo VARCHAR(500) NOT NULL,
  descripcion TEXT,
  autor_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  asignado_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
  estado_id INT NOT NULL REFERENCES estados(id),
  prioridad_id INT NOT NULL REFERENCES prioridades(id),
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  fecha_final TIMESTAMP
);

-- 9. TABLA: comentarios
CREATE TABLE comentarios (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  autor_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  contenido TEXT NOT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ===================================
-- ÍNDICES PARA OPTIMIZACIÓN
-- ===================================

CREATE INDEX idx_tickets_grupo_id ON tickets(grupo_id);
CREATE INDEX idx_tickets_autor_id ON tickets(autor_id);
CREATE INDEX idx_tickets_asignado_id ON tickets(asignado_id);
CREATE INDEX idx_tickets_estado_id ON tickets(estado_id);
CREATE INDEX idx_comentarios_ticket_id ON comentarios(ticket_id);
CREATE INDEX idx_grupo_miembros_usuario_id ON grupo_miembros(usuario_id);
CREATE INDEX idx_grupo_usuario_permisos_usuario_id ON grupo_usuario_permisos(usuario_id);

-- ===================================
-- DATOS INICIALES
-- ===================================

-- Estados predefinidos
INSERT INTO estados (nombre, color) VALUES
  ('Pendiente', '#FFA500'),
  ('En Progreso', '#3498DB'),
  ('Completado', '#27AE60'),
  ('Cancelado', '#E74C3C');

-- Prioridades predefinidas
INSERT INTO prioridades (nombre, orden) VALUES
  ('Baja', 1),
  ('Normal', 2),
  ('Alta', 3),
  ('Urgente', 4);

-- Permisos predefinidos
INSERT INTO permisos (nombre, descripcion) VALUES
  ('user:edit:profile', 'Editar perfil de usuario'),
  ('user:edit', 'Editar perfil de usuario'),
  ('group:view', 'Ver grupos'),
  ('group:add', 'Crear grupos'),
  ('group:edit', 'Editar grupo (global)'),
  ('group:delete', 'Eliminar grupo'),
  ('ticket:view', 'Ver tickets'),
  ('ticket:add', 'Crear tickets'),
  ('ticket:edit', 'Editar tickets'),
  ('ticket:delete', 'Eliminar tickets'),
  ('ticket:edit:state', 'Editar estado de tickets'),
  ('permission:view', 'Ver permisos'),
  ('permission:manage', 'Gestionar permisos'),
  ('admin', 'Acceso de administrador');
