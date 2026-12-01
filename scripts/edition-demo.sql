INSERT INTO editions (slug, title)
VALUES ('demo-2026-2027', 'La Piste du Bouki')
ON CONFLICT (slug) DO NOTHING;
