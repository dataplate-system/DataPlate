ALTER TABLE produto
    ADD COLUMN IF NOT EXISTS custo_unitario NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS margem_desejada NUMERIC(5, 2);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'produto'::regclass AND conname = 'ck_produto_custo_unitario_nao_negativo') THEN
        ALTER TABLE produto ADD CONSTRAINT ck_produto_custo_unitario_nao_negativo
            CHECK (custo_unitario IS NULL OR custo_unitario >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'produto'::regclass AND conname = 'ck_produto_margem_desejada_valida') THEN
        ALTER TABLE produto ADD CONSTRAINT ck_produto_margem_desejada_valida
            CHECK (margem_desejada IS NULL OR (margem_desejada >= 0 AND margem_desejada < 100));
    END IF;
END $$;
