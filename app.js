// Application State and DOM Interaction

// Dynamic Toast Notification System
const Toast = {
  container: null,

  init() {
    this.container = document.createElement('div');
    this.container.className = 'fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none';
    document.body.appendChild(this.container);
  },

  show(message, type = 'success') {
    if (!this.container) this.init();

    const toast = document.createElement('div');
    toast.className = `transform translate-y-2 opacity-0 transition-all duration-300 pointer-events-auto flex items-center gap-3 px-5 py-3.5 rounded-xl shadow-xl text-white text-sm font-semibold max-w-sm`;
    
    // Choose colors and icons
    let bgClass = 'bg-slate-900';
    let iconName = 'info';
    
    if (type === 'success') {
      bgClass = 'bg-emerald-600 shadow-emerald-500/10';
      iconName = 'check-circle';
    } else if (type === 'error') {
      bgClass = 'bg-rose-600 shadow-rose-500/10';
      iconName = 'x-circle';
    } else if (type === 'warning') {
      bgClass = 'bg-amber-500 shadow-amber-500/10';
      iconName = 'alert-triangle';
    }

    toast.className += ` ${bgClass}`;
    toast.innerHTML = `
      <i data-lucide="${iconName}" class="w-5 h-5 shrink-0"></i>
      <span>${message}</span>
    `;

    this.container.appendChild(toast);
    
    // Refresh icons inside the new toast
    if (window.lucide) lucide.createIcons();

    // Trigger animate-in
    setTimeout(() => {
      toast.classList.remove('translate-y-2', 'opacity-0');
    }, 10);

    // Animate-out and remove
    setTimeout(() => {
      toast.classList.add('translate-y-2', 'opacity-0');
      setTimeout(() => {
        toast.remove();
      }, 300);
    }, 3500);
  }
};

// Main State Variables
let currentTab = 'dashboard';
let stationeryItems = [];
let transactionsList = [];

// DOM Elements
const sections = {
  dashboard: document.getElementById('view-dashboard'),
  inventory: document.getElementById('view-inventory'),
  transactions: document.getElementById('view-transactions'),
  reports: document.getElementById('view-reports'),
  users: document.getElementById('view-users')
};

const navButtons = {
  dashboard: document.getElementById('tab-dashboard'),
  inventory: document.getElementById('tab-inventory'),
  transactions: document.getElementById('tab-transactions'),
  reports: document.getElementById('tab-reports'),
  users: document.getElementById('tab-users')
};

// Page Title Mapping
const titleMap = {
  dashboard: 'Dashboard Overview',
  inventory: 'Manage Stationery Inventory',
  transactions: 'Issue & Restock Supplies',
  reports: 'Reports & Audit Logs',
  users: 'Manage Staff Accounts'
};

// Main State Variables
let usersList = [];

// Initial Setup & Event Listeners
document.addEventListener('DOMContentLoaded', async () => {
  // Setup dynamic clocks
  updateClocks();
  setInterval(updateClocks, 1000);

  // Check auth state
  checkAuthState();

  // Attach login submission handler
  document.getElementById('login-form').addEventListener('submit', handleLogin);

  // Attach User registration submission handler
  document.getElementById('add-user-form').addEventListener('submit', handleAddUser);

  // Attach Form Submit Listeners
  document.getElementById('add-item-form').addEventListener('submit', handleAddItem);
  document.getElementById('edit-item-form').addEventListener('submit', handleSaveEdit);
  document.getElementById('issue-stock-form').addEventListener('submit', handleIssueStock);
  document.getElementById('restock-form').addEventListener('submit', handleRestockStock);

  // Selector helper display updates
  document.getElementById('issue-item-select').addEventListener('change', updateIssueHelper);
  document.getElementById('restock-item-select').addEventListener('change', updateRestockHelper);

  // Reports filters
  document.getElementById('report-search').addEventListener('input', renderReportView);
  document.getElementById('report-filter-category').addEventListener('change', renderReportView);
  document.getElementById('report-filter-status').addEventListener('change', renderReportView);
});

// Update clocks and timestamps
function updateClocks() {
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const dateStr = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  
  const liveTimeEl = document.getElementById('live-time');
  if (liveTimeEl) {
    liveTimeEl.textContent = `${dateStr} • ${timeStr}`;
  }

  const printDateEl = document.getElementById('print-date');
  if (printDateEl) {
    printDateEl.textContent = `Date: ${now.toLocaleDateString()} ${now.toLocaleTimeString()}`;
  }

  const reportTimeEl = document.getElementById('report-timestamp');
  if (reportTimeEl) {
    reportTimeEl.textContent = `As of ${dateStr} at ${timeStr}`;
  }
}

// Switches visible panel
function switchTab(tabId) {
  if (!sections[tabId]) return;
  currentTab = tabId;

  // Toggle active tab buttons
  Object.keys(navButtons).forEach(key => {
    const btn = navButtons[key];
    if (key === tabId) {
      btn.className = "nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 bg-brand-600 text-white shadow-md shadow-brand-600/10";
    } else {
      btn.className = "nav-btn w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 text-slate-400 hover:text-slate-100 hover:bg-slate-800/60";
    }
  });

  // Toggle sections
  Object.keys(sections).forEach(key => {
    if (key === tabId) {
      sections[key].classList.remove('hidden');
    } else {
      sections[key].classList.add('hidden');
    }
  });

  // Update page header title
  document.getElementById('page-title').textContent = titleMap[tabId];

  // Refresh target view data
  refreshData();
}

// Fetch database records and update state
async function refreshData() {
  if (!window.dbHelpers) return;

  try {
    stationeryItems = await window.dbHelpers.getItems();
    transactionsList = await window.dbHelpers.getTransactions();

    // Fetch users list if logged in as Admin
    const role = sessionStorage.getItem('userRole');
    if (role === 'Admin') {
      usersList = await window.dbHelpers.getUsers();
      renderUsersView();
    }

    renderDashboardView();
    renderInventoryView();
    renderTransactionsDropdowns();
    renderReportView();
    renderAuditLogsView();

    if (window.lucide) lucide.createIcons();
  } catch (error) {
    console.error('Error refreshing data:', error);
    Toast.show('Error loading offline storage data.', 'error');
  }
}

// RENDER: Dashboard Components
function renderDashboardView() {
  // Calculate KPIs
  const total = stationeryItems.length;
  let available = 0;
  let low = 0;
  let out = 0;

  stationeryItems.forEach(item => {
    if (item.currentStock === 0) {
      out++;
    } else if (item.currentStock <= item.reorderLevel) {
      low++;
    } else {
      available++;
    }
  });

  // Write KPI numbers
  document.getElementById('kpi-total-items').textContent = total;
  document.getElementById('kpi-available-items').textContent = available;
  document.getElementById('kpi-low-stock').textContent = low;
  document.getElementById('kpi-out-of-stock').textContent = out;

  // Manage stock alert banner
  const banner = document.getElementById('alert-banner');
  const bannerText = document.getElementById('alert-banner-text');
  if (out > 0 || low > 0) {
    banner.classList.remove('hidden');
    let text = '';
    if (out > 0) text += `There are currently ${out} stationery items out of stock (level is 0). `;
    if (low > 0) text += `${low} items are at or below warning threshold limits.`;
    bannerText.textContent = text;
  } else {
    banner.classList.add('hidden');
  }

  // Render attention list
  const alertTableBody = document.getElementById('dashboard-alert-table-body');
  alertTableBody.innerHTML = '';

  // Get items needing attention (Out of stock first, then Low stock)
  const priorityItems = stationeryItems.filter(item => item.currentStock <= item.reorderLevel);

  if (priorityItems.length === 0) {
    alertTableBody.innerHTML = `
      <tr>
        <td colspan="5" class="py-8 text-center text-slate-400 font-medium">
          <div class="flex flex-col items-center gap-2">
            <i data-lucide="check" class="w-8 h-8 text-emerald-500 bg-emerald-50 p-1.5 rounded-full"></i>
            <span>All stationery stocks are healthy and fully loaded!</span>
          </div>
        </td>
      </tr>
    `;
  } else {
    priorityItems.forEach(item => {
      const isOut = item.currentStock === 0;
      const statusBadge = isOut 
        ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-100"><span class="w-1.5 h-1.5 rounded-full bg-rose-600"></span>Out of Stock</span>`
        : `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-100"><span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>Low Stock</span>`;

      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50/60 transition';
      tr.innerHTML = `
        <td class="py-3 font-semibold text-slate-900">${item.name}</td>
        <td class="py-3 text-slate-500 text-xs">${item.category}</td>
        <td class="py-3">${statusBadge}</td>
        <td class="py-3 text-right font-bold ${isOut ? 'text-rose-600' : 'text-amber-600'}">${item.currentStock} <span class="text-[10px] text-slate-400 font-medium">${item.unit}</span></td>
        <td class="py-3 text-right">
          <button onclick="quickAction('${item.id}', 'restock')" class="text-xs font-semibold text-brand-600 hover:text-brand-800 hover:underline">Restock</button>
        </td>
      `;
      alertTableBody.appendChild(tr);
    });
  }

  // Render recent activity list
  const activityList = document.getElementById('dashboard-activity-list');
  activityList.innerHTML = '';

  const recentTxs = transactionsList.slice(0, 8); // top 8

  if (recentTxs.length === 0) {
    activityList.innerHTML = `
      <p class="text-center py-6 text-slate-400 text-xs font-medium">No activity log found.</p>
    `;
  } else {
    recentTxs.forEach(tx => {
      const isOut = tx.type === 'OUT';
      const timeAgo = formatTimeAgo(new Date(tx.date));
      
      const itemBox = document.createElement('div');
      itemBox.className = 'flex items-start justify-between border-b border-slate-50 pb-3 last:border-0 last:pb-0';
      itemBox.innerHTML = `
        <div class="flex items-start gap-2.5">
          <div class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${isOut ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'}">
            <i data-lucide="${isOut ? 'arrow-down-right' : 'arrow-up-left'}" class="w-4 h-4"></i>
          </div>
          <div>
            <p class="text-xs font-bold text-slate-800 line-clamp-1">${tx.itemName}</p>
            <p class="text-[10px] text-slate-400 font-medium">
              ${isOut ? `Issued to <span class="text-slate-600 font-semibold">${tx.departmentOrStaff}</span>` : 'Restocked from Supplier'}
              • <span class="text-slate-500 font-semibold">By: ${tx.performedBy || 'admin'}</span>
            </p>
          </div>
        </div>
        <div class="text-right shrink-0">
          <span class="text-xs font-extrabold ${isOut ? 'text-rose-600' : 'text-emerald-600'}">
            ${isOut ? '-' : '+'}${tx.quantity} ${tx.unit}
          </span>
          <p class="text-[9px] text-slate-400 font-medium mt-0.5">${timeAgo}</p>
        </div>
      `;
      activityList.appendChild(itemBox);
    });
  }
}

// RENDER: Inventory Admin Registry
function renderInventoryView() {
  const tableBody = document.getElementById('inventory-table-body');
  tableBody.innerHTML = '';

  document.getElementById('registry-count').textContent = `${stationeryItems.length} items registered`;

  if (stationeryItems.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="6" class="py-12 text-center text-slate-400 font-medium">
          <div class="flex flex-col items-center gap-2">
            <i data-lucide="inbox" class="w-10 h-10 text-slate-300"></i>
            <span>No stationery registered. Use the panel on the left to add one!</span>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  stationeryItems.forEach(item => {
    let statusBadge = '';
    if (item.currentStock === 0) {
      statusBadge = '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-100">Out of Stock</span>';
    } else if (item.currentStock <= item.reorderLevel) {
      statusBadge = '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-100">Low Stock</span>';
    } else {
      statusBadge = '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">Available</span>';
    }

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/60 transition';
    tr.innerHTML = `
      <td class="py-3 font-semibold text-slate-900">${item.name}</td>
      <td class="py-3 text-slate-500 text-xs">${item.category}</td>
      <td class="py-3">${statusBadge}</td>
      <td class="py-3 text-right font-bold text-slate-800">${item.currentStock} <span class="text-[10px] text-slate-400 font-medium">${item.unit}</span></td>
      <td class="py-3 text-right font-medium text-slate-600">${item.reorderLevel} <span class="text-[10px] text-slate-400 font-medium">${item.unit}</span></td>
      <td class="py-3 text-center">
        <div class="flex items-center justify-center gap-3">
          <button onclick="openEditModal('${item.id}')" class="text-slate-400 hover:text-brand-600 transition" title="Edit Item">
            <i data-lucide="edit-2" class="w-4 h-4"></i>
          </button>
          <button onclick="handleDeleteItem('${item.id}', '${item.name.replace(/'/g, "\\'")}')" class="text-slate-400 hover:text-rose-600 transition" title="Delete Item">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </td>
    `;
    tableBody.appendChild(tr);
  });
}

// RENDER: Options for Transactions View Dropdowns
function renderTransactionsDropdowns() {
  const issueSelect = document.getElementById('issue-item-select');
  const restockSelect = document.getElementById('restock-item-select');

  issueSelect.innerHTML = '<option value="" disabled selected>-- Select stationery item --</option>';
  restockSelect.innerHTML = '<option value="" disabled selected>-- Select stationery item --</option>';

  if (stationeryItems.length === 0) {
    issueSelect.innerHTML = '<option value="" disabled>No items available to issue</option>';
    restockSelect.innerHTML = '<option value="" disabled>No items available to restock</option>';
    return;
  }

  stationeryItems.forEach(item => {
    // Only allow issuing if there's stock
    const outLabel = item.currentStock === 0 ? ' (OUT OF STOCK)' : '';
    const issueOpt = `<option value="${item.id}" ${item.currentStock === 0 ? 'disabled' : ''}>${item.name} [Stock: ${item.currentStock} ${item.unit}]${outLabel}</option>`;
    const restockOpt = `<option value="${item.id}">${item.name} [Stock: ${item.currentStock} ${item.unit}]</option>`;

    issueSelect.innerHTML += issueOpt;
    restockSelect.innerHTML += restockOpt;
  });

  // Clean helper texts
  document.getElementById('issue-item-stock-helper').classList.add('hidden');
  document.getElementById('restock-item-stock-helper').classList.add('hidden');
}

// RENDER: Report Table with Filters
function renderReportView() {
  const query = document.getElementById('report-search').value.toLowerCase().trim();
  const filterCat = document.getElementById('report-filter-category').value;
  const filterStatus = document.getElementById('report-filter-status').value;

  const tableBody = document.getElementById('report-table-body');
  tableBody.innerHTML = '';

  const filtered = stationeryItems.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(query) || item.category.toLowerCase().includes(query);
    const matchesCategory = filterCat === 'All' || item.category === filterCat;
    
    let matchesStatus = true;
    if (filterStatus === 'Out of Stock') {
      matchesStatus = item.currentStock === 0;
    } else if (filterStatus === 'Low Stock') {
      matchesStatus = item.currentStock > 0 && item.currentStock <= item.reorderLevel;
    } else if (filterStatus === 'Available') {
      matchesStatus = item.currentStock > item.reorderLevel;
    }

    return matchesSearch && matchesCategory && matchesStatus;
  });

  if (filtered.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="7" class="py-8 text-center text-slate-400 font-medium">
          No records match your filters.
        </td>
      </tr>
    `;
    return;
  }

  filtered.forEach(item => {
    let statusText = '';
    let statusClass = '';
    if (item.currentStock === 0) {
      statusText = 'Out of Stock';
      statusClass = 'text-rose-600 font-bold';
    } else if (item.currentStock <= item.reorderLevel) {
      statusText = 'Low Stock';
      statusClass = 'text-amber-500 font-bold';
    } else {
      statusText = 'Available';
      statusClass = 'text-emerald-600 font-medium';
    }

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/60 transition';
    tr.innerHTML = `
      <td class="p-3 text-slate-400 font-mono text-xs">#${item.id}</td>
      <td class="p-3 font-semibold text-slate-800">${item.name}</td>
      <td class="p-3 text-slate-500 text-xs">${item.category}</td>
      <td class="p-3 ${statusClass}">${statusText}</td>
      <td class="p-3 text-right font-extrabold text-slate-900">${item.currentStock}</td>
      <td class="p-3 text-right text-slate-500 font-medium">${item.reorderLevel}</td>
      <td class="p-3 text-slate-400 font-medium">${item.unit}</td>
    `;
    tableBody.appendChild(tr);
  });
}

// Helpers for transaction select box updates
function updateIssueHelper() {
  const select = document.getElementById('issue-item-select');
  const helper = document.getElementById('issue-item-stock-helper');
  const stockSpan = document.getElementById('issue-helper-stock');
  const unitSpan = document.getElementById('issue-helper-unit');

  const itemId = select.value;
  if (!itemId) {
    helper.classList.add('hidden');
    return;
  }

  const item = stationeryItems.find(i => i.id === Number(itemId));
  if (item) {
    stockSpan.textContent = item.currentStock;
    unitSpan.textContent = item.unit;
    helper.classList.remove('hidden');
    // Set max attribute on quantity input
    document.getElementById('issue-qty').max = item.currentStock;
  }
}

function updateRestockHelper() {
  const select = document.getElementById('restock-item-select');
  const helper = document.getElementById('restock-item-stock-helper');
  const stockSpan = document.getElementById('restock-helper-stock');
  const unitSpan = document.getElementById('restock-helper-unit');

  const itemId = select.value;
  if (!itemId) {
    helper.classList.add('hidden');
    return;
  }

  const item = stationeryItems.find(i => i.id === Number(itemId));
  if (item) {
    stockSpan.textContent = item.currentStock;
    unitSpan.textContent = item.unit;
    helper.classList.remove('hidden');
  }
}

// Form Handlers: Add Item
async function handleAddItem(e) {
  e.preventDefault();
  if (!window.dbHelpers) return;

  const name = document.getElementById('add-name').value;
  const category = document.getElementById('add-category').value;
  const unit = document.getElementById('add-unit').value;
  const stock = Number(document.getElementById('add-stock').value);
  const reorder = Number(document.getElementById('add-reorder').value);

  try {
    const newId = await window.dbHelpers.addItem({
      name,
      category,
      unit,
      currentStock: stock,
      reorderLevel: reorder
    });

    // Record initial stock IN transaction if starting stock is > 0
    if (stock > 0 && newId) {
      await db.transactions.add({
        itemId: newId,
        type: 'IN',
        quantity: stock,
        departmentOrStaff: 'Supplier (Initial)',
        date: new Date().toISOString()
      });
    }

    Toast.show(`Item "${name}" registered successfully.`);
    document.getElementById('add-item-form').reset();
    await refreshData();
  } catch (error) {
    console.error(error);
    Toast.show('Failed to register item.', 'error');
  }
}

// Edit Modal Interactions
async function openEditModal(id) {
  if (!window.dbHelpers) return;
  try {
    const item = await window.dbHelpers.getItem(id);
    if (!item) return;

    document.getElementById('edit-id').value = item.id;
    document.getElementById('edit-name').value = item.name;
    document.getElementById('edit-category').value = item.category;
    document.getElementById('edit-unit').value = item.unit;
    document.getElementById('edit-reorder').value = item.reorderLevel;

    document.getElementById('edit-modal').classList.remove('hidden');
  } catch (error) {
    console.error(error);
    Toast.show('Could not retrieve item data.', 'error');
  }
}

function closeEditModal() {
  document.getElementById('edit-modal').classList.add('hidden');
}

async function handleSaveEdit(e) {
  e.preventDefault();
  if (!window.dbHelpers) return;

  const id = document.getElementById('edit-id').value;
  const name = document.getElementById('edit-name').value;
  const category = document.getElementById('edit-category').value;
  const unit = document.getElementById('edit-unit').value;
  const reorder = Number(document.getElementById('edit-reorder').value);

  try {
    await window.dbHelpers.updateItem(id, { name, category, unit, reorderLevel: reorder });
    closeEditModal();
    Toast.show('Changes saved successfully.');
    await refreshData();
  } catch (error) {
    console.error(error);
    Toast.show('Failed to save changes.', 'error');
  }
}

// Delete item click
async function handleDeleteItem(id, name) {
  if (!window.dbHelpers) return;
  const confirmed = confirm(`Are you sure you want to delete "${name}"?\nAll associated transaction history will also be permanently deleted.`);
  if (!confirmed) return;

  try {
    await window.dbHelpers.deleteItem(id);
    Toast.show(`Item "${name}" and all logs deleted.`, 'warning');
    await refreshData();
  } catch (error) {
    console.error(error);
    Toast.show('Failed to delete item.', 'error');
  }
}

// Form Handlers: Issue Stock (POS Stock Out)
async function handleIssueStock(e) {
  e.preventDefault();
  if (!window.dbHelpers) return;

  const itemId = document.getElementById('issue-item-select').value;
  const qty = Number(document.getElementById('issue-qty').value);
  const recipient = document.getElementById('issue-recipient').value;
  const performedBy = sessionStorage.getItem('loggedInUser') || 'admin';

  if (!itemId) {
    Toast.show('Please select an item.', 'error');
    return;
  }

  try {
    await window.dbHelpers.issueItem(itemId, qty, recipient, performedBy);
    const item = stationeryItems.find(i => i.id === Number(itemId));
    
    Toast.show(`Successfully issued ${qty} ${item ? item.unit : 'units'} of ${item ? item.name : ''}.`);
    document.getElementById('issue-stock-form').reset();
    await refreshData();
  } catch (error) {
    Toast.show(error.message || 'Transaction failed.', 'error');
  }
}

// Form Handlers: Restock Stock (Stock In)
async function handleRestockStock(e) {
  e.preventDefault();
  if (!window.dbHelpers) return;

  const itemId = document.getElementById('restock-item-select').value;
  const qty = Number(document.getElementById('restock-qty').value);
  const performedBy = sessionStorage.getItem('loggedInUser') || 'admin';

  if (!itemId) {
    Toast.show('Please select an item.', 'error');
    return;
  }

  try {
    await window.dbHelpers.restockItem(itemId, qty, performedBy);
    const item = stationeryItems.find(i => i.id === Number(itemId));
    
    Toast.show(`Successfully restocked ${qty} ${item ? item.unit : 'units'} of ${item ? item.name : ''}.`);
    document.getElementById('restock-form').reset();
    await refreshData();
  } catch (error) {
    Toast.show(error.message || 'Transaction failed.', 'error');
  }
}

// Action button from Dashboard Attention list
function quickAction(itemId, action) {
  switchTab('transactions');
  if (action === 'restock') {
    const select = document.getElementById('restock-item-select');
    select.value = itemId;
    // trigger helper text
    updateRestockHelper();
    document.getElementById('restock-qty').focus();
  }
}

// Formatting Helper: simple time ago string
function formatTimeAgo(date) {
  const seconds = Math.floor((new Date() - date) / 1000);
  let interval = Math.floor(seconds / 31536000);

  if (interval >= 1) return interval + "y ago";
  interval = Math.floor(seconds / 2592000);
  if (interval >= 1) return interval + "mo ago";
  interval = Math.floor(seconds / 86400);
  if (interval >= 1) return interval + "d ago";
  interval = Math.floor(seconds / 3600);
  if (interval >= 1) return interval + "h ago";
  interval = Math.floor(seconds / 60);
  if (interval >= 1) return interval + "m ago";
  return seconds < 10 ? "just now" : Math.floor(seconds) + "s ago";
}

// Check if user session is valid
function checkAuthState() {
  const isLoggedIn = sessionStorage.getItem('isLoggedIn') === 'true';
  const appContainer = document.getElementById('app-container');
  const loginContainer = document.getElementById('login-container');

  if (isLoggedIn) {
    appContainer.classList.remove('hidden');
    loginContainer.classList.add('hidden');

    // Get session info
    const username = sessionStorage.getItem('loggedInUser') || 'admin';
    const role = sessionStorage.getItem('userRole') || 'Admin';

    // Show/Hide Manage Users Sidebar tab based on role
    const tabUsers = document.getElementById('tab-users');
    if (role === 'Admin') {
      tabUsers.classList.remove('hidden');
    } else {
      tabUsers.classList.add('hidden');
      // If user is currently on 'users' tab but role is not Admin, redirect to dashboard
      if (currentTab === 'users') {
        switchTab('dashboard');
      }
    }

    // Update profile badge in header
    document.getElementById('user-badge-name').textContent = username;
    document.getElementById('user-badge-role').textContent = role === 'Admin' ? 'Administrator' : 'Stores Officer';
    document.getElementById('user-badge-initial').textContent = username.charAt(0).toUpperCase();

    refreshData(); // load views
  } else {
    appContainer.classList.add('hidden');
    loginContainer.classList.remove('hidden');
    
    // Clear session storage values
    sessionStorage.removeItem('isLoggedIn');
    sessionStorage.removeItem('loggedInUser');
    sessionStorage.removeItem('userRole');
  }

  if (window.lucide) lucide.createIcons();
}

// Handle login form submission
async function handleLogin(e) {
  e.preventDefault();
  
  const usernameInput = document.getElementById('login-username').value.trim();
  const passwordInput = document.getElementById('login-password').value;
  const errorBanner = document.getElementById('login-error-banner');
  const errorMessage = document.getElementById('login-error-message');

  if (!window.dbHelpers) return;

  try {
    const user = await window.dbHelpers.authenticateUser(usernameInput, passwordInput);
    
    if (user) {
      // Save session state
      sessionStorage.setItem('isLoggedIn', 'true');
      sessionStorage.setItem('loggedInUser', user.username);
      sessionStorage.setItem('userRole', user.role);
      
      errorBanner.classList.add('hidden');
      
      // Update UI view states
      checkAuthState();
      
      // Welcome message
      Toast.show(`Welcome back, ${user.username}!`);
      
      // Clear inputs
      document.getElementById('login-username').value = '';
      document.getElementById('login-password').value = '';
    } else {
      // Show error banner
      errorMessage.textContent = 'Invalid username or password. Please try again.';
      errorBanner.classList.remove('hidden');
      Toast.show('Authentication failed.', 'error');
    }
  } catch (err) {
    console.error(err);
    Toast.show('Database error during authentication.', 'error');
  }
}

// Handle logout action
function handleLogout() {
  const confirmLogout = confirm('Are you sure you want to sign out?');
  if (confirmLogout) {
    sessionStorage.removeItem('isLoggedIn');
    sessionStorage.removeItem('loggedInUser');
    sessionStorage.removeItem('userRole');
    checkAuthState();
    Toast.show('Successfully logged out.', 'info');
  }
}

// Form Handlers: Add User
async function handleAddUser(e) {
  e.preventDefault();
  if (!window.dbHelpers) return;

  const usernameInput = document.getElementById('user-username');
  const passwordInput = document.getElementById('user-password');
  const roleInput = document.getElementById('user-role');

  const username = usernameInput.value.trim();
  const password = passwordInput.value;
  const role = roleInput.value;

  try {
    await window.dbHelpers.addUser({ username, password, role });
    Toast.show(`User "${username}" registered successfully.`);
    document.getElementById('add-user-form').reset();
    await refreshData();
  } catch (error) {
    Toast.show(error.message || 'Failed to create user.', 'error');
  }
}

// Handler: Delete User
async function handleDeleteUser(id, username) {
  if (!window.dbHelpers) return;
  
  const currentLoggedIn = sessionStorage.getItem('loggedInUser');
  if (currentLoggedIn.toLowerCase() === username.toLowerCase()) {
    Toast.show('You cannot delete your own active account!', 'error');
    return;
  }

  const confirmed = confirm(`Are you sure you want to delete user account "${username}"?`);
  if (!confirmed) return;

  try {
    await window.dbHelpers.deleteUser(id);
    Toast.show(`User "${username}" deleted.`, 'warning');
    await refreshData();
  } catch (error) {
    Toast.show(error.message || 'Failed to delete user.', 'error');
  }
}

// RENDER: Users View Table
function renderUsersView() {
  const tableBody = document.getElementById('users-table-body');
  if (!tableBody) return;
  tableBody.innerHTML = '';

  if (usersList.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="3" class="py-8 text-center text-slate-400 font-medium">
          No users registered.
        </td>
      </tr>
    `;
    return;
  }

  usersList.forEach(user => {
    const isAdmin = user.role === 'Admin';
    const isPrimaryAdmin = user.username.toLowerCase() === 'admin';

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/60 transition';
    tr.innerHTML = `
      <td class="py-3 font-semibold text-slate-900 flex items-center gap-2">
        <div class="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-600">
          <i data-lucide="user" class="w-4 h-4"></i>
        </div>
        <span>${user.username}</span>
      </td>
      <td class="py-3">
        <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${isAdmin ? 'bg-indigo-50 text-indigo-700 border border-indigo-100' : 'bg-slate-100 text-slate-700 border border-slate-200'}">
          ${user.role}
        </span>
      </td>
      <td class="py-3 text-center">
        ${isPrimaryAdmin ? `
          <span class="text-xs text-slate-400 font-medium">System Core</span>
        ` : `
          <button onclick="handleDeleteUser('${user.id}', '${user.username}')" class="text-slate-400 hover:text-rose-600 transition" title="Delete User">
            <i data-lucide="user-minus" class="w-4 h-4"></i>
          </button>
        `}
      </td>
    `;
    tableBody.appendChild(tr);
  });
  
  if (window.lucide) lucide.createIcons();
}

// RENDER: Reports Audit Logs Table
function renderAuditLogsView() {
  const auditBody = document.getElementById('audit-log-table-body');
  if (!auditBody) return;
  auditBody.innerHTML = '';

  if (transactionsList.length === 0) {
    auditBody.innerHTML = `
      <tr>
        <td colspan="7" class="py-8 text-center text-slate-400 font-medium">
          No audit logs recorded yet.
        </td>
      </tr>
    `;
    return;
  }

  transactionsList.forEach(tx => {
    const isOut = tx.type === 'OUT';
    const txDate = new Date(tx.date).toLocaleString();

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/60 transition';
    tr.innerHTML = `
      <td class="p-3 text-slate-400 font-mono text-xs">#${tx.id}</td>
      <td class="p-3 text-slate-500 text-xs">${txDate}</td>
      <td class="p-3 font-semibold text-slate-800">${tx.itemName}</td>
      <td class="p-3">
        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${isOut ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}">
          ${isOut ? 'Issued (Stock Out)' : 'Restocked (Stock In)'}
        </span>
      </td>
      <td class="p-3 text-right font-extrabold text-slate-900">${tx.quantity} <span class="text-[10px] text-slate-400 font-normal">${tx.unit}</span></td>
      <td class="p-3 text-slate-600 font-medium">${isOut ? tx.departmentOrStaff : 'Supplier (Purchase)'}</td>
      <td class="p-3 text-slate-700 font-semibold"><span class="inline-flex items-center gap-1"><i data-lucide="user" class="w-3.5 h-3.5 text-slate-400"></i>${tx.performedBy || 'admin'}</span></td>
    `;
    auditBody.appendChild(tr);
  });
  
  if (window.lucide) lucide.createIcons();
}
