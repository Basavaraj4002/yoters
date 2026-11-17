const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const WEB_DIR = path.join(__dirname, 'apps', 'customer-app', 'build', 'web');

const restaurants = [
  {
    id: 'rest-1',
    name: 'Vidyarthi Bhavan',
    slug: 'vidyarthi-bhavan',
    description: 'Iconic heritage eatery famed for crispy butter masala dosas & filter coffee since 1943.',
    phone: '+91 80 2667 7588',
    email: 'contact@vidyarthibhavan.in',
    addressLine1: '32, Gandhi Bazaar Main Rd, Basavanagudi',
    city: 'Bengaluru',
    state: 'Karnataka',
    postalCode: '560004',
    latitude: 12.9438,
    longitude: 77.5742,
    status: 'ACTIVE',
    isAcceptingOrders: true,
    cuisines: ['South Indian', 'Breakfast', 'Tiffin'],
    tables: [
      { id: 'tbl-1', tableNumber: '1', sectionName: 'Heritage Hall' },
      { id: 'tbl-2', tableNumber: '2', sectionName: 'Heritage Hall' },
      { id: 'tbl-3', tableNumber: '3', sectionName: 'Courtyard' },
      { id: 'tbl-4', tableNumber: '4', sectionName: 'Courtyard' }
    ]
  },
  {
    id: 'rest-2',
    name: 'Truffles Cafe & Burgers',
    slug: 'truffles',
    description: 'Bustling casual dining hub celebrated for gourmet burgers, steaks & decadent desserts.',
    phone: '+91 80 4146 6565',
    email: 'info@truffles.co.in',
    addressLine1: '28, St Marks Road, Ashok Nagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    postalCode: '560001',
    latitude: 12.9719,
    longitude: 77.6009,
    status: 'ACTIVE',
    isAcceptingOrders: true,
    cuisines: ['Continental', 'Burgers', 'American', 'Desserts'],
    tables: [
      { id: 'tbl-11', tableNumber: 'B1', sectionName: 'Ground Floor' },
      { id: 'tbl-12', tableNumber: 'B2', sectionName: 'Mezzanine' }
    ]
  },
  {
    id: 'rest-3',
    name: 'Meghana Foods',
    slug: 'meghana-foods',
    description: 'Authentic fiery Andhra specialities and legendary Dum Biryanis.',
    phone: '+91 80 4110 5577',
    email: 'orders@meghanafoods.co.in',
    addressLine1: '124, Residency Road, Shanthala Nagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    postalCode: '560025',
    latitude: 12.9698,
    longitude: 77.6075,
    status: 'ACTIVE',
    isAcceptingOrders: true,
    cuisines: ['Andhra', 'Biryani', 'South Indian', 'Spicy'],
    tables: []
  },
  {
    id: 'rest-4',
    name: 'CTR — Shri Sagar',
    slug: 'ctr-shri-sagar',
    description: 'Legendary Malleshwaram breakfast spot famous for golden brown Benne Dosas.',
    phone: '+91 80 2331 7531',
    addressLine1: '7th Cross, Margosa Road, Malleshwaram',
    city: 'Bengaluru',
    state: 'Karnataka',
    postalCode: '560003',
    latitude: 12.9984,
    longitude: 77.5707,
    status: 'ACTIVE',
    isAcceptingOrders: true,
    cuisines: ['South Indian', 'Breakfast'],
    tables: []
  }
];

const menuDetails = {
  'vidyarthi-bhavan': {
    restaurant: restaurants[0],
    categories: [
      {
        id: 'cat-1',
        restaurantId: 'rest-1',
        name: 'Heritage Tiffin & Dosa',
        displayOrder: 1,
        items: [
          {
            id: 'm1',
            restaurantId: 'rest-1',
            categoryId: 'cat-1',
            name: 'Crispy Benne Masala Dosa',
            description: 'Crisp golden exterior, fluffy interior, spiced potato mash, red chutney & thick coconut chutney.',
            basePricePaise: 9500,
            dietaryType: 'VEG',
            isAvailable: true,
            preparationTimeMinutes: 12
          },
          {
            id: 'm2',
            restaurantId: 'rest-1',
            categoryId: 'cat-1',
            name: 'Steamed Idli Vada Combo',
            description: 'Two fluffy steamed idlis with one crispy medu vada served with hot sambar and chutney.',
            basePricePaise: 7500,
            dietaryType: 'VEG',
            isAvailable: true,
            preparationTimeMinutes: 8
          },
          {
            id: 'm3',
            restaurantId: 'rest-1',
            categoryId: 'cat-1',
            name: 'Rava Vada',
            description: 'Crispy spiced semolina patty fried to golden perfection with ginger & curry leaves.',
            basePricePaise: 5000,
            dietaryType: 'VEG',
            isAvailable: true,
            preparationTimeMinutes: 10
          }
        ]
      },
      {
        id: 'cat-2',
        restaurantId: 'rest-1',
        name: 'Beverages & Sweets',
        displayOrder: 2,
        items: [
          {
            id: 'm4',
            restaurantId: 'rest-1',
            categoryId: 'cat-2',
            name: 'Degree Filter Coffee',
            description: 'Authentic chicory blend decoction froth filter coffee served in traditional davarah.',
            basePricePaise: 3500,
            dietaryType: 'VEG',
            isAvailable: true,
            preparationTimeMinutes: 5
          },
          {
            id: 'm5',
            restaurantId: 'rest-1',
            categoryId: 'cat-2',
            name: 'Kesari Bath (Saffron Halwa)',
            description: 'Rich semolina dessert infused with pure saffron strands, cashew nuts & ghee.',
            basePricePaise: 5500,
            dietaryType: 'VEG',
            isAvailable: true,
            preparationTimeMinutes: 5
          }
        ]
      }
    ]
  },
  'truffles': {
    restaurant: restaurants[1],
    categories: [
      {
        id: 'cat-10',
        restaurantId: 'rest-2',
        name: 'Gourmet Burgers',
        displayOrder: 1,
        items: [
          {
            id: 't1',
            restaurantId: 'rest-2',
            categoryId: 'cat-10',
            name: 'All American Cheese Burger',
            description: 'Juicy tender grilled patty, double cheddar, caramelised onions, gherkins & special sauce.',
            basePricePaise: 29000,
            dietaryType: 'NON_VEG',
            isAvailable: true,
            preparationTimeMinutes: 18
          },
          {
            id: 't2',
            restaurantId: 'rest-2',
            categoryId: 'cat-10',
            name: 'Crispy Peri Peri Paneer Burger',
            description: 'Golden spiced paneer steak, iceberg lettuce, chipotle mayo in toasted brioche bun.',
            basePricePaise: 24000,
            dietaryType: 'VEG',
            isAvailable: true,
            preparationTimeMinutes: 15
          }
        ]
      }
    ]
  }
};

const orders = [
  {
    id: 'ord-live-101',
    orderNumber: 'YTR-2026-8812',
    checkoutId: 'chk-1',
    restaurantId: 'rest-1',
    restaurantName: 'Vidyarthi Bhavan',
    status: 'PREPARING',
    fulfilmentType: 'DINE_IN',
    totalAmountPaise: 13000,
    items: [
      { id: 'oi-1', menuItemId: 'm1', itemName: 'Crispy Benne Masala Dosa', unitPricePaise: 9500, quantity: 1, totalPricePaise: 9500 },
      { id: 'oi-2', menuItemId: 'm4', itemName: 'Degree Filter Coffee', unitPricePaise: 3500, quantity: 1, totalPricePaise: 3500 }
    ],
    statusEvents: [
      { id: 'e1', newStatus: 'PLACED', notes: 'Order placed by customer at checkout', createdAt: new Date(Date.now() - 15 * 60000).toISOString() },
      { id: 'e2', previousStatus: 'PLACED', newStatus: 'ACCEPTED', notes: 'Accepted by kitchen (ETA: 20 mins)', createdAt: new Date(Date.now() - 12 * 60000).toISOString() },
      { id: 'e3', previousStatus: 'ACCEPTED', newStatus: 'PREPARING', notes: 'Preparation in progress', createdAt: new Date(Date.now() - 4 * 60000).toISOString() }
    ],
    createdAt: new Date(Date.now() - 15 * 60000).toISOString()
  },
  {
    id: 'ord-live-102',
    orderNumber: 'YTR-2026-7731',
    checkoutId: 'chk-2',
    restaurantId: 'rest-2',
    restaurantName: 'Truffles Cafe & Burgers',
    status: 'FULFILLED',
    fulfilmentType: 'TAKEAWAY',
    totalAmountPaise: 29000,
    items: [
      { id: 'oi-3', menuItemId: 't1', itemName: 'All American Cheese Burger', unitPricePaise: 29000, quantity: 1, totalPricePaise: 29000 }
    ],
    statusEvents: [
      { id: 'e4', newStatus: 'PLACED', createdAt: new Date(Date.now() - 86400000).toISOString() },
      { id: 'e5', newStatus: 'ACCEPTED', createdAt: new Date(Date.now() - 86000000).toISOString() },
      { id: 'e6', newStatus: 'FULFILLED', notes: 'Picked up by customer', createdAt: new Date(Date.now() - 85000000).toISOString() }
    ],
    createdAt: new Date(Date.now() - 86400000).toISOString()
  }
];

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf'
};

const server = http.createServer((req, res) => {
  // Add CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const url = req.url.split('?')[0];

  // API Routes
  if (url === '/api/v1/restaurants/public') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(restaurants));
    return;
  }

  if (url.startsWith('/api/v1/menu/public/')) {
    const slug = url.replace('/api/v1/menu/public/', '');
    const data = menuDetails[slug] || menuDetails['vidyarthi-bhavan'];
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
    return;
  }

  if (url === '/api/v1/orders/my-orders') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(orders));
    return;
  }

  if (url.startsWith('/api/v1/orders/')) {
    const id = url.replace('/api/v1/orders/', '');
    const order = orders.find(o => o.id === id) || orders[0];
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(order));
    return;
  }

  if (url === '/api/v1/checkout/my-checkouts') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify([
      {
        id: 'chk-1',
        checkoutNumber: 'CHK-2026-9901',
        userId: 'usr-1',
        totalAmountPaise: 42000,
        paymentStatus: 'CAPTURED',
        paymentMethod: 'ONLINE_RAZORPAY',
        childOrders: orders,
        createdAt: new Date().toISOString()
      }
    ]));
    return;
  }

  if (url === '/api/v1/users/me/addresses') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify([
      { id: 'addr-1', label: 'Home', addressLine1: 'Indiranagar 100ft Rd', city: 'Bengaluru', pinCode: '560038' }
    ]));
    return;
  }

  // Static files from Flutter Web
  let filePath = path.join(WEB_DIR, url === '/' ? 'index.html' : url);
  if (!fs.existsSync(filePath)) {
    filePath = path.join(WEB_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = mimeTypes[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('File not found');
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    }
  });
});

server.listen(PORT, () => {
  console.log(`Live Capture Server running on http://localhost:${PORT}`);
});

