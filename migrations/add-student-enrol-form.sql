-- Solicitud de inscripción que el alumno rellena en su espacio; al firmarla se guarda como PDF entre sus documentos.
alter table public.student_doc_requirements add column if not exists kind text not null default 'file' check (kind in ('file', 'form'));
alter table public.student_applications add column if not exists form jsonb;
alter table public.student_applications add column if not exists form_signed_at timestamptz;
