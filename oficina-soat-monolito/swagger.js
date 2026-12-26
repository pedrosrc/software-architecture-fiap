import swaggerJsdoc from 'swagger-jsdoc'

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Oficina SOAT Monolito API',
      version: '1.0.0',
      description: 'API do monólito modular da oficina',
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    servers: [{ url: '/' }],
  },
  apis: [
    './src/contexts/**/presentation/routes/docs/*.js',
    './src/shared/http/health/docs/*.js',
  ],
}

const specs = swaggerJsdoc(options)

export default specs
