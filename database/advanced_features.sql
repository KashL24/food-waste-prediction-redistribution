-- =====================================================================
-- advanced_features.sql : ALTER, indexes, full-text search, views,
-- functions / stored procedures, triggers, transactions.
-- Safe to re-run (idempotent).
-- =====================================================================
SET timezone TO 'UTC';  -- see schema.sql

-- ---------- ALTER TABLE (schema evolution) ----------
ALTER TABLE food_donation ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE rescue_request ADD COLUMN IF NOT EXISTS responded_at TIMESTAMP;
ALTER TABLE rescue_request ADD COLUMN IF NOT EXISTS note TEXT;
DO $$ BEGIN
  ALTER TABLE rescue_request ADD CONSTRAINT chk_responded_after_request
    CHECK (responded_at IS NULL OR responded_at >= request_date);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- Indexes ----------
CREATE INDEX IF NOT EXISTS idx_food_donation_expiry ON food_donation(expiry_at);
CREATE INDEX IF NOT EXISTS idx_food_donation_status_expiry ON food_donation(status, expiry_at);
CREATE INDEX IF NOT EXISTS idx_food_donation_category ON food_donation(food_category);
CREATE INDEX IF NOT EXISTS idx_food_donation_donor ON food_donation(donor_id);
CREATE INDEX IF NOT EXISTS idx_rescue_request_status ON rescue_request(status);
CREATE INDEX IF NOT EXISTS idx_rescue_request_donation ON rescue_request(donation_id);
CREATE INDEX IF NOT EXISTS idx_rescue_request_recipient ON rescue_request(recipient_id);
CREATE INDEX IF NOT EXISTS idx_pickup_agent ON pickup(agent_user_id);

-- ---------- Full-text search (generated tsvector + GIN) ----------
ALTER TABLE food_donation ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(food_name,'')), 'A') ||
    setweight(to_tsvector('english', coalesce(food_category,'')), 'B') ||
    setweight(to_tsvector('english', coalesce(description,'')), 'C')
  ) STORED;
CREATE INDEX IF NOT EXISTS idx_food_donation_fts ON food_donation USING GIN(search_vector);

-- ---------- Functions ----------
CREATE OR REPLACE FUNCTION calculate_expiry_priority(p_expiry TIMESTAMP)
RETURNS VARCHAR(20) LANGUAGE plpgsql STABLE AS $$
DECLARE remaining INTERVAL;
BEGIN
  remaining := p_expiry - CURRENT_TIMESTAMP;
  IF remaining <= INTERVAL '2 hours' THEN RETURN 'CRITICAL';
  ELSIF remaining <= INTERVAL '6 hours' THEN RETURN 'HIGH';
  ELSIF remaining <= INTERVAL '24 hours' THEN RETURN 'MEDIUM';
  ELSE RETURN 'LOW';
  END IF;
END; $$;

-- remaining (unrequested) quantity of a donation
CREATE OR REPLACE FUNCTION remaining_quantity(p_donation INT)
RETURNS NUMERIC LANGUAGE sql STABLE AS $$
  SELECT fd.quantity - COALESCE((SELECT SUM(r.requested_quantity) FROM rescue_request r
         WHERE r.donation_id = fd.donation_id AND r.status IN ('PENDING','ACCEPTED','FULFILLED')),0)
  FROM food_donation fd WHERE fd.donation_id = p_donation;
$$;

-- ---------- Views ----------
CREATE OR REPLACE VIEW donor_donation_summary AS
SELECT d.donor_id, d.organization_name, COUNT(fd.donation_id) AS donation_count,
       COALESCE(SUM(fd.quantity),0) AS total_quantity_kg
FROM donor d LEFT JOIN food_donation fd ON fd.donor_id = d.donor_id
GROUP BY d.donor_id, d.organization_name;

CREATE OR REPLACE VIEW v_available_donations AS
SELECT fd.donation_id, fd.donor_id, d.organization_name AS donor_name, l.city, fd.food_name,
       fd.food_category, fd.description, fd.quantity, fd.unit, remaining_quantity(fd.donation_id) AS remaining_kg,
       fd.prepared_at, fd.expiry_at, fd.status, calculate_expiry_priority(fd.expiry_at) AS urgency,
       fd.search_vector
FROM food_donation fd JOIN donor d ON d.donor_id = fd.donor_id
LEFT JOIN location l ON l.location_id = d.location_id
WHERE fd.status = 'AVAILABLE' AND fd.expiry_at > CURRENT_TIMESTAMP;

CREATE OR REPLACE VIEW v_request_details AS
SELECT r.request_id, r.status AS request_status, r.priority, r.requested_quantity, r.request_date,
       r.responded_at, r.recipient_id, rc.organization_name AS recipient_name,
       fd.donation_id, fd.food_name, fd.food_category, fd.expiry_at, fd.donor_id,
       dn.organization_name AS donor_name,
       p.pickup_id, p.agent_user_id, p.status AS pickup_status
FROM rescue_request r
JOIN recipient rc ON rc.recipient_id = r.recipient_id
JOIN food_donation fd ON fd.donation_id = r.donation_id
JOIN donor dn ON dn.donor_id = fd.donor_id
LEFT JOIN pickup p ON p.request_id = r.request_id;

-- ---------- Audit table + trigger ----------
CREATE TABLE IF NOT EXISTS donation_status_audit(
  audit_id BIGSERIAL PRIMARY KEY,
  donation_id INT NOT NULL,
  old_status VARCHAR(20), new_status VARCHAR(20),
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE OR REPLACE FUNCTION log_donation_status_change() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO donation_status_audit(donation_id, old_status, new_status)
    VALUES (OLD.donation_id, OLD.status, NEW.status);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_donation_status_audit ON food_donation;
CREATE TRIGGER trg_donation_status_audit AFTER UPDATE OF status ON food_donation
FOR EACH ROW EXECUTE FUNCTION log_donation_status_change();

-- ---------- Integrity triggers ----------
-- (1) A donor row must belong to a DONOR user, a recipient row to a RECIPIENT user.
CREATE OR REPLACE FUNCTION enforce_profile_role() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE r VARCHAR(20); BEGIN
  SELECT role INTO r FROM app_user WHERE user_id = NEW.user_id;
  IF TG_TABLE_NAME = 'donor' AND r <> 'DONOR' THEN
    RAISE EXCEPTION 'User % has role %, expected DONOR', NEW.user_id, r; END IF;
  IF TG_TABLE_NAME = 'recipient' AND r <> 'RECIPIENT' THEN
    RAISE EXCEPTION 'User % has role %, expected RECIPIENT', NEW.user_id, r; END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_donor_role ON donor;
CREATE TRIGGER trg_donor_role BEFORE INSERT OR UPDATE OF user_id ON donor
FOR EACH ROW EXECUTE FUNCTION enforce_profile_role();
DROP TRIGGER IF EXISTS trg_recipient_role ON recipient;
CREATE TRIGGER trg_recipient_role BEFORE INSERT OR UPDATE OF user_id ON recipient
FOR EACH ROW EXECUTE FUNCTION enforce_profile_role();

-- (2) Pickup agent must have role PICKUP_AGENT.
CREATE OR REPLACE FUNCTION enforce_agent_role() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE r VARCHAR(20); BEGIN
  SELECT role INTO r FROM app_user WHERE user_id = NEW.agent_user_id;
  IF r IS DISTINCT FROM 'PICKUP_AGENT' THEN
    RAISE EXCEPTION 'User % is not a PICKUP_AGENT', NEW.agent_user_id; END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_pickup_agent_role ON pickup;
CREATE TRIGGER trg_pickup_agent_role BEFORE INSERT OR UPDATE OF agent_user_id ON pickup
FOR EACH ROW EXECUTE FUNCTION enforce_agent_role();

-- (3) Database-level over-booking guard (locks the donation row, so concurrent
--     requests are serialized even if the application layer is bypassed).
CREATE OR REPLACE FUNCTION check_request_capacity() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE d food_donation%ROWTYPE; used NUMERIC;
BEGIN
  SELECT * INTO d FROM food_donation WHERE donation_id = NEW.donation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Donation % not found', NEW.donation_id; END IF;
  IF d.status <> 'AVAILABLE' OR d.expiry_at <= CURRENT_TIMESTAMP THEN
    RAISE EXCEPTION 'Donation is unavailable or expired'; END IF;
  SELECT COALESCE(SUM(requested_quantity),0) INTO used FROM rescue_request
   WHERE donation_id = NEW.donation_id AND status IN ('PENDING','ACCEPTED','FULFILLED')
     AND request_id IS DISTINCT FROM NEW.request_id;
  IF NEW.requested_quantity > d.quantity - used THEN
    RAISE EXCEPTION 'Only % kg remains available', d.quantity - used; END IF;
  NEW.priority := calculate_expiry_priority(d.expiry_at);   -- urgency drives priority
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_request_capacity ON rescue_request;
CREATE TRIGGER trg_request_capacity BEFORE INSERT ON rescue_request
FOR EACH ROW EXECUTE FUNCTION check_request_capacity();

-- (4) Pickup lifecycle keeps request + donation in sync.
CREATE OR REPLACE FUNCTION sync_pickup_status() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'PICKED_UP' AND NEW.pickup_time IS NULL THEN NEW.pickup_time := CURRENT_TIMESTAMP; END IF;
  IF NEW.status = 'DELIVERED' THEN
    IF NEW.pickup_time IS NULL THEN NEW.pickup_time := CURRENT_TIMESTAMP; END IF;
    NEW.delivery_time := CURRENT_TIMESTAMP;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_pickup_times ON pickup;
CREATE TRIGGER trg_pickup_times BEFORE UPDATE OF status ON pickup
FOR EACH ROW EXECUTE FUNCTION sync_pickup_status();

CREATE OR REPLACE FUNCTION propagate_delivery() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE did INT; q NUMERIC; done NUMERIC;
BEGIN
  IF NEW.status = 'DELIVERED' AND OLD.status IS DISTINCT FROM 'DELIVERED' THEN
    UPDATE rescue_request SET status='FULFILLED' WHERE request_id = NEW.request_id
      RETURNING donation_id INTO did;
    SELECT quantity INTO q FROM food_donation WHERE donation_id = did;
    SELECT COALESCE(SUM(requested_quantity),0) INTO done FROM rescue_request
      WHERE donation_id = did AND status = 'FULFILLED';
    IF done >= q THEN UPDATE food_donation SET status='DISTRIBUTED' WHERE donation_id = did; END IF;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_pickup_delivered ON pickup;
CREATE TRIGGER trg_pickup_delivered AFTER UPDATE OF status ON pickup
FOR EACH ROW EXECUTE FUNCTION propagate_delivery();

-- ---------- Stored procedures (transactional workflow) ----------
-- Donor accepts / rejects a request for one of their own donations.
CREATE OR REPLACE PROCEDURE sp_review_request(p_request INT, p_donor_user INT, p_decision VARCHAR)
LANGUAGE plpgsql AS $$
DECLARE owner_user INT; cur VARCHAR(20);
BEGIN
  IF p_decision NOT IN ('ACCEPTED','REJECTED') THEN RAISE EXCEPTION 'Invalid decision %', p_decision; END IF;
  SELECT dn.user_id, r.status INTO owner_user, cur
    FROM rescue_request r JOIN food_donation fd ON fd.donation_id = r.donation_id
    JOIN donor dn ON dn.donor_id = fd.donor_id
   WHERE r.request_id = p_request FOR UPDATE OF r;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request % not found', p_request; END IF;
  IF owner_user <> p_donor_user THEN RAISE EXCEPTION 'Not your donation'; END IF;
  IF cur <> 'PENDING' THEN RAISE EXCEPTION 'Request already %', cur; END IF;
  UPDATE rescue_request SET status = p_decision, responded_at = CURRENT_TIMESTAMP WHERE request_id = p_request;
END; $$;

-- Admin assigns a pickup agent to an ACCEPTED request.
CREATE OR REPLACE PROCEDURE sp_assign_pickup(p_request INT, p_agent INT)
LANGUAGE plpgsql AS $$
DECLARE cur VARCHAR(20);
BEGIN
  SELECT status INTO cur FROM rescue_request WHERE request_id = p_request FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request % not found', p_request; END IF;
  IF cur <> 'ACCEPTED' THEN RAISE EXCEPTION 'Only ACCEPTED requests can be assigned (is %)', cur; END IF;
  INSERT INTO pickup(request_id, agent_user_id) VALUES (p_request, p_agent);
END; $$;

-- Expire overdue donations and cancel their open requests (run by admin / scheduler).
CREATE OR REPLACE FUNCTION sp_expire_overdue() RETURNS INT LANGUAGE plpgsql AS $$
DECLARE n INT;
BEGIN
  UPDATE rescue_request SET status='CANCELLED', note='Donation expired'
   WHERE status IN ('PENDING','ACCEPTED') AND donation_id IN
     (SELECT donation_id FROM food_donation WHERE status IN ('AVAILABLE','RESERVED') AND expiry_at <= CURRENT_TIMESTAMP);
  UPDATE food_donation SET status='EXPIRED'
   WHERE status IN ('AVAILABLE','RESERVED') AND expiry_at <= CURRENT_TIMESTAMP;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END; $$;
