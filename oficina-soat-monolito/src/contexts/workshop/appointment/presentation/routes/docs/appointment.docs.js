/**
 * @swagger
 * tags:
 *   - name: Appointments
 *     description: Scheduling of workshop visits
 */

/**
 * @swagger
 * /appointments/services:
 *   get:
 *     summary: Services that can be scheduled
 *     tags: [Appointments]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Active services.
 */

/**
 * @swagger
 * /appointments/availability:
 *   get:
 *     summary: Free slots of a day
 *     tags: [Appointments]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: date
 *         required: true
 *         schema:
 *           type: string
 *         description: Day as YYYY-MM-DD, in the workshop time zone.
 *     responses:
 *       200:
 *         description: Slots with available places.
 *       400:
 *         description: Invalid date.
 */

/**
 * @swagger
 * /appointments:
 *   get:
 *     summary: List appointments; a CLIENT sees only their own
 *     tags: [Appointments]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         required: false
 *         schema:
 *           type: string
 *         description: REQUESTED, CONFIRMED, COMPLETED or CANCELLED.
 *       - in: query
 *         name: date
 *         required: false
 *         schema:
 *           type: string
 *         description: Day as YYYY-MM-DD.
 *     responses:
 *       200:
 *         description: Appointments.
 *   post:
 *     summary: Schedule a service; REQUESTED for a CLIENT, CONFIRMED for staff
 *     tags: [Appointments]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [vehicleId, serviceIds, scheduledAt]
 *             properties:
 *               vehicleId:
 *                 type: string
 *               serviceIds:
 *                 type: array
 *                 items:
 *                   type: string
 *               scheduledAt:
 *                 type: string
 *                 format: date-time
 *               notes:
 *                 type: string
 *     responses:
 *       201:
 *         description: Scheduled.
 *       400:
 *         description: Invalid data or closed time.
 *       404:
 *         description: Vehicle not found.
 *       409:
 *         description: Slot full or vehicle already scheduled.
 */

/**
 * @swagger
 * /appointments/{id}:
 *   get:
 *     summary: Get an appointment
 *     tags: [Appointments]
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
 *         description: Appointment.
 *       404:
 *         description: Not found.
 */

/**
 * @swagger
 * /appointments/{id}/cancel:
 *   patch:
 *     summary: Cancel an active appointment
 *     tags: [Appointments]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reason:
 *                 type: string
 *     responses:
 *       200:
 *         description: Cancelled.
 *       404:
 *         description: Not found.
 *       409:
 *         description: No longer cancellable.
 */

/**
 * @swagger
 * /appointments/{id}/confirm:
 *   patch:
 *     summary: Confirm a requested appointment (staff)
 *     tags: [Appointments]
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
 *         description: Confirmed.
 *       409:
 *         description: Not requested.
 */

/**
 * @swagger
 * /appointments/{id}/check-in:
 *   post:
 *     summary: Open the service order when the vehicle arrives (staff)
 *     tags: [Appointments]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               mechanicId:
 *                 type: string
 *               description:
 *                 type: string
 *     responses:
 *       200:
 *         description: Service order opened.
 *       409:
 *         description: Not confirmed.
 */
