/**
 * Static content for the WearAgain demo dataset.
 * Everything created from these definitions is flagged `isDemo: true`.
 */

export const DEMO_CREDENTIALS = {
  admin: { email: 'admin@wearagain.app', password: 'Admin@1234', name: 'Ananya Rao' },
  donor: { email: 'asha@example.com', password: 'Donor@1234' },
  ngo: { email: 'priya@sevasansar.org', password: 'Ngo@12345' },
};

export const DEMO_DONORS = [
  {
    key: 'asha',
    name: 'Asha Kulkarni',
    email: 'asha@example.com',
    phone: '+91 98230 11223',
    joinedDaysAgo: 170,
    addresses: [
      { label: 'Home', line1: 'Flat 7, Girija Apartments, Kothrud', line2: 'Near Karve Statue', city: 'Pune', state: 'Maharashtra', pincode: '411038', isDefault: true },
      { label: 'Work', line1: '3rd Floor, Sahyadri Business Park, Baner Road', line2: '', city: 'Pune', state: 'Maharashtra', pincode: '411045', isDefault: false },
    ],
  },
  {
    key: 'rohan',
    name: 'Rohan Mehta',
    email: 'rohan@example.com',
    phone: '+91 98330 44556',
    joinedDaysAgo: 160,
    addresses: [{ label: 'Home', line1: 'B-402, Sea Breeze Residency, Pali Hill, Bandra West', line2: '', city: 'Mumbai', state: 'Maharashtra', pincode: '400050', isDefault: true }],
  },
  {
    key: 'meera',
    name: 'Meera Iyer',
    email: 'meera@example.com',
    phone: '+91 98450 77889',
    joinedDaysAgo: 140,
    addresses: [{ label: 'Home', line1: '112, 8th Main Road, Indiranagar', line2: '', city: 'Bengaluru', state: 'Karnataka', pincode: '560038', isDefault: true }],
  },
  {
    key: 'vikram',
    name: 'Vikram Singh',
    email: 'vikram@example.com',
    phone: '+91 98110 33445',
    joinedDaysAgo: 135,
    addresses: [{ label: 'Home', line1: 'C-18, Soami Nagar, Saket', line2: '', city: 'Delhi', state: 'Delhi', pincode: '110017', isDefault: true }],
  },
  {
    key: 'sana',
    name: 'Sana Shaikh',
    email: 'sana@example.com',
    phone: '+91 98220 66778',
    joinedDaysAgo: 110,
    addresses: [{ label: 'Home', line1: 'A-wing 504, Sunplanet, Baner', line2: '', city: 'Pune', state: 'Maharashtra', pincode: '411045', isDefault: true }],
  },
  {
    key: 'farah',
    name: 'Farah Khan',
    email: 'farah@example.com',
    phone: '+91 98490 22334',
    joinedDaysAgo: 95,
    addresses: [{ label: 'Home', line1: '6-3-248, Road No. 1, Banjara Hills', line2: '', city: 'Hyderabad', state: 'Telangana', pincode: '500034', isDefault: true }],
  },
];

export const DEMO_NGOS = [
  {
    key: 'seva-sansar',
    orgName: 'Seva Sansar Foundation',
    slug: 'seva-sansar-foundation',
    regNumber: 'MH/2016/0142871-PN',
    regType: 'Trust',
    contactPerson: 'Priya Deshmukh',
    email: 'priya@sevasansar.org',
    phone: '+91 98220 41120',
    website: 'https://sevasansar.org',
    foundedYear: 2016,
    description:
      'Seva Sansar works with migrant families and women-led households across Pune. Our day centre in Kothrud runs a tailoring skill programme and a weekly clothes bank, so clean everyday wear reaches people with dignity and without cost.',
    address: { line1: '14, Shanti Niketan Society', line2: 'Kothrud', city: 'Pune', state: 'Maharashtra', pincode: '411038' },
    focusAreas: ['Migrant family support', 'Women empowerment', 'Everyday wear'],
    serviceAreas: ['Pune', 'Pimpri-Chinchwad'],
    operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    maxOpenDonations: 10,
    status: 'verified',
    verifiedDaysAgo: 165,
    published: true,
    requirements: [
      { category: "Women's Clothing", itemType: 'Kurtas', sizes: ['S', 'M', 'L', 'XL'], quantityNeeded: 120, quantityFulfilled: 46, urgency: 'high', description: 'Clean, modest kurtas for women attending the tailoring skill centre.' },
      { category: "Men's Clothing", itemType: 'Shirts', sizes: ['M', 'L', 'XL'], quantityNeeded: 80, quantityFulfilled: 22, urgency: 'medium', description: 'Formal and casual shirts for men attending job interviews.' },
      { category: "Children's Clothing", itemType: 'T-shirts', sizes: ['2–5Y', '5–8Y', '8–12Y'], quantityNeeded: 90, quantityFulfilled: 36, urgency: 'high', description: 'Everyday t-shirts for children at our evening study centre.' },
      { category: 'Footwear', itemType: 'Sneakers', sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9'], quantityNeeded: 50, quantityFulfilled: 8, urgency: 'low', description: 'Wearable sneakers for the youth football group.' },
      { category: 'Winter Wear', itemType: 'Sweaters', sizes: ['M', 'L', 'XL'], quantityNeeded: 40, quantityFulfilled: 18, urgency: 'medium', description: 'Sweaters for the winter months on the weekly clothes-bank table.' },
    ],
  },
  {
    key: 'aashayein',
    orgName: 'Aashayein Collective',
    slug: 'aashayein-collective',
    regNumber: 'MH/2014/0098322-MUM',
    regType: 'Society',
    contactPerson: 'Rahul Nair',
    email: 'rahul@aashayein.org',
    phone: '+91 98200 55447',
    website: 'https://aashayein.org',
    foundedYear: 2014,
    description:
      'Aashayein Collective supports children of daily-wage workers in Mumbai with after-school learning and a full school-readiness kit. We run three learning centres in Andheri East and distribute uniforms, bags and shoes before every academic term.',
    address: { line1: 'Unit 4, Golden Chambers, MIDC Road', line2: 'Andheri East', city: 'Mumbai', state: 'Maharashtra', pincode: '400093' },
    focusAreas: ['Children education', 'School readiness', 'Women literacy'],
    serviceAreas: ['Mumbai', 'Thane', 'Navi Mumbai'],
    operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    maxOpenDonations: 8,
    status: 'verified',
    verifiedDaysAgo: 158,
    published: true,
    requirements: [
      { category: "Children's Clothing", itemType: 'School uniforms', sizes: ['5–8Y', '8–12Y'], quantityNeeded: 100, quantityFulfilled: 44, urgency: 'high', description: 'Clean uniforms in navy or white for municipal school students.' },
      { category: "Children's Clothing", itemType: 'T-shirts', sizes: ['2–5Y', '5–8Y'], quantityNeeded: 80, quantityFulfilled: 30, urgency: 'medium', description: 'Casual t-shirts for the weekend activity club.' },
      { category: "Women's Clothing", itemType: 'Sarees', sizes: ['Free Size'], quantityNeeded: 60, quantityFulfilled: 14, urgency: 'medium', description: 'Everyday cotton or synthetic sarees for mothers in our literacy circles.' },
      { category: 'Accessories', itemType: 'School bags', sizes: ['One Size'], quantityNeeded: 70, quantityFulfilled: 25, urgency: 'high', description: 'Sturdy backpacks with working zips for school kits.' },
      { category: 'Footwear', itemType: 'School shoes', sizes: ['UK 3', 'UK 4', 'UK 5', 'UK 6'], quantityNeeded: 60, quantityFulfilled: 12, urgency: 'high', description: 'Black school shoes in good condition, laces or velcro.' },
    ],
  },
  {
    key: 'dharohar',
    orgName: 'Dharohar Trust',
    slug: 'dharohar-trust',
    regNumber: 'DL/2012/0077190-DL',
    regType: 'Trust',
    contactPerson: 'Harpreet Kaur',
    email: 'harpreet@dharohartrust.org',
    phone: '+91 98100 77223',
    website: 'https://dharohartrust.org',
    foundedYear: 2012,
    description:
      'Dharohar Trust runs winter relief drives for night-shelter residents, construction workers and street families across Delhi NCR. Every November we open our blanket and jacket bank, and your warm clothes keep someone comfortable through the coldest weeks.',
    address: { line1: 'B-12, Community Centre, Saket', line2: '', city: 'Delhi', state: 'Delhi', pincode: '110017' },
    focusAreas: ['Winter relief', 'Homeless support', 'Street families'],
    serviceAreas: ['Delhi', 'Noida', 'Gurugram', 'Faridabad'],
    operatingDays: ['Mon', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    maxOpenDonations: 12,
    status: 'verified',
    verifiedDaysAgo: 150,
    published: true,
    requirements: [
      { category: 'Winter Wear', itemType: 'Jackets', sizes: ['M', 'L', 'XL', 'XXL'], quantityNeeded: 150, quantityFulfilled: 68, urgency: 'critical', description: 'Heavy jackets with working zips for adults sleeping at night shelters.' },
      { category: 'Winter Wear', itemType: 'Blankets', sizes: ['One Size', 'Mixed'], quantityNeeded: 200, quantityFulfilled: 126, urgency: 'critical', description: 'Clean, thick blankets — fleece or wool — for our blanket bank.' },
      { category: 'Winter Wear', itemType: 'Sweaters', sizes: ['S', 'M', 'L', 'XL'], quantityNeeded: 120, quantityFulfilled: 52, urgency: 'high', description: 'Woollen or knitted sweaters for children and adults.' },
      { category: "Men's Clothing", itemType: 'Shirts', sizes: ['L', 'XL', 'XXL'], quantityNeeded: 60, quantityFulfilled: 18, urgency: 'medium', description: 'Warm full-sleeve shirts for distribution alongside jackets.' },
      { category: 'Accessories', itemType: 'Caps', sizes: ['One Size'], quantityNeeded: 80, quantityFulfilled: 20, urgency: 'high', description: 'Woollen caps and mufflers for the night outreach van.' },
    ],
  },
  {
    key: 'punarnava',
    orgName: 'Punarnava Foundation',
    slug: 'punarnava-foundation',
    regNumber: 'KA/2018/0121044-BLR',
    regType: 'Section 8 Company',
    contactPerson: 'Kavya Rao',
    email: 'kavya@punarnava.org',
    phone: '+91 98860 90321',
    website: 'https://punarnava.org',
    foundedYear: 2018,
    description:
      'Punarnava helps women re-enter the workforce after a career break. Alongside interview coaching and digital skills, we maintain a professional wardrobe library in Bengaluru so candidates can attend interviews feeling prepared and confident.',
    address: { line1: 'No. 27, 12th Main, HAL 2nd Stage', line2: 'Indiranagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560008' },
    focusAreas: ['Women returning to work', 'Interview readiness', 'Professional wear'],
    serviceAreas: ['Bengaluru'],
    operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    maxOpenDonations: 8,
    status: 'verified',
    verifiedDaysAgo: 142,
    published: true,
    requirements: [
      { category: "Women's Clothing", itemType: 'Formal shirts', sizes: ['S', 'M', 'L', 'XL'], quantityNeeded: 70, quantityFulfilled: 28, urgency: 'high', description: 'Ironed formal shirts for interview and first-week outfits.' },
      { category: "Women's Clothing", itemType: 'Trousers', sizes: ['S', 'M', 'L', 'XL'], quantityNeeded: 60, quantityFulfilled: 20, urgency: 'high', description: 'Formal trousers and cigarette pants in dark colours.' },
      { category: 'Footwear', itemType: 'Loafers', sizes: ['UK 5', 'UK 6', 'UK 7', 'UK 8'], quantityNeeded: 40, quantityFulfilled: 9, urgency: 'medium', description: 'Closed-toe formal footwear and loafers.' },
      { category: 'Accessories', itemType: 'Handbags', sizes: ['One Size'], quantityNeeded: 50, quantityFulfilled: 17, urgency: 'medium', description: 'Simple handbags or totes for carrying documents.' },
      { category: "Men's Clothing", itemType: 'Formal shirts', sizes: ['M', 'L', 'XL'], quantityNeeded: 45, quantityFulfilled: 10, urgency: 'low', description: 'Formal shirts for men in the weekend career clinic.' },
    ],
  },
  {
    key: 'sahara-setu',
    orgName: 'Sahara Setu',
    slug: 'sahara-setu',
    regNumber: 'MH/2019/0155023-PN',
    regType: 'NGO',
    contactPerson: 'Manoj Pawar',
    email: 'manoj@saharasetu.org',
    phone: '+91 98230 88991',
    website: 'https://saharasetu.org',
    foundedYear: 2019,
    description:
      'Sahara Setu is a volunteer-led collective that responds to displacement and unseasonal floods in western Maharashtra. We run relief material drives in Pune and distribute essential clothing, footwear and school supplies in affected villages.',
    address: { line1: 'Office 2, Shrinath Plaza, FC Road', line2: 'Shivajinagar', city: 'Pune', state: 'Maharashtra', pincode: '411005' },
    focusAreas: ['Disaster relief', 'Rural families', 'Footwear drives'],
    serviceAreas: ['Pune', 'Satara', 'Solapur', 'Sangli'],
    operatingDays: ['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    maxOpenDonations: 9,
    status: 'verified',
    verifiedDaysAgo: 120,
    published: true,
    requirements: [
      { category: "Men's Clothing", itemType: 'T-shirts', sizes: ['M', 'L', 'XL', 'XXL'], quantityNeeded: 110, quantityFulfilled: 62, urgency: 'high', description: 'Everyday t-shirts for relief kits.' },
      { category: "Men's Clothing", itemType: 'Trousers', sizes: ['M', 'L', 'XL'], quantityNeeded: 70, quantityFulfilled: 24, urgency: 'medium', description: 'Durable trousers and track pants for relief kits.' },
      { category: 'Footwear', itemType: 'Sandals', sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'], quantityNeeded: 90, quantityFulfilled: 40, urgency: 'high', description: 'Sturdy sandals and floaters for all age groups.' },
      { category: "Children's Clothing", itemType: 'T-shirts', sizes: ['5–8Y', '8–12Y'], quantityNeeded: 60, quantityFulfilled: 16, urgency: 'medium', description: 'T-shirts for children in relief camps.' },
      { category: 'Accessories', itemType: 'Bags', sizes: ['One Size'], quantityNeeded: 40, quantityFulfilled: 8, urgency: 'low', description: 'Duffel bags and backpacks to pack relief kits.' },
    ],
  },
  {
    key: 'karunya',
    orgName: 'Karunya Trust',
    slug: 'karunya-trust',
    regNumber: 'TN/2015/0062418-CHN',
    regType: 'Trust',
    contactPerson: 'Lakshmi Narayanan',
    email: 'lakshmi@karunyatrust.org',
    phone: '+91 98410 66118',
    website: 'https://karunyatrust.org',
    foundedYear: 2015,
    description:
      'Karunya Trust works with fishing hamlets along the Chennai coast. We run supplementary learning centres for children and a monthly community wardrobe where families can pick clean clothes, uniforms and footwear with no paperwork and no cost.',
    address: { line1: '18, Beach Road, Thoraipakkam', line2: '', city: 'Chennai', state: 'Tamil Nadu', pincode: '600097' },
    focusAreas: ['Coastal communities', 'Children education', 'Community wardrobe'],
    serviceAreas: ['Chennai', 'Kanchipuram'],
    operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    maxOpenDonations: 7,
    status: 'verified',
    verifiedDaysAgo: 100,
    published: true,
    requirements: [
      { category: "Children's Clothing", itemType: 'School uniforms', sizes: ['5–8Y', '8–12Y', '12–15Y'], quantityNeeded: 120, quantityFulfilled: 58, urgency: 'high', description: 'School uniforms for children in our six learning centres.' },
      { category: "Women's Clothing", itemType: 'Sarees', sizes: ['Free Size'], quantityNeeded: 80, quantityFulfilled: 33, urgency: 'medium', description: 'Cotton sarees for the monthly community wardrobe.' },
      { category: "Men's Clothing", itemType: 'Shirts', sizes: ['M', 'L', 'XL'], quantityNeeded: 50, quantityFulfilled: 20, urgency: 'medium', description: 'Everyday shirts for fishermen and daily-wage workers.' },
      { category: 'Footwear', itemType: 'Sandals', sizes: ['UK 4', 'UK 5', 'UK 6', 'UK 7'], quantityNeeded: 70, quantityFulfilled: 22, urgency: 'high', description: 'Sandals for children and women at the wardrobe.' },
    ],
  },
  {
    key: 'umeed',
    orgName: 'Deccan Umeed Society',
    slug: 'deccan-umeed-society',
    regNumber: 'TS/2017/0044219-HYD',
    regType: 'Society',
    contactPerson: 'Nazia Begum',
    email: 'nazia@deccanumeed.org',
    phone: '+91 98490 55402',
    website: 'https://deccanumeed.org',
    foundedYear: 2017,
    description:
      'Deccan Umeed Society supports young mothers and infants in the old city of Hyderabad. Our maternal-care centre offers nutrition counselling, a crèche and a clothing room stocked with clean clothes for women and small children.',
    address: { line1: '22-3-105, Charminar Road', line2: 'Puranapul', city: 'Hyderabad', state: 'Telangana', pincode: '500002' },
    focusAreas: ['Maternal care', 'Infant wellbeing', 'Women clothing'],
    serviceAreas: ['Hyderabad', 'Secunderabad'],
    operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Sat'],
    maxOpenDonations: 8,
    status: 'verified',
    verifiedDaysAgo: 85,
    published: true,
    requirements: [
      { category: "Women's Clothing", itemType: 'Kurtas', sizes: ['S', 'M', 'L', 'XL', 'XXL'], quantityNeeded: 90, quantityFulfilled: 30, urgency: 'high', description: 'Comfortable kurtas for young mothers at the care centre.' },
      { category: "Women's Clothing", itemType: 'Sarees', sizes: ['Free Size'], quantityNeeded: 70, quantityFulfilled: 26, urgency: 'medium', description: 'Easy-drape cotton sarees for the clothing room.' },
      { category: "Children's Clothing", itemType: 'T-shirts', sizes: ['0–2Y', '2–5Y', '5–8Y'], quantityNeeded: 80, quantityFulfilled: 36, urgency: 'high', description: 'Soft cotton t-shirts and tops for infants and toddlers.' },
      { category: 'Accessories', itemType: 'Dupattas', sizes: ['One Size'], quantityNeeded: 60, quantityFulfilled: 14, urgency: 'low', description: 'Cotton dupattas and stoles for the clothing room.' },
    ],
  },
  {
    key: 'nirmaan',
    orgName: 'Nirmaan Seva Sanstha',
    slug: 'nirmaan-seva-sanstha',
    regNumber: 'MH/2013/0087730-NSK',
    regType: 'Trust',
    contactPerson: 'Suresh Bhosale',
    email: 'suresh@nirmaanseva.org',
    phone: '+91 98220 71139',
    website: 'https://nirmaanseva.org',
    foundedYear: 2013,
    description:
      'Nirmaan Seva Sanstha works with tribal families in the Nashik belt on health, education and winter preparedness. Our mobile van carries woollens and footwear to remote hamlets before the December cold sets in.',
    address: { line1: 'Shivneri Heights, Gangapur Road', line2: '', city: 'Nashik', state: 'Maharashtra', pincode: '422013' },
    focusAreas: ['Tribal welfare', 'Winter preparedness', 'Mobile health van'],
    serviceAreas: ['Nashik', 'Igatpuri', 'Trimbakeshwar'],
    operatingDays: ['Mon', 'Tue', 'Thu', 'Fri', 'Sat'],
    maxOpenDonations: 6,
    status: 'verified',
    verifiedDaysAgo: 60,
    published: true,
    requirements: [
      { category: 'Winter Wear', itemType: 'Sweaters', sizes: ['S', 'M', 'L', 'XL'], quantityNeeded: 100, quantityFulfilled: 42, urgency: 'high', description: 'Warm sweaters for children and adults in tribal hamlets.' },
      { category: 'Footwear', itemType: 'Shoes', sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9'], quantityNeeded: 60, quantityFulfilled: 20, urgency: 'medium', description: 'Closed shoes for school-going children and farm workers.' },
      { category: "Men's Clothing", itemType: 'Shirts', sizes: ['M', 'L', 'XL'], quantityNeeded: 70, quantityFulfilled: 30, urgency: 'medium', description: 'Full-sleeve shirts for the winter van.' },
      { category: "Children's Clothing", itemType: 'Sweaters', sizes: ['5–8Y', '8–12Y'], quantityNeeded: 60, quantityFulfilled: 18, urgency: 'high', description: 'Small sweaters for children aged 5 to 12.' },
    ],
  },
  {
    key: 'belaku',
    orgName: 'Belaku Foundation',
    slug: 'belaku-foundation',
    regNumber: 'KA/2016/0100812-BLR',
    regType: 'Trust',
    contactPerson: 'Deepa Shetty',
    email: 'deepa@belakufoundation.org',
    phone: '+91 99000 34117',
    website: 'https://belakufoundation.org',
    foundedYear: 2016,
    description:
      'Belaku Foundation runs a crèche and evening study space for children of garment workers in Bengaluru. We also keep a small clothes cupboard for families, stocked with everyday children\u2019s wear and women\u2019s kurtas.',
    address: { line1: 'No. 9, 5th Cross, Peenya 2nd Stage', line2: '', city: 'Bengaluru', state: 'Karnataka', pincode: '560058' },
    focusAreas: ['Garment worker families', 'Crèche support', 'Children clothing'],
    serviceAreas: ['Bengaluru'],
    operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    maxOpenDonations: 7,
    status: 'verified',
    verifiedDaysAgo: 35,
    published: true,
    requirements: [
      { category: "Children's Clothing", itemType: 'T-shirts', sizes: ['2–5Y', '5–8Y', '8–12Y'], quantityNeeded: 90, quantityFulfilled: 34, urgency: 'high', description: 'Everyday t-shirts for children at the crèche.' },
      { category: "Women's Clothing", itemType: 'Kurtas', sizes: ['S', 'M', 'L', 'XL'], quantityNeeded: 70, quantityFulfilled: 25, urgency: 'medium', description: 'Kurtas for mothers in the evening adult-literacy class.' },
      { category: 'Accessories', itemType: 'Dupattas', sizes: ['One Size'], quantityNeeded: 50, quantityFulfilled: 12, urgency: 'low', description: 'Dupattas to complete the clothing sets.' },
    ],
  },
  /* ---- Pending registrations (for the admin verification queue) ---- */
  {
    key: 'ujjwal-path',
    orgName: 'Ujjwal Path Trust',
    slug: 'ujjwal-path-trust',
    regNumber: 'MH/2021/0188402-PN',
    regType: 'Trust',
    contactPerson: 'Neha Joshi',
    email: 'neha@ujjwalpath.org',
    phone: '+91 98220 90415',
    website: 'https://ujjwalpath.org',
    foundedYear: 2021,
    description:
      'Ujjwal Path Trust works with adolescent girls in Pimpri-Chinchwad, running after-school tutoring and a life-skills programme. We are registering on WearAgain to source clean everyday clothes and school uniforms for the girls and their families.',
    address: { line1: 'Office 11, Spine City Mall, Thergaon', line2: '', city: 'Pune', state: 'Maharashtra', pincode: '411033' },
    focusAreas: ['Adolescent girls', 'After-school learning', 'Family clothing'],
    serviceAreas: ['Pune', 'Pimpri-Chinchwad'],
    operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    maxOpenDonations: 6,
    status: 'pending',
    registeredDaysAgo: 2,
    published: true,
    requirements: [
      { category: "Children's Clothing", itemType: 'School uniforms', sizes: ['8–12Y', '12–15Y'], quantityNeeded: 60, quantityFulfilled: 0, urgency: 'high', description: 'Uniform sets for girls in our tutoring programme.' },
      { category: "Women's Clothing", itemType: 'Kurtas', sizes: ['S', 'M', 'L'], quantityNeeded: 40, quantityFulfilled: 0, urgency: 'medium', description: 'Kurtas for mothers in the life-skills sessions.' },
    ],
  },
  {
    key: 'anandam',
    orgName: 'Anandam Foundation',
    slug: 'anandam-foundation',
    regNumber: 'MH/2020/0171256-NGP',
    regType: 'Society',
    contactPerson: 'Rekha Tiwari',
    email: 'rekha@anandamfoundation.org',
    phone: '+91 98230 45510',
    website: 'https://anandamfoundation.org',
    foundedYear: 2020,
    description:
      'Anandam Foundation runs a day-care and nutrition programme for the children of construction workers in Nagpur. We are applying to WearAgain so that families at our centre can receive clean clothes, footwear and winter wear with dignity.',
    address: { line1: 'Plot 7, Wardha Road, Somalwada', line2: '', city: 'Nagpur', state: 'Maharashtra', pincode: '440025' },
    focusAreas: ['Construction worker families', 'Child nutrition', 'Winter wear'],
    serviceAreas: ['Nagpur', 'Kamptee'],
    operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    maxOpenDonations: 5,
    status: 'pending',
    registeredDaysAgo: 1,
    published: true,
    requirements: [
      { category: 'Winter Wear', itemType: 'Sweaters', sizes: ['2–5Y', '5–8Y', '8–12Y'], quantityNeeded: 80, quantityFulfilled: 0, urgency: 'high', description: 'Small sweaters for children at the day-care centre.' },
      { category: 'Footwear', itemType: 'Shoes', sizes: ['UK 3', 'UK 4', 'UK 5', 'UK 6'], quantityNeeded: 50, quantityFulfilled: 0, urgency: 'medium', description: 'School shoes for children aged 6 to 12.' },
    ],
  },
  /* ---- Rejected registration (for admin history) ---- */
  {
    key: 'helping-hands',
    orgName: 'Helping Hands Society',
    slug: 'helping-hands-society',
    regNumber: 'GJ/2019/0033118-SRT',
    regType: 'Society',
    contactPerson: 'Jignesh Patel',
    email: 'jignesh@helpinghandssociety.in',
    phone: '+91 98250 11209',
    website: '',
    foundedYear: 2019,
    description:
      'Helping Hands Society collects and redistributes household items and clothing in Surat. Our volunteers run two collection points in the city and share donated material with families in nearby industrial areas.',
    address: { line1: '204, Rajhans Point, Adajan', line2: '', city: 'Surat', state: 'Gujarat', pincode: '395009' },
    focusAreas: ['Industrial worker families', 'Clothing drives'],
    serviceAreas: ['Surat'],
    operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    maxOpenDonations: 5,
    status: 'rejected',
    statusReason:
      'The uploaded registration certificate was unreadable and the 80G certificate number did not match the registration record. Please re-apply with clear scanned copies.',
    registeredDaysAgo: 12,
    rejectedDaysAgo: 9,
    published: false,
  },
];

/**
 * Donation blueprints. `daysAgo` is when the donation was submitted (draft: created).
 * Completed donations need daysAgo >= 6 so the whole lifecycle fits in the past.
 */
export const DEMO_DONATIONS = [
  /* ---------------------------- Completed ---------------------------- */
  {
    key: 'c1', donor: 'asha', ngo: 'seva-sansar', status: 'completed', daysAgo: 150, slot: '10:00 AM – 1:00 PM',
    distribution: { beneficiaryGroup: 'Women at the Kothrud tailoring centre', beneficiaryCount: 3, location: 'Seva Sansar day centre, Kothrud', notes: 'Handed over during the Tuesday clothes-bank hours.' },
    items: [
      { category: "Women's Clothing", type: 'Kurta', size: 'S', quantity: 1, condition: 'Like New', color: 'Teal cotton', description: 'Straight-cut cotton kurta, worn twice.' },
      { category: "Women's Clothing", type: 'Kurta', size: 'M', quantity: 1, condition: 'Gently Used', color: 'Mustard yellow', description: 'Soft rayon kurta with side slits.' },
      { category: "Men's Clothing", type: 'Shirt', size: 'L', quantity: 1, condition: 'Gently Used', color: 'Light blue', description: 'Formal cotton shirt, freshly laundered.' },
    ],
  },
  {
    key: 'c2', donor: 'rohan', ngo: 'aashayein', status: 'completed', daysAgo: 132, slot: '1:00 PM – 4:00 PM',
    distribution: { beneficiaryGroup: 'Students at the Andheri East learning centre', beneficiaryCount: 5, location: 'Aashayein learning centre, Andheri East', notes: 'Part of the pre-term school kit distribution.' },
    items: [
      { category: "Children's Clothing", type: 'School uniform', size: '8–12Y', quantity: 2, condition: 'Gently Used', color: 'Navy blue', description: 'Complete uniform sets with white shirts.' },
      { category: "Children's Clothing", type: 'T-shirt', size: '5–8Y', quantity: 1, condition: 'Like New', color: 'Red', description: 'Cotton t-shirt, no stains.' },
      { category: 'Accessories', type: 'School bag', size: 'One Size', quantity: 2, condition: 'Like New', color: 'Grey and orange', description: 'Backpacks with working zips and padded straps.' },
    ],
  },
  {
    key: 'c3', donor: 'vikram', ngo: 'dharohar', status: 'completed', daysAgo: 116, slot: '4:00 PM – 7:00 PM',
    distribution: { beneficiaryGroup: 'Residents of a night shelter in central Delhi', beneficiaryCount: 6, location: 'Night shelter, Paharganj', notes: 'Distributed by the night outreach team.' },
    items: [
      { category: 'Winter Wear', type: 'Jacket', size: 'L', quantity: 1, condition: 'Like New', color: 'Black', description: 'Hooded puffer jacket, zip working.' },
      { category: 'Winter Wear', type: 'Jacket', size: 'XL', quantity: 1, condition: 'Gently Used', color: 'Olive green', description: 'Warm winter jacket, lightly used.' },
      { category: 'Winter Wear', type: 'Blanket', size: 'One Size', quantity: 2, condition: 'Like New', color: 'Grey', description: 'Thick fleece blankets, washed and sun-dried.' },
    ],
  },
  {
    key: 'c4', donor: 'meera', ngo: 'punarnava', status: 'completed', daysAgo: 97, slot: '10:00 AM – 1:00 PM',
    distribution: { beneficiaryGroup: 'Women attending Punarnava interview coaching', beneficiaryCount: 4, location: 'Punarnava wardrobe library, Indiranagar', notes: 'Added to the professional wardrobe library.' },
    items: [
      { category: "Women's Clothing", type: 'Formal shirt', size: 'M', quantity: 2, condition: 'Like New', color: 'White', description: 'Crisp white formal shirts, worn for two interviews.' },
      { category: "Women's Clothing", type: 'Trousers', size: 'M', quantity: 1, condition: 'Like New', color: 'Charcoal grey', description: 'Tailored formal trousers.' },
      { category: 'Accessories', type: 'Handbag', size: 'One Size', quantity: 1, condition: 'Gently Used', color: 'Tan', description: 'Structured tote with a working zip.' },
    ],
  },
  {
    key: 'c5', donor: 'sana', ngo: 'sahara-setu', status: 'completed', daysAgo: 82, slot: '1:00 PM – 4:00 PM',
    distribution: { beneficiaryGroup: 'Families in a flood-affected village near Satara', beneficiaryCount: 5, location: 'Relief camp, Wai taluka, Satara', notes: 'Part of the monsoon relief kits.' },
    items: [
      { category: "Men's Clothing", type: 'T-shirt', size: 'L', quantity: 2, condition: 'Gently Used', color: 'Navy and grey', description: 'Cotton t-shirts in good condition.' },
      { category: 'Footwear', type: 'Sandals', size: 'UK 8', quantity: 1, condition: 'Gently Used', color: 'Brown', description: 'Leather sandals with intact straps.' },
      { category: 'Footwear', type: 'Sandals', size: 'UK 9', quantity: 1, condition: 'Like New', color: 'Black', description: 'Floaters, barely used.' },
    ],
  },
  {
    key: 'c6', donor: 'asha', ngo: 'seva-sansar', status: 'completed', daysAgo: 68, slot: '10:00 AM – 1:00 PM',
    distribution: { beneficiaryGroup: 'Mothers and children at the weekly clothes bank', beneficiaryCount: 4, location: 'Seva Sansar day centre, Kothrud', notes: '' },
    items: [
      { category: "Women's Clothing", type: 'Kurta', size: 'M', quantity: 2, condition: 'Gently Used', color: 'Indigo blue', description: 'Block-print kurtas, no fading.' },
      { category: "Women's Clothing", type: 'Kurta', size: 'XL', quantity: 1, condition: 'Like New', color: 'Maroon', description: 'Festive kurta with subtle embroidery.' },
      { category: "Children's Clothing", type: 'T-shirt', size: '5–8Y', quantity: 2, condition: 'Like New', color: 'Yellow and white', description: 'Soft cotton t-shirts for children.' },
    ],
  },
  {
    key: 'c7', donor: 'farah', ngo: 'umeed', status: 'completed', daysAgo: 55, slot: '4:00 PM – 7:00 PM',
    distribution: { beneficiaryGroup: 'Young mothers at the Deccan Umeed care centre', beneficiaryCount: 4, location: 'Deccan Umeed maternal care centre, Puranapul', notes: '' },
    items: [
      { category: "Women's Clothing", type: 'Saree', size: 'Free Size', quantity: 2, condition: 'Like New', color: 'Peach and green', description: 'Soft cotton sarees, washed and ironed.' },
      { category: "Women's Clothing", type: 'Kurta', size: 'M', quantity: 1, condition: 'Gently Used', color: 'White', description: 'Cotton kurta with chikankari work.' },
      { category: "Children's Clothing", type: 'T-shirt', size: '2–5Y', quantity: 1, condition: 'Like New', color: 'Sky blue', description: 'Toddler t-shirt.' },
    ],
  },
  {
    key: 'c8', donor: 'rohan', ngo: 'aashayein', status: 'completed', daysAgo: 42, slot: '10:00 AM – 1:00 PM',
    distribution: { beneficiaryGroup: 'Girls at the Andheri East learning centre', beneficiaryCount: 4, location: 'Aashayein learning centre, Andheri East', notes: '' },
    items: [
      { category: "Women's Clothing", type: 'Saree', size: 'Free Size', quantity: 1, condition: 'Like New', color: 'Royal blue', description: 'Synthetic saree with blouse piece.' },
      { category: "Children's Clothing", type: 'School uniform', size: '5–8Y', quantity: 2, condition: 'Gently Used', color: 'Navy and white', description: 'Uniform sets in good condition.' },
      { category: 'Footwear', type: 'School shoes', size: 'UK 4', quantity: 1, condition: 'Gently Used', color: 'Black', description: 'School shoes with velcro straps.' },
    ],
  },
  {
    key: 'c9', donor: 'vikram', ngo: 'dharohar', status: 'completed', daysAgo: 29, slot: '1:00 PM – 4:00 PM',
    distribution: { beneficiaryGroup: 'Construction workers and their children in Noida', beneficiaryCount: 6, location: 'Site colony, Sector 62, Noida', notes: 'Distributed from the winter relief van.' },
    items: [
      { category: 'Winter Wear', type: 'Sweater', size: 'M', quantity: 2, condition: 'Gently Used', color: 'Navy blue and grey', description: 'Woollen sweaters, washed.' },
      { category: 'Winter Wear', type: 'Sweater', size: 'L', quantity: 1, condition: 'Like New', color: 'Maroon', description: 'Knitted sweater, no pilling.' },
      { category: 'Accessories', type: 'Cap', size: 'One Size', quantity: 2, condition: 'Brand New', color: 'Red and black', description: 'Woollen caps, unused with tags.' },
    ],
  },
  {
    key: 'c10', donor: 'meera', ngo: 'punarnava', status: 'completed', daysAgo: 15, slot: '10:00 AM – 1:00 PM',
    distribution: { beneficiaryGroup: 'Women returning to work after a career break', beneficiaryCount: 3, location: 'Punarnava wardrobe library, Indiranagar', notes: '' },
    items: [
      { category: "Women's Clothing", type: 'Formal shirt', size: 'S', quantity: 2, condition: 'Like New', color: 'Sky blue and white', description: 'Formal shirts, dry-cleaned.' },
      { category: "Women's Clothing", type: 'Formal shirt', size: 'L', quantity: 1, condition: 'Gently Used', color: 'White', description: 'Full-sleeve formal shirt.' },
      { category: 'Footwear', type: 'Loafers', size: 'UK 6', quantity: 1, condition: 'Like New', color: 'Black', description: 'Formal loafers, worn once.' },
    ],
  },
  {
    key: 'c11', donor: 'asha', ngo: 'seva-sansar', status: 'completed', daysAgo: 6, slot: '10:00 AM – 1:00 PM',
    distribution: { beneficiaryGroup: 'Children at the evening study centre', beneficiaryCount: 4, location: 'Seva Sansar day centre, Kothrud', notes: 'Sneakers kept aside for the youth football group.' },
    items: [
      { category: "Children's Clothing", type: 'T-shirt', size: '8–12Y', quantity: 2, condition: 'Gently Used', color: 'Green and navy', description: 'Cotton t-shirts, no stains.' },
      { category: "Women's Clothing", type: 'Kurta', size: 'L', quantity: 1, condition: 'Like New', color: 'Powder blue', description: 'Cotton kurta worn once.' },
      { category: 'Footwear', type: 'Sneakers', size: 'UK 7', quantity: 1, condition: 'Gently Used', color: 'White', description: 'Washed sneakers with clean laces.' },
    ],
  },

  /* --------------------------- In progress --------------------------- */
  {
    key: 'p1', donor: 'asha', ngo: 'seva-sansar', status: 'pickup_scheduled', daysAgo: 4, acceptedHoursAfterMatch: 3, pickupInDays: 2, slot: '10:00 AM – 1:00 PM',
    items: [
      { category: "Women's Clothing", type: 'Kurta', size: 'M', quantity: 2, condition: 'Like New', color: 'White with blue print', description: 'Cotton kurtas with block print, worn once.', scan: 'asha-kurta' },
      { category: "Children's Clothing", type: 'T-shirt', size: '5–8Y', quantity: 2, condition: 'Gently Used', color: 'Orange and teal', description: 'Soft cotton t-shirts.' },
      { category: 'Winter Wear', type: 'Sweater', size: 'L', quantity: 1, condition: 'Like New', color: 'Charcoal grey', description: 'Knitted sweater, no pilling.' },
    ],
  },
  {
    key: 'p2', donor: 'asha', ngo: 'seva-sansar', status: 'matched', hoursAgo: 6, pickupInDays: 5, slot: '4:00 PM – 7:00 PM',
    items: [
      { category: "Men's Clothing", type: 'Shirt', size: 'XL', quantity: 2, condition: 'Gently Used', color: 'White with blue stripes', description: 'Formal cotton shirts, freshly laundered.', scan: 'asha-shirt' },
      { category: 'Footwear', type: 'Sneakers', size: 'UK 8', quantity: 1, condition: 'Like New', color: 'Grey', description: 'Running shoes worn twice.' },
    ],
  },
  {
    key: 'p3', donor: 'rohan', ngo: 'aashayein', status: 'in_transit', daysAgo: 5, acceptedHoursAfterMatch: 4, pickupDaysAgo: 2, slot: '1:00 PM – 4:00 PM', dispatchHoursAgo: 20,
    items: [
      { category: "Children's Clothing", type: 'School uniform', size: '8–12Y', quantity: 2, condition: 'Like New', color: 'Navy blue', description: 'Uniform sets with white shirts.' },
      { category: 'Footwear', type: 'School shoes', size: 'UK 5', quantity: 1, condition: 'Gently Used', color: 'Black', description: 'Lace-up school shoes.' },
      { category: 'Footwear', type: 'School shoes', size: 'UK 6', quantity: 1, condition: 'Gently Used', color: 'Black', description: 'School shoes, slightly scuffed toes.' },
    ],
  },
  {
    key: 'p4', donor: 'vikram', ngo: 'dharohar', status: 'delivered', daysAgo: 8, acceptedHoursAfterMatch: 5, pickupDaysAgo: 4, slot: '10:00 AM – 1:00 PM', dispatchHoursAfterPickup: 18, deliverHoursAfterDispatch: 22,
    items: [
      { category: 'Winter Wear', type: 'Jacket', size: 'XXL', quantity: 1, condition: 'Like New', color: 'Navy blue', description: 'Padded jacket, zip and hood intact.' },
      { category: 'Winter Wear', type: 'Sweater', size: 'XL', quantity: 2, condition: 'Gently Used', color: 'Grey and bottle green', description: 'Woollen sweaters, washed.' },
      { category: 'Winter Wear', type: 'Blanket', size: 'One Size', quantity: 2, condition: 'Like New', color: 'Cream', description: 'Thick blankets, dry-cleaned.' },
    ],
  },
  {
    key: 'p5', donor: 'meera', ngo: 'punarnava', status: 'picked_up', daysAgo: 5, acceptedHoursAfterMatch: 3, pickupHoursAgo: 14, slot: '10:00 AM – 1:00 PM',
    items: [
      { category: "Women's Clothing", type: 'Formal shirt', size: 'M', quantity: 2, condition: 'Like New', color: 'White and lavender', description: 'Formal shirts, freshly ironed.' },
      { category: "Women's Clothing", type: 'Trousers', size: 'M', quantity: 1, condition: 'Like New', color: 'Black', description: 'Straight-fit formal trousers.' },
      { category: 'Accessories', type: 'Handbag', size: 'One Size', quantity: 1, condition: 'Gently Used', color: 'Beige', description: 'Tote bag with inner pocket.' },
    ],
  },
  {
    key: 'p6', donor: 'sana', ngo: 'sahara-setu', status: 'pickup_scheduled', daysAgo: 2.5, acceptedHoursAfterMatch: 6, pickupInDays: 1, slot: '4:00 PM – 7:00 PM',
    items: [
      { category: "Men's Clothing", type: 'T-shirt', size: 'L', quantity: 2, condition: 'Gently Used', color: 'Black and olive', description: 'Cotton t-shirts in good condition.' },
      { category: 'Footwear', type: 'Sandals', size: 'UK 8', quantity: 1, condition: 'Gently Used', color: 'Tan', description: 'Everyday sandals.' },
      { category: 'Footwear', type: 'Sandals', size: 'UK 9', quantity: 1, condition: 'Like New', color: 'Navy', description: 'Floaters, worn once.' },
    ],
  },
  {
    key: 'p7', donor: 'farah', ngo: 'umeed', status: 'matched', hoursAgo: 14, pickupInDays: 4, slot: '10:00 AM – 1:00 PM',
    items: [
      { category: "Women's Clothing", type: 'Kurta', size: 'XL', quantity: 2, condition: 'Like New', color: 'Sea green and pink', description: 'Cotton kurtas with simple neck embroidery.' },
      { category: "Children's Clothing", type: 'T-shirt', size: '2–5Y', quantity: 2, condition: 'Like New', color: 'Yellow and white', description: 'Toddler t-shirts.' },
      { category: "Women's Clothing", type: 'Saree', size: 'Free Size', quantity: 1, condition: 'Gently Used', color: 'Cream with maroon border', description: 'Cotton saree, washed and ironed.' },
    ],
  },
  {
    key: 'p8', donor: 'sana', ngo: null, status: 'under_review', daysAgo: 1.5, pickupInDays: 4, slot: '1:00 PM – 4:00 PM',
    items: [
      { category: 'Accessories', type: 'Umbrellas', size: 'One Size', quantity: 2, condition: 'Gently Used', color: 'Black', description: 'Two foldable umbrellas in working condition. No NGO requirement matched them yet.' },
    ],
  },
  {
    key: 'p9', donor: 'vikram', ngo: null, status: 'under_review', daysAgo: 2, pickupInDays: 5, slot: '10:00 AM – 1:00 PM',
    items: [
      { category: 'Winter Wear', type: 'Shawls', size: 'Free Size', quantity: 3, condition: 'Brand New', color: 'Maroon, beige and grey', description: 'Woollen shawls, unused. Our requirements list does not include shawls yet, so this needs a manual match.' },
    ],
  },
  {
    key: 'p13', donor: 'meera', ngo: 'belaku', status: 'matched', hoursAgo: 20, pickupInDays: 3, slot: '10:00 AM – 1:00 PM',
    items: [
      { category: "Children's Clothing", type: 'T-shirt', size: '5–8Y', quantity: 2, condition: 'Like New', color: 'Light blue and red', description: 'Cotton t-shirts for children at the crèche.' },
      { category: "Women's Clothing", type: 'Kurta', size: 'S', quantity: 1, condition: 'Gently Used', color: 'Off-white', description: 'Everyday cotton kurta.' },
    ],
  },
  {
    key: 'p14', donor: 'sana', ngo: 'sahara-setu', status: 'matched', infoRequested: true, daysAgo: 1.2, pickupInDays: 6, slot: '1:00 PM – 4:00 PM',
    items: [
      { category: "Men's Clothing", type: 'T-shirt', size: 'XL', quantity: 2, condition: 'Like New', color: 'Wine and white', description: 'Brand-new t-shirts, never worn.' },
      { category: 'Footwear', type: 'Sandals', size: 'UK 7', quantity: 1, condition: 'Gently Used', color: 'Olive green', description: 'Outdoor sandals, straps in good condition.' },
    ],
  },

  /* ------------------------ Draft / closed states ------------------------ */
  {
    key: 'p10', donor: 'asha', ngo: null, status: 'cancelled', daysAgo: 13, cancelledDaysAgo: 11.5, cancellationReason: 'Pickup address changed — I will re-donate these along with my next bag.',
    items: [
      { category: "Women's Clothing", type: 'Saree', size: 'Free Size', quantity: 2, condition: 'Like New', color: 'Turquoise and gold', description: 'Silk-blend sarees, worn once.' },
    ],
  },
  {
    key: 'p11', donor: 'asha', ngo: null, status: 'draft', createdHoursAgo: 10, pickupInDays: 6, slot: '10:00 AM – 1:00 PM',
    items: [
      { category: "Women's Clothing", type: 'Kurta', size: 'S', quantity: 1, condition: 'Like New', color: 'Indigo blue with block print', description: 'Straight-cut cotton kurta.', scan: 'asha-kurta' },
      { category: "Children's Clothing", type: 'T-shirt', size: '2–5Y', quantity: 2, condition: 'Gently Used', color: 'Pink and yellow', description: 'Soft cotton t-shirts.' },
    ],
  },
  {
    key: 'p12', donor: 'farah', ngo: null, status: 'rejected', daysAgo: 22, rejectedDaysAgo: 21, rejectionReason: 'After manual review, the items were found to be heavily stained and not suitable for redistribution. Please donate only clean, wearable clothes.',
    items: [
      { category: "Men's Clothing", type: 'Shirt', size: 'M', quantity: 1, condition: 'Needs Review', color: 'White', description: 'Shirt with oil stains on the sleeve.' },
    ],
  },
];

/** Standalone distribution records (stock distributed without a single linked donation). */
export const DEMO_STANDALONE_DISTRIBUTIONS = [
  { ngo: 'seva-sansar', daysAgo: 58, beneficiaryGroup: 'Families at the Kothrud weekly clothes bank', beneficiaryCount: 14, location: 'Seva Sansar day centre, Kothrud', items: [{ category: "Men's Clothing", type: 'Shirts', size: 'L', quantity: 8 }, { category: "Children's Clothing", type: 'T-shirts', size: '5–8Y', quantity: 12 }], notes: 'Stock from the Diwali collection drive.' },
  { ngo: 'aashayein', daysAgo: 73, beneficiaryGroup: 'Children at the Govandi learning centre', beneficiaryCount: 18, location: 'Aashayein learning centre, Govandi', items: [{ category: "Children's Clothing", type: 'T-shirts', size: '5–8Y', quantity: 20 }, { category: 'Accessories', type: 'School bags', size: 'One Size', quantity: 6 }], notes: '' },
  { ngo: 'dharohar', daysAgo: 49, beneficiaryGroup: 'Workers at the Azadpur mandi night shelter', beneficiaryCount: 22, location: 'Night shelter, Azadpur', items: [{ category: 'Winter Wear', type: 'Blankets', size: 'One Size', quantity: 30 }, { category: 'Accessories', type: 'Caps', size: 'One Size', quantity: 25 }], notes: 'First blanket-bank distribution of the season.' },
  { ngo: 'sahara-setu', daysAgo: 90, beneficiaryGroup: 'Villages around Wai taluka, Satara', beneficiaryCount: 26, location: 'Wai taluka, Satara', items: [{ category: "Men's Clothing", type: 'T-shirts', size: 'L', quantity: 24 }, { category: 'Footwear', type: 'Sandals', size: 'UK 8', quantity: 10 }], notes: '' },
  { ngo: 'karunya', daysAgo: 40, beneficiaryGroup: 'Children at the Thoraipakkam learning centre', beneficiaryCount: 16, location: 'Karunya learning centre, Thoraipakkam', items: [{ category: "Children's Clothing", type: 'School uniforms', size: '8–12Y', quantity: 22 }, { category: 'Footwear', type: 'Sandals', size: 'UK 5', quantity: 14 }], notes: '' },
  { ngo: 'umeed', daysAgo: 18, beneficiaryGroup: 'Mothers at the Puranapul care centre', beneficiaryCount: 19, location: 'Deccan Umeed care centre, Puranapul', items: [{ category: "Women's Clothing", type: 'Kurtas', size: 'M', quantity: 18 }, { category: "Children's Clothing", type: 'T-shirts', size: '0–2Y', quantity: 20 }], notes: '' },
  { ngo: 'nirmaan', daysAgo: 75, beneficiaryGroup: 'Tribal hamlets near Igatpuri', beneficiaryCount: 24, location: 'Igatpuri, Nashik', items: [{ category: 'Winter Wear', type: 'Sweaters', size: 'L', quantity: 26 }, { category: 'Footwear', type: 'Shoes', size: 'UK 7', quantity: 12 }], notes: 'Carried by the mobile health van.' },
  { ngo: 'belaku', daysAgo: 32, beneficiaryGroup: 'Garment worker families around Peenya', beneficiaryCount: 11, location: 'Belaku crèche, Peenya 2nd Stage', items: [{ category: "Children's Clothing", type: 'T-shirts', size: '8–12Y', quantity: 12 }], notes: '' },
  { ngo: 'punarnava', daysAgo: 62, beneficiaryGroup: 'Women in the weekend interview clinic', beneficiaryCount: 9, location: 'Punarnava wardrobe library, Indiranagar', items: [{ category: "Women's Clothing", type: 'Formal shirts', size: 'M', quantity: 10 }, { category: 'Accessories', type: 'Handbags', size: 'One Size', quantity: 5 }], notes: '' },
];

/** Demo AI scan records owned by the demo donor (all labelled as demo provider). */
export const DEMO_SCANS = [
  {
    key: 'asha-kurta', user: 'asha', daysAgo: 4, status: 'success', imageMeta: { mimeType: 'image/jpeg', size: 284513, originalName: 'indigo-kurta-front.jpg' }, durationMs: 41,
    result: { category: "Women's Clothing", type: 'Kurta', color: 'Indigo blue with white block print', condition: 'Like New', confidence: 0.44, details: ['Looks like a straight-cut cotton kurta', 'Block-print pattern along the hem', 'No visible stains or tears'], suggestedTitle: 'Indigo block-print kurta' },
    note: 'Demo scan matched the filename keyword "kurta".',
  },
  {
    key: 'asha-shirt', user: 'asha', daysAgo: 1, status: 'success', imageMeta: { mimeType: 'image/jpeg', size: 301220, originalName: 'striped-formal-shirt.jpg' }, durationMs: 37,
    result: { category: "Men's Clothing", type: 'Shirt', color: 'White with blue stripes', condition: 'Gently Used', confidence: 0.4, details: ['Formal collared shirt', 'Fine vertical stripes', 'Collar and cuffs look intact'], suggestedTitle: 'Striped formal shirt' },
    note: 'Demo scan matched the filename keyword "shirt".',
  },
  {
    key: 'asha-saree', user: 'asha', daysAgo: 6, status: 'failed', imageMeta: { mimeType: 'image/jpeg', size: 192004, originalName: 'IMG_2041.jpg' }, durationMs: 18,
    error: 'Demo scan could not infer an item from this filename. Please fill in the details manually or connect a Gemini API key.',
  },
  {
    key: 'rohan-jacket', user: 'rohan', daysAgo: 9, status: 'success', imageMeta: { mimeType: 'image/png', size: 412330, originalName: 'winter-jacket-xl.png' }, durationMs: 45,
    result: { category: 'Winter Wear', type: 'Jacket', color: 'Navy blue', condition: 'Like New', confidence: 0.42, details: ['Looks padded', 'Full-length zip', 'Suggested for winter wear'], suggestedTitle: 'Navy padded jacket' },
    note: 'Demo scan matched the filename keyword "jacket".',
  },
];

export const DEMO_FEEDBACK = [
  { donor: 'asha', daysAgo: 20, subject: 'Loved the pickup reminders', category: 'feedback', status: 'resolved', message: 'The reminder before pickup was very helpful. Could you also add a WhatsApp reminder option in future?', response: { message: 'Thank you, Asha! WhatsApp reminders are on our roadmap. For now, email and in-app notifications are sent 24 hours before pickup.', daysAgo: 18 } },
  { donor: 'rohan', daysAgo: 6, subject: 'Shoes collected but card still shows pickup scheduled', category: 'support', status: 'in_review', message: 'My pickup was completed on Tuesday but the card on my overview showed "Pickup scheduled" until I refreshed. Everything looks fine now.', response: null },
  { ngo: 'seva-sansar', daysAgo: 9, subject: 'Ability to add multiple item types to one requirement', category: 'feedback', status: 'open', message: 'We often need kurta sets in mixed sizes. It would help if one requirement could list more than one item type.', response: null },
  { donor: 'meera', daysAgo: 31, subject: 'Matching score explanation is excellent', category: 'feedback', status: 'resolved', message: 'I really appreciated seeing exactly why my donation went to Punarnava and how each criterion was scored.', response: { message: 'Thanks, Meera! Making the rule-based matching transparent is a core goal of WearAgain.', daysAgo: 29 } },
];

export const DEMO_BROADCAST = {
  daysAgo: 5,
  title: 'Winter donation drive is now open',
  message: 'Our partner NGOs in Delhi, Nashik and Pune are collecting jackets, sweaters and blankets for the winter months. If you have warm clothes in good condition, schedule a donation this week.',
  audience: 'donors',
  recipientKeys: ['asha', 'rohan', 'meera', 'vikram', 'sana', 'farah'],
};
