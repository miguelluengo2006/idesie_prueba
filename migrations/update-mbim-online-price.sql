-- Máster BIM Online: 2.200 € (antes 4.500 €) y reserva de plaza de 100 € (antes 3.000 €), IVA incluido.
UPDATE shop_products SET price_eur = 2200, reservation_eur = 100, updated_at = now() WHERE slug = 'master-bim-online';
