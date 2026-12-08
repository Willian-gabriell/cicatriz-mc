-- Limpar avatares que apontam para /uploads/ (filesystem efêmero do Railway)
-- Esses arquivos se perdem a cada deploy e deixam imagens quebradas
UPDATE members SET avatar_url = NULL WHERE avatar_url LIKE '/uploads/%';
