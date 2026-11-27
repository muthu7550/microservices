const http = require('http');
const path = require('path');

const request = (options, postData = null) => {
  return new Promise((resolve, reject) => {
    let payload = null;
    options.headers = options.headers || {};
    if (postData) {
      payload = JSON.stringify(postData);
      options.headers['Content-Type'] = 'application/json';
      options.headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, data: json });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });
    req.on('error', (err) => reject(err));
    if (payload) {
      req.write(payload);
    }
    req.end();
  });
};

const waitPort = (port, retries = 20) => {
  return new Promise((resolve, reject) => {
    const check = (attempt) => {
      const req = http.request({ hostname: '127.0.0.1', port, path: '/health', method: 'GET' }, (res) => {
        resolve(true);
      });
      req.on('error', () => {
        if (attempt >= retries) {
          return reject(new Error(`Timeout waiting for port ${port}`));
        }
        setTimeout(() => check(attempt + 1), 250);
      });
      req.end();
    };
    check(1);
  });
};

const runTests = async () => {
  console.log('=============================================================');
  console.log(' 🚀 E-COMMERCE MICROSERVICES END-TO-END TEST SUITE');
  console.log('=============================================================\n');

  // Check if gateway is running, if not launch services in-process
  let startedLocally = false;
  try {
    await waitPort(5000, 2);
    console.log('[*] Detected running microservices instance.');
  } catch (e) {
    console.log('[*] Bootstrapping services for test execution...');
    require(path.resolve(__dirname, '../services/user-service/server'));
    require(path.resolve(__dirname, '../services/product-service/server'));
    require(path.resolve(__dirname, '../services/order-service/server'));
    require(path.resolve(__dirname, '../services/payment-service/server'));
    require(path.resolve(__dirname, '../services/notification-service/server'));
    require(path.resolve(__dirname, '../api-gateway/server'));
    startedLocally = true;
    await waitPort(5000, 30);
    // Give all services a brief moment to settle DB connections
    await new Promise(r => setTimeout(r, 1500));
    console.log('[*] All services and API Gateway initialized!\n');
  }

  let passed = 0;
  let failed = 0;

  const test = async (name, fn) => {
    try {
      process.stdout.write(`• Testing: ${name}... `);
      await fn();
      console.log('\x1b[32m[PASSED]\x1b[0m');
      passed++;
    } catch (err) {
      console.log('\x1b[31m[FAILED]\x1b[0m');
      console.error('  Error:', err.message);
      failed++;
    }
  };

  const testId = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  let customerToken = '';
  let adminToken = '';
  let customerId = '';
  let createdProductId = '';
  let createdOrderId = '';

  // 1. Gateway Health Check
  await test('API Gateway Health & Route Manifest', async () => {
    const res = await request({ hostname: '127.0.0.1', port: 5000, path: '/health', method: 'GET' });
    if (res.status !== 200 || res.data?.status !== 'UP') throw new Error(`Unexpected status ${res.status}`);
  });

  // 2. Register Customer
  await test('User Service: Customer Registration via Gateway', async () => {
    const res = await request(
      {
        hostname: '127.0.0.1',
        port: 5000,
        path: '/api/auth/register',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      {
        name: `Tester ${testId}`,
        email: `tester_${testId}@test.com`,
        password: 'Password123!',
        role: 'customer',
        address: { street: '100 Test St', city: 'Metropolis', postalCode: '10001', country: 'US' }
      }
    );
    if (res.status !== 201) throw new Error(res.data?.message || `Status ${res.status}`);
    customerToken = res.data?.data?.token;
    customerId = res.data?.data?.user?._id;
    if (!customerToken) throw new Error('Token not returned');
  });

  // 3. User Login
  await test('User Service: Customer Login & JWT issuance', async () => {
    const res = await request(
      {
        hostname: '127.0.0.1',
        port: 5000,
        path: '/api/auth/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      {
        email: `tester_${testId}@test.com`,
        password: 'Password123!'
      }
    );
    if (res.status !== 200) throw new Error(`Login failed with status ${res.status}`);
  });

  // 4. Authenticated User Profile via Gateway
  await test('API Gateway: Authenticated User Profile forwarding', async () => {
    const res = await request({
      hostname: '127.0.0.1',
      port: 5000,
      path: '/api/users/profile',
      method: 'GET',
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
  });

  // 5. Register Admin & Create Product
  await test('Product Service: Admin role check & Product Creation', async () => {
    const adminReg = await request(
      {
        hostname: '127.0.0.1',
        port: 5000,
        path: '/api/auth/register',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      {
        name: `Admin ${testId}`,
        email: `admin_${testId}@test.com`,
        password: 'AdminPassword123!',
        role: 'admin'
      }
    );
    adminToken = adminReg.data?.data?.token;

    const prodRes = await request(
      {
        hostname: '127.0.0.1',
        port: 5000,
        path: '/api/products',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        }
      },
      {
        name: `Ergonomic Wireless Mouse ${testId}`,
        description: 'Super ergonomic precision mouse with bluetooth and 2.4G',
        price: 49.99,
        category: 'Electronics',
        stock: 25
      }
    );
    if (prodRes.status !== 201) throw new Error(prodRes.data?.message || `Status ${prodRes.status}`);
    createdProductId = prodRes.data?.data?._id;
  });

  // 6. Public Catalog Query & Filtering
  await test('Product Service: Public Catalog Query & Categories', async () => {
    const res = await request({
      hostname: '127.0.0.1',
      port: 5000,
      path: '/api/products',
      method: 'GET'
    });
    if (res.status !== 200 || !Array.isArray(res.data?.data)) throw new Error('Failed to query products');
  });

  // 7. Add Product to Shopping Cart
  await test('Order Service: Add Item to Cart (Inter-Service stock check)', async () => {
    const res = await request(
      {
        hostname: '127.0.0.1',
        port: 5000,
        path: '/api/orders/cart',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${customerToken}`
        }
      },
      {
        productId: createdProductId,
        quantity: 2
      }
    );
    if (res.status !== 200) throw new Error(`Status ${res.status}: ${res.data?.message}`);
  });

  // 8. Place Order (Checkout)
  await test('Order Service: Checkout Order & Stock Reservation', async () => {
    const res = await request(
      {
        hostname: '127.0.0.1',
        port: 5000,
        path: '/api/orders',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${customerToken}`
        }
      },
      {
        fromCart: true,
        shippingAddress: {
          street: '100 Main St',
          city: 'Seattle',
          postalCode: '98101',
          country: 'USA'
        }
      }
    );
    if (res.status !== 201) throw new Error(res.data?.message || `Status ${res.status}`);
    createdOrderId = res.data?.data?._id;
    if (!createdOrderId) throw new Error('Order ID missing in response');
  });

  // 9. Process Payment
  await test('Payment Service: Process Payment & Update Order Status', async () => {
    const res = await request(
      {
        hostname: '127.0.0.1',
        port: 5000,
        path: '/api/payments/process',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${customerToken}`
        }
      },
      {
        orderId: createdOrderId,
        amount: 109.98,
        paymentMethod: 'credit_card',
        cardLast4: '4242'
      }
    );
    if (res.status !== 201) throw new Error(res.data?.message || `Status ${res.status}`);
  });

  // 10. Check Notifications
  await test('Notification Service: Retrieve user order & payment notifications', async () => {
    const res = await request({
      hostname: '127.0.0.1',
      port: 5000,
      path: '/api/notifications/my',
      method: 'GET',
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    if (res.status !== 200) throw new Error(`Status ${res.status}`);
    if (res.data?.count === 0) throw new Error('Expected at least 1 notification');
  });

  console.log('\n=============================================================');
  console.log(` Summary: ${passed} Passed, ${failed} Failed`);
  console.log('=============================================================');

  process.exit(failed > 0 ? 1 : 0);
};

runTests().catch((err) => {
  console.error('Fatal test runner error:', err.message);
  process.exit(1);
});