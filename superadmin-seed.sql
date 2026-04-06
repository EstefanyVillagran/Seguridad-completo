-- ===================================
-- SUPERADMIN SEED SCRIPT
-- Ejecutar en Supabase → SQL Editor
-- ===================================
-- Credenciales: superadmin@marher.com / superadmin123
-- ===================================

DO $$
DECLARE
  v_user_id  INT;
  v_group_id INT;
  v_perm_id  INT;
  perm_names TEXT[] := ARRAY[
    'user:view',
    'user:add',
    'user:edit',
    'user:edit:profile',
    'user:delete',
    'user:manage',
    'group:view',
    'group:add',
    'group:edit',
    'group:delete',
    'group:manage',
    'ticket:view',
    'ticket:add',
    'ticket:edit',
    'ticket:delete',
    'ticket:edit:state',
    'ticket:edit:comment',
    'ticket:manage'
  ];
  perm_name TEXT;
BEGIN

  -- PASO 1: Asegurar columna password en usuarios (por si no existe)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'usuarios' AND column_name = 'password'
  ) THEN
    EXECUTE 'ALTER TABLE usuarios ADD COLUMN password TEXT';
  END IF;

  -- PASO 2: Asegurar que todos los permisos que usa la app existen en la tabla
  FOREACH perm_name IN ARRAY perm_names LOOP
    INSERT INTO permisos (nombre, descripcion)
    VALUES (perm_name, perm_name)
    ON CONFLICT (nombre) DO NOTHING;
  END LOOP;

  -- PASO 3: Insertar o actualizar el usuario superadmin
  -- Contraseña: superadmin123 (hash bcrypt con 10 rounds)
  INSERT INTO usuarios (
    nombre_completo,
    username,
    email,
    password,
    direccion,
    telefono,
    fecha_inicio,
    permisos_globales
  )
  VALUES (
    'Super Admin',
    'superadmin',
    'superadmin@marher.com',
    '$2b$10$bM8cMehQ3YWGaU31sN7g3uzc1j0pBT1jC.oSocyhHZu/tB1ludYZm',
    NULL,
    NULL,
    CURRENT_DATE,
    NULL
  )
  ON CONFLICT (email) DO UPDATE
    SET nombre_completo = EXCLUDED.nombre_completo,
        password        = EXCLUDED.password
  RETURNING id INTO v_user_id;

  -- Fallback por si ya existía con otro username
  IF v_user_id IS NULL THEN
    SELECT id INTO v_user_id FROM usuarios WHERE email = 'superadmin@marher.com';
  END IF;

  -- PASO 4: Crear el grupo "Superadmin" si no existe
  SELECT id INTO v_group_id FROM grupos WHERE nombre = 'Superadmin' LIMIT 1;

  IF v_group_id IS NULL THEN
    INSERT INTO grupos (nombre, descripcion, creador_id)
    VALUES ('Superadmin', 'Grupo con acceso total al sistema', v_user_id)
    RETURNING id INTO v_group_id;
  END IF;

  -- PASO 5: Agregar usuario al grupo (si aún no es miembro)
  INSERT INTO grupo_miembros (grupo_id, usuario_id)
  VALUES (v_group_id, v_user_id)
  ON CONFLICT DO NOTHING;

  -- PASO 6: Asignar TODOS los permisos al usuario en ese grupo
  FOREACH perm_name IN ARRAY perm_names LOOP
    SELECT id INTO v_perm_id FROM permisos WHERE nombre = perm_name;
    IF v_perm_id IS NOT NULL THEN
      INSERT INTO grupo_usuario_permisos (grupo_id, usuario_id, permiso_id)
      VALUES (v_group_id, v_user_id, v_perm_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  RAISE NOTICE '✅ Superadmin listo — usuario_id: %, grupo_id: %', v_user_id, v_group_id;

END $$;
