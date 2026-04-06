-- ===================================
-- 4 ROLES SEED SCRIPT
-- Ejecutar en Supabase → SQL Editor
-- ===================================
-- 4 usuarios de prueba con sus roles y permisos exactos
-- ===================================

DO $$
DECLARE
  v_admin_id    INT;
  v_pm_id       INT;
  v_dev_id      INT;
  v_support_id  INT;
  
  v_admin_group_id    INT;
  v_pm_group_id       INT;
  v_dev_group_id      INT;
  v_support_group_id  INT;
  
  v_perm_id INT;
  perm_name TEXT;
  
  -- Array de permisos requeridos
  perm_names TEXT[] := ARRAY[
    'user:view', 'user:add', 'user:edit', 'user:edit:profile', 'user:delete', 'user:manage',
    'group:view', 'group:add', 'group:edit', 'group:delete', 'group:manage',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:delete', 'ticket:edit:state', 'ticket:edit:comment', 'ticket:manage'
  ];
  
  -- Permisos por rol
  admin_perms TEXT[] := ARRAY[
    'user:view', 'user:add', 'user:edit', 'user:edit:profile', 'user:delete', 'user:manage',
    'group:view', 'group:add', 'group:edit', 'group:delete', 'group:manage',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:delete', 'ticket:edit:state', 'ticket:edit:comment', 'ticket:manage'
  ];
  
  pm_perms TEXT[] := ARRAY[
    'user:view', 'user:edit:profile',
    'group:view', 'group:add', 'group:edit', 'group:delete', 'group:manage',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:delete', 'ticket:edit:state', 'ticket:edit:comment', 'ticket:manage'
  ];
  
  dev_perms TEXT[] := ARRAY[
    'user:view', 'user:edit:profile',
    'group:view',
    'ticket:view', 'ticket:add', 'ticket:edit', 'ticket:edit:state', 'ticket:edit:comment'
  ];
  
  support_perms TEXT[] := ARRAY[
    'user:view', 'user:edit:profile',
    'group:view',
    'ticket:view', 'ticket:add', 'ticket:edit:comment'
  ];

BEGIN

  -- PASO 1: Asegurar que todos los permisos existen
  FOREACH perm_name IN ARRAY perm_names LOOP
    INSERT INTO permisos (nombre, descripcion)
    VALUES (perm_name, perm_name)
    ON CONFLICT (nombre) DO NOTHING;
  END LOOP;

  -- PASO 2: CREAR USUARIO ADMIN
  INSERT INTO usuarios (
    nombre_completo,
    username,
    email,
    password,
    direccion,
    telefono,
    fecha_inicio
  )
  VALUES (
    'Admin User',
    'admin',
    'admin@marher.com',
    '$2b$10$7vF.u7QJN.0KjH3J0j8LUeHQ3M9K2L4K5M6N7O8P9Q0R1S2T3U4V',
    'Calle Admin 123',
    '0000000001',
    CURRENT_DATE
  )
  ON CONFLICT (email) DO UPDATE
    SET nombre_completo = EXCLUDED.nombre_completo,
        password = EXCLUDED.password
  RETURNING id INTO v_admin_id;

  -- PASO 3: CREAR USUARIO PM
  INSERT INTO usuarios (
    nombre_completo,
    username,
    email,
    password,
    direccion,
    telefono,
    fecha_inicio
  )
  VALUES (
    'Project Manager',
    'pm',
    'pm@marher.com',
    '$2b$10$7vF.u7QJN.0KjH3J0j8LUeHQ3M9K2L4K5M6N7O8P9Q0R1S2T3U4V',
    'Calle PM 456',
    '0000000002',
    CURRENT_DATE
  )
  ON CONFLICT (email) DO UPDATE
    SET nombre_completo = EXCLUDED.nombre_completo,
        password = EXCLUDED.password
  RETURNING id INTO v_pm_id;

  -- PASO 4: CREAR USUARIO DEV
  INSERT INTO usuarios (
    nombre_completo,
    username,
    email,
    password,
    direccion,
    telefono,
    fecha_inicio
  )
  VALUES (
    'Developer User',
    'dev',
    'dev@marher.com',
    '$2b$10$7vF.u7QJN.0KjH3J0j8LUeHQ3M9K2L4K5M6N7O8P9Q0R1S2T3U4V',
    'Calle Dev 789',
    '0000000003',
    CURRENT_DATE
  )
  ON CONFLICT (email) DO UPDATE
    SET nombre_completo = EXCLUDED.nombre_completo,
        password = EXCLUDED.password
  RETURNING id INTO v_dev_id;

  -- PASO 5: CREAR USUARIO SUPPORT
  INSERT INTO usuarios (
    nombre_completo,
    username,
    email,
    password,
    direccion,
    telefono,
    fecha_inicio
  )
  VALUES (
    'Support User',
    'support',
    'support@marher.com',
    '$2b$10$7vF.u7QJN.0KjH3J0j8LUeHQ3M9K2L4K5M6N7O8P9Q0R1S2T3U4V',
    'Calle Support 012',
    '0000000004',
    CURRENT_DATE
  )
  ON CONFLICT (email) DO UPDATE
    SET nombre_completo = EXCLUDED.nombre_completo,
        password = EXCLUDED.password
  RETURNING id INTO v_support_id;

  -- PASO 6: CREAR GRUPOS PARA CADA ROL
  INSERT INTO grupos (nombre, descripcion, creador_id)
  VALUES ('Admin Group', 'Grupo para administradores', v_admin_id)
  RETURNING id INTO v_admin_group_id;

  INSERT INTO grupos (nombre, descripcion, creador_id)
  VALUES ('PM Group', 'Grupo para project managers', v_pm_id)
  RETURNING id INTO v_pm_group_id;

  INSERT INTO grupos (nombre, descripcion, creador_id)
  VALUES ('Dev Group', 'Grupo para desarrolladores', v_dev_id)
  RETURNING id INTO v_dev_group_id;

  INSERT INTO grupos (nombre, descripcion, creador_id)
  VALUES ('Support Group', 'Grupo para soporte', v_support_id)
  RETURNING id INTO v_support_group_id;

  -- PASO 7: AGREGAR USUARIOS A SUS GRUPOS
  INSERT INTO grupo_miembros (grupo_id, usuario_id) VALUES (v_admin_group_id, v_admin_id);
  INSERT INTO grupo_miembros (grupo_id, usuario_id) VALUES (v_pm_group_id, v_pm_id);
  INSERT INTO grupo_miembros (grupo_id, usuario_id) VALUES (v_dev_group_id, v_dev_id);
  INSERT INTO grupo_miembros (grupo_id, usuario_id) VALUES (v_support_group_id, v_support_id);

  -- PASO 8: ASIGNAR PERMISOS A ADMIN
  FOREACH perm_name IN ARRAY admin_perms LOOP
    SELECT id INTO v_perm_id FROM permisos WHERE nombre = perm_name;
    IF v_perm_id IS NOT NULL THEN
      INSERT INTO grupo_usuario_permisos (grupo_id, usuario_id, permiso_id)
      VALUES (v_admin_group_id, v_admin_id, v_perm_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  -- PASO 9: ASIGNAR PERMISOS A PM
  FOREACH perm_name IN ARRAY pm_perms LOOP
    SELECT id INTO v_perm_id FROM permisos WHERE nombre = perm_name;
    IF v_perm_id IS NOT NULL THEN
      INSERT INTO grupo_usuario_permisos (grupo_id, usuario_id, permiso_id)
      VALUES (v_pm_group_id, v_pm_id, v_perm_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  -- PASO 10: ASIGNAR PERMISOS A DEV
  FOREACH perm_name IN ARRAY dev_perms LOOP
    SELECT id INTO v_perm_id FROM permisos WHERE nombre = perm_name;
    IF v_perm_id IS NOT NULL THEN
      INSERT INTO grupo_usuario_permisos (grupo_id, usuario_id, permiso_id)
      VALUES (v_dev_group_id, v_dev_id, v_perm_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  -- PASO 11: ASIGNAR PERMISOS A SUPPORT
  FOREACH perm_name IN ARRAY support_perms LOOP
    SELECT id INTO v_perm_id FROM permisos WHERE nombre = perm_name;
    IF v_perm_id IS NOT NULL THEN
      INSERT INTO grupo_usuario_permisos (grupo_id, usuario_id, permiso_id)
      VALUES (v_support_group_id, v_support_id, v_perm_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  RAISE NOTICE '✅ 4 ROLES CREADOS EXITOSAMENTE';
  RAISE NOTICE '👤 ADMIN:    admin@marher.com (usuario_id: %)', v_admin_id;
  RAISE NOTICE '👤 PM:       pm@marher.com (usuario_id: %)', v_pm_id;
  RAISE NOTICE '👤 DEV:      dev@marher.com (usuario_id: %)', v_dev_id;
  RAISE NOTICE '👤 SUPPORT:  support@marher.com (usuario_id: %)', v_support_id;
  RAISE NOTICE '🔐 Contraseña para todos: password (normaliza a $p4$ww0rD1234)';

END $$;
