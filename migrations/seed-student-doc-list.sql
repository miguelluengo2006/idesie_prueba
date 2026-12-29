-- Solo la solicitud es obligatoria para todos; el resto se decide por persona en su ficha.
-- Los documentos que pide IDESIE (solicitud de inscripción y email de secretaría). Aplicar con el código ya publicado.
with o as (select id from public.profiles order by created_at limit 1),
off as (update public.student_doc_requirements set active = false, updated_at = now() where label = 'ua' and application_id is null returning id)
insert into public.student_doc_requirements (owner_id, label, help, required, position, modality, kind)
select o.id, v.label, v.help, v.required, v.position, 'all', v.kind from o, (values
  ('Solicitud de inscripción', 'Se rellena y se firma aquí mismo. Puedes dejarla a medias y seguir otro día.', true, 0, 'form'),
  ('Pasaporte o DNI', 'En vigor y que se lea bien. Si es el DNI, por las dos caras.', false, 1, 'file'),
  ('Título universitario', 'El título o un certificado que acredite que lo has obtenido.', false, 2, 'file'),
  ('Currículum vitae', 'Actualizado, con tus estudios y tu experiencia profesional.', false, 3, 'file'),
  ('Fotografía tamaño carné', 'De frente y reciente.', false, 4, 'file'),
  ('Carta de recomendación', 'De alguna empresa en la que hayas trabajado, si la tienes.', false, 5, 'file')
) as v(label, help, required, position, kind);
