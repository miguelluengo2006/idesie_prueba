-- Máster BIM Online: 2.500 € (antes 2.200 €), IVA incluido. La reserva sigue en 100 €. De una vez, 10 % menos: 2.250 € (UPFRONT_PERCENT en src/lib/shop.ts).
UPDATE shop_products SET price_eur = 2500, updated_at = now() WHERE slug = 'master-bim-online';
