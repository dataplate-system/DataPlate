-- Data e hora do ultimo login de cada usuario (coluna "Ultimo acesso" em Usuarios e Perfis).
ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS ultimo_acesso TIMESTAMP;
