const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('====================================================');
console.log(' 🧪 Verifying Micro Frontend Integrity & Syntax...');
console.log('====================================================\n');

const requiredFiles = [
  'micro-frontends/shared/event-bus.js',
  'micro-frontends/shared/api-client.js',
  'micro-frontends/shared/shared-styles.css',
  'micro-frontends/shared/mfe-server.js',

  'micro-frontends/shell-app/package.json',
  'micro-frontends/shell-app/server.js',
  'micro-frontends/shell-app/index.html',
  'micro-frontends/shell-app/app.js',

  'micro-frontends/auth-mfe/package.json',
  'micro-frontends/auth-mfe/server.js',
  'micro-frontends/auth-mfe/index.html',
  'micro-frontends/auth-mfe/remoteEntry.js',

  'micro-frontends/products-mfe/package.json',
  'micro-frontends/products-mfe/server.js',
  'micro-frontends/products-mfe/index.html',
  'micro-frontends/products-mfe/remoteEntry.js',

  'micro-frontends/cart-orders-mfe/package.json',
  'micro-frontends/cart-orders-mfe/server.js',
  'micro-frontends/cart-orders-mfe/index.html',
  'micro-frontends/cart-orders-mfe/remoteEntry.js',

  'micro-frontends/payment-mfe/package.json',
  'micro-frontends/payment-mfe/server.js',
  'micro-frontends/payment-mfe/index.html',
  'micro-frontends/payment-mfe/remoteEntry.js',

  'micro-frontends/notifications-mfe/package.json',
  'micro-frontends/notifications-mfe/server.js',
  'micro-frontends/notifications-mfe/index.html',
  'micro-frontends/notifications-mfe/remoteEntry.js'
];

let failed = 0;

requiredFiles.forEach((file) => {
  const fullPath = path.resolve(__dirname, '..', file);
  if (!fs.existsSync(fullPath)) {
    console.error(`\x1b[31m[MISSING]\x1b[0m ${file}`);
    failed++;
  } else {
    // Check syntax if JS
    if (file.endsWith('.js')) {
      try {
        execSync(`node --check "${fullPath}"`, { stdio: 'pipe' });
        console.log(`\x1b[32m[VALID]\x1b[0m ${file}`);
      } catch (err) {
        console.error(`\x1b[31m[SYNTAX ERROR]\x1b[0m ${file}:`, err.message);
        failed++;
      }
    } else {
      console.log(`\x1b[32m[EXISTS]\x1b[0m ${file}`);
    }
  }
});

console.log('\n====================================================');
if (failed === 0) {
  console.log(`\x1b[32m[SUCCESS]\x1b[0m All ${requiredFiles.length} Micro Frontend files verified!`);
  process.exit(0);
} else {
  console.error(`\x1b[31m[FAILED]\x1b[0m ${failed} issues found.`);
  process.exit(1);
}
