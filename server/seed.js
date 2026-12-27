import bcrypt from 'bcryptjs';
import { initDb, getDb, createBackup } from './db.js';

export function seedIfEmpty() {
  const db = initDb();
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (count > 0) {
    return false;
  }

  console.log('Seeding VTS NGO Management System database...');

  const hash = (pw) => bcrypt.hashSync(pw, 10);

  db.exec('BEGIN IMMEDIATE');
  try {
    // 1. Seed Users across all 4 SRS roles
    const insertUser = db.prepare(
      `INSERT INTO users (name, email, password_hash, role, phone, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    const adminId = Number(
      insertUser.run(
        'Ananya Kulkarni',
        'admin@sevabridge.org',
        hash('Admin@123'),
        'admin',
        '+91 98220 11234',
        '2026-01-10 09:00:00'
      ).lastInsertRowid
    );

    const staffId = Number(
      insertUser.run(
        'Rohan Deshmukh',
        'staff@sevabridge.org',
        hash('Staff@123'),
        'staff',
        '+91 98220 22345',
        '2026-01-15 10:30:00'
      ).lastInsertRowid
    );

    const donor1Id = Number(
      insertUser.run(
        'Priya Sharma',
        'donor@sevabridge.org',
        hash('Donor@123'),
        'donor',
        '+91 98111 44556',
        '2026-02-01 11:20:00'
      ).lastInsertRowid
    );

    const donor2Id = Number(
      insertUser.run(
        'Vikram Nair',
        'vikram.nair@example.com',
        hash('Donor@123'),
        'donor',
        '+91 98450 77889',
        '2026-02-14 14:00:00'
      ).lastInsertRowid
    );

    const donor3Id = Number(
      insertUser.run(
        'Meera Joshi',
        'meera.joshi@example.com',
        hash('Donor@123'),
        'donor',
        '+91 97654 33210',
        '2026-03-04 16:45:00'
      ).lastInsertRowid
    );

    const vol1Id = Number(
      insertUser.run(
        'Kabir Verma',
        'volunteer@sevabridge.org',
        hash('Volunteer@123'),
        'volunteer',
        '+91 99230 55441',
        '2026-02-08 09:15:00'
      ).lastInsertRowid
    );

    const vol2Id = Number(
      insertUser.run(
        'Sneha Patil',
        'sneha.patil@example.com',
        hash('Volunteer@123'),
        'volunteer',
        '+91 98901 66772',
        '2026-02-22 13:10:00'
      ).lastInsertRowid
    );

    const vol3Id = Number(
      insertUser.run(
        'Arjun Menon',
        'arjun.menon@example.com',
        hash('Volunteer@123'),
        'volunteer',
        '+91 97001 88993',
        '2026-04-01 10:05:00'
      ).lastInsertRowid
    );

    const vol4Id = Number(
      insertUser.run(
        'Nisha Rao',
        'nisha.rao@example.com',
        hash('Volunteer@123'),
        'volunteer',
        '+91 98332 11904',
        '2026-12-10 15:25:00'
      ).lastInsertRowid
    );

    // 2. Volunteer Profiles
    const insertVolProfile = db.prepare(
      `INSERT INTO volunteer_profiles (user_id, skills, availability, interests, bio, approval_status, reviewed_by, reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertVolProfile.run(
      vol1Id,
      'Teaching, Event Coordination, First Aid',
      'Weekends & Friday Evenings',
      'Education, Relief',
      'Civil engineer passionate about rural school infrastructure and weekend mentoring drives.',
      'approved',
      adminId,
      '2026-02-09 11:00:00'
    );
    insertVolProfile.run(
      vol2Id,
      'Nursing, Community Outreach, Data Entry',
      'Weekdays (Morning)',
      'Healthcare, Clean Water',
      'Registered nurse helping organize rural screening camps and maternal nutrition awareness.',
      'approved',
      adminId,
      '2026-02-23 09:40:00'
    );
    insertVolProfile.run(
      vol3Id,
      'Logistics, Driving, Warehouse Packing',
      'Flexible / On-call Relief',
      'Relief, Food & Nutrition',
      'Supply chain specialist supporting emergency relief dispatch and ration kit drives.',
      'approved',
      adminId,
      '2026-04-02 12:15:00'
    );
    insertVolProfile.run(
      vol4Id,
      'Photography, Social Media, Teaching',
      'Saturdays',
      'Education, Environment',
      'University student eager to document impact stories and run youth literacy workshops.',
      'pending',
      null,
      null
    );

    // 3. Campaigns (FR-2)
    const insertCampaign = db.prepare(
      `INSERT INTO campaigns (title, category, description, target_amount, raised_amount, deadline, status, location, image_key, image_url, unit_cost, unit_label, created_by, created_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, '', ?, ?, ?, ?)`
    );

    const cEdu = Number(
      insertCampaign.run(
        'Project Vidya: Rural School Kits & Smart Classrooms',
        'Education',
        'Equipping 1,200 first-generation learners across 14 village schools in Maharashtra with complete academic kits, solar study lamps, and foundational digital learning tablets.',
        500000,
        '2027-03-31',
        'active',
        'Satara & Ahmednagar',
        'education',
        1200,
        'school kit',
        adminId,
        '2026-01-20 10:00:00'
      ).lastInsertRowid
    );

    const cHealth = Number(
      insertCampaign.run(
        'Mobile Health & Maternal Care Camps',
        'Healthcare',
        'Deploying fully equipped mobile clinics providing free diagnostic screenings, iron & nutrition supplements, eye checkups, and essential medicines to remote hamlets.',
        650000,
        '2027-02-28',
        'active',
        'Palghar & Gadchiroli',
        'healthcare',
        350,
        'health checkup',
        adminId,
        '2026-01-25 10:00:00'
      ).lastInsertRowid
    );

    const cWater = Number(
      insertCampaign.run(
        'Clean Water Filtration for Drought-Prone Villages',
        'Clean Water',
        'Installing solar-powered community RO filtration units and training village water committees to ensure year-round safe drinking water for over 3,500 residents.',
        400000,
        '2027-04-15',
        'active',
        'Beed & Osmanabad',
        'water',
        250,
        'family water filter share',
        adminId,
        '2026-02-10 10:00:00'
      ).lastInsertRowid
    );

    const cFood = Number(
      insertCampaign.run(
        'Poshan Rasoi: Daily Hot Meals for Elderly & Children',
        'Food & Nutrition',
        'Operating community kitchens delivering freshly cooked, balanced meals daily to abandoned seniors, migrant children, and recovering hospital outpatients.',
        350000,
        '2027-01-31',
        'active',
        'Pune & Nashik',
        'food',
        50,
        'one-time meal',
        adminId,
        '2026-02-18 10:00:00'
      ).lastInsertRowid
    );

    const cRelief = Number(
      insertCampaign.run(
        'Monsoon Flood Emergency Relief Reserve',
        'Relief',
        'Maintaining pre-positioned tarpaulins, dry ration packs, water purification tablets, and hygiene kits ready for 24-hour rapid dispatch during severe monsoon events.',
        450000,
        '2027-06-30',
        'paused',
        'Konkan & Kolhapur',
        'relief',
        1500,
        'relief kit',
        adminId,
        '2026-03-05 10:00:00'
      ).lastInsertRowid
    );

    const cEnv = Number(
      insertCampaign.run(
        'Green Sahyadri: Native Tree Plantation 2026',
        'Environment',
        'Restoring degraded hillside commons by planting and nurturing 10,000 native drought-resilient saplings with local self-help groups providing 3-year survival care.',
        200000,
        '2026-11-30',
        'closed',
        'Mulshi & Velhe',
        'environment',
        200,
        'sapling planted',
        adminId,
        '2026-01-12 10:00:00'
      ).lastInsertRowid
    );

    // 4. Donations (immutable ledger!) + update campaign raised_amount
    const insertDonation = db.prepare(
      `INSERT INTO donations (transaction_id, receipt_number, donor_id, campaign_id, amount, donation_type, payment_method, is_anonymous, note, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)`
    );
    const addRaised = db.prepare(
      `UPDATE campaigns SET raised_amount = raised_amount + ? WHERE id = ?`
    );

    const seedDonations = [
      ['TXN-2026-A10F3C81', 'RCPT-2026-00001', donor1Id, cEdu, 50000, 'one-time', 'UPI', 0, 'For school kits in rural Satara', '2026-06-15 10:15:00'],
      ['TXN-2026-B21D4E92', 'RCPT-2026-00002', donor2Id, cEdu, 125000, 'one-time', 'Bank Transfer', 0, 'Corporate matching contribution', '2026-07-02 14:22:00'],
      ['TXN-2026-C32E5F03', 'RCPT-2026-00003', donor3Id, cEdu, 65000, 'monthly', 'Card', 0, 'Happy to support digital classrooms', '2026-07-19 09:40:00'],
      ['TXN-2026-D43F6A14', 'RCPT-2026-00004', donor1Id, cHealth, 45000, 'monthly', 'Net Banking', 0, 'Maternal nutrition drive', '2026-08-03 11:05:00'],
      ['TXN-2026-E54A7B25', 'RCPT-2026-00005', donor2Id, cHealth, 180000, 'one-time', 'Bank Transfer', 1, 'Anonymous healthcare grant', '2026-08-21 16:30:00'],
      ['TXN-2026-F65B8C36', 'RCPT-2026-00006', donor3Id, cWater, 95000, 'quarterly', 'UPI', 0, 'Safe water for Beed district', '2026-09-10 12:12:00'],
      ['TXN-2026-G76C9D47', 'RCPT-2026-00007', donor1Id, cWater, 80000, 'one-time', 'Card', 0, 'Community RO filtration', '2026-09-28 18:02:00'],
      ['TXN-2026-H87D0E58', 'RCPT-2026-00008', donor2Id, cFood, 110000, 'monthly', 'Net Banking', 0, 'Community kitchen monthly pledge', '2026-10-14 08:45:00'],
      ['TXN-2026-J98E1F69', 'RCPT-2026-00009', donor3Id, cRelief, 75000, 'one-time', 'UPI', 0, 'Emergency preparedness reserve', '2026-10-29 13:18:00'],
      ['TXN-2026-K09F2A70', 'RCPT-2026-00010', donor1Id, cEnv, 100000, 'one-time', 'Bank Transfer', 0, 'Native plantation drive', '2026-11-05 10:30:00'],
      ['TXN-2026-L10A3B81', 'RCPT-2026-00011', donor2Id, cEnv, 100000, 'one-time', 'Card', 0, 'Completing the Sahyadri goal!', '2026-11-18 15:50:00'],
      ['TXN-2026-M21B4C92', 'RCPT-2026-00012', donor1Id, null, 25000, 'monthly', 'UPI', 0, 'General NGO operational support', '2026-12-01 09:20:00'],
      ['TXN-2026-N32C5D03', 'RCPT-2026-00013', donor3Id, cEdu, 70000, 'one-time', 'Net Banking', 0, 'Solar study lamps for exam season', '2026-12-08 17:15:00'],
      ['TXN-2026-P43D6E14', 'RCPT-2026-00014', donor2Id, cFood, 60000, 'one-time', 'UPI', 0, 'Winter meal support', '2026-12-14 11:42:00'],
    ];

    for (const d of seedDonations) {
      insertDonation.run(...d);
      if (d[3] !== null) {
        addRaised.run(d[4], d[3]);
      }
    }

    // 5. Events / Drives (FR-4.2)
    const insertEvent = db.prepare(
      `INSERT INTO events (title, campaign_id, description, event_date, event_time, location, capacity, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const e1 = Number(
      insertEvent.run(
        'School Kit Packing & Distribution Drive',
        cEdu,
        'Sorting notebooks, geometry boxes, uniforms, and solar lamps, followed by school distribution across 3 zilla parishad schools.',
        '2026-11-14',
        '08:30 AM',
        'Satara District Community Hall',
        25,
        'completed',
        adminId
      ).lastInsertRowid
    );

    const e2 = Number(
      insertEvent.run(
        'Palghar Mobile Health Screening Camp',
        cHealth,
        'Full-day rural health checkup covering hemoglobin testing, blood pressure screening, eye checks, and medicine distribution.',
        '2026-12-05',
        '09:00 AM',
        'Jawhar Primary Health Sub-Centre, Palghar',
        20,
        'completed',
        adminId
      ).lastInsertRowid
    );

    const e3 = Number(
      insertEvent.run(
        'Winter Warmth & Hot Meal Drive',
        cFood,
        'Preparing and distributing 450 nutritious meal packets and woolen blankets at night shelters and railway transit hubs.',
        '2026-12-27',
        '05:30 PM',
        'Pune Shivajinagar Community Kitchen',
        30,
        'upcoming',
        adminId
      ).lastInsertRowid
    );

    const e4 = Number(
      insertEvent.run(
        'Clean Water Testing & Village Awareness Workshop',
        cWater,
        'Conducting TDS/potability testing, handing over home ceramic filters, and running safe water storage demos with village families.',
        '2027-01-16',
        '09:30 AM',
        'Ambajogai Block Office, Beed',
        20,
        'upcoming',
        adminId
      ).lastInsertRowid
    );

    // 6. Event Registrations, Tasks, Attendance, Hours & Certificates (FR-4.3)
    const insertReg = db.prepare(
      `INSERT INTO event_registrations (event_id, volunteer_id, assigned_task, attendance_status, hours_logged, hours_status, volunteer_notes, certificate_code, marked_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertReg.run(e1, vol1Id, 'Team Lead — School Kit Verification', 'present', 8, 'verified', 'Coordinated 320 kits across 3 schools.', 'CERT-2026-EDU101', adminId);
    insertReg.run(e1, vol3Id, 'Logistics & Vehicle Loading', 'present', 7.5, 'verified', 'Handled transport dispatch safely.', 'CERT-2026-EDU102', adminId);
    insertReg.run(e2, vol2Id, 'Patient Triage & Nutrition Counseling', 'present', 9, 'verified', 'Assisted 140+ villagers at camp.', 'CERT-2026-HLT201', staffId);
    insertReg.run(e2, vol1Id, 'Registration Desk & Crowd Management', 'present', 6.5, 'verified', 'Logged attendance and referrals.', 'CERT-2026-HLT202', staffId);
    insertReg.run(e3, vol1Id, 'Meal Packaging Coordinator', 'registered', 0, 'none', '', null, null);
    insertReg.run(e3, vol2Id, 'Elder Care Distribution Support', 'registered', 0, 'none', '', null, null);
    insertReg.run(e4, vol2Id, 'Water Quality Testing Assistant', 'registered', 0, 'none', '', null, null);

    // 7. Confidential Beneficiaries (FR-5.1)
    const insertBen = db.prepare(
      `INSERT INTO beneficiaries (code, full_name, id_reference, contact, location, household_size, vulnerability_group, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const b1 = Number(insertBen.run('BEN-2026-0001', 'Savita Pawar', 'AAD-XXXX-4821', '+91 90112 34001', 'Koregaon, Satara', 4, 'Low-Income Household', 'Two school-going children enrolled in Class 5 and Class 8.', staffId).lastInsertRowid);
    const b2 = Number(insertBen.run('BEN-2026-0002', 'Ramesh Bhosale', 'AAD-XXXX-7194', '+91 90112 34002', 'Jawhar, Palghar', 5, 'Tribal Family', 'Requires quarterly maternal & child nutrition follow-up.', staffId).lastInsertRowid);
    const b3 = Number(insertBen.run('BEN-2026-0003', 'Laxmi Shinde', 'AAD-XXXX-2285', '+91 90112 34003', 'Ambajogai, Beed', 3, 'Senior Citizen', 'Single-elder household needing safe drinking water access.', staffId).lastInsertRowid);
    const b4 = Number(insertBen.run('BEN-2026-0004', 'Suresh Kale', 'AAD-XXXX-9032', '+91 90112 34004', 'Wakad, Pune', 6, 'Migrant Worker Family', 'Enrolled in daily community kitchen meal support.', adminId).lastInsertRowid);
    const b5 = Number(insertBen.run('BEN-2026-0005', 'Kavita Gaikwad', 'AAD-XXXX-5510', '+91 90112 34005', 'Phaltan, Satara', 3, 'Single Parent', 'Received scholarship & solar lamp assistance.', staffId).lastInsertRowid);
    const b6 = Number(insertBen.run('BEN-2026-0006', 'Harish Chavan', 'AAD-XXXX-6647', '+91 90112 34006', 'Dahanu, Palghar', 4, 'Health Priority', 'Referred for cataract screening during mobile camp.', staffId).lastInsertRowid);

    // 8. Aid Distributions linked to Campaigns (FR-5.2)
    const insertAid = db.prepare(
      `INSERT INTO aid_distributions (beneficiary_id, campaign_id, event_id, aid_category, quantity, unit, estimated_value, distribution_date, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertAid.run(b1, cEdu, e1, 'School Kits & Solar Lamp', 2, 'Kit', 4800, '2026-11-14', 'Complete annual academic kit for both children.', staffId);
    insertAid.run(b5, cEdu, e1, 'Digital Tablet & Study Pack', 1, 'Set', 9500, '2026-11-14', 'Shared exam prep tablet with offline curriculum.', staffId);
    insertAid.run(b2, cHealth, e2, 'Maternal Nutrition & Medicines', 1, 'Package', 3200, '2026-12-05', '90-day iron/folic supplements and screening report.', staffId);
    insertAid.run(b6, cHealth, e2, 'Medical Screening & Eyeglasses', 1, 'Unit', 2400, '2026-12-05', 'Prescription glasses + follow-up clinic referral.', staffId);
    insertAid.run(b3, cWater, null, 'Ceramic Home Water Filter', 1, 'Unit', 3800, '2026-11-28', 'Installed with usage & maintenance training.', staffId);
    insertAid.run(b4, cFood, null, 'Monthly Ration & Hot Meal Pass', 30, 'Meals', 4500, '2026-12-10', 'Daily nutrition coverage for December 2026.', staffId);

    // 9. Expenses (FR-6.1)
    const insertExp = db.prepare(
      `INSERT INTO expenses (campaign_id, category, vendor, purpose, amount, expense_date, reference_no, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertExp.run(cEdu, 'Education Materials', 'Vidyarthi Printers Pvt Ltd', '1,200 notebooks, geometry kits & school bags (Batch 1)', 112000, '2026-11-08', 'INV-EDU-2041', adminId);
    insertExp.run(cEdu, 'Logistics', 'Sahyadri Transport Co.', 'Dispatch van rental to 14 Satara & Ahmednagar schools', 18500, '2026-11-15', 'INV-LOG-1098', adminId);
    insertExp.run(cHealth, 'Medical Equipment', 'Apex Diagnostics Supply', 'Portable hemoglobin analyzers, test strips & BP cuffs', 74500, '2026-11-26', 'INV-MED-3302', adminId);
    insertExp.run(cHealth, 'Program Supplies', 'JanAushadhi Wholesale', 'Essential medicines, vitamins & maternal supplements', 42000, '2026-12-02', 'INV-MED-3349', adminId);
    insertExp.run(cWater, 'Program Supplies', 'PureFlow Hydro Systems', 'Advance for 2 solar RO filtration units (Beed cluster)', 96000, '2026-10-20', 'INV-WTR-0881', adminId);
    insertExp.run(cFood, 'Program Supplies', 'Kisan Grains Collective', 'Rice, dal, cooking oil & seasonal produce (Nov-Dec)', 68000, '2026-12-01', 'INV-FD-4120', adminId);
    insertExp.run(cEnv, 'Program Supplies', 'Western Ghats Nursery', '10,000 native saplings + organic compost & tree guards', 148000, '2026-08-14', 'INV-ENV-0512', adminId);
    insertExp.run(cEnv, 'Staff Operations', 'Mulshi SHG Caretakers', 'Stipend for 6-month sapling watering & fencing', 36000, '2026-11-20', 'INV-ENV-0604', adminId);
    insertExp.run(null, 'Administration', 'Harmony Plaza Trust', 'Office utilities, internet & cloud audit compliance', 24000, '2026-12-05', 'INV-ADM-0199', adminId);

    // 10. Public Campaign Impact Updates (Donor Transparency)
    const insertUpdate = db.prepare(
      `INSERT INTO campaign_updates (campaign_id, title, summary, amount_deployed, posted_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    insertUpdate.run(
      cEdu,
      'Batch 1 Delivered: 320 School Kits Distributed in Satara',
      'Our volunteer team successfully verified and handed over school bags, stationery, and solar study lamps to 320 students across 3 rural schools. Digital tablet pilot has started in Koregaon.',
      130500,
      adminId,
      '2026-11-16 14:00:00'
    );
    insertUpdate.run(
      cHealth,
      '140+ Residents Screened at Jawhar Mobile Camp',
      'Free diagnostics, maternal iron counseling, and prescription eyeglasses were delivered with zero wait-time disruptions thanks to our medical volunteers.',
      116500,
      adminId,
      '2026-12-06 16:30:00'
    );
    insertUpdate.run(
      cWater,
      'Site Survey Complete & RO Units Dispatched',
      'Hydrological surveys confirmed optimal borewell sites in 2 Beed villages. Village water committees have been trained ahead of January installation.',
      96000,
      adminId,
      '2026-11-29 11:10:00'
    );
    insertUpdate.run(
      cEnv,
      'Campaign Successfully Closed: 10,000 Saplings Planted!',
      'With 100% of funds raised and deployed, 10,000 native saplings are thriving across Mulshi & Velhe with a verified 94% survival rate.',
      184000,
      adminId,
      '2026-11-30 18:00:00'
    );

    // Initial audit entry
    db.prepare(
      `INSERT INTO audit_logs (user_id, user_role, action, entity_type, entity_id, details)
       VALUES (?, 'admin', 'SYSTEM_SEEDED', 'database', 'init', 'Initial SRS demo dataset seeded across 4 roles and 6 campaigns.')`
    ).run(adminId);

    db.exec('COMMIT');
    console.log('Database seeded successfully!');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Allow running directly via `npm run seed`
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const didSeed = seedIfEmpty();
  if (!didSeed) {
    console.log('Database already contains data. Skipping seed.');
  }
  await createBackup('manual', null);
}
