/**
 * @swagger
 * tags:
 *   - name: Service Orders
 *     description: Service order management operations
 */

/**
 * @swagger
 * /service-orders:
 *   post:
 *     summary: Create a new service order
 *     tags: [Service Orders]
 *     security:
 *      - bearerAuth: []
 *     requestBody:
 *      required: true
 *      content:
 *       application/json:
 *         schema:
 *           type: object
 *           properties:
 *             description:
 *               type: string
 *             vehicleId:
 *               type: string
 *             createProposal:
 *               type: boolean
 *             services:
 *               type: array
 *               items:
 *                 type: string
 *         example:
 *           description: "Description for Service Order 1"
 *           createProposal: True
 *           vehicleId: "Vehicle 1"
 *           services: ["Service 1", "Service 2"]
 *     responses:
 *       201:
 *         description: Service created successfully.
 *       400:
 *         description: Invalid data - Bad Request.
 *       500:
 *         description: Internal server error.
 */

/**
 * @swagger
 * /service-orders:
 *   get:
 *     summary: Get all service orders
 *     tags: [Service Orders]
 *     security:
 *      - bearerAuth: []
 *     responses:
 *       200:
 *         description: A list of service orders
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

/**
 * @swagger
 * /service-orders/{id}:
 *   get:
 *     summary: Get a service order by ID
 *     tags: [Service Orders]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the service to retrieve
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
 */

/**
 * @swagger
 * /service-orders/{id}:
 *   patch:
 *     summary: Update a service order by ID
 *     tags: [Service Orders]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the service to retrieve
 *         schema:
 *           type: string
 *     requestBody:
 *      required: true
 *      content:
 *       application/json:
 *         schema:
 *           type: object
 *           properties:
 *             description:
 *               type: string
 *             vehicleId:
 *               type: string
 *             services:
 *               type: array
 *               items:
 *                 type: string
 *         example:
 *           description: "Updated description"
 *           vehicleId: "Updated Vehicle ID"
 *           services: ["Updated Service 1", "Updated Service 2"]
 *     responses:
 *       200:
 *         description: A service object
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

/**
 * @swagger
 * /service-orders/{id}:
 *   delete:
 *     summary: Delete a service order by ID
 *     tags: [Service Orders]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the service to retrieve
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Service deleted successfully
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

/**
 * @swagger
 * /service-orders/{id}/restore:
 *   patch:
 *     summary: Restore a deleted service order by ID
 *     description: Recusada com 400 se o orçamento da ordem já foi aceito ou recusado.
 *     tags: [Service Orders]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the service to retrieve
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Restored service object
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

/**
 * @swagger
 * /service-orders/{id}/setMechanic:
 *   patch:
 *     summary: Set a mechanic for a service order by ID
 *     tags: [Service Orders]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the service to retrieve
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *        application/json:
 *          schema:
 *            type: object
 *            properties:
 *              mechanicId:
 *                type: string
 *          example:
 *            mechanicId: "12345"
 *     responses:
 *       200:
 *         description: Updated service object
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

/**
 * @swagger
 * /service-orders/{id}/defineStatus:
 *   put:
 *     summary: Define the status for a service order by ID
 *     description: >
 *       WAITING_APPROVAL reserva o estoque e gera (ou reaproveita) o orçamento na mesma transação.
 *       FINISHED baixa o estoque caso não tenha sido reservado e, após o commit, dispara o link de pagamento.
 *       CANCELLED devolve o estoque reservado. FINISHED só avança para DELIVERED; DELIVERED e CANCELLED são terminais.
 *       OS com orçamento só vai para IN_PROGRESS, FINISHED ou DELIVERED com o orçamento ACCEPTED.
 *     tags: [Service Orders]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The ID of the service to retrieve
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
 *          example:
 *            status: "IN_PROGRESS"
 *     responses:
 *       200:
 *         description: Updated service object
 *       400:
 *         description: Transição inválida ou estoque insuficiente.
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

/**
 * @swagger
 * /service-orders/full:
 *   post:
 *     summary: Create client, vehicle and service order in one transaction
 *     description: "ADMIN or MECHANIC. Nothing is persisted if any step fails."
 *     tags: [Service Orders]
 *     security:
 *      - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [client, vehicle, serviceIds, description]
 *             properties:
 *               description:
 *                 type: string
 *               mechanicId:
 *                 type: string
 *               serviceIds:
 *                 type: array
 *                 items:
 *                   type: string
 *               client:
 *                 type: object
 *                 properties:
 *                   phone:
 *                     type: string
 *                   document:
 *                     type: string
 *                   documentType:
 *                     type: string
 *                     enum: [CPF, CNPJ]
 *                   user:
 *                     type: object
 *                     properties:
 *                       name:
 *                         type: string
 *                       email:
 *                         type: string
 *                       password:
 *                         type: string
 *                   address:
 *                     type: object
 *                     properties:
 *                       street:
 *                         type: string
 *                       number:
 *                         type: string
 *                       neighborhood:
 *                         type: string
 *                       city:
 *                         type: string
 *                       state:
 *                         type: string
 *                       zipCode:
 *                         type: string
 *                       country:
 *                         type: string
 *               vehicle:
 *                 type: object
 *                 properties:
 *                   make:
 *                     type: string
 *                   model:
 *                     type: string
 *                   year:
 *                     type: integer
 *                   vin:
 *                     type: string
 *                   licensePlate:
 *                     type: string
 *     responses:
 *       201:
 *         description: Service order created
 *       400:
 *         description: Invalid data
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */

/**
 * @swagger
 * /service-orders/details/average_execution:
 *   get:
 *     summary: Average execution time of the service orders finished in the last 30 days
 *     description: "ADMIN only."
 *     tags: [Service Orders]
 *     security:
 *      - bearerAuth: []
 *     responses:
 *       200:
 *         description: Text with the average in hours, or 0 when there is no finished order
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 */

/**
 * @swagger
 * /service-orders/client/{clientId}:
 *   get:
 *     summary: List the service orders of a client
 *     description: "ADMIN, MECHANIC or CLIENT. A CLIENT lists only their own service orders."
 *     tags: [Service Orders]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *      - in: path
 *        name: clientId
 *        required: true
 *        schema:
 *          type: string
 *     responses:
 *       200:
 *         description: Service orders of the client
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Not found, or owned by another client
 */
