/**
 * @swagger
 * tags:
 *   - name: Authentication
 *     description: Register and login operations
 */

/**
 * @swagger
 * /auth/register:
 *   post:
 *     summary: Register a new user
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *               name: 
 *                 type: string
 *               role:
 *                 type: string
 *                 enum: [CLIENT]
 *     responses:
 *       201:
 *         description: User registered successfully.
 *       403:
 *         description: Self registration is restricted to the CLIENT role.
 *       400:
 *         description: Invalid data - Bad Request.
 *       409:
 *         description: Email already in use.
 *       500:
 *         description: Internal server error.
*/

/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Login a user
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               identifier:
 *                 type: string
 *                 description: CPF (with or without punctuation) or e-mail.
 *               email:
 *                 type: string
 *                 deprecated: true
 *                 description: Former name of identifier.
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: User logged in successfully.
 *       400:
 *         description: Invalid data - Bad Request.
 *       401:
 *         description: Invalid credentials.
 *       403:
 *         description: Inactive user.
 *       429:
 *         description: Too many attempts; see the Retry-After header.
 *       500:
 *         description: Internal server error.
*/

/**
 * @swagger
 * /auth/refresh:
 *   post:
 *     summary: Refresh access token
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               refresh_token:
 *                 type: string
 *     responses:
 *       201:
 *         description: Token refreshed successfully.
 *       400:
 *         description: Refresh token is required.
 *       401:
 *         description: Invalid or expired refresh token.
 *       500:
 *         description: Internal server error.
*/
/**
 * @swagger
 * /auth/cpf:
 *   post:
 *     summary: Autenticação de cliente por CPF
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [cpf]
 *             properties:
 *               cpf:
 *                 type: string
 *     responses:
 *       200:
 *         description: Token de acesso com validade de 1 hora.
 *       400:
 *         description: CPF inválido ou cliente não encontrado.
 *       403:
 *         description: Cliente inativo.
 */
