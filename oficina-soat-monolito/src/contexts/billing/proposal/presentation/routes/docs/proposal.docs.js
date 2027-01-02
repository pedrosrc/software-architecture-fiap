/**
 * @swagger
 * tags:
 *   - name: Proposals
 *     description: Proposals management operations
 */

/**
 * @swagger
 * /proposals:
 *   post:
 *     summary: Create a new proposal
 *     tags: [Proposals]
 *     security:
 *      - bearerAuth: []
 *     requestBody:
 *      required: true
 *      content:
 *       application/json:
 *         schema:
 *           type: object
 *           properties:
 *             title:
 *               type: string
 *             description:
 *               type: string
 *             clientId:
 *              type: string
 *             serviceOrders:
 *               type: array
 *               items:
 *                 type: string
 *         example:
 *           title: "Title for Proposal 1"
 *           description: "Description for Proposal 1"
 *           clientId: "Client 1"
 *           services: ["Service Order 1", "Service Order 2"]
 *     responses:
 *       201:
 *         description: Proposal created successfully.
 *       400:
 *         description: Invalid data - Bad Request.
 *       500:
 *         description: Internal server error.
 */

/**
 * @swagger
 * /proposals:
 *   get:
 *     summary: Get all proposals
 *     tags: [Proposals]
 *     security:
 *      - bearerAuth: []
 *     responses:
 *       200:
 *         description: A list of proposals
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

/**
 * @swagger
 * /proposals/{id}:
 *   get:
 *     summary: Get a proposal by ID
 *     description: "A CLIENT reads only their own proposals."
 *     tags: [Proposals]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the proposal to retrieve
 *         schema:
 *           type: string
 *
 *     responses:
 *       200:
 *         description: A services object
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 *       404:
 *         description: Not found, or owned by another client
 */

/**
 * @swagger
 * /proposals/{id}:
 *   patch:
 *     summary: Update a proposal by ID
 *     description: "Only pending proposals. status, totalAmount and clientId are rejected; totalAmount is derived from the service orders."
 *     tags: [Proposals]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the proposal to retrieve
 *         schema:
 *           type: string
 *     requestBody:
 *      required: true
 *      content:
 *       application/json:
 *         schema:
 *           type: object
 *           properties:
 *             title:
 *               type: string
 *             description:
 *               type: string
 *             serviceOrders:
 *               type: array
 *               items:
 *                 type: string
 *         example:
 *           title: "Updated title"
 *           description: "Updated description"
 *           serviceOrders: ["Updated Service Order 1", "Updated Service Order 2"]
 *     responses:
 *       200:
 *         description: A proposal object
 *       400:
 *         description: Invalid data or proposal already decided
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

/**
 * @swagger
 * /proposals/{id}/updateStatus:
 *   patch:
 *     summary: Update status of a proposal
 *     description: >
 *       Decisão única. ACCEPTED move as ordens vinculadas não finalizadas para IN_PROGRESS;
 *       REFUSED devolve o estoque reservado e as cancela, na mesma transação.
 *       Com ordem já finalizada, só ACCEPTED é permitido e o status dela não muda.
 *     tags: [Proposals]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the proposal to retrieve
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *        application/json:
 *          schema:
 *            type: object
 *            properties:
 *              status:
 *                type: string
 *                enum: [ACCEPTED, REFUSED]
 *              observation:
 *                type: string
 *          example:
 *            status: "ACCEPTED"
 *     responses:
 *       200:
 *         description: Updated proposal object
 *       400:
 *         description: Decisão inválida ou orçamento já decidido.
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */
/**
 * @swagger
 * /proposals/{id}/decision:
 *   post:
 *     summary: Client decision on the own proposal
 *     description: >
 *       Decisão única do cliente dono do orçamento, aceita somente com todas as ordens aguardando aprovação.
 *       O total e as ordens enviados precisam ser os atuais, senão nada é alterado (409).
 *     tags: [Proposals]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *        application/json:
 *          schema:
 *            type: object
 *            required: [status, total, orders]
 *            properties:
 *              status:
 *                type: string
 *                enum: [ACCEPTED, REFUSED]
 *              reason:
 *                type: string
 *                nullable: true
 *              total:
 *                type: number
 *              orders:
 *                type: array
 *                items:
 *                  type: object
 *                  properties:
 *                    id:
 *                      type: string
 *                    serviceIds:
 *                      type: array
 *                      items:
 *                        type: string
 *     responses:
 *       204:
 *         description: Decision recorded
 *       400:
 *         description: Invalid decision
 *       403:
 *         description: Only the client can use this route
 *       404:
 *         description: Proposal not found for this client
 *       409:
 *         description: Proposal changed or no longer awaiting a decision
 */
