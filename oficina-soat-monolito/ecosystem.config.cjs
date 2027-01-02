const path = require('node:path')

module.exports = {
  apps: [
    {
      name: 'soat-api',
      script: 'index.js',
      cwd: __dirname,
      node_args: `--env-file=${path.join(__dirname, '.env')}`,
    },
  ],
}
