INSERT INTO editions (slug, title)
VALUES ('demo-2026-2027', 'La Piste de la Hyène')
ON CONFLICT (slug) DO NOTHING;
