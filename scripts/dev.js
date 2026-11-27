const { spawn } = require('child_process');
const path = require('path');

const services = [
  { name: 'GATEWAY     ', color: '\x1b[36m', path: path.resolve(__dirname, '../api-gateway') },
  { name: 'USER-SRV    ', color: '\x1b[32m', path: path.resolve(__dirname, '../services/user-service') },
  { name: 'PRODUCT-SRV ', color: '\x1b[33m', path: path.resolve(__dirname, '../services/product-service') },
  { name: 'ORDER-SRV   ', color: '\x1b[35m', path: path.resolve(__dirname, '../services/order-service') },
  { name: 'PAYMENT-SRV ', color: '\x1b[34m', path: path.resolve(__dirname, '../services/payment-service') },
  { name: 'NOTIF-SRV   ', color: '\x1b[31m', path: path.resolve(__dirname, '../services/notification-service') }
];

const children = [];

console.log('====================================================');
console.log(' Starting All Microservices & API Gateway...');
console.log('====================================================\n');

services.forEach((srv) => {
  const child = spawn('node', ['--watch', 'server.js'], {
    cwd: srv.path,
    shell: true,
    env: process.env
  });

  child.stdout.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach((line) => {
      if (line.trim()) {
        console.log(`${srv.color}[${srv.name}]\x1b[0m ${line}`);
      }
    });
  });

  child.stderr.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach((line) => {
      if (line.trim()) {
        console.error(`${srv.color}[${srv.name}] [ERR]\x1b[0m ${line}`);
      }
    });
  });

  child.on('close', (code) => {
    console.log(`${srv.color}[${srv.name}]\x1b[0m exited with code ${code}`);
  });

  children.push(child);
});

// Handle graceful shutdown
const cleanup = () => {
  console.log('\nStopping all microservices...');
  children.forEach((child) => {
    try {
      child.kill('SIGTERM');
    } catch (e) {}
  });
  process.exit();
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);