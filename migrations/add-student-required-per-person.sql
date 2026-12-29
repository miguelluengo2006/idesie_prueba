-- Qué documentos son obligatorios para esa persona. Sin valor, lo que diga la lista general.
alter table public.student_applications add column if not exists required_ids uuid[];
