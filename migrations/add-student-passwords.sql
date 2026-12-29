-- Contraseña del espacio de alumno. En tabla aparte: el resumen (scrypt con sal) nunca sale en una consulta de students.
CREATE TABLE IF NOT EXISTS student_passwords (
  student_id UUID PRIMARY KEY REFERENCES students (id) ON DELETE CASCADE,
  hash TEXT NOT NULL,
  tries INT NOT NULL DEFAULT 0,
  tries_since TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE student_passwords ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON student_passwords FROM anon, authenticated;

-- Cómo se abrió la sesión: con el enlace recién llegado al email se puede poner contraseña sin saber la anterior
ALTER TABLE student_sessions ADD COLUMN IF NOT EXISTS via TEXT NOT NULL DEFAULT 'link';

-- Gasta un intento y devuelve el resumen; sin fila = no tiene contraseña o ha fallado 8 veces en 15 minutos.
-- En una sola sentencia para que muchos intentos a la vez no se salten el límite.
CREATE OR REPLACE FUNCTION student_password_try(p_student UUID) RETURNS TABLE (hash TEXT)
LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$
  UPDATE student_passwords p SET
    tries = CASE WHEN p.tries_since < NOW() - INTERVAL '15 minutes' THEN 1 ELSE p.tries + 1 END,
    tries_since = CASE WHEN p.tries_since < NOW() - INTERVAL '15 minutes' THEN NOW() ELSE p.tries_since END
  WHERE p.student_id = p_student AND (p.tries < 8 OR p.tries_since < NOW() - INTERVAL '15 minutes')
  RETURNING p.hash;
$$;
REVOKE ALL ON FUNCTION student_password_try(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION student_password_try(UUID) TO service_role;
