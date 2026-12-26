/**
 * @swagger
 * tags:
 *   - name: Health
 *     description: Liveness e readiness
 */

/**
 * @swagger
 * /health/live:
 *   get:
 *     summary: Processo em execução
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: OK
 */

/**
 * @swagger
 * /health/ready:
 *   get:
 *     summary: Banco de dados acessível
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Pronto
 *       503:
 *         description: Banco indisponível
 */
