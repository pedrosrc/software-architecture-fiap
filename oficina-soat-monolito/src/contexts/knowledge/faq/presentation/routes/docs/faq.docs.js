/**
 * @swagger
 * tags:
 *   - name: FAQs
 *     description: Knowledge base used by the AI assistant
 */

/**
 * @swagger
 * /faqs:
 *   post:
 *     summary: Create a FAQ or register a pending question
 *     tags: [FAQs]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [question]
 *             properties:
 *               question:
 *                 type: string
 *                 example: "Qual o horário de funcionamento?"
 *               answer:
 *                 type: string
 *                 nullable: true
 *                 example: "De segunda a sexta, das 8h às 18h."
 *     responses:
 *       201:
 *         description: FAQ created; PENDING without answer, ANSWERED with one. Carries indexed=false when the assistant could not be updated
 *       400:
 *         description: Invalid data
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Insufficient permissions
 */

/**
 * @swagger
 * /faqs:
 *   get:
 *     summary: List FAQs, oldest first
 *     tags: [FAQs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         required: false
 *         schema:
 *           type: string
 *           enum: [PENDING, ANSWERED]
 *     responses:
 *       200:
 *         description: A list of FAQs
 *       400:
 *         description: Invalid status filter
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Insufficient permissions
 */

/**
 * @swagger
 * /faqs/{id}:
 *   get:
 *     summary: Get a FAQ by ID
 *     tags: [FAQs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: A FAQ object
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Insufficient permissions
 *       404:
 *         description: FAQ not found
 */

/**
 * @swagger
 * /faqs/{id}:
 *   patch:
 *     summary: Update the question or the answer of a FAQ
 *     tags: [FAQs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               question:
 *                 type: string
 *                 example: "Qual o horário de funcionamento?"
 *               answer:
 *                 type: string
 *                 nullable: true
 *                 example: "De segunda a sexta, das 8h às 18h."
 *     responses:
 *       200:
 *         description: Updated FAQ
 *       400:
 *         description: Invalid data or FAQ not found
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Insufficient permissions
 */

/**
 * @swagger
 * /faqs/{id}:
 *   delete:
 *     summary: Delete a FAQ
 *     tags: [FAQs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       204:
 *         description: FAQ deleted
 *       400:
 *         description: FAQ not found
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Insufficient permissions
 */
