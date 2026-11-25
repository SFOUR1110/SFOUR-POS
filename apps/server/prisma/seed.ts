import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create counters
  const counter1 = await prisma.counter.upsert({
    where: { pcIdentifier: 'counter-1-default' },
    update: {},
    create: {
      name: 'Counter 1',
      pcIdentifier: 'counter-1-default',
    },
  });

  const counter2 = await prisma.counter.upsert({
    where: { pcIdentifier: 'counter-2-default' },
    update: {},
    create: {
      name: 'Counter 2',
      pcIdentifier: 'counter-2-default',
    },
  });

  console.log(`✅ Counters: ${counter1.name}, ${counter2.name}`);

  // Create owner (password: "owner123")
  const ownerPasswordHash = await bcrypt.hash('owner123', 12);
  const owner = await prisma.user.upsert({
    where: { username: 'owner' },
    update: {},
    create: {
      username: 'owner',
      name: 'Shop Owner',
      role: 'OWNER',
      passwordHash: ownerPasswordHash,
    },
  });

  console.log(`✅ Owner: ${owner.username} (password: owner123)`);

  // Create cashier 1 (PIN: 1234)
  const cashier1PinHash = await bcrypt.hash('1234', 10);
  const cashier1 = await prisma.user.upsert({
    where: { username: 'cashier1' },
    update: {},
    create: {
      username: 'cashier1',
      name: 'Ravi Kumar',
      role: 'CASHIER',
      pinHash: cashier1PinHash,
    },
  });

  console.log(`✅ Cashier 1: ${cashier1.username} (PIN: 1234)`);

  // Create cashier 2 (PIN: 5678)
  const cashier2PinHash = await bcrypt.hash('5678', 10);
  const cashier2 = await prisma.user.upsert({
    where: { username: 'cashier2' },
    update: {},
    create: {
      username: 'cashier2',
      name: 'Priya Sharma',
      role: 'CASHIER',
      pinHash: cashier2PinHash,
    },
  });

  console.log(`✅ Cashier 2: ${cashier2.username} (PIN: 5678)`);

  // Seed categories — generic retail defaults (editable by owner)
  const categoryNames = ['GENERAL', 'FOOD', 'BEVERAGES', 'DAIRY'];
  const categoryMap: Record<string, number> = {};
  for (const name of categoryNames) {
    const cat = await prisma.category.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    categoryMap[name] = cat.id;
  }
  console.log(`✅ Categories: ${categoryNames.length} seeded`);

  // Generic demo products — owner replaces these with their own
  const products = [
    { name: 'Product 1', printName: 'Prod 1', category: 'GENERAL', unit: 'pcs', price: 50, stockQty: 100, lowStockAt: 10, isRawMilk: false, quickQtys: '1,2,5' },
    { name: 'Product 2', printName: 'Prod 2', category: 'GENERAL', unit: 'pcs', price: 100, stockQty: 50, lowStockAt: 5, isRawMilk: false, quickQtys: '1,2,5' },
    { name: 'Product 3', printName: 'Prod 3', category: 'FOOD', unit: 'pcs', price: 30, stockQty: 200, lowStockAt: 20, isRawMilk: false, quickQtys: '1,2,5,10' },
    // Dairy-specific demo products (only relevant when businessType = DAIRY)
    { name: 'Loose Milk (Suta)', printName: 'Milk', category: 'DAIRY', unit: 'L', price: 55, stockQty: 0, lowStockAt: 20, isRawMilk: true, quickQtys: '0.25,0.5,1,1.5,2,3' },
    { name: 'Full Cream Milk', printName: 'FC Milk', category: 'DAIRY', unit: 'L', price: 60, stockQty: 100, lowStockAt: 20, isRawMilk: false, quickQtys: '0.25,0.5,1,1.5,2,3' },
  ];

  for (const product of products) {
    const existing = await prisma.product.findFirst({ where: { name: product.name } });
    const data = {
      name: product.name,
      printName: product.printName,
      category: product.category,
      categoryId: categoryMap[product.category],
      unit: product.unit,
      price: product.price,
      stockQty: product.stockQty,
      lowStockAt: product.lowStockAt,
      isRawMilk: product.isRawMilk ?? false,
      quickQtys: product.quickQtys ?? null,
    };
    if (existing) {
      await prisma.product.update({ where: { id: existing.id }, data });
    } else {
      await prisma.product.create({ data });
    }
  }

  console.log(`✅ Products: ${products.length} seeded`);

  // Seed a sample supplier
  const supplier = await prisma.supplier.findFirst({ where: { name: 'Sample Supplier' } });
  if (!supplier) {
    await prisma.supplier.create({
      data: { name: 'Sample Supplier', phone: '9800000001', address: 'Wholesale Market' },
    });
  }

  const farmer = await prisma.farmer.findFirst({ where: { name: 'Ramesh Yadav' } });
  if (!farmer) {
    await prisma.farmer.create({
      data: { name: 'Sample Farmer', phone: '9800000002', village: 'Sample Village', ratePerLitre: 40 },
    });
  }
  console.log('✅ Supplier + Farmer seeded');

  // Seed sample customers
  const customers = [
    { name: 'Sample Customer 1', phone: '9800000003' },
    { name: 'Sample Customer 2', phone: '9800000004' },
    { name: 'Walk-in Customer', phone: null },
  ];

  for (const customer of customers) {
    const existing = await prisma.customer.findFirst({ where: { name: customer.name } });
    if (!existing) {
      await prisma.customer.create({ data: customer });
    }
  }

  // Update counter bill prefixes
  await prisma.counter.update({ where: { id: 1 }, data: { billPrefix: 'C' } });
  await prisma.counter.update({ where: { id: 2 }, data: { billPrefix: 'C' } }).catch(() => {});
  console.log('✅ Counter bill prefixes set');

  // Seed print profiles
  const profiles = [
    {
      name: '58mm',
      paperWidthMm: 58,
      charsPerLine: 32,
      autoCut: true,
      openDrawer: false,
      fontScale: 1,
      showGstin: true,
      showTokenSlip: true,
      isDefault: false,
      isActive: true,
      footerText: 'Thank you!',
    },
    {
      name: '80mm',
      paperWidthMm: 80,
      charsPerLine: 48,
      autoCut: true,
      openDrawer: false,
      fontScale: 1,
      showGstin: true,
      showTokenSlip: true,
      isDefault: true,
      isActive: true,
      footerText: 'Thank you!',
    },
    {
      name: 'A4',
      paperWidthMm: 210,
      charsPerLine: 80,
      autoCut: false,
      openDrawer: false,
      fontScale: 1,
      showGstin: true,
      showTokenSlip: false,
      isDefault: false,
      isActive: true,
    },
  ];
  for (const p of profiles) {
    const existing = await prisma.printProfile.findUnique({ where: { name: p.name } });
    if (!existing) {
      await prisma.printProfile.create({ data: p });
    }
  }
  console.log(`✅ Print profiles: ${profiles.length} seeded`);

  // Seed default shop settings
  const settings = [
    { key: 'shopName', value: 'My Shop' },
    { key: 'shopAddress', value: '' },
    { key: 'shopPhone', value: '' },
    { key: 'shopGstin', value: '' },
    { key: 'printerName', value: '' },
    { key: 'paperSize', value: '80mm' },
    { key: 'currencySymbol', value: '₹' },
    { key: 'footerNote', value: 'Thank you, visit again!' },
    { key: 'businessType', value: 'GENERAL' },
    { key: 'gstEnabled', value: 'false' },
    { key: 'gstRate', value: '5' },
    { key: 'gstType', value: 'INCLUSIVE' },
  ];

  for (const s of settings) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: {},
      create: s,
    });
  }

  console.log(`✅ Settings: ${settings.length} defaults seeded`);

  console.log('\n🎉 SFOUR POS — Seed complete!');
  console.log('\n📋 Login credentials:');
  console.log('   Owner:     username=owner    password=owner123');
  console.log('   Cashier 1: username=cashier1 PIN=1234');
  console.log('   Cashier 2: username=cashier2 PIN=5678');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
