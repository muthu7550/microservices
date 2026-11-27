const { spawn } = require('child_process');
const path = require('path');

const frontends = [
  { name: 'SHELL-APP   ', color: '\x1b[36m', path: path.resolve(__dirname, '../micro-frontends/shell-app') },
  { name: 'AUTH-MFE    ', color: '\x1b[32m', path: path.resolve(__dirname, '../micro-frontends/auth-mfe') },
  { name: 'PRODUCT-MFE ', color: '\x1b[33m', path: path.resolve(__dirname, '../micro-frontends/products-mfe') },
  { name: 'CART-MFE    ', color: '\x1b[35m', path: path.resolve(__dirname, '../micro-frontends/cart-orders-mfe') },
  { name: 'PAYMENT-MFE ', color: '\x1b[34m', path: path.resolve(__dirname, '../micro-frontends/payment-mfe') },
  { name: 'NOTIF-MFE   ', color: '\x1b[31m', path: path.resolve(__dirname, '../micro-frontends/notifications-mfe') }
];

const children = [];

console.log('====================================================');
console.log(' 🚀 Starting All Micro Frontends...');
console.log(' Host Shell: http://localhost:3000');
console.log(' Remotes:    Auth :3001 | Products :3002 | Cart :3003 | Payment :3004 | Notifs :3005');
console.log('====================================================\n');

frontends.forEach((mfe) => {
  const child = spawn('node', ['server.js'], {
    cwd: mfe.path,
    shell: true,
    env: process.env
  });

  child.stdout.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach((line) => {
      if (line.trim()) {
        console.log(`${mfe.color}[${mfe.name}]\x1b[0m ${line}`);
      }
    });
  });

  child.stderr.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach((line) => {
      if (line.trim()) {
        console.error(`${mfe.color}[${mfe.name}] [ERR]\x1b[0m ${line}`);
      }
    });
  });

  child.on('close', (code) => {
    console.log(`${mfe.color}[${mfe.name}]\x1b[0m exited with code ${code}`);
  });

  children.push(child);
});

const cleanup = () => {
  console.log('\nStopping all Micro Frontends...');
  children.forEach((child) => {
    try {
      child.kill('SIGTERM');
    } catch (e) {}
  });
  process.exit();
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
