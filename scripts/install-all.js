const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const targets = [
  path.resolve(__dirname, '../api-gateway'),
  path.resolve(__dirname, '../services/user-service'),
  path.resolve(__dirname, '../services/product-service'),
  path.resolve(__dirname, '../services/order-service'),
  path.resolve(__dirname, '../services/payment-service'),
  path.resolve(__dirname, '../services/notification-service')
];

console.log('====================================================');
console.log(' Installing dependencies across all microservices...');
console.log('====================================================\n');

for (const target of targets) {
  const serviceName = path.basename(target);
  console.log(`[>>] Installing dependencies for: ${serviceName}...`);
  try {
    execSync('npm install', { cwd: target, stdio: 'inherit', shell: true });
    console.log(`[OK] ${serviceName} dependencies installed successfully.\n`);
  } catch (error) {
    console.error(`[ERROR] Failed to install dependencies for ${serviceName}:`, error.message);
    process.exit(1);
  }
}

console.log('====================================================');
console.log(' All microservice dependencies installed successfully!');
console.log(' You can now run "npm run dev" to launch all services.');
console.log('====================================================');