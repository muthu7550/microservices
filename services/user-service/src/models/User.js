const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide a name'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Please provide an email'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email']
    },
    password: {
      type: String,
      required: [true, 'Please provide a password'],
      minlength: 6,
      select: false
    },
    role: {
      type: String,
      enum: ['customer', 'seller', 'admin', 'agent'],
      default: 'customer'
    },
    gstn: {
      type: String,
      default: ''
    },
    isVerified: {
      type: Boolean,
      default: true
    },
    isBlocked: {
      type: Boolean,
      default: false
    },
    profileImage: {
      type: String,
      default: ''
    },
    address: {
      street: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      postalCode: { type: String, default: '' },
      country: { type: String, default: '' }
    },
    phone: {
      type: String,
      default: ''
    },
    walletBalance: {
      type: Number,
      default: 0
    },
    vouchers: [
      {
        code: { type: String, required: true },
        discount: { type: Number, required: true },
        title: { type: String, default: 'Voucher' },
        description: { type: String, default: '' },
        isUsed: { type: Boolean, default: false },
        createdAt: { type: Date, default: Date.now }
      }
    ],
    walletTransactions: [
      {
        type: { type: String, default: 'DEPOSIT' },
        amount: { type: Number, required: true },
        method: { type: String, default: 'free_gateway' },
        description: { type: String, default: '' },
        referenceId: { type: String, default: '' },
        createdAt: { type: Date, default: Date.now }
      }
    ],
    dailySpins: {
      date: { type: String, default: '' },
      count: { type: Number, default: 0 }
    },
    resetPasswordToken: {
      type: String
    },
    resetPasswordExpires: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

// Hash password before saving
userSchema.pre('save', async function (next) {
  // Set isVerified to false for seller role on creation
  if (this.isNew && this.role === 'seller') {
    this.isVerified = false;
  }

  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Compare entered password with hashed password
userSchema.methods.comparePassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// In-memory + disk-backed fallback repository for serverless lambdas
const fs = require('fs');
const os = require('os');
const path = require('path');

const STORE_FILE = path.join(os.tmpdir(), 'shopzone_users_store.json');

function getDefaultUsers() {
  return [
    {
      _id: 'mock_usr_admin_1',
      name: 'Super Admin',
      email: 'admin@ecommerce.test',
      password: bcrypt.hashSync('AdminPassword123!', 10),
      role: 'admin',
      gstn: '',
      isVerified: true,
      isBlocked: false,
      profileImage: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100',
      address: { street: '1 Admin Plaza', city: 'Tech City', state: 'CA', postalCode: '94016', country: 'USA' },
      phone: '+1-555-0100',
      createdAt: new Date(),
      updatedAt: new Date()
    },
    {
      _id: 'mock_usr_agent_1',
      name: 'Customer Support Agent',
      email: 'agent@ecommerce.test',
      password: bcrypt.hashSync('AgentPassword123!', 10),
      role: 'agent',
      gstn: '',
      isVerified: true,
      isBlocked: false,
      profileImage: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100',
      address: { street: 'Support Center HQ', city: 'Bangalore', state: 'KA', postalCode: '560001', country: 'India' },
      phone: '+91-9876543210',
      createdAt: new Date(),
      updatedAt: new Date()
    }
  ];
}

function loadUsers() {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const data = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[UserStore] load error, using memory default:', e.message);
  }
  return getDefaultUsers();
}

function persistUsers(users) {
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(users, null, 2), 'utf8');
  } catch (e) {
    console.warn('[UserStore] persist error:', e.message);
  }
}

let inMemoryUsers = loadUsers();
let mockIdCounter = inMemoryUsers.length + 5;

const User = mongoose.models.User || mongoose.model('User', userSchema);

User.mockStore = {
  async create(data) {
    inMemoryUsers = loadUsers();
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(data.password, salt);
    const role = data.role || 'customer';
    const user = {
      _id: `mock_usr_${mockIdCounter++}_${Date.now()}`,
      name: data.name,
      email: data.email.toLowerCase().trim(),
      password: hashedPassword,
      role: role,
      gstn: data.gstn || '',
      isVerified: role === 'seller' ? false : true,
      isBlocked: false,
      profileImage: data.profileImage || '',
      address: data.address || { street: '', city: '', state: '', postalCode: '', country: '' },
      phone: data.phone || '',
      walletBalance: data.walletBalance || 0,
      vouchers: data.vouchers || [],
      walletTransactions: data.walletTransactions || [],
      dailySpins: data.dailySpins || { date: '', count: 0 },
      resetPasswordToken: undefined,
      resetPasswordExpires: undefined,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    inMemoryUsers.push(user);
    persistUsers(inMemoryUsers);
    const copy = { ...user };
    delete copy.password;
    return copy;
  },
  async findOneByEmail(email, includePassword = false) {
    inMemoryUsers = loadUsers();
    const target = email.toLowerCase().trim();
    const user = inMemoryUsers.find((u) => u.email.toLowerCase().trim() === target);
    if (!user) return null;
    if (includePassword) return user;
    const copy = { ...user };
    delete copy.password;
    return copy;
  },
  async findById(id) {
    inMemoryUsers = loadUsers();
    const user = inMemoryUsers.find((u) => String(u._id) === String(id) || String(u.id) === String(id));
    if (!user) return null;
    const copy = { ...user };
    delete copy.password;
    return copy;
  },
  async find() {
    inMemoryUsers = loadUsers();
    return inMemoryUsers.map((u) => {
      const copy = { ...u };
      delete copy.password;
      return copy;
    });
  },
  async update(id, updates) {
    inMemoryUsers = loadUsers();
    const index = inMemoryUsers.findIndex((u) => String(u._id) === String(id) || String(u.id) === String(id));
    if (index === -1) return null;
    inMemoryUsers[index] = { ...inMemoryUsers[index], ...updates, updatedAt: new Date() };
    persistUsers(inMemoryUsers);
    const copy = { ...inMemoryUsers[index] };
    delete copy.password;
    return copy;
  },
  async findOneByResetToken(token) {
    inMemoryUsers = loadUsers();
    const user = inMemoryUsers.find(
      (u) => u.resetPasswordToken === token && u.resetPasswordExpires && u.resetPasswordExpires > Date.now()
    );
    if (!user) return null;
    return user; // return with password for reset flow
  },
  async updatePassword(id, hashedPassword) {
    inMemoryUsers = loadUsers();
    const index = inMemoryUsers.findIndex((u) => String(u._id) === String(id) || String(u.id) === String(id));
    if (index === -1) return null;
    inMemoryUsers[index].password = hashedPassword;
    inMemoryUsers[index].resetPasswordToken = undefined;
    inMemoryUsers[index].resetPasswordExpires = undefined;
    inMemoryUsers[index].updatedAt = new Date();
    persistUsers(inMemoryUsers);
    const copy = { ...inMemoryUsers[index] };
    delete copy.password;
    return copy;
  }
};

module.exports = User;
