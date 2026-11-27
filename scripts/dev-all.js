const { spawn } = require('child_process');
const path = require('path');

const processes = [
  // Backend Services
  { name: 'GATEWAY     ', color: '\x1b[36m', path: path.resolve(__dirname, '../api-gateway') },
  { name: 'USER-SRV    ', color: '\x1b[32m', path: path.resolve(__dirname, '../services/user-service') },
  { name: 'PRODUCT-SRV ', color: '\x1b[33m', path: path.resolve(__dirname, '../services/product-service') },
  { name: 'ORDER-SRV   ', color: '\x1b[35m', path: path.resolve(__dirname, '../services/order-service') },
  { name: 'PAYMENT-SRV ', color: '\x1b[34m', path: path.resolve(__dirname, '../services/payment-service') },
  { name: 'NOTIF-SRV   ', color: '\x1b[31m', path: path.resolve(__dirname, '../services/notification-service') },

  // Micro Frontends
  { name: 'SHELL-APP   ', color: '\x1b[96m', path: path.resolve(__dirname, '../micro-frontends/shell-app') },
  { name: 'AUTH-MFE    ', color: '\x1b[92m', path: path.resolve(__dirname, '../micro-frontends/auth-mfe') },
  { name: 'PRODUCT-MFE ', color: '\x1b[93m', path: path.resolve(__dirname, '../micro-frontends/products-mfe') },
  { name: 'CART-MFE    ', color: '\x1b[95m', path: path.resolve(__dirname, '../micro-frontends/cart-orders-mfe') },
  { name: 'PAYMENT-MFE ', color: '\x1b[94m', path: path.resolve(__dirname, '../micro-frontends/payment-mfe') },
  { name: 'NOTIF-MFE   ', color: '\x1b[91m', path: path.resolve(__dirname, '../micro-frontends/notifications-mfe') }
];

const children = [];

console.log('========================================================================');
console.log(' 🌐 Launching Entire Distributed Microservices & Micro Frontends Stack');
console.log(' • Frontend Shell : http://localhost:3000');
console.log(' • API Gateway    : http://localhost:5000');
console.log('========================================================================\n');

processes.forEach((proc) => {
  const child = spawn('node', ['server.js'], {
    cwd: proc.path,
    shell: true,
    env: process.env
  });

  child.stdout.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach((line) => {
      if (line.trim()) {
        console.log(`${proc.color}[${proc.name}]\x1b[0m ${line}`);
      }
    });
  });

  child.stderr.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach((line) => {
      if (line.trim()) {
        console.error(`${proc.color}[${proc.name}] [ERR]\x1b[0m ${line}`);
      }
    });
  });

  child.on('close', (code) => {
    console.log(`${proc.color}[${proc.name}]\x1b[0m exited with code ${code}`);
  });

  children.push(child);
});

const cleanup = () => {
  console.log('\nStopping all backend and frontend services...');
  children.forEach((child) => {
    try {
      child.kill('SIGTERM');
    } catch (e) {}
  });
  process.exit();
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
