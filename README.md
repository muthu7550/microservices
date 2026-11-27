# 🛒 E-Commerce Microservices & Micro Frontends Architecture

A robust, enterprise-grade, distributed E-Commerce platform built with **Node.js, Express, MongoDB (Database-per-service pattern), Docker Compose, unified API Gateway, and a modular Micro Frontend (MFE) architecture**.

---

## 🏛 Architecture Diagram

```
+=======================================================================================================+
|                                    MICRO FRONTEND (MFE) LAYER                                         |
+=======================================================================================================+
|                                    HOST SHELL APP (Port: 3000)                                        |
|         - Global Routing & Layout  - Cross-MFE Event Bus  - Shared Auth Context  - Global Toasts     |
+-------------+------------------+------------------+--------------------+------------------------------+
              |                  |                  |                    |                              |
              v                  v                  v                    v                              v
      +---------------+  +---------------+  +---------------+    +---------------+              +---------------+
      |   Auth MFE    |  |  Products MFE |  | Cart/Order MFE|    |  Payment MFE  |              |  Notifs MFE   |
      |  (Port: 3001) |  |  (Port: 3002) |  |  (Port: 3003) |    |  (Port: 3004) |              |  (Port: 3005) |
      +-------+-------+  +-------+-------+  +-------+-------+    +-------+-------+              +-------+-------+
              |                  |                  |                    |                              |
+=============|==================|==================|====================|==============================|======+
              \                  \                  |                    /                              /
               \                  \                 |                   /                              /
                +-----------------------------------+------------------+------------------------------+
                                                    | (HTTP REST via ApiClient with JWT Bearer Token)
                                                    v
                                +---------------------------------------+
                                |       API GATEWAY (Port: 5000)        |
                                |  - Centralized JWT Authentication     |
                                |  - Rate Limiting (DDoS Protection)    |
                                |  - Request Logging & CORS             |
                                |  - Reverse Proxy Routing              |
                                +---+-----------+-----------+-------+---+
                                    |           |           |       |
                      +-------------+     +-----+-----+     |       +-------------+
                      |                   |           |     |                     |
                      v                   v           v     v                     v
              +---------------+   +-------------+  +-------------+  +---------------+  +--------------------+
              | User & Auth   |   | Product     |  | Cart &      |  | Payment       |  | Notification       |
              | Service       |   | Service     |  | Order       |  | Service       |  | Service            |
              | (Port: 5001)  |   | (Port: 5002)|  | (Port: 5003)|  | (Port: 5004)  |  | (Port: 5005)       |
              +-------+-------+   +------+------+  +------+------+  +-------+-------+  +---------+----------+
                      |                  |                |                 |                    |
                      v                  v                v                 v                    v
                [Mongo: Users]   [Mongo: Products] [Mongo: Orders]  [Mongo: Payments]   [Mongo: Notifications]
```

---

## 🎨 Micro Frontends Breakdown

| Micro Frontend | Port | Description | Remote Entrypoint |
| :--- | :--- | :--- | :--- |
| **Shell App** | `3000` | Host orchestrator, global navigation, cross-MFE bus, toasts | `http://localhost:3000` |
| **Auth MFE** | `3001` | Customer & Admin sign-in, account creation, profile editor | `http://localhost:3001/remoteEntry.js` |
| **Products MFE** | `3002` | Catalog grid, category pills, real-time search, stock badges | `http://localhost:3002/remoteEntry.js` |
| **Cart & Orders MFE** | `3003` | Shopping cart drawer, checkout shipping form, order history | `http://localhost:3003/remoteEntry.js` |
| **Payment MFE** | `3004` | Transaction gateway modal, card/UPI simulator, receipts | `http://localhost:3004/remoteEntry.js` |
| **Notifications MFE** | `3005` | Real-time alerts, unread counter badge, notification feed | `http://localhost:3005/remoteEntry.js` |

---

## 📦 Backend Services Breakdown

| Service | Port | Description | Database / Store |
| :--- | :--- | :--- | :--- |
| **API Gateway** | `5000` | Unified API entrypoint, auth validation, proxy forwarding | Stateless |
| **User & Auth Service** | `5001` | Customer & Admin registration, JWT auth, user profiles | `ecommerce_users` |
| **Product Service** | `5002` | Catalog browsing, inventory stock reservation & restoration | `ecommerce_products` |
| **Order & Cart Service** | `5003` | User carts, checkout processing, order lifecycle tracking | `ecommerce_orders` |
| **Payment Service** | `5004` | Transaction processing, payment records, refund handling | `ecommerce_payments` |
| **Notification Service** | `5005` | Event dispatcher for order updates and payment receipts | `ecommerce_notifications` |

---

## 🚀 Quick Start

### 1. Install Dependencies Across All Microservices
From the project root:
```bash
npm run install:all
```

### 2. Start Micro Frontends (Port 3000)
To run the Host Shell App and all 5 Micro Frontends concurrently:
```bash
npm run dev:frontend
```
Open **`http://localhost:3000`** in your browser!

### 3. Start Microservices Backend Locally
To run the API Gateway and all 5 backend microservices concurrently:
```bash
npm run dev
```

### 4. Or Launch Everything Concurrently (Full Stack)
To run all 6 micro frontends AND all 6 microservices together:
```bash
npm run dev:all
```

### 5. Or Run with Docker Compose
To run everything containerized with MongoDB and Redis:
```bash
npm run docker:up
# Or directly:
docker compose -f services/docker-compose.yaml up --build
```

### 4. Seed Demo Data
With services running, populate test accounts and catalog items:
```bash
npm run seed
```

### 5. Run End-to-End Test Suite
Verify registration, authentication, product creation, cart, checkout, payment, and notifications:
```bash
npm run test:e2e
```

---

## 📡 API Reference & Endpoints

All endpoints are accessed through the **API Gateway** at `http://localhost:5000`.

### 🔐 Authentication & Users
- `POST /api/auth/register` - Register a new customer or admin
  ```json
  {
    "name": "Jane Doe",
    "email": "jane@example.com",
    "password": "Password123!",
    "role": "customer",
    "address": { "street": "456 Oak St", "city": "Boston", "postalCode": "02101", "country": "USA" }
  }
  ```
- `POST /api/auth/login` - Authenticate & obtain JWT
  ```json
  { "email": "jane@example.com", "password": "Password123!" }
  ```
- `GET /api/users/profile` *(Requires Bearer Token)* - Fetch user profile
- `PUT /api/users/profile` *(Requires Bearer Token)* - Update user details

### 🛍 Products & Catalog
- `GET /api/products` - List all products (supports `?category=...&search=...&minPrice=...&maxPrice=...`)
- `GET /api/products/categories` - List available product categories
- `GET /api/products/:id` - Get product details
- `POST /api/products` *(Admin Only)* - Create new catalog product
  ```json
  {
    "name": "Mechanical Keyboard",
    "description": "RGB backlight with hot-swappable switches",
    "price": 89.99,
    "category": "Electronics",
    "stock": 50
  }
  ```
- `PUT /api/products/:id` *(Admin Only)* - Update product
- `DELETE /api/products/:id` *(Admin Only)* - Deactivate product

### 🛒 Shopping Cart & Orders
- `GET /api/orders/cart` *(Customer Auth)* - View cart
- `POST /api/orders/cart` *(Customer Auth)* - Add product to cart
  ```json
  { "productId": "<PRODUCT_ID>", "quantity": 1 }
  ```
- `DELETE /api/orders/cart/:productId` *(Customer Auth)* - Remove product from cart
- `POST /api/orders` *(Customer Auth)* - Place Order (Checkout)
  ```json
  {
    "fromCart": true,
    "shippingAddress": {
      "street": "100 Market St",
      "city": "San Francisco",
      "postalCode": "94103",
      "country": "USA"
    }
  }
  ```
- `GET /api/orders/my-orders` *(Customer Auth)* - List orders placed by logged-in user
- `GET /api/orders/:id` *(Customer Auth)* - View order details
- `PUT /api/orders/:id/status` *(Admin Only)* - Update order status (`CONFIRMED`, `PROCESSING`, `SHIPPED`, `DELIVERED`, `CANCELLED`)

### 💳 Payments
- `POST /api/payments/process` *(Customer Auth)* - Process order payment
  ```json
  {
    "orderId": "<ORDER_ID>",
    "amount": 99.99,
    "paymentMethod": "credit_card",
    "cardLast4": "4242"
  }
  ```
- `GET /api/payments/order/:orderId` *(Customer Auth)* - Get payment details for an order
- `POST /api/payments/refund/:id` *(Customer/Admin Auth)* - Refund transaction

### 🔔 Notifications
- `GET /api/notifications/my` *(Customer Auth)* - Get user notifications (order confirmations, payment receipts)
- `PUT /api/notifications/:id/read` *(Customer Auth)* - Mark notification as read
#   m i c r o s e r v i c e s  
 