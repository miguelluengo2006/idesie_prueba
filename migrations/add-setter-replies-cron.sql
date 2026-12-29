-- Repaso cada 5 minutos de los WhatsApp que se han quedado sin contestar (src/lib/setter/engine.ts, runUnanswered).
-- Usa la misma contraseña de la tarea «setter-tick», que está en el Vault. Aplicar con el código ya publicado.
select cron.schedule('setter-replies', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://www.idesie.com/api/cron/tick?only=replies',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-token', (select decrypted_secret from vault.decrypted_secrets where name = 'setter_tick_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
