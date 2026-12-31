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
 *               document:
 *                 type: string
 *                 description: CPF. Sent with phone to also create the client profile.
 *               phone:
 *                 type: string
 *               address:
 *                 type: object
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

/**
 * @swagger
 * /auth/password/forgot:
 *   post:
 *     summary: Request a password reset link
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
 *                 description: CPF or e-mail.
 *     responses:
 *       202:
 *         description: Same answer whether or not the account exists.
 *       400:
 *         description: Invalid identifier.
 *       429:
 *         description: Too many requests.
 */

/**
 * @swagger
 * /auth/password/reset:
 *   post:
 *     summary: Set a new password with a reset token
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               token:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       204:
 *         description: Password changed.
 *       400:
 *         description: Invalid or expired link, or invalid password.
 */

/**
 * @swagger
 * /auth/password/change:
 *   post:
 *     summary: Change the password of the authenticated user
 *     tags: [Authentication]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               currentPassword:
 *                 type: string
 *               newPassword:
 *                 type: string
 *     responses:
 *       200:
 *         description: New access and refresh tokens.
 *       400:
 *         description: Wrong current password or invalid new password.
 *       429:
 *         description: Too many attempts.
 */
