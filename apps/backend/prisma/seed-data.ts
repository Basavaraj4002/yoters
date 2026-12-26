import { DietaryType } from '@prisma/client';

export interface SeedMenuItem {
  name: string;
  description: string;
  dietaryType: DietaryType;
  basePricePaise: number;
  preparationTimeMinutes: number;
  imageFile?: string;
}

const IMAGE_RULES: Array<[RegExp, string]> = [
  [/dosa|pongal|khara bath/i, 'masala-dosa.jpg'],
  [/idli|vada/i, 'idli-vada.jpg'],
  [/biryani/i, 'biryani.jpg'],
  [/burger/i, 'burger.jpg'],
  [/pizza/i, 'pizza.jpg'],
  [/coffee|cold brew|latte|cappuccino/i, 'coffee.jpg'],
  [/dbc|fudge|lychee|crumble|brownie|halwa|custard|shake|croissant/i, 'sundae.jpg'],
  [/kebab|al-faham|parotta|kheema/i, 'kebab-ghee-rice.jpg'],
  [/pasta|alfredo|sourdough|nachos/i, 'pasta-sandwich.jpg'],
];

export function getMenuItemImageFile(itemName: string): string {
  for (const [pattern, file] of IMAGE_RULES) {
    if (pattern.test(itemName)) {
      return file;
    }
  }
  return 'curry-cutlet.jpg';
}

export interface SeedMenuCategory {
  name: string;
  description: string;
  displayOrder: number;
  items: SeedMenuItem[];
}

export interface SeedTable {
  tableNumber: string;
  seatingCapacity: number;
  sectionName: string;
}

export interface SeedOwner {
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
}

export const BENGALURU_CUSTOMERS: SeedOwner[] = [
  { email: 'ananya.rao@yoters.com', phone: '+919845011111', firstName: 'Ananya', lastName: 'Rao' },
  { email: 'karthik.nair@yoters.com', phone: '+919845022222', firstName: 'Karthik', lastName: 'Nair' },
  { email: 'priya.menon@yoters.com', phone: '+919845033333', firstName: 'Priya', lastName: 'Menon' },
  { email: 'rohan.desai@yoters.com', phone: '+919845044444', firstName: 'Rohan', lastName: 'Desai' },
  { email: 'sneha.iyer@yoters.com', phone: '+919845055555', firstName: 'Sneha', lastName: 'Iyer' },
];

export interface SeedRestaurant {
  name: string;
  slug: string;
  legalName: string;
  fssaiLicenseNumber: string;
  gstin: string;
  phone: string;
  email: string;
  addressLine1: string;
  postalCode: string;
  latitude: number;
  longitude: number;
  commissionRatePercentage: number;
  maxDeliveryRadiusKm: number;
  deliveryFeePaise: number;
  labels?: string[];
  owner: SeedOwner;
  tables: SeedTable[];
  categories: SeedMenuCategory[];
}

export const BENGALURU_RESTAURANTS: SeedRestaurant[] = [
  {
    name: 'MTR (Mavalli Tiffin Rooms)',
    slug: 'mtr-lalbagh-road',
    legalName: 'Mavalli Tiffin Rooms Private Limited',
    fssaiLicenseNumber: '11220001000001',
    gstin: '29AABCM1234A1Z5',
    phone: '+918022220022',
    email: 'orders@mtrbengaluru.example.com',
    addressLine1: '14, Lalbagh Road, Mavalli',
    postalCode: '560027',
    latitude: 12.9552,
    longitude: 77.5855,
    commissionRatePercentage: 10.0,
    maxDeliveryRadiusKm: 8.0,
    deliveryFeePaise: 3000,
    owner: {
      email: 'owner.mtr@yoters.com',
      phone: '+918022220022',
      firstName: 'Vikram',
      lastName: 'Maiya',
    },
    tables: [
      { tableNumber: 'MTR-1', seatingCapacity: 2, sectionName: 'Heritage Hall' },
      { tableNumber: 'MTR-2', seatingCapacity: 4, sectionName: 'Heritage Hall' },
      { tableNumber: 'MTR-3', seatingCapacity: 6, sectionName: 'Family Dining' },
    ],
    categories: [
      {
        name: 'Signature Tiffins',
        description: 'Traditional South Indian breakfast classics',
        displayOrder: 1,
        items: [
          {
            name: 'Rava Idli',
            description: 'Steamed semolina cake tempered with mustard, cashews, and curry leaves, served with saagu',
            dietaryType: DietaryType.VEG,
            basePricePaise: 9000,
            preparationTimeMinutes: 10,
          },
          {
            name: 'Masala Dosa',
            description: 'Crisp golden dosa roasted with pure ghee and stuffed with spiced potato palya',
            dietaryType: DietaryType.VEG,
            basePricePaise: 13500,
            preparationTimeMinutes: 15,
          },
          {
            name: 'Khara Bath & Kesari Bath (Chow Chow Bath)',
            description: 'Savory semolina upma paired with saffron-infused sweet pineapple kesari',
            dietaryType: DietaryType.VEG,
            basePricePaise: 11000,
            preparationTimeMinutes: 12,
          },
        ],
      },
      {
        name: 'Sweets & Filter Coffee',
        description: 'Classic desserts and brass-tumbler kaapi',
        displayOrder: 2,
        items: [
          {
            name: 'Badam Halwa',
            description: 'Rich slow-cooked almond fudge prepared in pure ghee',
            dietaryType: DietaryType.VEG,
            basePricePaise: 12000,
            preparationTimeMinutes: 10,
          },
          {
            name: 'MTR Special Filter Coffee',
            description: 'Freshly brewed Peaberry & Plantation A blend with frothy milk',
            dietaryType: DietaryType.VEG,
            basePricePaise: 5500,
            preparationTimeMinutes: 5,
          },
        ],
      },
    ],
  },
  {
    name: 'Vidyarthi Bhavan',
    slug: 'vidyarthi-bhavan-basavanagudi',
    legalName: 'Vidyarthi Bhavan Hospitality LLP',
    fssaiLicenseNumber: '11220001000002',
    gstin: '29AABCV2345B1Z3',
    phone: '+918026677588',
    email: 'orders@vidyarthibhavan.example.com',
    addressLine1: '32, Gandhi Bazaar Main Road, Basavanagudi',
    postalCode: '560004',
    latitude: 12.945,
    longitude: 77.5714,
    commissionRatePercentage: 10.0,
    maxDeliveryRadiusKm: 7.0,
    deliveryFeePaise: 2500,
    owner: {
      email: 'owner.vidyarthi@yoters.com',
      phone: '+918026677588',
      firstName: 'Arun',
      lastName: 'Adiga',
    },
    tables: [
      { tableNumber: 'VB-1', seatingCapacity: 4, sectionName: 'Main Hall' },
      { tableNumber: 'VB-2', seatingCapacity: 4, sectionName: 'Main Hall' },
      { tableNumber: 'VB-3', seatingCapacity: 6, sectionName: 'Corner Booth' },
    ],
    categories: [
      {
        name: 'Iconic Dosas',
        description: 'Thick, crisp, butter-laden Gandhi Bazaar dosas',
        displayOrder: 1,
        items: [
          {
            name: 'Benne Masala Dosa',
            description: 'Signature thick crisp dosa drenched in white butter with spiced potato filling and coconut chutney',
            dietaryType: DietaryType.VEG,
            basePricePaise: 11500,
            preparationTimeMinutes: 15,
          },
          {
            name: 'Sagu Masala Dosa',
            description: 'Crisp dosa served with mildly spiced mixed vegetable sagu',
            dietaryType: DietaryType.VEG,
            basePricePaise: 11500,
            preparationTimeMinutes: 15,
          },
          {
            name: 'Plain Dosa',
            description: 'Golden crisp dosa roasted with butter, served with signature chutney',
            dietaryType: DietaryType.VEG,
            basePricePaise: 9000,
            preparationTimeMinutes: 12,
          },
        ],
      },
      {
        name: 'Tiffins & Beverages',
        description: 'Crisp vadas, idlis, and filter coffee',
        displayOrder: 2,
        items: [
          {
            name: 'Uddina Vada (2 Pcs)',
            description: 'Crispy urad dal fritters with a fluffy center',
            dietaryType: DietaryType.VEG,
            basePricePaise: 7500,
            preparationTimeMinutes: 10,
          },
          {
            name: 'Idli Vada Combo',
            description: 'Two soft steamed idlis paired with one crisp uddina vada and sambar',
            dietaryType: DietaryType.VEG,
            basePricePaise: 9500,
            preparationTimeMinutes: 10,
          },
          {
            name: 'Filter Coffee',
            description: 'Traditional South Indian decoction coffee',
            dietaryType: DietaryType.VEG,
            basePricePaise: 4500,
            preparationTimeMinutes: 5,
          },
        ],
      },
    ],
  },
  {
    name: 'Meghana Foods',
    slug: 'meghana-foods-koramangala',
    legalName: 'Meghana Foods & Hospitality Pvt Ltd',
    fssaiLicenseNumber: '11220001000003',
    gstin: '29AABCM3456C1Z1',
    phone: '+918041122334',
    email: 'orders@meghanafoods.example.com',
    addressLine1: '124, 1st A Cross, 5th Block, Koramangala',
    postalCode: '560095',
    latitude: 12.9345,
    longitude: 77.6197,
    commissionRatePercentage: 12.0,
    maxDeliveryRadiusKm: 10.0,
    deliveryFeePaise: 4000,
    owner: {
      email: 'owner.meghana@yoters.com',
      phone: '+918041122334',
      firstName: 'Kiran',
      lastName: 'Reddy',
    },
    tables: [
      { tableNumber: 'MF-1', seatingCapacity: 2, sectionName: 'Ground Floor' },
      { tableNumber: 'MF-2', seatingCapacity: 4, sectionName: 'Ground Floor' },
      { tableNumber: 'MF-3', seatingCapacity: 6, sectionName: 'First Floor' },
    ],
    categories: [
      {
        name: 'Andhra Biryanis',
        description: 'Aromatic basmati biryanis served with raita and mirchi ka salan',
        displayOrder: 1,
        items: [
          {
            name: 'Meghana Special Chicken Biryani',
            description: 'Fragrant basmati rice layered with boneless spicy Andhra-style chicken roast',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 34000,
            preparationTimeMinutes: 25,
          },
          {
            name: 'Boneless Chicken Biryani',
            description: 'Succulent boneless chicken pieces cooked with whole spices and saffron rice',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 35000,
            preparationTimeMinutes: 25,
          },
          {
            name: 'Paneer Biryani',
            description: 'Cottage cheese cubes tossed in spiced Andhra masala layered with basmati rice',
            dietaryType: DietaryType.VEG,
            basePricePaise: 29500,
            preparationTimeMinutes: 20,
          },
        ],
      },
      {
        name: 'Starters & Curries',
        description: 'Fiery Andhra appetizers and accompaniments',
        displayOrder: 2,
        items: [
          {
            name: 'Chicken 65',
            description: 'Deep-fried spiced chicken bites tossed with curry leaves and green chillies',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 29000,
            preparationTimeMinutes: 20,
          },
          {
            name: 'Chilli Paneer',
            description: 'Crispy paneer tossed with bell peppers, garlic, and spicy soy-chilli glaze',
            dietaryType: DietaryType.VEG,
            basePricePaise: 26000,
            preparationTimeMinutes: 18,
          },
        ],
      },
    ],
  },
  {
    name: 'The Rameshwaram Cafe',
    slug: 'rameshwaram-cafe-indiranagar',
    legalName: 'Rameshwaram Cafe Enterprises Pvt Ltd',
    fssaiLicenseNumber: '11220001000004',
    gstin: '29AABCR4567D1Z9',
    phone: '+918041239876',
    email: 'orders@rameshwaramcafe.example.com',
    addressLine1: '2984, 12th Main Road, HAL 2nd Stage, Indiranagar',
    postalCode: '560038',
    latitude: 12.9718,
    longitude: 77.6412,
    commissionRatePercentage: 11.0,
    maxDeliveryRadiusKm: 9.0,
    deliveryFeePaise: 3500,
    owner: {
      email: 'owner.rameshwaram@yoters.com',
      phone: '+918041239876',
      firstName: 'Raghavendra',
      lastName: 'Rao',
    },
    tables: [
      { tableNumber: 'RC-1', seatingCapacity: 2, sectionName: 'Outdoor Counter' },
      { tableNumber: 'RC-2', seatingCapacity: 4, sectionName: 'Courtyard' },
      { tableNumber: 'RC-3', seatingCapacity: 4, sectionName: 'Courtyard' },
    ],
    categories: [
      {
        name: 'Ghee Podi Specials',
        description: 'Rich pure-ghee and gunpowder-spiced tiffins',
        displayOrder: 1,
        items: [
          {
            name: 'Ghee Podi Idli (2 Pcs)',
            description: 'Pillowy idlis coated generously in aromatic mulgapodi and melted cow ghee',
            dietaryType: DietaryType.VEG,
            basePricePaise: 12000,
            preparationTimeMinutes: 10,
          },
          {
            name: 'Ghee Podi Masala Dosa',
            description: 'Crisp dosa dusted with spiced lentil podi, potato masala, and pure ghee',
            dietaryType: DietaryType.VEG,
            basePricePaise: 15500,
            preparationTimeMinutes: 15,
          },
          {
            name: 'Garlic Roast Dosa',
            description: 'Thin crisp dosa smeared with roasted garlic chutney and ghee',
            dietaryType: DietaryType.VEG,
            basePricePaise: 14500,
            preparationTimeMinutes: 15,
          },
        ],
      },
      {
        name: 'Rice Baths & Filter Kaapi',
        description: 'Comforting rice dishes and hot beverages',
        displayOrder: 2,
        items: [
          {
            name: 'Ven Pongal',
            description: 'Creamy rice and moong dal tempered with black pepper, cumin, cashews, and ghee',
            dietaryType: DietaryType.VEG,
            basePricePaise: 11000,
            preparationTimeMinutes: 12,
          },
          {
            name: 'Sakkarai Pongal',
            description: 'Sweet jaggery-simmered rice pudding topped with ghee-roasted cashews and raisins',
            dietaryType: DietaryType.VEG,
            basePricePaise: 11500,
            preparationTimeMinutes: 10,
          },
          {
            name: 'Filter Coffee',
            description: 'Strong Chikmagalur coffee served piping hot',
            dietaryType: DietaryType.VEG,
            basePricePaise: 5000,
            preparationTimeMinutes: 5,
          },
        ],
      },
    ],
  },
  {
    name: 'Truffles',
    slug: 'truffles-st-marks-road',
    legalName: 'Truffles Hospitality Pvt Ltd',
    fssaiLicenseNumber: '11220001000005',
    gstin: '29AABCT5678E1Z7',
    phone: '+918041556677',
    email: 'orders@truffles.example.com',
    addressLine1: '22, St. Marks Road, Ashok Nagar',
    postalCode: '560001',
    latitude: 12.9719,
    longitude: 77.6012,
    commissionRatePercentage: 12.0,
    maxDeliveryRadiusKm: 10.0,
    deliveryFeePaise: 4000,
    owner: {
      email: 'owner.truffles@yoters.com',
      phone: '+918041556677',
      firstName: 'Nikhil',
      lastName: 'Verma',
    },
    tables: [
      { tableNumber: 'TR-1', seatingCapacity: 2, sectionName: 'Indoor' },
      { tableNumber: 'TR-2', seatingCapacity: 4, sectionName: 'Indoor' },
      { tableNumber: 'TR-3', seatingCapacity: 6, sectionName: 'Mezzanine' },
    ],
    categories: [
      {
        name: 'Signature Burgers',
        description: 'Served with crispy fries and house coleslaw',
        displayOrder: 1,
        items: [
          {
            name: 'All American Cheese Burger (Chicken)',
            description: 'Juicy grilled chicken patty topped with melted cheddar, caramelized onions, and house sauce',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 29500,
            preparationTimeMinutes: 20,
          },
          {
            name: 'Veg Peri Peri Burger',
            description: 'Crispy herb-crusted vegetable patty with fiery peri-peri mayo and cheddar',
            dietaryType: DietaryType.VEG,
            basePricePaise: 25500,
            preparationTimeMinutes: 18,
          },
          {
            name: 'Tandoori Chicken Burger',
            description: 'Char-grilled tandoori chicken fillet with mint mayo and pickled onions',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 30500,
            preparationTimeMinutes: 20,
          },
        ],
      },
      {
        name: 'Pastas & Thick Shakes',
        description: 'Hearty comfort mains and classic milkshakes',
        displayOrder: 2,
        items: [
          {
            name: 'Creamy Alfredo Penne (Veg)',
            description: 'Penne tossed in rich parmesan cream sauce with broccoli, olives, and garlic bread',
            dietaryType: DietaryType.VEG,
            basePricePaise: 31000,
            preparationTimeMinutes: 20,
          },
          {
            name: 'Ferrero Rocher Thick Shake',
            description: 'Hazelnut chocolate ice cream blended with Ferrero Rocher and whipped cream',
            dietaryType: DietaryType.VEG,
            basePricePaise: 22000,
            preparationTimeMinutes: 10,
          },
        ],
      },
    ],
  },
  {
    name: 'Toit Brewpub',
    slug: 'toit-indiranagar',
    legalName: 'Toit Brewing Co LLP',
    fssaiLicenseNumber: '11220001000006',
    gstin: '29AABCT6789F1Z5',
    phone: '+918041112233',
    email: 'orders@toit.example.com',
    addressLine1: '298, 100 Feet Road, Indiranagar',
    postalCode: '560038',
    latitude: 12.9791,
    longitude: 77.6407,
    commissionRatePercentage: 12.5,
    maxDeliveryRadiusKm: 8.0,
    deliveryFeePaise: 4500,
    owner: {
      email: 'owner.toit@yoters.com',
      phone: '+918041112233',
      firstName: 'Sibi',
      lastName: 'Venkataraju',
    },
    tables: [
      { tableNumber: 'TO-1', seatingCapacity: 4, sectionName: 'Ground Deck' },
      { tableNumber: 'TO-2', seatingCapacity: 6, sectionName: 'Brewery View' },
      { tableNumber: 'TO-3', seatingCapacity: 4, sectionName: 'Balcony' },
    ],
    categories: [
      {
        name: 'Wood-Fired Pizzas',
        description: 'Hand-stretched sourdough pizzas baked in a brick oven',
        displayOrder: 1,
        items: [
          {
            name: 'Toit Baked Margherita',
            description: 'San Marzano tomato sauce, fresh buffalo mozzarella, and sweet basil',
            dietaryType: DietaryType.VEG,
            basePricePaise: 46000,
            preparationTimeMinutes: 22,
          },
          {
            name: 'Pepperoni & Jalapeno Pizza',
            description: 'Pork pepperoni slices with pickled jalapenos and mozzarella',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 56000,
            preparationTimeMinutes: 25,
          },
        ],
      },
      {
        name: 'Small Plates & Mains',
        description: 'Pub classics made from scratch',
        displayOrder: 2,
        items: [
          {
            name: 'Toit Baked Nachos',
            description: 'House corn chips loaded with refried beans, jalapenos, cheddar, salsa, and sour cream',
            dietaryType: DietaryType.VEG,
            basePricePaise: 38000,
            preparationTimeMinutes: 15,
          },
          {
            name: 'Beer-Battered Fish & Chips',
            description: 'Crispy golden basa fillets served with thick-cut fries and tartar sauce',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 52000,
            preparationTimeMinutes: 22,
          },
          {
            name: 'Kheema Pav',
            description: 'Slow-cooked spiced minced mutton served with butter-toasted ladi pav',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 48000,
            preparationTimeMinutes: 20,
          },
        ],
      },
    ],
  },
  {
    name: 'Empire Restaurant',
    slug: 'empire-church-street',
    legalName: 'Hotel Empire Hospitality Pvt Ltd',
    fssaiLicenseNumber: '11220001000007',
    gstin: '29AABCE7890G1Z3',
    phone: '+918040414141',
    email: 'orders@empire.example.com',
    addressLine1: '36, Church Street, Shanthala Nagar',
    postalCode: '560001',
    latitude: 12.9752,
    longitude: 77.6042,
    commissionRatePercentage: 11.0,
    maxDeliveryRadiusKm: 12.0,
    deliveryFeePaise: 3500,
    owner: {
      email: 'owner.empire@yoters.com',
      phone: '+918040414141',
      firstName: 'Abdul',
      lastName: 'Azeez',
    },
    tables: [
      { tableNumber: 'EM-1', seatingCapacity: 4, sectionName: 'Main Dining' },
      { tableNumber: 'EM-2', seatingCapacity: 6, sectionName: 'Main Dining' },
      { tableNumber: 'EM-3', seatingCapacity: 8, sectionName: 'Family Section' },
    ],
    categories: [
      {
        name: 'Ghee Rice & Kebabs',
        description: 'Bengaluru late-night favorites',
        displayOrder: 1,
        items: [
          {
            name: 'Empire Special Ghee Rice & Chicken Kebab Combo',
            description: 'Fragrant jeera-ghee rice served with crispy Empire chicken kebabs and dal',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 29000,
            preparationTimeMinutes: 20,
          },
          {
            name: 'Chicken Al-Faham (Half)',
            description: 'Arabian-spiced charcoal-grilled chicken served with garlic toum and kuboos',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 34000,
            preparationTimeMinutes: 25,
          },
          {
            name: 'Coin Parotta (4 Pcs)',
            description: 'Flaky layered mini Malabar parottas',
            dietaryType: DietaryType.VEG,
            basePricePaise: 11000,
            preparationTimeMinutes: 15,
          },
        ],
      },
      {
        name: 'Curries & Rolls',
        description: 'Rich gravies and flaky rolls',
        displayOrder: 2,
        items: [
          {
            name: 'Butter Chicken Masala',
            description: 'Tandoori chicken simmered in velvety tomato-cashew butter gravy',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 31000,
            preparationTimeMinutes: 20,
          },
          {
            name: 'Paneer Butter Masala',
            description: 'Soft cottage cheese cubes in rich spiced tomato-cream gravy',
            dietaryType: DietaryType.VEG,
            basePricePaise: 26000,
            preparationTimeMinutes: 18,
          },
        ],
      },
    ],
  },
  {
    name: 'Corner House Ice Creams',
    slug: 'corner-house-residency-road',
    legalName: 'Corner House Ice Creams Pvt Ltd',
    fssaiLicenseNumber: '11220001000008',
    gstin: '29AABCC8901H1Z1',
    phone: '+918022211440',
    email: 'orders@cornerhouse.example.com',
    addressLine1: '4, Madras Bank Road, Off Residency Road',
    postalCode: '560001',
    latitude: 12.9708,
    longitude: 77.6033,
    commissionRatePercentage: 10.0,
    maxDeliveryRadiusKm: 8.0,
    deliveryFeePaise: 3000,
    owner: {
      email: 'owner.cornerhouse@yoters.com',
      phone: '+918022211440',
      firstName: 'Narayan',
      lastName: 'Rao',
    },
    tables: [
      { tableNumber: 'CH-1', seatingCapacity: 2, sectionName: 'Patio' },
      { tableNumber: 'CH-2', seatingCapacity: 4, sectionName: 'Patio' },
      { tableNumber: 'CH-3', seatingCapacity: 4, sectionName: 'Indoor' },
    ],
    categories: [
      {
        name: 'Signature Sundaes',
        description: 'Bengaluru legendary hot fudge & fruit sundaes',
        displayOrder: 1,
        items: [
          {
            name: 'Death By Chocolate (DBC)',
            description: 'Warm chocolate cake topped with vanilla ice cream, hot chocolate fudge, roasted peanuts, and a cherry',
            dietaryType: DietaryType.EGG,
            basePricePaise: 26000,
            preparationTimeMinutes: 10,
          },
          {
            name: 'Hot Chocolate Fudge',
            description: 'Two scoops of vanilla ice cream smothered in signature warm chocolate fudge and nuts',
            dietaryType: DietaryType.VEG,
            basePricePaise: 21000,
            preparationTimeMinutes: 8,
          },
          {
            name: 'Lychee With Ice Cream',
            description: 'Chilled whole lychees served with creamy vanilla ice cream and fresh cream',
            dietaryType: DietaryType.VEG,
            basePricePaise: 22000,
            preparationTimeMinutes: 8,
          },
        ],
      },
      {
        name: 'Pies & Scoops',
        description: 'Warm baked desserts and classic scoops',
        displayOrder: 2,
        items: [
          {
            name: 'Apple Crumble With Custard',
            description: 'Warm cinnamon-spiced baked apples with buttery crumble and vanilla custard',
            dietaryType: DietaryType.VEG,
            basePricePaise: 19500,
            preparationTimeMinutes: 12,
          },
          {
            name: 'Brownie Fudge Sundae',
            description: 'Warm walnut brownie with vanilla ice cream and hot fudge sauce',
            dietaryType: DietaryType.EGG,
            basePricePaise: 24500,
            preparationTimeMinutes: 10,
          },
        ],
      },
    ],
  },
  {
    name: 'Third Wave Coffee',
    slug: 'third-wave-coffee-church-street',
    legalName: 'Heisetasse Beverages Pvt Ltd',
    fssaiLicenseNumber: '11220001000009',
    gstin: '29AABCT9012I1Z9',
    phone: '+918041778899',
    email: 'orders@thirdwavecoffee.example.com',
    addressLine1: '48, Church Street, Shanthala Nagar',
    postalCode: '560001',
    latitude: 12.9748,
    longitude: 77.6051,
    commissionRatePercentage: 10.0,
    maxDeliveryRadiusKm: 8.0,
    deliveryFeePaise: 3000,
    owner: {
      email: 'owner.thirdwave@yoters.com',
      phone: '+918041778899',
      firstName: 'Sushant',
      lastName: 'Goel',
    },
    tables: [
      { tableNumber: 'TW-1', seatingCapacity: 2, sectionName: 'Window Bar' },
      { tableNumber: 'TW-2', seatingCapacity: 4, sectionName: 'Work Lounge' },
      { tableNumber: 'TW-3', seatingCapacity: 4, sectionName: 'Work Lounge' },
    ],
    categories: [
      {
        name: 'Specialty Coffee',
        description: '100% Arabica Chikmagalur single-estate brews',
        displayOrder: 1,
        items: [
          {
            name: 'Classic Cold Brew',
            description: '18-hour slow-steeped smooth Arabica cold brew over ice',
            dietaryType: DietaryType.VEGAN,
            basePricePaise: 19000,
            preparationTimeMinutes: 5,
          },
          {
            name: 'Sea Salt Caramel Latte',
            description: 'Double espresso with steamed milk, house caramel, and a pinch of sea salt',
            dietaryType: DietaryType.VEG,
            basePricePaise: 24500,
            preparationTimeMinutes: 8,
          },
          {
            name: 'Cappuccino',
            description: 'Rich espresso topped with velvety micro-foam',
            dietaryType: DietaryType.VEG,
            basePricePaise: 19500,
            preparationTimeMinutes: 6,
          },
        ],
      },
      {
        name: 'Sandwiches & Croissants',
        description: 'Freshly toasted sourdough & artisanal bakes',
        displayOrder: 2,
        items: [
          {
            name: 'Smoked Chicken & Cheese Sourdough',
            description: 'Grilled sourdough stuffed with smoked chicken, cheddar, and jalapeno mayo',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 29500,
            preparationTimeMinutes: 12,
          },
          {
            name: 'Butter Croissant',
            description: 'Flaky, golden French-butter laminated pastry',
            dietaryType: DietaryType.VEG,
            basePricePaise: 16500,
            preparationTimeMinutes: 5,
          },
        ],
      },
    ],
  },
  {
    name: "Koshy's Parade Cafe",
    slug: 'koshys-st-marks-road',
    legalName: "Koshy's Bar & Restaurant Pvt Ltd",
    fssaiLicenseNumber: '11220001000010',
    gstin: '29AABCK0123J1Z7',
    phone: '+918022213793',
    email: 'orders@koshys.example.com',
    addressLine1: '39, St. Marks Road, Shanthala Nagar',
    postalCode: '560001',
    latitude: 12.9758,
    longitude: 77.6001,
    commissionRatePercentage: 10.0,
    maxDeliveryRadiusKm: 8.0,
    deliveryFeePaise: 3500,
    owner: {
      email: 'owner.koshys@yoters.com',
      phone: '+918022213793',
      firstName: 'Prem',
      lastName: 'Koshy',
    },
    tables: [
      { tableNumber: 'KS-1', seatingCapacity: 2, sectionName: 'Jewel Box' },
      { tableNumber: 'KS-2', seatingCapacity: 4, sectionName: 'Main Hall' },
      { tableNumber: 'KS-3', seatingCapacity: 6, sectionName: 'Main Hall' },
    ],
    categories: [
      {
        name: 'Heritage Cutlets & Roasts',
        description: 'Classic Bengaluru-Anglo-Indian & Kerala specialties',
        displayOrder: 1,
        items: [
          {
            name: "Koshy's Mutton Cutlet (2 Pcs)",
            description: 'Crumb-fried spiced minced mutton patties served with house tomato ketchup',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 24000,
            preparationTimeMinutes: 15,
          },
          {
            name: 'Appam & Chicken Stew',
            description: 'Lacy fermented rice hoppers paired with mild coconut-milk chicken stew',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 36000,
            preparationTimeMinutes: 22,
          },
          {
            name: 'Vegetable Cutlet (2 Pcs)',
            description: 'Crispy crumb-fried spiced mixed vegetable and beetroot patties',
            dietaryType: DietaryType.VEG,
            basePricePaise: 17000,
            preparationTimeMinutes: 15,
          },
        ],
      },
      {
        name: 'Continental Classics',
        description: 'Timeless cafe mains',
        displayOrder: 2,
        items: [
          {
            name: 'Grilled Chicken With Herb Butter',
            description: 'Tender chicken breast served with mashed potatoes, sauteed veggies, and pepper jus',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 39500,
            preparationTimeMinutes: 22,
          },
          {
            name: 'Caramel Custard',
            description: 'Classic baked vanilla egg custard with amber caramel glaze',
            dietaryType: DietaryType.EGG,
            basePricePaise: 14500,
            preparationTimeMinutes: 8,
          },
        ],
      },
    ],
  },
  {
    name: 'Nagarjuna Chimney',
    slug: 'nagarjuna-residency-road',
    legalName: 'Nagarjuna Restaurants Pvt Ltd',
    fssaiLicenseNumber: '11220001000013',
    gstin: '29AABCN1234A1Z1',
    phone: '+918025559848',
    email: 'orders@nagarjuna.example.com',
    addressLine1: '44/1, Residency Road, Ashok Nagar',
    postalCode: '560025',
    latitude: 12.9713,
    longitude: 77.6010,
    commissionRatePercentage: 14,
    maxDeliveryRadiusKm: 12,
    deliveryFeePaise: 3500,
    owner: { email: 'owner.nagarjuna@yoters.com', phone: '+919845099101', firstName: 'Raghav', lastName: 'Reddy' },
    tables: [
      { tableNumber: 'T1', seatingCapacity: 4, sectionName: 'Main Hall' },
      { tableNumber: 'T2', seatingCapacity: 6, sectionName: 'Family Dining' },
    ],
    categories: [
      {
        name: 'Andhra Biryanis & Meals',
        description: 'Authentic spicy Andhra banana-leaf meals and biryanis',
        displayOrder: 1,
        items: [
          {
            name: 'Nagarjuna Andhra Chicken Biryani',
            description: 'Aromatic basmati rice slow-cooked with fiery Guntur chilli masala and tender chicken',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 34000,
            preparationTimeMinutes: 22,
          },
          {
            name: 'Andhra Vegetarian Banana Leaf Meal',
            description: 'Traditional unlimited-style thali with pappu, rasam, sambar, podi, and gongura pickle',
            dietaryType: DietaryType.VEG,
            basePricePaise: 26000,
            preparationTimeMinutes: 15,
          },
          {
            name: 'Nagarjuna Mutton Roast',
            description: 'Peppery slow-roasted boneless mutton tossed with curry leaves and shallots',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 41000,
            preparationTimeMinutes: 25,
          },
        ],
      },
    ],
  },
  {
    name: 'Narmada Chain of Restaurant',
    slug: 'narmada-koramangala',
    legalName: 'Narmada Hospitality Pvt Ltd',
    fssaiLicenseNumber: '11220001000014',
    gstin: '29AABCN2234A1Z2',
    phone: '+918041238899',
    email: 'orders@narmada.example.com',
    addressLine1: '100 Feet Road, 4th Block, Koramangala',
    postalCode: '560034',
    latitude: 12.9365,
    longitude: 77.6269,
    commissionRatePercentage: 15,
    maxDeliveryRadiusKm: 12,
    deliveryFeePaise: 3000,
    owner: { email: 'owner.narmada@yoters.com', phone: '+919845099102', firstName: 'Suresh', lastName: 'Naidu' },
    tables: [
      { tableNumber: 'T1', seatingCapacity: 4, sectionName: 'Ground Floor' },
      { tableNumber: 'T2', seatingCapacity: 4, sectionName: 'Upper Deck' },
    ],
    categories: [
      {
        name: 'Signature Biryanis',
        description: 'Ghee-rich Hyderabadi and Andhra biryanis',
        displayOrder: 1,
        items: [
          {
            name: 'Narmada Special Boneless Chicken Biryani',
            description: 'Juicy spiced boneless chicken layered with saffron-infused long-grain biryani rice',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 36000,
            preparationTimeMinutes: 20,
          },
          {
            name: 'Hyderabadi Mutton Dum Biryani',
            description: 'Slow-cooked kacchi dum biryani with tender goat meat, fried onions, and raita',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 42000,
            preparationTimeMinutes: 25,
          },
          {
            name: 'Paneer Sholay Biryani',
            description: 'Char-grilled spiced paneer cubes folded into fragrant masala biryani rice',
            dietaryType: DietaryType.VEG,
            basePricePaise: 31000,
            preparationTimeMinutes: 18,
          },
        ],
      },
    ],
  },
  {
    name: 'Brik Oven',
    slug: 'brik-oven-church-street',
    legalName: 'Brik Oven Artisanal Foods Pvt Ltd',
    fssaiLicenseNumber: '11220001000015',
    gstin: '29AABCB3234A1Z3',
    phone: '+918041556677',
    email: 'orders@brikoven.example.com',
    addressLine1: '19, Church Street, Shanthala Nagar',
    postalCode: '560001',
    latitude: 12.9754,
    longitude: 77.6061,
    commissionRatePercentage: 16,
    maxDeliveryRadiusKm: 10,
    deliveryFeePaise: 4000,
    owner: { email: 'owner.brikoven@yoters.com', phone: '+919845099103', firstName: 'Anirudh', lastName: 'Nambiar' },
    tables: [
      { tableNumber: 'T1', seatingCapacity: 2, sectionName: 'Patio' },
      { tableNumber: 'T2', seatingCapacity: 4, sectionName: 'Wood-Fired Bar' },
    ],
    categories: [
      {
        name: 'Neapolitan Wood-Fired Pizzas',
        description: '48-hour fermented sourdough crusts baked at 450C',
        displayOrder: 1,
        items: [
          {
            name: 'Classic Margherita Burrata Pizza',
            description: 'San Marzano tomato sauce, fresh basil, EVOO, and creamy artisanal burrata',
            dietaryType: DietaryType.VEG,
            basePricePaise: 54000,
            preparationTimeMinutes: 18,
          },
          {
            name: 'Spicy Pepperoni & Hot Honey Pizza',
            description: 'Wood-fired sourdough base topped with mozzarella, crisp pepperoni, and chilli honey',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 62000,
            preparationTimeMinutes: 20,
          },
          {
            name: 'Classic Mascarpone Tiramisu',
            description: 'Espresso-soaked savoiardi layered with whipped mascarpone and cocoa dust',
            dietaryType: DietaryType.EGG,
            basePricePaise: 32000,
            preparationTimeMinutes: 8,
          },
        ],
      },
    ],
  },
  {
    name: "Brahmins' Coffee Bar",
    slug: 'brahmins-coffee-bar-basavanagudi',
    legalName: 'Brahmins Coffee Bar Heritage Trust',
    fssaiLicenseNumber: '11220001000016',
    gstin: '29AABCB4234A1Z4',
    phone: '+918026602233',
    email: 'orders@brahminscoffee.example.com',
    addressLine1: 'Ranga Rao Road, Shankarapuram, Basavanagudi',
    postalCode: '560004',
    latitude: 12.9539,
    longitude: 77.5687,
    commissionRatePercentage: 10,
    maxDeliveryRadiusKm: 10,
    deliveryFeePaise: 2000,
    owner: { email: 'owner.brahmins@yoters.com', phone: '+919845099104', firstName: 'Narasimha', lastName: 'Murthy' },
    tables: [
      { tableNumber: 'T1', seatingCapacity: 4, sectionName: 'Standing Counter' },
    ],
    categories: [
      {
        name: 'Iconic Tiffins & Filter Kaapi',
        description: 'Pure vegetarian Bengaluru breakfast classics',
        displayOrder: 1,
        items: [
          {
            name: 'Idli Vada With Iconic Chutney',
            description: 'Fluffy steamed rice idlis and crisp medu vada drowned in signature fresh coconut chutney',
            dietaryType: DietaryType.VEG,
            basePricePaise: 8500,
            preparationTimeMinutes: 10,
          },
          {
            name: 'Khara Bath & Kesari Bath (Chow Chow Bath)',
            description: 'Spiced semolina upma paired with saffron-pineapple sweet kesari bath',
            dietaryType: DietaryType.VEG,
            basePricePaise: 11000,
            preparationTimeMinutes: 10,
          },
          {
            name: 'Strong Degree Filter Coffee',
            description: 'Freshly brewed Chikmagalur peaberry decoction with frothy milk',
            dietaryType: DietaryType.VEG,
            basePricePaise: 4500,
            preparationTimeMinutes: 5,
          },
        ],
      },
    ],
  },
  {
    name: 'Burma Burma',
    slug: 'burma-burma-indiranagar',
    legalName: 'Hunger Pangs Hospitality Pvt Ltd',
    fssaiLicenseNumber: '11220001000017',
    gstin: '29AABCB5234A1Z5',
    phone: '+918043008811',
    email: 'orders@burmaburma.example.com',
    addressLine1: '607, 12th Main, HAL 2nd Stage, Indiranagar',
    postalCode: '560038',
    latitude: 12.9718,
    longitude: 77.6414,
    commissionRatePercentage: 16,
    maxDeliveryRadiusKm: 12,
    deliveryFeePaise: 4500,
    owner: { email: 'owner.burmaburma@yoters.com', phone: '+919845099105', firstName: 'Meera', lastName: 'Chawla' },
    tables: [
      { tableNumber: 'T1', seatingCapacity: 4, sectionName: 'Tea Room' },
      { tableNumber: 'T2', seatingCapacity: 6, sectionName: 'Main Dining' },
    ],
    categories: [
      {
        name: 'Burmese & Pan-Asian',
        description: 'Pure vegetarian Burmese tea-room specialties',
        displayOrder: 1,
        items: [
          {
            name: 'Oh No Khao Suey',
            description: 'Creamy coconut milk noodle soup served with crispy noodles, toasted garlic, and lemon',
            dietaryType: DietaryType.VEG,
            basePricePaise: 48000,
            preparationTimeMinutes: 20,
          },
          {
            name: 'Laphet Thoke (Tea Leaf Salad)',
            description: 'Fermented green tea leaves tossed with crunchy nuts, sesame, and tomato',
            dietaryType: DietaryType.VEG,
            basePricePaise: 36000,
            preparationTimeMinutes: 12,
          },
          {
            name: 'Smoked Chilli & Garlic Noodles',
            description: 'Wok-tossed Burmese hand-pulled noodles with roasted chilli oil',
            dietaryType: DietaryType.VEG,
            basePricePaise: 39000,
            preparationTimeMinutes: 16,
          },
        ],
      },
    ],
  },
  {
    name: '154 Breakfast Club',
    slug: '154-breakfast-club-koramangala',
    legalName: '154 Breakfast Club Hospitality',
    fssaiLicenseNumber: '11220001000018',
    gstin: '29AABC16234A1Z6',
    phone: '+918041201540',
    email: 'orders@154breakfast.example.com',
    addressLine1: '154, 8th Main Road, 3rd Block, Koramangala',
    postalCode: '560034',
    latitude: 12.9279,
    longitude: 77.6271,
    commissionRatePercentage: 15,
    maxDeliveryRadiusKm: 10,
    deliveryFeePaise: 3500,
    owner: { email: 'owner.154club@yoters.com', phone: '+919845099106', firstName: 'Rhea', lastName: 'Dcosta' },
    tables: [
      { tableNumber: 'T1', seatingCapacity: 4, sectionName: 'Garden Patio' },
    ],
    categories: [
      {
        name: 'All-Day Breakfast & Pancakes',
        description: 'Hearty English breakfasts, eggs, and fluffy pancakes',
        displayOrder: 1,
        items: [
          {
            name: 'Classic Eggs Benedict',
            description: 'Poached farm eggs over toasted brioche with smoked chicken ham and hollandaise',
            dietaryType: DietaryType.EGG,
            basePricePaise: 34000,
            preparationTimeMinutes: 16,
          },
          {
            name: 'Blueberry Buttermilk Pancakes',
            description: 'Stack of three warm pancakes topped with berry compote and maple butter',
            dietaryType: DietaryType.EGG,
            basePricePaise: 29500,
            preparationTimeMinutes: 14,
          },
          {
            name: 'Creamy Alfredo Penne Pasta',
            description: 'Rich parmesan garlic cream pasta with roasted mushrooms and herb toast',
            dietaryType: DietaryType.VEG,
            basePricePaise: 32500,
            preparationTimeMinutes: 18,
          },
        ],
      },
    ],
  },
  {
    name: "Leon's Burgers & Wings",
    slug: 'leons-burgers-jayanagar',
    legalName: 'Leons Grill & Burgers Pvt Ltd',
    fssaiLicenseNumber: '11220001000019',
    gstin: '29AABCL7234A1Z7',
    phone: '+918042117788',
    email: 'orders@leons.example.com',
    addressLine1: '27th Cross, 4th Block, Jayanagar',
    postalCode: '560011',
    latitude: 12.9298,
    longitude: 77.5838,
    commissionRatePercentage: 15,
    maxDeliveryRadiusKm: 12,
    deliveryFeePaise: 2500,
    owner: { email: 'owner.leons@yoters.com', phone: '+919845099107', firstName: 'Vikram', lastName: 'Shenoy' },
    tables: [
      { tableNumber: 'T1', seatingCapacity: 4, sectionName: 'Main Counter' },
    ],
    categories: [
      {
        name: 'Flame-Grilled Burgers & Wings',
        description: 'Signature peri-peri burgers, crispy wings, and fries',
        displayOrder: 1,
        items: [
          {
            name: 'Chicken Peri-Peri Jumbo Burger',
            description: 'Flame-grilled chicken fillet glazed in spicy peri-peri sauce with cheddar',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 24500,
            preparationTimeMinutes: 15,
          },
          {
            name: 'Crispy BBQ Chicken Wings (6 Pcs)',
            description: 'Double-crunch wings tossed in smoky hickory barbecue glaze',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 26500,
            preparationTimeMinutes: 16,
          },
          {
            name: 'Peri-Peri Paneer Crunch Burger',
            description: 'Crispy herb-crusted cottage cheese patty with chipotle mayo',
            dietaryType: DietaryType.VEG,
            basePricePaise: 21500,
            preparationTimeMinutes: 14,
          },
        ],
      },
    ],
  },
  {
    name: 'Karavalli Coastal Kitchen',
    slug: 'karavalli-residency-road',
    legalName: 'Karavalli Heritage Dining Pvt Ltd',
    fssaiLicenseNumber: '11220001000020',
    gstin: '29AABCK8234A1Z8',
    phone: '+918066604545',
    email: 'orders@karavalli.example.com',
    addressLine1: '66, Residency Road, Ashok Nagar',
    postalCode: '560025',
    latitude: 12.9669,
    longitude: 77.6064,
    commissionRatePercentage: 14,
    maxDeliveryRadiusKm: 12,
    deliveryFeePaise: 4000,
    owner: { email: 'owner.karavalli@yoters.com', phone: '+919845099108', firstName: 'Devika', lastName: 'Kamat' },
    tables: [
      { tableNumber: 'T1', seatingCapacity: 4, sectionName: 'Mangalore Courtyard' },
      { tableNumber: 'T2', seatingCapacity: 6, sectionName: 'Verandah' },
    ],
    categories: [
      {
        name: 'Coastal Curries & Seafood',
        description: 'Authentic Mangalorean, Konkani, and Kerala coastal cuisine',
        displayOrder: 1,
        items: [
          {
            name: 'Kundapur Chicken Ghee Roast & Neer Dosa',
            description: 'Fiery roasted spices and clarified butter chicken served with lacy rice crepes',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 46000,
            preparationTimeMinutes: 22,
          },
          {
            name: 'Mangalore Paneer Ghee Roast',
            description: 'Tangy tamarind-byadagi chilli masala paneer finished with pure ghee',
            dietaryType: DietaryType.VEG,
            basePricePaise: 37000,
            preparationTimeMinutes: 18,
          },
          {
            name: 'Appam & Vegetable Coconut Stew',
            description: 'Soft-centered fermented rice hoppers with fragrant coconut-milk stew',
            dietaryType: DietaryType.VEG,
            basePricePaise: 32000,
            preparationTimeMinutes: 18,
          },
        ],
      },
    ],
  },
  {
    name: 'Bombay Dine Restaurant',
    slug: 'bombay-dine-restaurant',
    legalName: 'Bombay Dine Hospitality Pvt Ltd',
    fssaiLicenseNumber: '11220001000021',
    gstin: '29AABCB9234A1Z9',
    phone: '+919845099109',
    email: 'orders@bombaydine.example.com',
    addressLine1: 'Thammenahalli Village, Acharya College Road, Soladevanahalli',
    postalCode: '560107',
    latitude: 13.0812,
    longitude: 77.4961,
    commissionRatePercentage: 12,
    maxDeliveryRadiusKm: 10,
    deliveryFeePaise: 3000,
    labels: ['Resto', 'Chinese', 'Biryani'],
    owner: { email: 'owner.bombaydine@yoters.com', phone: '+919845099109', firstName: 'Imran', lastName: 'Khan' },
    tables: [
      { tableNumber: 'T-1', seatingCapacity: 2, sectionName: 'Main Hall' },
      { tableNumber: 'T-2', seatingCapacity: 4, sectionName: 'Main Hall' },
      { tableNumber: 'T-3', seatingCapacity: 4, sectionName: 'Main Hall' },
      { tableNumber: 'T-4', seatingCapacity: 6, sectionName: 'Family Lounge' },
      { tableNumber: 'T-5', seatingCapacity: 4, sectionName: 'Family Lounge' },
      { tableNumber: 'T-6', seatingCapacity: 2, sectionName: 'Courtyard' },
    ],
    categories: [
      {
        name: 'Biryani & Rice',
        description: 'Aromatic dum biryanis and classic rice bowls',
        displayOrder: 1,
        items: [
          {
            name: 'Bombay Chicken Dum Biryani',
            description: 'Fragrant saffron basmati rice layered with spiced chicken and caramelized onions',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 28000,
            preparationTimeMinutes: 22,
          },
          {
            name: 'Subz Paneer Dum Biryani',
            description: 'Slow-cooked basmati rice with paneer cubes, garden vegetables, and mint raita',
            dietaryType: DietaryType.VEG,
            basePricePaise: 24000,
            preparationTimeMinutes: 20,
          },
        ],
      },
      {
        name: 'Indo-Chinese Specials',
        description: 'Wok-tossed noodles, fried rice, and crispy starters',
        displayOrder: 2,
        items: [
          {
            name: 'Chicken Schezwan Fried Rice',
            description: 'Smoky wok-tossed rice with fiery house Schezwan sauce and tender chicken',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 22000,
            preparationTimeMinutes: 15,
          },
          {
            name: 'Veg Hakka Noodles & Chilli Paneer',
            description: 'Classic street-style hakka noodles paired with spicy chilli paneer gravy',
            dietaryType: DietaryType.VEG,
            basePricePaise: 21000,
            preparationTimeMinutes: 15,
          },
        ],
      },
      {
        name: 'Resto Grills & Curries',
        description: 'Rich Mughlai gravies and freshly baked breads',
        displayOrder: 3,
        items: [
          {
            name: 'Butter Chicken with Garlic Naan',
            description: 'Creamy tomato-fenugreek chicken curry served with two crisp buttered garlic naans',
            dietaryType: DietaryType.NON_VEG,
            basePricePaise: 32000,
            preparationTimeMinutes: 20,
          },
          {
            name: 'Paneer Tikka Masala',
            description: 'Char-grilled cottage cheese simmered in spiced onion-tomato gravy',
            dietaryType: DietaryType.VEG,
            basePricePaise: 27000,
            preparationTimeMinutes: 18,
          },
        ],
      },
    ],
  },
];
