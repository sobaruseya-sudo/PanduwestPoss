// Initialize the Dexie.js database
const db = new Dexie('StationeryDB');

// Define database schema
db.version(1).stores({
  items: '++id, name, category, currentStock, reorderLevel, unit',
  transactions: '++id, itemId, type, quantity, departmentOrStaff, date'
});

db.version(2).stores({
  items: '++id, name, category, currentStock, reorderLevel, unit',
  transactions: '++id, itemId, type, quantity, departmentOrStaff, date, performedBy',
  users: '++id, username, password, role'
});

// Seed data function to provide a premium and pre-filled experience on first load
async function seedInitialData() {
  // Seed default admin user
  const userCount = await db.users.count();
  if (userCount === 0) {
    await db.users.add({ username: 'admin', password: 'admin', role: 'Admin' });
    console.log('Seeded default admin user (admin/admin).');
  }

  const count = await db.items.count();
  if (count === 0) {
    const initialItems = [
      { name: 'A4 Printing Paper (80gsm)', category: 'Paper', currentStock: 45, reorderLevel: 10, unit: 'Ream' },
      { name: 'Blue Gel Pens (0.5mm)', category: 'Pens', currentStock: 8, reorderLevel: 15, unit: 'Box' },
      { name: 'Heavy Duty Stapler', category: 'Equipment', currentStock: 3, reorderLevel: 2, unit: 'Pcs' },
      { name: 'Sticky Notes (Yellow)', category: 'Notes', currentStock: 0, reorderLevel: 5, unit: 'Pack' },
      { name: 'Ring Binder Folders', category: 'Files', currentStock: 25, reorderLevel: 8, unit: 'Pcs' }
    ];

    const itemIds = [];
    for (const item of initialItems) {
      const id = await db.items.add(item);
      itemIds.push(id);
    }

    // Add some initial transaction history
    const initialTransactions = [
      { itemId: itemIds[0], type: 'IN', quantity: 50, departmentOrStaff: 'Supplier', date: new Date(Date.now() - 86400000 * 3).toISOString() },
      { itemId: itemIds[0], type: 'OUT', quantity: 5, departmentOrStaff: 'HR Department', date: new Date(Date.now() - 86400000 * 2).toISOString() },
      { itemId: itemIds[1], type: 'IN', quantity: 10, departmentOrStaff: 'Supplier', date: new Date(Date.now() - 86400000 * 3).toISOString() },
      { itemId: itemIds[1], type: 'OUT', quantity: 2, departmentOrStaff: 'Marketing', date: new Date(Date.now() - 86400000 * 1).toISOString() },
      { itemId: itemIds[2], type: 'IN', quantity: 3, departmentOrStaff: 'Supplier', date: new Date(Date.now() - 86400000 * 4).toISOString() },
      { itemId: itemIds[3], type: 'IN', quantity: 5, departmentOrStaff: 'Supplier', date: new Date(Date.now() - 86400000 * 5).toISOString() },
      { itemId: itemIds[3], type: 'OUT', quantity: 5, departmentOrStaff: 'Finance Dept', date: new Date(Date.now() - 86400000 * 1).toISOString() },
      { itemId: itemIds[4], type: 'IN', quantity: 30, departmentOrStaff: 'Supplier', date: new Date(Date.now() - 86400000 * 3).toISOString() },
      { itemId: itemIds[4], type: 'OUT', quantity: 5, departmentOrStaff: 'Operations', date: new Date(Date.now() - 86400000 * 2).toISOString() }
    ];

    for (const tx of initialTransactions) {
      await db.transactions.add(tx);
    }
    console.log('Database successfully seeded with initial stationery items and transactions.');
  }
}

// Ensure database is open
db.open().then(() => {
  seedInitialData();
}).catch(err => {
  console.error('Failed to open db: ' + (err.stack || err));
});

// Database Wrapper Helpers
const dbHelpers = {
  // Get all stationery items
  async getItems() {
    return await db.items.toArray();
  },

  // Get specific item by ID
  async getItem(id) {
    return await db.items.get(Number(id));
  },

  // Add new item
  async addItem(item) {
    return await db.items.add({
      name: item.name.trim(),
      category: item.category.trim(),
      currentStock: Number(item.currentStock) || 0,
      reorderLevel: Number(item.reorderLevel) || 0,
      unit: item.unit.trim()
    });
  },

  // Update existing item fields
  async updateItem(id, updateData) {
    return await db.items.update(Number(id), {
      name: updateData.name.trim(),
      category: updateData.category.trim(),
      reorderLevel: Number(updateData.reorderLevel) || 0,
      unit: updateData.unit.trim()
    });
  },

  // Delete item and its related transaction history
  async deleteItem(id) {
    const numId = Number(id);
    return await db.transaction('rw', db.items, db.transactions, async () => {
      await db.items.delete(numId);
      await db.transactions.where('itemId').equals(numId).delete();
    });
  },

  // Restock items (IN transaction)
  async restockItem(itemId, quantity, performedBy) {
    const numItemId = Number(itemId);
    const qty = Number(quantity);
    if (qty <= 0) throw new Error('Quantity must be greater than zero.');

    return await db.transaction('rw', db.items, db.transactions, async () => {
      const item = await db.items.get(numItemId);
      if (!item) throw new Error('Item not found.');

      // Update item stock
      const newStock = item.currentStock + qty;
      await db.items.update(numItemId, { currentStock: newStock });

      // Record transaction
      await db.transactions.add({
        itemId: numItemId,
        type: 'IN',
        quantity: qty,
        departmentOrStaff: 'Supplier (Restock)',
        date: new Date().toISOString(),
        performedBy: performedBy || 'System'
      });
      return newStock;
    });
  },

  // Issue items (OUT transaction)
  async issueItem(itemId, quantity, departmentOrStaff, performedBy) {
    const numItemId = Number(itemId);
    const qty = Number(quantity);
    const dept = departmentOrStaff.trim();
    if (qty <= 0) throw new Error('Quantity must be greater than zero.');
    if (!dept) throw new Error('Department or Staff name is required.');

    return await db.transaction('rw', db.items, db.transactions, async () => {
      const item = await db.items.get(numItemId);
      if (!item) throw new Error('Item not found.');
      if (item.currentStock < qty) {
        throw new Error(`Insufficient stock. Available stock: ${item.currentStock} ${item.unit}(s).`);
      }

      // Update item stock
      const newStock = item.currentStock - qty;
      await db.items.update(numItemId, { currentStock: newStock });

      // Record transaction
      await db.transactions.add({
        itemId: numItemId,
        type: 'OUT',
        quantity: qty,
        departmentOrStaff: dept,
        date: new Date().toISOString(),
        performedBy: performedBy || 'System'
      });
      return newStock;
    });
  },

  // Get all transaction logs, including resolved item details
  async getTransactions() {
    const txs = await db.transactions.orderBy('date').reverse().toArray();
    const items = await db.items.toArray();
    const itemMap = new Map(items.map(item => [item.id, item]));

    return txs.map(tx => ({
      ...tx,
      itemName: itemMap.get(tx.itemId)?.name || 'Unknown Item',
      unit: itemMap.get(tx.itemId)?.unit || 'units'
    }));
  },

  // Authenticate user against username and password
  async authenticateUser(username, password) {
    const uName = username.trim();
    const user = await db.users.where('username').equalsIgnoreCase(uName).first();
    if (user && user.password === password) {
      return user;
    }
    return null;
  },

  // Add a new user
  async addUser(userData) {
    const username = userData.username.trim();
    const password = userData.password;
    const role = userData.role;

    if (!username) throw new Error('Username is required.');
    if (!password) throw new Error('Password is required.');

    // Check if user already exists
    const existing = await db.users.where('username').equalsIgnoreCase(username).first();
    if (existing) throw new Error(`Username "${username}" is already registered.`);

    return await db.users.add({
      username,
      password,
      role
    });
  },

  // Get all users
  async getUsers() {
    return await db.users.toArray();
  },

  // Delete user
  async deleteUser(id) {
    const numId = Number(id);
    const user = await db.users.get(numId);
    if (user && user.username.toLowerCase() === 'admin') {
      throw new Error('The primary admin user cannot be deleted.');
    }
    return await db.users.delete(numId);
  }
};

// Export to window object for access in app.js
window.dbHelpers = dbHelpers;
