/**
 * @swagger
 * tags:
 *   - name: Payments
 *     description: Pagamentos via Mercado Pago
 */

/**
 * @swagger
 * /payments/callback:
 *   post:
 *     summary: Webhook do Mercado Pago (público; o pagamento é confirmado consultando o gateway)
 *     tags: [Payments]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               type:
 *                 type: string
 *                 example: payment
 *               data:
 *                 type: object
 *                 properties:
 *                   id:
 *                     type: string
 *     responses:
 *       201:
 *         description: Pagamento registrado.
 *       200:
 *         description: Notificação ignorada (outro tópico, sem id ou status não tratado).
 *       400:
 *         description: Dados do pagamento inválidos.
 *       404:
 *         description: Pagamento inexistente no gateway.
 *       500:
 *         description: Falha ao consultar o gateway ou ao persistir.
 *       503:
 *         description: MP_ACCESS_TOKEN não configurado.
 */

/**
 * @swagger
 * /payments:
 *   get:
 *     summary: Lista pagamentos (ADMIN)
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Lista de pagamentos.
 *       401:
 *         description: Não autenticado.
 *       403:
 *         description: Sem permissão.
 */

/**
 * @swagger
 * /payments/proposals/{proposalId}/link:
 *   post:
 *     summary: Reenvia o link de pagamento de um orçamento (ADMIN, MECHANIC)
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: proposalId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Link gerado e enviado por e-mail.
 *       404:
 *         description: Orçamento não encontrado.
 *       409:
 *         description: Orçamento recusado, já pago ou com ordens não finalizadas.
 *       502:
 *         description: Falha no gateway ou no envio do e-mail.
 *       503:
 *         description: Gateway de pagamento não configurado, lento ou indisponível.
 */
