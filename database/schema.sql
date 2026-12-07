CREATE TABLE IF NOT EXISTS restaurante (
    id_restaurante INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome VARCHAR(150) NOT NULL,
    cnpj CHAR(18) NOT NULL UNIQUE,
    telefone VARCHAR(20),
    endereco TEXT,
    email VARCHAR(255) NOT NULL UNIQUE,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMP NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categoria (
    id_categoria INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_restaurante INTEGER NOT NULL REFERENCES restaurante(id_restaurante) ON DELETE RESTRICT,
    nome VARCHAR(100) NOT NULL,
    descricao TEXT,
    icone VARCHAR(100),
    ordem SMALLINT NOT NULL DEFAULT 0,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_categoria_nome UNIQUE (id_restaurante, nome)
);

CREATE TABLE IF NOT EXISTS produto (
    id_produto INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo VARCHAR(20) UNIQUE,
    id_categoria INTEGER NOT NULL REFERENCES categoria(id_categoria) ON DELETE RESTRICT,
    nome VARCHAR(200) NOT NULL,
    descricao TEXT,
    preco NUMERIC(10, 2) NOT NULL,
    custo_unitario NUMERIC(10, 2),
    margem_desejada NUMERIC(5, 2),
    imagem TEXT,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    tempo_preparo SMALLINT,
    destaque BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT ck_produto_custo_unitario_nao_negativo CHECK (custo_unitario IS NULL OR custo_unitario >= 0),
    CONSTRAINT ck_produto_margem_desejada_valida CHECK (margem_desejada IS NULL OR (margem_desejada >= 0 AND margem_desejada < 100))
);

CREATE TABLE IF NOT EXISTS mesa (
    id_mesa INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_restaurante INTEGER NOT NULL REFERENCES restaurante(id_restaurante) ON DELETE RESTRICT,
    numero SMALLINT NOT NULL,
    capacidade SMALLINT NOT NULL DEFAULT 4,
    status VARCHAR(20) NOT NULL DEFAULT 'livre',
    localizacao VARCHAR(100),
    reserva_nome VARCHAR(150),
    reserva_telefone VARCHAR(20),
    reserva_data_hora TIMESTAMP,
    observacoes TEXT,
    qr_code_token UUID NOT NULL DEFAULT gen_random_uuid(),
    qr_code_gerado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_mesa_numero UNIQUE (id_restaurante, numero)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_mesa_qr_code_token ON mesa (qr_code_token);

CREATE TABLE IF NOT EXISTS status_pedido (
    id_status INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome VARCHAR(60) NOT NULL UNIQUE,
    descricao TEXT,
    cor CHAR(7) DEFAULT '#CCCCCC',
    ordem SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS pedido (
    id_pedido INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_mesa INTEGER REFERENCES mesa(id_mesa) ON DELETE RESTRICT,
    id_status INTEGER NOT NULL REFERENCES status_pedido(id_status) ON DELETE RESTRICT,
    numero_pedido VARCHAR(20) NOT NULL UNIQUE,
    data_hora TIMESTAMP NOT NULL DEFAULT now(),
    observacoes TEXT,
    valor_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
    atualizado_em TIMESTAMP NOT NULL DEFAULT now(),
    token_acesso UUID NOT NULL DEFAULT gen_random_uuid()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pedido_token_acesso ON pedido (token_acesso);
ALTER TABLE pedido ADD COLUMN IF NOT EXISTS pago_em TIMESTAMP;
ALTER TABLE pedido ADD COLUMN IF NOT EXISTS urgente BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE pedido ADD COLUMN IF NOT EXISTS forma_pagamento VARCHAR(30);

CREATE TABLE IF NOT EXISTS item_pedido (
    id_item_pedido INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_pedido INTEGER NOT NULL REFERENCES pedido(id_pedido) ON DELETE CASCADE,
    id_produto INTEGER NOT NULL REFERENCES produto(id_produto) ON DELETE RESTRICT,
    quantidade NUMERIC(8, 3) NOT NULL DEFAULT 1,
    preco_unitario NUMERIC(10, 2) NOT NULL,
    subtotal NUMERIC(10, 2) GENERATED ALWAYS AS (quantidade * preco_unitario) STORED,
    observacao TEXT,
    cancelado BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS clientes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo VARCHAR(20) UNIQUE,
    nome VARCHAR(255) NOT NULL,
    cpf CHAR(18) NOT NULL UNIQUE,
    email VARCHAR(255),
    telefone VARCHAR(20),
    endereco TEXT,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS funcionarios (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo VARCHAR(20) UNIQUE,
    nome VARCHAR(255) NOT NULL,
    cpf CHAR(14) NOT NULL UNIQUE,
    telefone VARCHAR(20),
    cargo VARCHAR(100) NOT NULL,
    salario NUMERIC(10, 2),
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS fornecedores (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo VARCHAR(20) UNIQUE,
    razao_social VARCHAR(255) NOT NULL,
    cnpj CHAR(18) NOT NULL UNIQUE,
    especialidade VARCHAR(255),
    telefone VARCHAR(20),
    email VARCHAR(255),
    cep VARCHAR(9),
    endereco VARCHAR(255),
    complemento VARCHAR(120),
    bairro VARCHAR(120),
    cidade VARCHAR(120),
    uf CHAR(2),
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS usuarios (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome VARCHAR(255) NOT NULL,
    cpf VARCHAR(14) NOT NULL UNIQUE,
    senha VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL,
    email VARCHAR(255) UNIQUE,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    ultimo_acesso TIMESTAMP,
    CONSTRAINT chk_usuarios_role CHECK (role IN ('ADMIN', 'GERENTE', 'FUNCIONARIO', 'CAIXA', 'COZINHA'))
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id UUID PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    code_hash CHAR(64) NOT NULL,
    attempts SMALLINT NOT NULL DEFAULT 0,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_password_reset_tokens_user_id
    ON password_reset_tokens (user_id);

CREATE TABLE IF NOT EXISTS email_change_tokens (
    id UUID PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    code_hash CHAR(64) NOT NULL,
    attempts SMALLINT NOT NULL DEFAULT 0,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_email_change_tokens_user_id
    ON email_change_tokens (user_id);

-- O schema local deve ser idempotente para poder ser carregado pelo Docker
-- sempre que o volume do PostgreSQL for criado pela primeira vez.

CREATE TABLE IF NOT EXISTS insumos (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome VARCHAR(255) NOT NULL UNIQUE,
    unidade VARCHAR(255) NOT NULL,
    quantidade_atual NUMERIC(12, 3) NOT NULL,
    quantidade_minima NUMERIC(12, 3) NOT NULL,
    custo_unitario NUMERIC(12, 2) NOT NULL,
    ativo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS produto_insumos (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    produto_id BIGINT NOT NULL REFERENCES produto(id_produto) ON DELETE CASCADE,
    insumo_id BIGINT NOT NULL REFERENCES insumos(id) ON DELETE CASCADE,
    quantidade NUMERIC(12, 3) NOT NULL
);

CREATE TABLE IF NOT EXISTS fornecedor_insumos (
    fornecedor_id BIGINT NOT NULL REFERENCES fornecedores(id) ON DELETE CASCADE,
    insumo_id BIGINT NOT NULL REFERENCES insumos(id) ON DELETE CASCADE,
    PRIMARY KEY (fornecedor_id, insumo_id)
);
CREATE INDEX IF NOT EXISTS idx_fornecedor_insumos_insumo ON fornecedor_insumos (insumo_id);

INSERT INTO status_pedido (nome, descricao, cor, ordem)
SELECT * FROM (VALUES
    ('RECEBIDO', 'Pedido recebido', '#2563EB', 1),
    ('EM_PREPARO', 'Pedido em preparo', '#F59E0B', 2),
    ('PRONTO', 'Pedido pronto', '#10B981', 3),
    ('ENTREGUE', 'Pedido entregue', '#16A34A', 4),
    ('CANCELADO', 'Pedido cancelado', '#EF4444', 5),
    ('SERVIDO', 'Pedido entregue na mesa, aguardando pagamento', '#7C3AED', 6)
) AS v(nome, descricao, cor, ordem)
WHERE NOT EXISTS (SELECT 1 FROM status_pedido);

CREATE TABLE IF NOT EXISTS pedido_status_historico (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_pedido BIGINT NOT NULL REFERENCES pedido(id_pedido) ON DELETE CASCADE,
    status VARCHAR(30) NOT NULL,
    registrado_em TIMESTAMP NOT NULL DEFAULT now(),
    id_usuario BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
    motivo VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS pedido_avaliacao (
    id_pedido_avaliacao BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_pedido BIGINT NOT NULL UNIQUE REFERENCES pedido(id_pedido) ON DELETE CASCADE,
    nota SMALLINT NOT NULL CHECK (nota BETWEEN 1 AND 5),
    comentario VARCHAR(300),
    avaliado_em TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pedido_avaliacao_data ON pedido_avaliacao (avaliado_em DESC);

CREATE TABLE IF NOT EXISTS chamado_mesa (
    id_chamado_mesa BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_mesa BIGINT NOT NULL REFERENCES mesa(id_mesa) ON DELETE CASCADE,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('ATENDENTE', 'CONTA', 'AGUA')),
    criado_em TIMESTAMP NOT NULL DEFAULT now(),
    atendido_em TIMESTAMP,
    atendido_por BIGINT REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_chamado_mesa_aberto_tipo
    ON chamado_mesa (id_mesa, tipo)
    WHERE atendido_em IS NULL;
CREATE INDEX IF NOT EXISTS idx_chamado_mesa_fila
    ON chamado_mesa (criado_em)
    WHERE atendido_em IS NULL;

ALTER TABLE pedido ADD COLUMN IF NOT EXISTS id_cliente BIGINT;
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_pedido_cliente' AND conrelid = 'pedido'::regclass
    ) THEN
        ALTER TABLE pedido
            ADD CONSTRAINT fk_pedido_cliente
            FOREIGN KEY (id_cliente) REFERENCES clientes(id) ON DELETE SET NULL;
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_pedido_cliente ON pedido (id_cliente) WHERE id_cliente IS NOT NULL;

ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS funcionario_id BIGINT;
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_usuarios_funcionario' AND conrelid = 'usuarios'::regclass
    ) THEN
        ALTER TABLE usuarios
            ADD CONSTRAINT fk_usuarios_funcionario
            FOREIGN KEY (funcionario_id) REFERENCES funcionarios(id) ON DELETE SET NULL;
    END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS uq_usuarios_funcionario_id ON usuarios (funcionario_id);

CREATE INDEX IF NOT EXISTS idx_psh_pedido ON pedido_status_historico (id_pedido);
CREATE INDEX IF NOT EXISTS idx_psh_usuario ON pedido_status_historico (id_usuario) WHERE id_usuario IS NOT NULL;

CREATE TABLE IF NOT EXISTS estoque_movimento (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    insumo_id BIGINT NOT NULL REFERENCES insumos(id) ON DELETE CASCADE,
    id_pedido BIGINT REFERENCES pedido(id_pedido) ON DELETE SET NULL,
    tipo VARCHAR(20) NOT NULL,
    quantidade NUMERIC(12, 3) NOT NULL,
    saldo_apos NUMERIC(12, 3) NOT NULL,
    id_usuario BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
    motivo VARCHAR(255),
    criado_em TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT chk_estoque_movimento_tipo CHECK (tipo IN ('BAIXA_PEDIDO', 'AJUSTE_PEDIDO', 'AJUSTE_MANUAL'))
);
CREATE INDEX IF NOT EXISTS idx_estoque_movimento_data ON estoque_movimento (criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_estoque_movimento_pedido ON estoque_movimento (id_pedido) WHERE id_pedido IS NOT NULL;

INSERT INTO restaurante (nome, cnpj, telefone, endereco, email)
SELECT 'DataPlate Restaurante', '00.000.000/0001-00', '(11) 99999-9999', 'Rua Principal, 1', 'contato@dataplate.com'
WHERE NOT EXISTS (SELECT 1 FROM restaurante);

INSERT INTO categoria (id_restaurante, nome, descricao, ordem)
SELECT r.id_restaurante, v.nome, v.descricao, v.ordem
FROM (VALUES
    ('Sanduiches',      'Hambúrgueres e sanduíches',    1),
    ('Massas',          'Massas e pratos italianos',    2),
    ('Itens Principais','Pratos principais',            3),
    ('Saladas',         'Saladas e opções leves',       4),
    ('Sobremesas',      'Doces e sobremesas',           5),
    ('Bebidas',         'Bebidas e sucos',              6)
) AS v(nome, descricao, ordem)
CROSS JOIN (SELECT id_restaurante FROM restaurante LIMIT 1) AS r
WHERE NOT EXISTS (SELECT 1 FROM categoria WHERE nome = v.nome);

INSERT INTO mesa (id_restaurante, numero, capacidade, status)
SELECT r.id_restaurante, v.numero, 4, 'livre'
FROM generate_series(1, 15) AS v(numero)
CROSS JOIN (SELECT id_restaurante FROM restaurante LIMIT 1) AS r
WHERE NOT EXISTS (SELECT 1 FROM mesa WHERE numero = v.numero);

-- Caixa por turno (migracao 012): abertura, fechamento e conferencia da gaveta.
CREATE TABLE IF NOT EXISTS turno_caixa (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    aberto_por BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
    aberto_em TIMESTAMP NOT NULL DEFAULT now(),
    valor_inicial NUMERIC(10, 2) NOT NULL DEFAULT 0,
    fechado_por BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
    fechado_em TIMESTAMP,
    valor_contado NUMERIC(10, 2),
    total_pix NUMERIC(10, 2),
    total_debito NUMERIC(10, 2),
    total_credito NUMERIC(10, 2),
    total_dinheiro NUMERIC(10, 2),
    total_outros NUMERIC(10, 2),
    quantidade_vendas INTEGER,
    observacao VARCHAR(255),
    CONSTRAINT chk_turno_caixa_fechamento CHECK (fechado_em IS NULL OR valor_contado IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_turno_caixa_aberto ON turno_caixa ((fechado_em IS NULL)) WHERE fechado_em IS NULL;
CREATE INDEX IF NOT EXISTS idx_turno_caixa_abertura ON turno_caixa (aberto_em DESC);
CREATE INDEX IF NOT EXISTS idx_pedido_pago_em ON pedido (pago_em) WHERE pago_em IS NOT NULL;

-- Item esgotado no cardapio (migracao 017): pausa temporaria marcada pelo atendente.
ALTER TABLE produto ADD COLUMN IF NOT EXISTS esgotado BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE produto ADD COLUMN IF NOT EXISTS esgotado_motivo VARCHAR(120);
ALTER TABLE produto ADD COLUMN IF NOT EXISTS esgotado_em TIMESTAMP;
ALTER TABLE produto ADD COLUMN IF NOT EXISTS esgotado_por BIGINT REFERENCES usuarios(id) ON DELETE SET NULL;
