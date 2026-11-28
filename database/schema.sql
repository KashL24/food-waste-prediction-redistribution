-- =====================================================================
-- Food Waste Prediction & Redistribution System  |  PostgreSQL 15+
-- schema.sql : DDL (CREATE TABLE, PK, FK, UNIQUE, CHECK, DEFAULT)
-- Run order: schema.sql -> advanced_features.sql -> sample_data.sql
-- =====================================================================
-- All timestamps in this project are naive UTC. Make every new connection (psql, the app, tests) use UTC,
-- otherwise rows loaded from psql in local time (e.g. IST) disagree with rows written by the app.
DO $$ BEGIN EXECUTE format('ALTER DATABASE %I SET timezone TO ''UTC''', current_database()); END $$;
SET timezone TO 'UTC';

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- bcrypt hashing for seed passwords

CREATE TABLE IF NOT EXISTS app_user (
 user_id SERIAL PRIMARY KEY,
 name VARCHAR(120) NOT NULL CHECK (length(trim(name)) > 0),
 email VARCHAR(255) NOT NULL UNIQUE
   CHECK (email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'),
 password_hash TEXT NOT NULL CHECK (length(password_hash) >= 50),   -- bcrypt only, never plain text
 phone VARCHAR(20) CHECK (phone IS NULL OR phone ~ '^[0-9+() -]{7,20}$'),
 role VARCHAR(20) NOT NULL CHECK (role IN ('DONOR','RECIPIENT','PICKUP_AGENT','ADMIN')),
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS location (
 location_id SERIAL PRIMARY KEY,
 address TEXT NOT NULL,
 city VARCHAR(80) NOT NULL,
 pincode VARCHAR(12),
 latitude NUMERIC(9,6),
 longitude NUMERIC(9,6),
 CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
 CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180)
);

CREATE TABLE IF NOT EXISTS donor (
 donor_id SERIAL PRIMARY KEY,
 user_id INT NOT NULL UNIQUE REFERENCES app_user(user_id) ON DELETE CASCADE,
 location_id INT REFERENCES location(location_id) ON DELETE SET NULL,
 organization_name VARCHAR(160),
 donor_type VARCHAR(50) CHECK (donor_type IS NULL OR donor_type IN
   ('RESTAURANT','HOSTEL','SUPERMARKET','CATERER','HOUSEHOLD','OTHER'))
);

CREATE TABLE IF NOT EXISTS recipient (
 recipient_id SERIAL PRIMARY KEY,
 user_id INT NOT NULL UNIQUE REFERENCES app_user(user_id) ON DELETE CASCADE,
 location_id INT REFERENCES location(location_id) ON DELETE SET NULL,
 organization_name VARCHAR(160),
 recipient_type VARCHAR(50) CHECK (recipient_type IS NULL OR recipient_type IN
   ('SHELTER','NGO','ORPHANAGE','OLD_AGE_HOME','COMMUNITY_KITCHEN','OTHER')),
 required_capacity NUMERIC(10,2) DEFAULT 0 CHECK (required_capacity >= 0)
);

CREATE TABLE IF NOT EXISTS food_donation (
 donation_id SERIAL PRIMARY KEY,
 donor_id INT NOT NULL REFERENCES donor(donor_id),
 food_name VARCHAR(120) NOT NULL CHECK (length(trim(food_name)) > 0),
 food_category VARCHAR(60) NOT NULL
   CHECK (food_category IN ('Cooked Food','Vegetables','Bakery','Dairy','Packaged','Fruits','Other')),
 quantity NUMERIC(10,2) NOT NULL CHECK (quantity > 0),
 unit VARCHAR(20) NOT NULL DEFAULT 'KG',
 prepared_at TIMESTAMP NOT NULL,
 expiry_at TIMESTAMP NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE'
   CHECK (status IN ('AVAILABLE','RESERVED','DISTRIBUTED','EXPIRED','CANCELLED')),
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK (expiry_at > prepared_at)
);

CREATE TABLE IF NOT EXISTS rescue_request (
 request_id SERIAL PRIMARY KEY,
 recipient_id INT NOT NULL REFERENCES recipient(recipient_id),
 donation_id INT NOT NULL REFERENCES food_donation(donation_id),
 requested_quantity NUMERIC(10,2) NOT NULL CHECK (requested_quantity > 0),
 request_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW','MEDIUM','HIGH','CRITICAL')),
 status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
   CHECK (status IN ('PENDING','ACCEPTED','REJECTED','CANCELLED','FULFILLED'))
);

CREATE TABLE IF NOT EXISTS pickup (
 pickup_id SERIAL PRIMARY KEY,
 request_id INT NOT NULL UNIQUE REFERENCES rescue_request(request_id),
 agent_user_id INT NOT NULL REFERENCES app_user(user_id),
 pickup_time TIMESTAMP,
 delivery_time TIMESTAMP,
 status VARCHAR(20) NOT NULL DEFAULT 'ASSIGNED'
   CHECK (status IN ('ASSIGNED','PICKED_UP','DELIVERED','FAILED')),
 CHECK (delivery_time IS NULL OR pickup_time IS NULL OR delivery_time >= pickup_time)
);
