-- =====================================================================
-- sample_data.sql : DEMO DATA ONLY. Passwords are bcrypt-hashed with
-- pgcrypto (never stored in plain text). Demo password for every user:
--   Password@123        (change before any real deployment)
-- =====================================================================
SET timezone TO 'UTC';  -- see schema.sql
INSERT INTO app_user(name,email,password_hash,phone,role) VALUES
('Demo Restaurant Owner','donor@example.com',    crypt('Password@123',gen_salt('bf',10)),'9876500001','DONOR'),
('Green Bakery Owner',   'donor2@example.com',   crypt('Password@123',gen_salt('bf',10)),'9876500002','DONOR'),
('Community Shelter',    'recipient@example.com',crypt('Password@123',gen_salt('bf',10)),'9876500003','RECIPIENT'),
('Hope Orphanage',       'recipient2@example.com',crypt('Password@123',gen_salt('bf',10)),'9876500004','RECIPIENT'),
('Ravi Pickup Agent',    'agent@example.com',    crypt('Password@123',gen_salt('bf',10)),'9876500005','PICKUP_AGENT'),
('System Admin',         'admin@example.com',    crypt('Password@123',gen_salt('bf',10)),'9876500006','ADMIN')
ON CONFLICT(email) DO NOTHING;

INSERT INTO location(address,city,pincode,latitude,longitude)
SELECT * FROM (VALUES
 ('Demo Restaurant, MG Road','Bengaluru','560001',12.9750::numeric,77.6050::numeric),
 ('Green Bakery, Jayanagar','Bengaluru','560011',12.9308,77.5838),
 ('Community Shelter, Indiranagar','Bengaluru','560038',12.9784,77.6408),
 ('Hope Orphanage, Koramangala','Bengaluru','560034',12.9352,77.6245)
) v(a,b,c,d,e) WHERE NOT EXISTS (SELECT 1 FROM location);

INSERT INTO donor(user_id,location_id,organization_name,donor_type)
SELECT u.user_id, l.location_id, v.org, v.typ FROM (VALUES
 ('donor@example.com','Demo Restaurant, MG Road','Demo Restaurant','RESTAURANT'),
 ('donor2@example.com','Green Bakery, Jayanagar','Green Bakery','CATERER')) v(email,addr,org,typ)
JOIN app_user u ON u.email=v.email JOIN location l ON l.address=v.addr
ON CONFLICT(user_id) DO NOTHING;

INSERT INTO recipient(user_id,location_id,organization_name,recipient_type,required_capacity)
SELECT u.user_id, l.location_id, v.org, v.typ, v.cap FROM (VALUES
 ('recipient@example.com','Community Shelter, Indiranagar','Demo Community Shelter','SHELTER',30::numeric),
 ('recipient2@example.com','Hope Orphanage, Koramangala','Hope Orphanage','ORPHANAGE',20::numeric)) v(email,addr,org,typ,cap)
JOIN app_user u ON u.email=v.email JOIN location l ON l.address=v.addr
ON CONFLICT(user_id) DO NOTHING;

-- Donations (relative to NOW so the demo is always "fresh")
INSERT INTO food_donation(donor_id,food_name,food_category,description,quantity,prepared_at,expiry_at)
SELECT d.donor_id, v.n, v.c, v.descr, v.q, NOW() - INTERVAL '1 hour', NOW() + v.ttl
FROM (VALUES
 ('donor@example.com','Vegetable biryani','Cooked Food','Freshly cooked vegetable biryani with raita, packed in boxes',25::numeric,INTERVAL '5 hours'),
 ('donor@example.com','Dal and rice','Cooked Food','Yellow dal tadka with steamed rice, vegetarian',15::numeric,INTERVAL '1 hour 30 minutes'),
 ('donor2@example.com','Whole wheat bread loaves','Bakery','Sliced bread loaves baked this morning',12::numeric,INTERVAL '30 hours'),
 ('donor2@example.com','Milk packets','Dairy','Pasteurised milk, 500ml packets, refrigerated',20::numeric,INTERVAL '18 hours'),
 ('donor@example.com','Mixed vegetables','Vegetables','Carrots, beans and cabbage surplus from kitchen',10::numeric,INTERVAL '48 hours')
) v(email,n,c,descr,q,ttl)
JOIN app_user u ON u.email=v.email JOIN donor d ON d.user_id=u.user_id
WHERE NOT EXISTS (SELECT 1 FROM food_donation);

-- One request so dashboards are not empty
INSERT INTO rescue_request(recipient_id,donation_id,requested_quantity)
SELECT r.recipient_id, fd.donation_id, 8 FROM recipient r, food_donation fd
WHERE r.organization_name='Demo Community Shelter' AND fd.food_name='Vegetable biryani'
AND NOT EXISTS (SELECT 1 FROM rescue_request);
