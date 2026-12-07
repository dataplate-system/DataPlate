-- Deixa os dados do banco local "no dia de hoje" para a apresentacao.
-- Pode rodar quantas vezes quiser: avanca as datas em dias inteiros (mantem almoco e jantar),
-- coloca os pedidos em andamento e os chamados abertos a poucos minutos de agora
-- e manda para o futuro as reservas que ja passaram.
BEGIN;

CREATE TEMP TABLE ref ON COMMIT DROP AS
SELECT now() AT TIME ZONE 'America/Sao_Paulo' AS agora,
       (SELECT max(data_hora) FROM pedido WHERE id_status IN (1, 2, 3, 6)) AS ativo_max;

CREATE TEMP TABLE d ON COMMIT DROP AS
SELECT agora, ativo_max, (agora::date - ativo_max::date) * interval '1 day' AS dias FROM ref;

-- 1. Tudo anda o mesmo numero de dias
UPDATE pedido SET data_hora = data_hora + (SELECT dias FROM d), atualizado_em = atualizado_em + (SELECT dias FROM d),
                  pago_em = pago_em + (SELECT dias FROM d);
UPDATE pedido_status_historico SET registrado_em = registrado_em + (SELECT dias FROM d);
UPDATE pedido_avaliacao SET avaliado_em = avaliado_em + (SELECT dias FROM d);
UPDATE estoque_movimento SET criado_em = criado_em + (SELECT dias FROM d);
UPDATE chamado_mesa SET criado_em = criado_em + (SELECT dias FROM d), atendido_em = atendido_em + (SELECT dias FROM d);
UPDATE turno_caixa SET aberto_em = aberto_em + (SELECT dias FROM d), fechado_em = fechado_em + (SELECT dias FROM d);
UPDATE mesa SET reserva_data_hora = reserva_data_hora + (SELECT dias FROM d) WHERE reserva_data_hora IS NOT NULL;
UPDATE produto SET esgotado_em = esgotado_em + (SELECT dias FROM d) WHERE esgotado_em IS NOT NULL;
UPDATE usuarios SET ultimo_acesso = least(ultimo_acesso + (SELECT dias FROM d), (SELECT agora FROM d) - interval '5 minutes')
 WHERE ultimo_acesso IS NOT NULL;

-- 2. Pedidos em andamento e chamados abertos: o mais recente fica 3 minutos antes de agora
CREATE TEMP TABLE a ON COMMIT DROP AS
SELECT (agora - interval '3 minutes') - (ativo_max + dias) AS delta FROM d;
CREATE TEMP TABLE ativos ON COMMIT DROP AS SELECT id_pedido FROM pedido WHERE id_status IN (1, 2, 3, 6);
UPDATE pedido SET data_hora = data_hora + (SELECT delta FROM a), atualizado_em = atualizado_em + (SELECT delta FROM a),
                  pago_em = pago_em + (SELECT delta FROM a)
 WHERE id_pedido IN (SELECT id_pedido FROM ativos);
UPDATE pedido_status_historico SET registrado_em = registrado_em + (SELECT delta FROM a)
 WHERE id_pedido IN (SELECT id_pedido FROM ativos);
UPDATE estoque_movimento SET criado_em = criado_em + (SELECT delta FROM a)
 WHERE id_pedido IN (SELECT id_pedido FROM ativos);
UPDATE chamado_mesa SET criado_em = criado_em + (SELECT delta FROM a) WHERE atendido_em IS NULL;

-- 3. Pedidos ja finalizados que cairam depois de agora voltam uma semana
CREATE TEMP TABLE futuros ON COMMIT DROP AS
SELECT id_pedido FROM pedido
 WHERE id_status NOT IN (1, 2, 3, 6)
   AND greatest(data_hora, coalesce(pago_em, data_hora), atualizado_em) > (SELECT agora FROM d) - interval '5 minutes';
UPDATE pedido SET data_hora = data_hora - interval '7 days', atualizado_em = atualizado_em - interval '7 days',
                  pago_em = pago_em - interval '7 days'
 WHERE id_pedido IN (SELECT id_pedido FROM futuros);
UPDATE pedido_status_historico SET registrado_em = registrado_em - interval '7 days' WHERE id_pedido IN (SELECT id_pedido FROM futuros);
UPDATE pedido_avaliacao SET avaliado_em = avaliado_em - interval '7 days' WHERE id_pedido IN (SELECT id_pedido FROM futuros);
UPDATE estoque_movimento SET criado_em = criado_em - interval '7 days' WHERE id_pedido IN (SELECT id_pedido FROM futuros);
UPDATE pedido_avaliacao SET avaliado_em = (SELECT agora FROM d) - interval '10 minutes' WHERE avaliado_em > (SELECT agora FROM d);
UPDATE chamado_mesa SET criado_em = criado_em - interval '7 days', atendido_em = atendido_em - interval '7 days'
 WHERE atendido_em IS NOT NULL AND atendido_em > (SELECT agora FROM d);
UPDATE estoque_movimento SET criado_em = criado_em - interval '1 day'
 WHERE id_pedido IS NULL AND criado_em > (SELECT agora FROM d);
UPDATE turno_caixa SET aberto_em = least(aberto_em, (SELECT agora FROM d) - interval '2 hours') WHERE fechado_em IS NULL;
UPDATE produto SET esgotado_em = (SELECT agora FROM d) - interval '1 hour' WHERE esgotado_em > (SELECT agora FROM d);

-- 4. Reservas sempre depois de agora
UPDATE mesa SET reserva_data_hora = reserva_data_hora
       + ceil(greatest(0, extract(epoch FROM ((SELECT agora FROM d) + interval '15 minutes' - reserva_data_hora))) / 86400)::int * interval '1 day'
 WHERE reserva_data_hora IS NOT NULL;

SELECT 'datas avancadas em ' || (SELECT extract(day FROM dias) FROM d) || ' dia(s); pedido ativo mais recente: '
       || to_char((SELECT max(data_hora) FROM pedido WHERE id_status IN (1, 2, 3, 6)), 'DD/MM HH24:MI') AS resultado;
COMMIT;
