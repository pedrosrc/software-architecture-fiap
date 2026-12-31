import authRoutes from './src/contexts/identity/auth/presentation/routes/auth.routes.js'
import userRoutes from './src/contexts/identity/auth/presentation/routes/user.routes.js'
import clientRoutes from './src/contexts/identity/client/presentation/routes/client.routes.js'
import mechanicRoutes from './src/contexts/identity/mechanic/presentation/routes/mechanic.routes.js'
import resourceRoutes from './src/contexts/inventory/resources/presentation/routes/resource.routes.js'
import stockTransactionRoutes from './src/contexts/inventory/stock_transaction/presentation/routes/stock-transaction.routes.js'
import inventoryRoutes from './src/contexts/inventory/inventory/presentation/routes/inventory.routes.js'
import vehicleRoutes from './src/contexts/workshop/vehicle/presentation/routes/vehicle.routes.js'
import serviceRoutes from './src/contexts/workshop/services/presentation/routes/service.routes.js'
import serviceOrderRoutes from './src/contexts/workshop/service_order/presentation/routes/service_order.routes.js'
import proposalRoutes from './src/contexts/billing/proposal/presentation/routes/proposal.routes.js'
import paymentRoutes from './src/contexts/billing/payment/presentation/routes/payment.routes.js'
import appointmentRoutes from './src/contexts/workshop/appointment/presentation/routes/appointment.routes.js'
import assistantRoutes from './src/contexts/assistant/presentation/routes/assistant.routes.js'
import faqRoutes from './src/contexts/knowledge/faq/presentation/routes/faq.routes.js'
import healthRoutes from './src/shared/http/health/health.routes.js'
import swaggerUi from 'swagger-ui-express'
import specs from './swagger.js'

export function setupRoutes(app) {
  app.use('/auth', authRoutes)
  app.use('/users', userRoutes)
  app.use('/clients', clientRoutes)
  app.use('/mechanics', mechanicRoutes)
  app.use('/resources', resourceRoutes)
  app.use('/stock-transactions', stockTransactionRoutes)
  app.use('/inventory', inventoryRoutes)
  app.use('/vehicles', vehicleRoutes)
  app.use('/services', serviceRoutes)
  app.use('/service-orders', serviceOrderRoutes)
  app.use('/proposals', proposalRoutes)
  app.use('/payments', paymentRoutes)
  app.use('/appointments', appointmentRoutes)
  app.use('/assistant', assistantRoutes)
  app.use('/faqs', faqRoutes)
  app.use('/health', healthRoutes)
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs))
}
