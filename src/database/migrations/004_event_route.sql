-- Migration 004: Adicionar campos de rota aos eventos
-- Para o mapa de trajeto com Google Maps

ALTER TABLE events ADD COLUMN IF NOT EXISTS route_start TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS route_end TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS route_waypoints TEXT;
