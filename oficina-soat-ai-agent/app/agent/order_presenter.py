ORDER_STATUS = {
    "RECEIVED": "recebida: o veículo aguarda o diagnóstico",
    "IN_DIAGNOSIS": "em diagnóstico: a oficina está avaliando o veículo",
    "WAITING_APPROVAL": "aguardando a aprovação do orçamento: o serviço só começa depois dela",
    "IN_PROGRESS": "em execução: o serviço está sendo feito",
    "FINISHED": "finalizada: o serviço terminou e o veículo aguarda a retirada",
    "DELIVERED": "entregue: o veículo já foi retirado",
    "CANCELLED": "cancelada",
}
BUDGET_STATUS = {"PENDING": "aguardando decisão", "ACCEPTED": "aprovado", "REFUSED": "recusado"}
PAYMENT_STATUS = {"PENDING": "pagamento pendente", "APPROVED": "pago", "REJECTED": "pagamento recusado"}


def money(value: float) -> str:
    return f"R$ {value:,.2f}".translate(str.maketrans(",.", ".,"))


def _budget(budget: dict | None) -> dict | None:
    if budget is None:
        return None
    described = {"situacao": BUDGET_STATUS.get(budget["status"], budget["status"]), "total": money(budget["total"])}
    if budget["orderCount"] > 1:
        described["observacao"] = f"o total é de um orçamento com {budget['orderCount']} ordens de serviço"
    if budget["paymentStatus"]:
        described["pagamento"] = PAYMENT_STATUS.get(budget["paymentStatus"], budget["paymentStatus"])
    return described


def present_order(order: dict) -> dict:
    described = {
        "id": order["id"],
        "veiculo": "{make} {model}, placa {licensePlate}".format(**order["vehicle"]),
        "pedido": order["description"],
        "aberta_em": order["openedAt"],
        "situacao": ORDER_STATUS.get(order["status"], order["status"]),
        "servicos": order["services"],
        "orcamento": _budget(order["budget"]),
    }
    if "history" in order:
        described["historico"] = [
            {"quando": step["at"], "etapa": ORDER_STATUS.get(step["status"], step["status"]).split(":")[0]}
            for step in order["history"]
        ]
    return described


def present_budget(budget: dict) -> dict:
    return {
        "id": budget["id"],
        "situacao": BUDGET_STATUS.get(budget["status"], budget["status"]),
        "total": money(budget["total"]),
        "pode_decidir_agora": budget["awaitingDecision"],
        "itens": [
            {
                "veiculo": "{make} {model}, placa {licensePlate}".format(**order["vehicle"]),
                "pedido": order["description"],
                "servicos": order["services"],
            }
            for order in budget["orders"]
        ],
    }
