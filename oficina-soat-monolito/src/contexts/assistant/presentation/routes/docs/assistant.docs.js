/**
 * @swagger
 * tags:
 *   - name: Assistant
 *     description: Client chat with the AI agent. Routes under /assistant/tools accept only the delegated token.
 */

/**
 * @swagger
 * /assistant/chat:
 *   post:
 *     summary: Send a message to the assistant
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [message]
 *             properties:
 *               message:
 *                 type: string
 *               conversationId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Reply and actions awaiting confirmation.
 *       429:
 *         description: Too many messages.
 *       503:
 *         description: Agent unavailable.
 */

/**
 * @swagger
 * /assistant/actions/{id}/confirm:
 *   post:
 *     summary: Confirm a proposed action
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Executed. Repeating is harmless.
 *       404:
 *         description: Not found.
 *       409:
 *         description: No longer possible.
 *       410:
 *         description: Expired.
 */

/**
 * @swagger
 * /assistant/actions/{id}/discard:
 *   post:
 *     summary: Discard a proposed action
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Discarded.
 *       404:
 *         description: Not found.
 *       409:
 *         description: Already decided.
 */

/**
 * @swagger
 * /assistant/tools/appointments:
 *   get:
 *     summary: Appointments of the delegating client
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Appointments.
 *       401:
 *         description: Not a delegated token.
 */

/**
 * @swagger
 * /assistant/tools/appointments/{id}/cancellation:
 *   post:
 *     summary: Propose a cancellation, without executing it
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       201:
 *         description: Action awaiting confirmation.
 *       404:
 *         description: Not found.
 *       409:
 *         description: Not cancellable.
 */

/**
 * @swagger
 * /assistant/tools/vehicles:
 *   get:
 *     summary: Vehicles of the delegating client
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Vehicles.
 *   post:
 *     summary: Propose a new vehicle, without creating it
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Action awaiting confirmation.
 *       400:
 *         description: Invalid data.
 */

/**
 * @swagger
 * /assistant/tools/vehicles/{id}/changes:
 *   post:
 *     summary: Propose changes to a vehicle, without applying them
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       201:
 *         description: Action awaiting confirmation.
 *       400:
 *         description: Invalid data.
 *       404:
 *         description: Not found.
 */

/**
 * @swagger
 * /assistant/tools/vehicles/{id}/removal:
 *   post:
 *     summary: Propose removing a vehicle, without removing it
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       201:
 *         description: Action awaiting confirmation.
 *       400:
 *         description: Vehicle has an open service order.
 *       404:
 *         description: Not found.
 */

/**
 * @swagger
 * /assistant/tools/orders:
 *   get:
 *     summary: Service orders of the delegating client, without internal data
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Orders.
 */

/**
 * @swagger
 * /assistant/tools/orders/{id}:
 *   get:
 *     summary: One service order with its status history
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Orders.
 *       404:
 *         description: Not found.
 */

/**
 * @swagger
 * /assistant/tools/budgets:
 *   get:
 *     summary: Budgets of the delegating client, with vehicles and services
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Budgets.
 */

/**
 * @swagger
 * /assistant/tools/budgets/{id}/approval:
 *   post:
 *     summary: Propose approving a budget, without approving it
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       201:
 *         description: Action awaiting confirmation.
 *       404:
 *         description: Not found.
 *       409:
 *         description: Not awaiting a decision.
 */

/**
 * @swagger
 * /assistant/tools/budgets/{id}/refusal:
 *   post:
 *     summary: Propose refusing a budget, without refusing it
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       201:
 *         description: Action awaiting confirmation.
 *       404:
 *         description: Not found.
 *       409:
 *         description: Not awaiting a decision.
 */

/**
 * @swagger
 * /assistant/tools/profile:
 *   get:
 *     summary: Profile of the delegating client, with the document masked
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Profile.
 */

/**
 * @swagger
 * /assistant/tools/profile/changes:
 *   post:
 *     summary: Propose changes to name, phone or address
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Action awaiting confirmation.
 *       400:
 *         description: Invalid data.
 */

/**
 * @swagger
 * /assistant/tools/profile/email:
 *   post:
 *     summary: Propose an e-mail change, confirmed with the password
 *     tags: [Assistant]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Action awaiting confirmation.
 *       400:
 *         description: Invalid data.
 */

/**
 * @swagger
 * /auth/email/confirm:
 *   post:
 *     summary: Confirm an e-mail change with the token sent to the new address
 *     tags: [Assistant]
 *     responses:
 *       204:
 *         description: E-mail changed.
 *       400:
 *         description: Invalid or expired link.
 */
