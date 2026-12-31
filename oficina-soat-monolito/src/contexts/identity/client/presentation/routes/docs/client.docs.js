/**
 * @swagger
 * tags:
 *   - name: Client
 *     description: Client management operations
 */

/**
 * @swagger
 * /clients:
 *   get:
 *     summary: Get all clients
 *     description: "ADMIN only."
 *     tags: [Client]
 *     security:
 *      - bearerAuth: []
 *     responses:
 *       200:
 *         description: A list of clients
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 *       403:
 *         description: Forbidden
 */

/**
 * @swagger
 * /clients/{id}:
 *   get:
 *     summary: Get a client by ID
 *     description: "ADMIN or CLIENT. A CLIENT reads only their own record."
 *     tags: [Client]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *      - in: path
 *        name: id
 *        required: true
 *        description: The ID of the client to retrieve
 *        schema:
 *          type: string
 *     responses:
 *       200:
 *         description: A list of clients
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Not found, or owned by another client
 */

/**
 * @swagger
 * /clients:
 *   post:
 *     summary: Create a new client
 *     description: "ADMIN only. Creates a new user with role CLIENT together with the client record."
 *     tags: [Client]
 *     security:
 *      - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *               name:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       201:
 *         description: Client created successfully
 *       400:
 *         description: Bad request
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 *       403:
 *         description: Forbidden
 */

/**
 * @swagger
 * /clients/{id}:
 *   patch:
 *     summary: Update a client by ID
 *     description: "ADMIN or CLIENT. A CLIENT updates only their own record. Accepted fields: phone, document, documentType and address. Other fields are ignored."
 *     tags: [Client]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *      - in: path
 *        name: id
 *        required: true
 *        description: The ID of the client to update
 *        schema:
 *          type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *               name:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       201:
 *         description: Client created successfully
 *       400:
 *         description: Bad request
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Not found, or owned by another client
 */

/**
 * @swagger
 * /clients/{id}:
 *   delete:
 *     summary: Delete a client by ID
 *     description: "ADMIN or CLIENT. A CLIENT deletes only their own record."
 *     tags: [Client]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *      - in: path
 *        name: id
 *        required: true
 *        description: The ID of the client to delete
 *        schema:
 *          type: string
 *     responses:
 *       204:
 *         description: Client deleted successfully
 *       400:
 *         description: Bad request
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Not found, or owned by another client
 */

/**
 * @swagger
 * /clients/{id}/restore:
 *   patch:
 *     summary: Restore a deleted Client by ID
 *     description: "ADMIN only."
 *     tags: [Client]
 *     security:
 *      - bearerAuth: []
 *     parameters:
 *      - in: path
 *        name: id
 *        required: true
 *        description: The ID of the client to delete
 *        schema:
 *          type: string
 *     responses:
 *       204:
 *         description: Client restored successfully
 *       400:
 *         description: Bad request
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 *       403:
 *         description: Forbidden
 */

/**
 * @swagger
 * /clients/findByDocument:
 *   post:
 *     summary: Find a client by document
 *     description: "ADMIN or CLIENT. A CLIENT finds only their own record."
 *     tags: [Client]
 *     security:
 *      - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               document:
 *                 type: string
 *     responses:
 *       200:
 *         description: Client found
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Not found, or owned by another client
 */

/**
 * @swagger
 * /clients/me:
 *   get:
 *     summary: Get the client profile of the authenticated user
 *     tags: [Clients]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Client profile.
 *       404:
 *         description: The user has no client profile.
 *   post:
 *     summary: Create the client profile of the authenticated user
 *     tags: [Clients]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               document:
 *                 type: string
 *               phone:
 *                 type: string
 *               address:
 *                 type: object
 *     responses:
 *       201:
 *         description: Profile created.
 *       400:
 *         description: Invalid data or profile already exists.
 */
