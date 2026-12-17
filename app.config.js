const fs = require('node:fs');
const { expo } = require('./app.json');
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON
  ?? (fs.existsSync('./google-services.json') ? './google-services.json' : undefined);

module.exports = {
  ...expo,
  android: {
    ...expo.android,
    ...(googleServicesFile ? { googleServicesFile } : {}),
  },
};
