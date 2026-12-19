import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { AdminUser } from '../models/AdminUser';
import { Brand } from '../models/Brand';
import { Category } from '../models/Category';
import { InventoryTransaction } from '../models/InventoryTransaction';
import { PriceHistory } from '../models/PriceHistory';
import { Product } from '../models/Product';
import { ProductImage } from '../models/ProductImage';
import { ProductVariation } from '../models/ProductVariation';
import { SearchAlias } from '../models/SearchAlias';
import { ShopSetting } from '../models/ShopSetting';
import { Subcategory } from '../models/Subcategory';
import { Unit } from '../models/Unit';
import { getLocalUploadDir } from '../services/imageService';
import { syncProductSearchIndex } from '../services/searchService';
import { toDecimal128 } from '../utils/decimal';
import { createSlug } from '../utils/slug';
import { ensureInitialSetup } from './seed';

interface DemoVariationSpec {
  size: string;
  unitSlug: string;
  sku: string;
  electricianPrice: string;
  customerPrice: string;
}

interface DemoProductSpec {
  sku: string;
  nameTa: string;
  nameEn: string;
  descriptionTa: string;
  descriptionEn: string;
  modelNumber: string;
  categorySlug: string;
  subcategorySlug: string;
  brandSlug: string;
  photoFilename: string;
  searchAliases: string[];
  hasVariations: boolean;
  baseSize?: string;
  baseUnitSlug?: string;
  baseElectricianPrice?: string;
  baseCustomerPrice?: string;
  variations?: DemoVariationSpec[];
}

const DEMO_CATEGORIES = [
  { nameTa: 'மின்சார வயர்கள் & கேபிள்கள்', nameEn: 'Electrical Wires & Cables', sortOrder: 0 },
  { nameTa: 'சுவிட்சுகள் & சாக்கெட்டுகள்', nameEn: 'Switches & Sockets', sortOrder: 1 },
  { nameTa: 'சுவிட்ச்கியர் & MCB', nameEn: 'Switchgear & MCB', sortOrder: 2 },
  { nameTa: 'விளக்குகள் & மின்விசிறிகள்', nameEn: 'Lights & Fans', sortOrder: 3 },
  { nameTa: 'மோட்டார்கள் & பம்புகள்', nameEn: 'Motors & Pumps', sortOrder: 4 },
  { nameTa: 'பிளம்பிங் பைப்புகள் & டேங்க்', nameEn: 'Plumbing Pipes & Tanks', sortOrder: 5 },
  { nameTa: 'பைப் இணைப்புகள் & வால்வுகள்', nameEn: 'Pipe Fittings & Valves', sortOrder: 6 },
  { nameTa: 'தண்ணீர் குழாய் டேப்கள்', nameEn: 'Taps & Sanitary', sortOrder: 7 },
];

const DEMO_SUBCATEGORIES = [
  { categoryNameEn: 'Electrical Wires & Cables', nameTa: 'காப்பர் வயர்கள்', nameEn: 'Copper Wires' },
  { categoryNameEn: 'Switches & Sockets', nameTa: 'மாடுலர் சுவிட்சுகள்', nameEn: 'Modular Switches' },
  { categoryNameEn: 'Switches & Sockets', nameTa: 'சாக்கெட்டுகள்', nameEn: 'Sockets' },
  { categoryNameEn: 'Switchgear & MCB', nameTa: 'MCB பிரேக்கர்கள்', nameEn: 'MCB Breakers' },
  { categoryNameEn: 'Lights & Fans', nameTa: 'LED விளக்குகள்', nameEn: 'LED Bulbs' },
  { categoryNameEn: 'Lights & Fans', nameTa: 'சீலிங் ஃபேன்கள்', nameEn: 'Ceiling Fans' },
  { categoryNameEn: 'Motors & Pumps', nameTa: 'மோனோபிளாக் பம்புகள்', nameEn: 'Monoblock Pumps' },
  { categoryNameEn: 'Plumbing Pipes & Tanks', nameTa: 'UPVC பைப்புகள்', nameEn: 'UPVC Pipes' },
  { categoryNameEn: 'Plumbing Pipes & Tanks', nameTa: 'CPVC பைப்புகள்', nameEn: 'CPVC Pipes' },
  { categoryNameEn: 'Plumbing Pipes & Tanks', nameTa: 'வாட்டர் டேங்க்', nameEn: 'Water Tanks' },
  { categoryNameEn: 'Pipe Fittings & Valves', nameTa: 'எல்போ & டீ இணைப்புகள்', nameEn: 'Elbows & Tees' },
  { categoryNameEn: 'Taps & Sanitary', nameTa: 'பிப் காக் டேப்கள்', nameEn: 'Bib Cock Taps' },
];

const DEMO_BRANDS = [
  { nameTa: 'பினோலெக்ஸ்', nameEn: 'Finolex' },
  { nameTa: 'ஆங்கர்', nameEn: 'Anchor' },
  { nameTa: 'லெக்ராண்ட்', nameEn: 'Legrand' },
  { nameTa: 'ஹேவல்ஸ்', nameEn: 'Havells' },
  { nameTa: 'பிலிப்ஸ்', nameEn: 'Philips' },
  { nameTa: 'க்ராம்ப்டன்', nameEn: 'Crompton' },
  { nameTa: 'ஆஷிர்வாத்', nameEn: 'Ashirvad' },
  { nameTa: 'அஸ்ட்ரல்', nameEn: 'Astral' },
  { nameTa: 'ஜாகுவார்', nameEn: 'Jaquar' },
  { nameTa: 'சின்டெக்ஸ்', nameEn: 'Sintex' },
];

const DEMO_UNITS = [
  { nameTa: 'சுருள்', nameEn: 'Roll', symbol: 'roll' },
  { nameTa: 'பீஸ்', nameEn: 'Piece', symbol: 'pcs' },
  { nameTa: 'நீளம்', nameEn: 'Length', symbol: 'len' },
  { nameTa: 'மீட்டர்', nameEn: 'Meter', symbol: 'm' },
  { nameTa: 'பெட்டி', nameEn: 'Box', symbol: 'box' },
];

const DEMO_PRODUCTS: DemoProductSpec[] = [
  {
    sku: 'EL-CW-100',
    nameTa: 'FR PVC காப்பர் வயர் (90 மீ)',
    nameEn: 'FR PVC Copper Wire (90m Coil)',
    descriptionTa: 'தீ தடுப்பு FR PVC காப்பர் வயர் — வீடு மற்றும் கடை வயரிங்கிற்கு சிறந்தது',
    descriptionEn: 'Flame-retardant pure copper house wiring cable coil (90 meters)',
    modelNumber: 'FLX-FR-90',
    categorySlug: 'Electrical Wires & Cables',
    subcategorySlug: 'Copper Wires',
    brandSlug: 'Finolex',
    photoFilename: 'copper-wire.jpg',
    searchAliases: ['copper wire', 'kaapar wire', 'kambi', 'காப்பர் வயர்', 'வயர்', 'coil'],
    hasVariations: true,
    variations: [
      { size: '1.0 sq.mm', unitSlug: 'Roll', sku: 'EL-CW-100-10', electricianPrice: '980', customerPrice: '1150' },
      { size: '1.5 sq.mm', unitSlug: 'Roll', sku: 'EL-CW-100-15', electricianPrice: '1390', customerPrice: '1620' },
      { size: '2.5 sq.mm', unitSlug: 'Roll', sku: 'EL-CW-100-25', electricianPrice: '2150', customerPrice: '2480' },
      { size: '4.0 sq.mm', unitSlug: 'Roll', sku: 'EL-CW-100-40', electricianPrice: '3250', customerPrice: '3690' },
    ],
  },
  {
    sku: 'EL-SW-201',
    nameTa: 'மாடுலர் சுவிட்ச்',
    nameEn: 'Modular Wall Switch',
    descriptionTa: 'வெள்ளை நிற நீடித்த மாடுலர் சுவிட்ச்',
    descriptionEn: 'Polycarbonate white 1-way modular electrical switch',
    modelNumber: 'ANC-MOD-SW',
    categorySlug: 'Switches & Sockets',
    subcategorySlug: 'Modular Switches',
    brandSlug: 'Anchor',
    photoFilename: 'modular-switch.jpg',
    searchAliases: ['switch', 'suvich', 'சுவிட்ச்', 'modular switch', 'anchor switch'],
    hasVariations: true,
    variations: [
      { size: '6A 1-Way', unitSlug: 'Piece', sku: 'EL-SW-201-6A', electricianPrice: '48', customerPrice: '65' },
      { size: '16A Power Switch', unitSlug: 'Piece', sku: 'EL-SW-201-16A', electricianPrice: '112', customerPrice: '145' },
    ],
  },
  {
    sku: 'EL-SK-202',
    nameTa: '5-பின் மாடுலர் சாக்கெட்',
    nameEn: '5-Pin Modular Power Socket',
    descriptionTa: 'ஷட்டருடன் கூடிய பாதுகாப்பான பவர் சாக்கெட்',
    descriptionEn: 'Safety shuttered multi-pin modular power socket',
    modelNumber: 'LEG-SKT-5P',
    categorySlug: 'Switches & Sockets',
    subcategorySlug: 'Sockets',
    brandSlug: 'Legrand',
    photoFilename: 'modular-socket.jpg',
    searchAliases: ['socket', 'plug', 'சாக்கெட்', 'பிளக்', '5 pin socket'],
    hasVariations: true,
    variations: [
      { size: '6A 5-Pin', unitSlug: 'Piece', sku: 'EL-SK-202-6A', electricianPrice: '78', customerPrice: '105' },
      { size: '16A 6-Pin', unitSlug: 'Piece', sku: 'EL-SK-202-16A', electricianPrice: '142', customerPrice: '185' },
    ],
  },
  {
    sku: 'EL-MCB-301',
    nameTa: 'MCB சர்க்யூட் பிரேக்கர்',
    nameEn: 'MCB Miniature Circuit Breaker',
    descriptionTa: 'ஓவர்லோட் மற்றும் ஷார்ட் சர்க்யூட் பாதுகாப்பு MCB',
    descriptionEn: 'C-curve miniature circuit breaker for overload & short-circuit protection',
    modelNumber: 'HAV-MCB-C',
    categorySlug: 'Switchgear & MCB',
    subcategorySlug: 'MCB Breakers',
    brandSlug: 'Havells',
    photoFilename: 'mcb-breaker.jpg',
    searchAliases: ['mcb', 'breaker', 'எம்சிபி', 'பிரேக்கர்', 'trip switch'],
    hasVariations: true,
    variations: [
      { size: '16A Single Pole', unitSlug: 'Piece', sku: 'EL-MCB-301-16SP', electricianPrice: '148', customerPrice: '190' },
      { size: '32A Double Pole', unitSlug: 'Piece', sku: 'EL-MCB-301-32DP', electricianPrice: '345', customerPrice: '430' },
    ],
  },
  {
    sku: 'EL-LED-401',
    nameTa: 'எல்.இ.டி பல்ப் (B22)',
    nameEn: 'Cool Daylight LED Bulb',
    descriptionTa: 'குறைந்த மின்சார செலவில் அதிக வெளிச்சம் தரும் LED பல்ப்',
    descriptionEn: 'Energy-saving 6500K cool daylight B22 LED bulb',
    modelNumber: 'PHI-LED-B22',
    categorySlug: 'Lights & Fans',
    subcategorySlug: 'LED Bulbs',
    brandSlug: 'Philips',
    photoFilename: 'led-bulb.jpg',
    searchAliases: ['led bulb', 'bulb', 'balp', 'பல்ப்', 'லைட்', 'light', 'vilakku'],
    hasVariations: true,
    variations: [
      { size: '9W Cool Daylight', unitSlug: 'Piece', sku: 'EL-LED-401-9W', electricianPrice: '72', customerPrice: '95' },
      { size: '15W Cool Daylight', unitSlug: 'Piece', sku: 'EL-LED-401-15W', electricianPrice: '125', customerPrice: '160' },
    ],
  },
  {
    sku: 'EL-FAN-402',
    nameTa: 'ஹை-ஸ்பீட் சீலிங் ஃபேன்',
    nameEn: 'High-Speed Ceiling Fan (1200mm)',
    descriptionTa: 'டபுள் பால் பேரிங் கொண்ட அதிவேக காப்பர் மோட்டார் சீலிங் ஃபேன்',
    descriptionEn: 'High air-delivery 1200mm (48 inch) copper winding ceiling fan',
    modelNumber: 'CRM-HS-1200',
    categorySlug: 'Lights & Fans',
    subcategorySlug: 'Ceiling Fans',
    brandSlug: 'Crompton',
    photoFilename: 'ceiling-fan.jpg',
    searchAliases: ['fan', 'ceiling fan', 'visiri', 'ஃபேன்', 'சீலிங் ஃபேன்', 'விசிறி'],
    hasVariations: false,
    baseSize: '1200mm (48 inch)',
    baseUnitSlug: 'Piece',
    baseElectricianPrice: '1850',
    baseCustomerPrice: '2190',
  },
  {
    sku: 'EL-PMP-501',
    nameTa: 'செல்ஃப் பிரைமிங் தண்ணீர் மோட்டார் பம்ப்',
    nameEn: 'Self-Priming Monoblock Water Pump',
    descriptionTa: 'வீடு மற்றும் மேல்நிலை தொட்டிக்கு தண்ணீர் ஏற்றும் காப்பர் வைண்டிங் மோட்டார்',
    descriptionEn: 'Heavy-duty domestic monoblock water pump with thermal overload protector',
    modelNumber: 'CRM-MINI-MP',
    categorySlug: 'Motors & Pumps',
    subcategorySlug: 'Monoblock Pumps',
    brandSlug: 'Crompton',
    photoFilename: 'water-pump.jpg',
    searchAliases: ['motor', 'water pump', 'pump', 'மோட்டார்', 'பம்ப்', 'thanni motor'],
    hasVariations: true,
    variations: [
      { size: '0.5 HP', unitSlug: 'Piece', sku: 'EL-PMP-501-05HP', electricianPrice: '3650', customerPrice: '4200' },
      { size: '1.0 HP', unitSlug: 'Piece', sku: 'EL-PMP-501-10HP', electricianPrice: '5250', customerPrice: '5950' },
    ],
  },
  {
    sku: 'PL-UPVC-601',
    nameTa: 'UPVC பிளம்பிங் பைப் (3 மீட்டர்)',
    nameEn: 'UPVC Rigid Plumbing Pipe (3m)',
    descriptionTa: 'கசிவில்லா உயர் அழுத்த குளிர்ந்த நீர் UPVC குழாய்',
    descriptionEn: 'Lead-free Schedule 40 rigid white UPVC cold water pipe (3m length)',
    modelNumber: 'ASH-UPVC-3M',
    categorySlug: 'Plumbing Pipes & Tanks',
    subcategorySlug: 'UPVC Pipes',
    brandSlug: 'Ashirvad',
    photoFilename: 'upvc-pipe.jpg',
    searchAliases: ['pvc pipe', 'upvc pipe', 'pipe', 'paip', 'பைப்', 'குழாய்', 'kuzhai'],
    hasVariations: true,
    variations: [
      { size: '1/2 inch (15mm)', unitSlug: 'Length', sku: 'PL-UPVC-601-15', electricianPrice: '145', customerPrice: '185' },
      { size: '3/4 inch (20mm)', unitSlug: 'Length', sku: 'PL-UPVC-601-20', electricianPrice: '210', customerPrice: '265' },
      { size: '1 inch (25mm)', unitSlug: 'Length', sku: 'PL-UPVC-601-25', electricianPrice: '295', customerPrice: '365' },
    ],
  },
  {
    sku: 'PL-CPVC-602',
    nameTa: 'CPVC ஹாட் & கோல்ட் பைப் (3 மீட்டர்)',
    nameEn: 'CPVC Hot & Cold Water Pipe (3m)',
    descriptionTa: 'சுடுநீர் மற்றும் குளிர்நீர் இரண்டிற்கும் ஏற்ற SDR 11 CPVC குழாய்',
    descriptionEn: 'Temperature-resistant CPVC SDR-11 plumbing pipe (3m length)',
    modelNumber: 'AST-CPVC-3M',
    categorySlug: 'Plumbing Pipes & Tanks',
    subcategorySlug: 'CPVC Pipes',
    brandSlug: 'Astral',
    photoFilename: 'cpvc-pipe.jpg',
    searchAliases: ['cpvc', 'cpvc pipe', 'hot water pipe', 'சிபிவிசி பைப்', 'பைப்'],
    hasVariations: true,
    variations: [
      { size: '3/4 inch (20mm)', unitSlug: 'Length', sku: 'PL-CPVC-602-20', electricianPrice: '265', customerPrice: '330' },
      { size: '1 inch (25mm)', unitSlug: 'Length', sku: 'PL-CPVC-602-25', electricianPrice: '375', customerPrice: '460' },
    ],
  },
  {
    sku: 'PL-ELB-701',
    nameTa: 'PVC எல்போ 90° இணைப்பு',
    nameEn: 'PVC 90° Elbow Fitting',
    descriptionTa: 'பைப் திருப்பங்களுக்கு வலுவான 90° PVC எல்போ ஃபிட்டிங்',
    descriptionEn: 'Precision molded high-strength 90-degree PVC elbow fitting',
    modelNumber: 'FLX-ELB-90',
    categorySlug: 'Pipe Fittings & Valves',
    subcategorySlug: 'Elbows & Tees',
    brandSlug: 'Finolex',
    photoFilename: 'pvc-elbow.jpg',
    searchAliases: ['elbow', 'pvc elbow', 'fitting', 'எல்போ', 'ஃபிட்டிங்'],
    hasVariations: true,
    variations: [
      { size: '3/4 inch', unitSlug: 'Piece', sku: 'PL-ELB-701-075', electricianPrice: '14', customerPrice: '22' },
      { size: '1 inch', unitSlug: 'Piece', sku: 'PL-ELB-701-100', electricianPrice: '21', customerPrice: '32' },
      { size: '1.5 inch', unitSlug: 'Piece', sku: 'PL-ELB-701-150', electricianPrice: '38', customerPrice: '55' },
    ],
  },
  {
    sku: 'PL-TAP-702',
    nameTa: 'பித்தளை குரோம் பிப் காக் டேப்',
    nameEn: 'Brass Chrome Bib Cock Tap',
    descriptionTa: 'துருப்பிடிக்காத குரோம் பூச்சு கொண்ட பித்தளை தண்ணீர் குழாய்',
    descriptionEn: 'Heavy solid brass chrome-finish wall-mounted bib cock water tap',
    modelNumber: 'JAQ-BIB-15',
    categorySlug: 'Taps & Sanitary',
    subcategorySlug: 'Bib Cock Taps',
    brandSlug: 'Jaquar',
    photoFilename: 'bib-tap.jpg',
    searchAliases: ['tap', 'bib cock', 'water tap', 'டேப்', 'தண்ணீர் குழாய்', 'kuzhai'],
    hasVariations: false,
    baseSize: '15mm (1/2 inch Heavy)',
    baseUnitSlug: 'Piece',
    baseElectricianPrice: '410',
    baseCustomerPrice: '520',
  },
  {
    sku: 'PL-TNK-801',
    nameTa: '3-லேயர் வாட்டர் டேங்க்',
    nameEn: '3-Layer Overhead Water Storage Tank',
    descriptionTa: 'UV பாதுகாப்பு மற்றும் பாசி பிடிக்காத ஃபுட்-கிரேடு 3 லேயர் வாட்டர் டேங்க்',
    descriptionEn: 'UV-stabilized 3-layer food-grade polyethylene overhead water storage tank',
    modelNumber: 'SIN-3L-TNK',
    categorySlug: 'Plumbing Pipes & Tanks',
    subcategorySlug: 'Water Tanks',
    brandSlug: 'Sintex',
    photoFilename: 'water-tank.jpg',
    searchAliases: ['water tank', 'tank', 'sintex tank', 'டேங்க்', 'வாட்டர் டேங்க்'],
    hasVariations: true,
    variations: [
      { size: '500 Liters', unitSlug: 'Piece', sku: 'PL-TNK-801-500L', electricianPrice: '3150', customerPrice: '3750' },
      { size: '1000 Liters', unitSlug: 'Piece', sku: 'PL-TNK-801-1000L', electricianPrice: '5850', customerPrice: '6800' },
    ],
  },
];

async function runDemoCatalogResetAndSeed(): Promise<void> {
  await connectDatabase();
  await ensureInitialSetup();

  // Preserve REK Shop settings
  await ShopSetting.updateOne(
    { key: 'default' },
    { $set: { shopNameTa: 'REK Shop', shopNameEn: 'REK Shop' } },
    { upsert: true }
  );

  const adminUser =
    (await AdminUser.findOne({ role: 'admin', isActive: true }).lean()) ||
    (await AdminUser.findOne().lean());
  if (!adminUser) {
    throw new Error('Admin user not found after initial setup');
  }
  const actorId = adminUser._id as mongoose.Types.ObjectId;

  // 1. Remove ALL old catalogue data & old product images cleanly (preserving AdminUser, Role, ShopSetting)
  await Promise.all([
    SearchAlias.deleteMany({}),
    PriceHistory.deleteMany({}),
    InventoryTransaction.deleteMany({}),
    ProductVariation.deleteMany({}),
    ProductImage.deleteMany({}),
    Product.deleteMany({}),
    Subcategory.deleteMany({}),
    Category.deleteMany({}),
    Brand.deleteMany({}),
    Unit.deleteMany({}),
  ]);

  const uploadDir = getLocalUploadDir();
  fs.mkdirSync(uploadDir, { recursive: true });
  const settings = await ShopSetting.findOne({ key: 'default' }).lean();
  const logoFilename = settings?.logoPublicId ? path.basename(settings.logoPublicId) : '';
  for (const existingFile of fs.readdirSync(uploadDir)) {
    if (existingFile !== logoFilename) {
      fs.unlinkSync(path.join(uploadDir, existingFile));
    }
  }

  console.log('[DemoSeed] Cleared old catalogue records and old upload files.');

  // 2. Insert dynamic Master Data
  const catMap = new Map<string, mongoose.Types.ObjectId>();
  for (const c of DEMO_CATEGORIES) {
    const doc = await Category.create({
      nameTa: c.nameTa,
      nameEn: c.nameEn,
      slug: createSlug(c.nameEn),
      sortOrder: c.sortOrder,
      isActive: true,
    });
    catMap.set(c.nameEn, doc._id as mongoose.Types.ObjectId);
  }

  const subMap = new Map<string, mongoose.Types.ObjectId>();
  for (let i = 0; i < DEMO_SUBCATEGORIES.length; i++) {
    const s = DEMO_SUBCATEGORIES[i];
    const catId = catMap.get(s.categoryNameEn);
    if (!catId) continue;
    const doc = await Subcategory.create({
      categoryId: catId,
      nameTa: s.nameTa,
      nameEn: s.nameEn,
      slug: createSlug(s.nameEn),
      sortOrder: i,
      isActive: true,
    });
    subMap.set(s.nameEn, doc._id as mongoose.Types.ObjectId);
  }

  const brandMap = new Map<string, mongoose.Types.ObjectId>();
  for (const b of DEMO_BRANDS) {
    const doc = await Brand.create({
      nameTa: b.nameTa,
      nameEn: b.nameEn,
      slug: createSlug(b.nameEn),
      isActive: true,
    });
    brandMap.set(b.nameEn, doc._id as mongoose.Types.ObjectId);
  }

  const unitMap = new Map<string, mongoose.Types.ObjectId>();
  for (const u of DEMO_UNITS) {
    const doc = await Unit.create({
      nameTa: u.nameTa,
      nameEn: u.nameEn,
      symbol: u.symbol,
      slug: createSlug(u.nameEn),
      isActive: true,
    });
    unitMap.set(u.nameEn, doc._id as mongoose.Types.ObjectId);
  }

  // 3. Copy generated demo product photos into server/uploads and insert products + variations
  const demoPhotosDir = path.resolve(process.cwd(), 'assets/demo-photos');

  for (const spec of DEMO_PRODUCTS) {
    const categoryId = catMap.get(spec.categorySlug)!;
    const subcategoryId = subMap.get(spec.subcategorySlug) || null;
    const brandId = brandMap.get(spec.brandSlug) || null;

    let primaryImageUrl = '';
    const srcPhotoPath = path.join(demoPhotosDir, spec.photoFilename);
    const destFilename = `demo-${spec.photoFilename}`;
    const destPhotoPath = path.join(uploadDir, destFilename);

    if (fs.existsSync(srcPhotoPath)) {
      fs.copyFileSync(srcPhotoPath, destPhotoPath);
      primaryImageUrl = `/api/uploads/${destFilename}`;
    }

    const product = await Product.create({
      nameTa: spec.nameTa,
      nameEn: spec.nameEn,
      descriptionTa: spec.descriptionTa,
      descriptionEn: spec.descriptionEn,
      sku: spec.sku,
      modelNumber: spec.modelNumber,
      categoryId,
      subcategoryId,
      brandId,
      primaryImageUrl,
      searchAliases: spec.searchAliases,
      hasVariations: spec.hasVariations,
      baseUnitId: !spec.hasVariations && spec.baseUnitSlug ? unitMap.get(spec.baseUnitSlug) || null : null,
      baseSize: !spec.hasVariations ? spec.baseSize || '' : '',
      baseElectricianPrice: !spec.hasVariations ? toDecimal128(spec.baseElectricianPrice) : null,
      baseCustomerPrice: !spec.hasVariations ? toDecimal128(spec.baseCustomerPrice) : null,
      baseStock: 0,
      isActive: true,
      createdBy: actorId,
      updatedBy: actorId,
    });

    if (primaryImageUrl) {
      const stat = fs.statSync(destPhotoPath);
      await ProductImage.create({
        productId: product._id,
        url: primaryImageUrl,
        publicId: destFilename,
        storageProvider: 'local',
        sortOrder: 0,
        isPrimary: true,
        originalName: spec.photoFilename,
        mimeType: 'image/jpeg',
        sizeBytes: stat.size,
      });
    }

    if (spec.hasVariations && spec.variations) {
      for (let i = 0; i < spec.variations.length; i++) {
        const v = spec.variations[i];
        const unitId = unitMap.get(v.unitSlug)!;
        const createdVar = await ProductVariation.create({
          productId: product._id,
          size: v.size,
          unitId,
          sku: v.sku,
          electricianPrice: toDecimal128(v.electricianPrice),
          customerPrice: toDecimal128(v.customerPrice),
          stock: 0,
          isActive: true,
          sortOrder: i,
        });

        await PriceHistory.create({
          productId: product._id,
          variationId: createdVar._id,
          sku: createdVar.sku,
          previousElectricianPrice: null,
          newElectricianPrice: createdVar.electricianPrice,
          previousCustomerPrice: null,
          newCustomerPrice: createdVar.customerPrice,
          priceTypeChanged: 'initial',
          changedBy: actorId,
          source: 'manual',
          reason: 'Initial REK Shop catalogue setup',
        });
      }
    } else {
      await PriceHistory.create({
        productId: product._id,
        variationId: null,
        sku: product.sku,
        previousElectricianPrice: null,
        newElectricianPrice: product.baseElectricianPrice,
        previousCustomerPrice: null,
        newCustomerPrice: product.baseCustomerPrice,
        priceTypeChanged: 'initial',
        changedBy: actorId,
        source: 'manual',
        reason: 'Initial REK Shop catalogue setup',
      });
    }

    await syncProductSearchIndex(product._id as mongoose.Types.ObjectId);
  }

  console.log(`[DemoSeed] Seeded ${DEMO_PRODUCTS.length} Electrical & Plumbing items with photos!`);
  await disconnectDatabase();
}

runDemoCatalogResetAndSeed().catch(async (err) => {
  console.error('[DemoSeed] Failed:', err);
  await disconnectDatabase();
  process.exit(1);
});
