"""Colunas das listas de cadastro: pedidos e gasto do cliente, endereco do fornecedor e ultimo acesso do usuario."""
import unittest
from datetime import datetime, timedelta
from uuid import uuid4

from apoio import TesteComBanco

from app.models import Role
from app.routers.auth import router as auth_router
from app.routers.clientes import router as clientes_router
from app.routers.fornecedores import router as fornecedores_router
from app.routers.usuarios import router as usuarios_router
from app.security import get_usuario_atual

SENHA = "senha-do-teste-1"


class ListaClientesTest(TesteComBanco):
    routers = (clientes_router,)

    def test_lista_traz_pedidos_e_gasto_sem_os_cancelados(self):
        cliente = self.criar_cliente()
        sem_pedidos = self.criar_cliente()
        prato = self.criar_produto()
        agora = datetime.now()
        self.criar_pedido([(prato, 2, 30)], status=4, data_hora=agora - timedelta(days=3), cliente=cliente)
        self.criar_pedido([(prato, 1, 25)], status=1, data_hora=agora, cliente=cliente)
        self.criar_pedido([(prato, 4, 50)], status=5, data_hora=agora, cliente=cliente)
        # Pedido de outro cliente nao entra.
        self.criar_pedido([(prato, 3, 40)], status=4, data_hora=agora, cliente=self.criar_cliente())

        resposta = self.client.get("/api/clientes")
        self.assertEqual(resposta.status_code, 200, resposta.text)
        por_id = {item["id"]: item for item in resposta.json()}
        self.assertEqual(por_id[cliente.id]["totalPedidos"], 2)
        self.assertEqual(por_id[cliente.id]["totalGasto"], 85)
        self.assertEqual(por_id[sem_pedidos.id]["totalPedidos"], 0)
        self.assertEqual(por_id[sem_pedidos.id]["totalGasto"], 0)


class EnderecoFornecedorTest(TesteComBanco):
    routers = (fornecedores_router,)

    def corpo(self, **mudancas):
        digitos = f"{uuid4().int % 10**14:014d}"
        corpo = {
            "razaoSocial": "Hortifruti Bom Preço Ltda",
            "cnpj": f"{digitos[:2]}.{digitos[2:5]}.{digitos[5:8]}/{digitos[8:12]}-{digitos[12:]}",
            "especialidade": "Hortifruti",
            "telefone": "(11) 3333-4444",
            "email": "vendas@bompreco.com.br",
            "cep": "04015-011",
            "endereco": "Rua Joaquim Távora, 418",
            "complemento": "Galpão 2",
            "bairro": "Vila Mariana",
            "cidade": "São Paulo",
            "uf": "sp",
        }
        corpo.update(mudancas)
        return corpo

    def test_grava_devolve_e_atualiza_o_endereco(self):
        criado = self.client.post("/api/fornecedores", json=self.corpo())
        self.assertEqual(criado.status_code, 201, criado.text)
        fornecedor = criado.json()
        self.assertEqual(fornecedor["cidade"], "São Paulo")
        self.assertEqual(fornecedor["uf"], "SP")
        self.assertEqual(fornecedor["bairro"], "Vila Mariana")
        self.assertEqual(fornecedor["cep"], "04015-011")

        lista = {item["id"]: item for item in self.client.get("/api/fornecedores").json()}
        self.assertEqual(lista[fornecedor["id"]]["endereco"], "Rua Joaquim Távora, 418")
        self.assertEqual(lista[fornecedor["id"]]["complemento"], "Galpão 2")

        corpo = self.corpo(cnpj=fornecedor["cnpj"], cidade="Guarulhos", complemento="  ")
        atualizado = self.client.put(f"/api/fornecedores/{fornecedor['id']}", json=corpo)
        self.assertEqual(atualizado.status_code, 200, atualizado.text)
        self.assertEqual(atualizado.json()["cidade"], "Guarulhos")
        self.assertIsNone(atualizado.json()["complemento"])

    def test_endereco_continua_opcional(self):
        corpo = self.corpo()
        for campo in ("cep", "endereco", "complemento", "bairro", "cidade", "uf"):
            corpo.pop(campo)
        criado = self.client.post("/api/fornecedores", json=corpo)
        self.assertEqual(criado.status_code, 201, criado.text)
        self.assertIsNone(criado.json()["cidade"])
        self.assertIsNone(criado.json()["uf"])


class UltimoAcessoTest(TesteComBanco):
    routers = (auth_router, usuarios_router)

    def setUp(self):
        super().setUp()
        # O gerente so lista os perfis operacionais.
        self.conta = self.criar_usuario(role=Role.FUNCIONARIO, senha=SENHA)
        self.db.commit()
        self.usuario.id = self.conta.id

    def usuario_da_lista(self):
        resposta = self.client.get("/api/usuarios")
        self.assertEqual(resposta.status_code, 200, resposta.text)
        return next(item for item in resposta.json() if item["id"] == self.conta.id)

    def test_login_registra_o_ultimo_acesso(self):
        self.assertIsNone(self.usuario_da_lista()["ultimoAcesso"])
        antes = datetime.now().replace(microsecond=0)

        self.client.app.dependency_overrides.pop(get_usuario_atual)
        resposta = self.client.post("/api/auth/login", json={"cpf": self.conta.cpf, "senha": SENHA})
        self.assertEqual(resposta.status_code, 200, resposta.text)
        self.client.app.dependency_overrides[get_usuario_atual] = lambda: self.usuario

        acesso = datetime.fromisoformat(self.usuario_da_lista()["ultimoAcesso"])
        self.assertGreaterEqual(acesso, antes)
        self.assertLessEqual(acesso, datetime.now())

    def test_senha_errada_nao_registra_acesso(self):
        self.client.app.dependency_overrides.pop(get_usuario_atual)
        resposta = self.client.post("/api/auth/login", json={"cpf": self.conta.cpf, "senha": "senha-errada-1"})
        self.assertEqual(resposta.status_code, 401)
        self.client.app.dependency_overrides[get_usuario_atual] = lambda: self.usuario
        self.assertIsNone(self.usuario_da_lista()["ultimoAcesso"])


if __name__ == "__main__":
    unittest.main()
