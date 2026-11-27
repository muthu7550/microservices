const http = require('http');

const request = (options, postData = null) => {
  return new Promise((resolve, reject) => {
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
    if (postData) {
      req.write(JSON.stringify(postData));
    }
    req.end();
  });
};

const seed = async () => {
  console.log('====================================================');
  console.log(' Seeding Demo Users and Catalog Products...');
  console.log('====================================================');

  try {
    // 1. Register Admin User
    console.log('\n[1/3] Creating Admin User...');
    const adminRes = await request(
      {
        hostname: '127.0.0.1',
        port: 5000,
        path: '/api/auth/register',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      {
        name: 'Super Admin',
        email: 'admin@ecommerce.test',
        password: 'AdminPassword123!',
        role: 'admin'
      }
    );

    let adminToken = adminRes.data?.data?.token;
    if (!adminToken) {
      // Try login if already registered
      const loginRes = await request(
        {
          hostname: '127.0.0.1',
          port: 5000,
          path: '/api/auth/login',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        },
        { email: 'admin@ecommerce.test', password: 'AdminPassword123!' }
      );
      adminToken = loginRes.data?.data?.token;
    }
    console.log(`[Admin Token]: ${adminToken ? 'Obtained' : 'Failed'}`);

    // 2. Register Customer User
    console.log('\n[2/3] Creating Customer User...');
    const custRes = await request(
      {
        hostname: '127.0.0.1',
        port: 5000,
        path: '/api/auth/register',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      {
        name: 'John Doe',
        email: 'customer@ecommerce.test',
        password: 'CustomerPassword123!',
        role: 'customer',
        address: {
          street: '123 Market Street',
          city: 'San Francisco',
          state: 'CA',
          postalCode: '94103',
          country: 'USA'
        }
      }
    );
    console.log(`[Customer Created]: ${custRes.status}`);

    // 3. Seed Products using Admin Token
    console.log('\n[3/3] Creating Sample Products in Product Service...');
    const sampleProducts = [
      {
        name: 'Apple iPhone 15 Pro Max',
        description: 'Titanium design, A17 Pro chip, customizable Action button, and 48MP camera system.',
        price: 1199.99,
        category: 'Smartphones',
        stock: 45,
        imageUrl: 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=500'
      },
      {
        name: 'Sony WH-1000XM5 Wireless Headphones',
        description: 'Industry-leading noise cancellation, crystal clear hands-free calling, and 30-hour battery life.',
        price: 398.0,
        category: 'Audio',
        stock: 30,
        imageUrl: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=500'
      },
      {
        name: 'Logitech MX Master 3S Mouse',
        description: 'Quiet clicks, 8K DPI tracking on glass, and MagSpeed electromagnetic scrolling.',
        price: 99.99,
        category: 'Accessories',
        stock: 120,
        imageUrl: 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?w=500'
      }
    ];

    for (const prod of sampleProducts) {
      const pRes = await request(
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
        prod
      );
      console.log(`  + Seeded "${prod.name}": Status ${pRes.status}`);
    }

    console.log('\n====================================================');
    console.log(' Seeding completed successfully!');
    console.log('====================================================');
  } catch (error) {
    console.error('Seeding error (make sure services are running):', error.message);
  }
};

seed();