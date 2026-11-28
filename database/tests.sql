-- =====================================================================
-- tests.sql : database-level tests. Each test runs in a savepoint and
-- prints PASS/FAIL. Run:  psql -d food_rescue -f database/tests.sql
-- Leaves no data behind (whole script is rolled back).
-- =====================================================================
\set ON_ERROR_STOP off
SET timezone TO 'UTC';  -- see schema.sql
\pset format unaligned
\pset tuples_only on
BEGIN;
CREATE TEMP TABLE results(id TEXT, scenario TEXT, outcome TEXT);

DO $$ DECLARE d INT; r INT; BEGIN
  SELECT donor_id INTO d FROM donor LIMIT 1;
  SELECT recipient_id INTO r FROM recipient LIMIT 1;

  -- helper pattern: expect failure
  BEGIN INSERT INTO food_donation(donor_id,food_name,food_category,quantity,prepared_at,expiry_at)
        VALUES (d,'neg','Bakery',-1,NOW(),NOW()+INTERVAL '1 day');
        INSERT INTO results VALUES('D01','negative quantity rejected by CHECK','FAIL');
  EXCEPTION WHEN check_violation THEN INSERT INTO results VALUES('D01','negative quantity rejected by CHECK','PASS'); END;

  BEGIN INSERT INTO food_donation(donor_id,food_name,food_category,quantity,prepared_at,expiry_at)
        VALUES (d,'bad','Bakery',1,NOW(),NOW()-INTERVAL '1 day');
        INSERT INTO results VALUES('D02','expiry before preparation rejected','FAIL');
  EXCEPTION WHEN check_violation THEN INSERT INTO results VALUES('D02','expiry before preparation rejected','PASS'); END;

  BEGIN INSERT INTO app_user(name,email,password_hash,role) VALUES('x','donor@example.com',repeat('x',60),'DONOR');
        INSERT INTO results VALUES('D03','duplicate email rejected by UNIQUE','FAIL');
  EXCEPTION WHEN unique_violation THEN INSERT INTO results VALUES('D03','duplicate email rejected by UNIQUE','PASS'); END;

  BEGIN INSERT INTO app_user(name,email,password_hash,role) VALUES('x','not-an-email',repeat('x',60),'DONOR');
        INSERT INTO results VALUES('D04','malformed email rejected by CHECK','FAIL');
  EXCEPTION WHEN check_violation THEN INSERT INTO results VALUES('D04','malformed email rejected by CHECK','PASS'); END;

  BEGIN INSERT INTO app_user(name,email,password_hash,role) VALUES('x','plain@example.com','plaintext','DONOR');
        INSERT INTO results VALUES('D05','plain-text (non-bcrypt-length) password rejected','FAIL');
  EXCEPTION WHEN check_violation THEN INSERT INTO results VALUES('D05','plain-text (non-bcrypt-length) password rejected','PASS'); END;

  BEGIN INSERT INTO app_user(name,email,password_hash,role) VALUES('x','role@example.com',repeat('x',60),'HACKER');
        INSERT INTO results VALUES('D06','invalid role rejected','FAIL');
  EXCEPTION WHEN check_violation THEN INSERT INTO results VALUES('D06','invalid role rejected','PASS'); END;

  BEGIN INSERT INTO rescue_request(recipient_id,donation_id,requested_quantity) VALUES(r,999999,1);
        INSERT INTO results VALUES('D07','request for missing donation rejected','FAIL');
  EXCEPTION WHEN raise_exception OR foreign_key_violation THEN INSERT INTO results VALUES('D07','request for missing donation rejected','PASS'); END;

  BEGIN INSERT INTO rescue_request(recipient_id,donation_id,requested_quantity)
        SELECT r, donation_id, quantity+1 FROM food_donation WHERE status='AVAILABLE' AND expiry_at>NOW() LIMIT 1;
        INSERT INTO results VALUES('D08','over-booking blocked by trigger','FAIL');
  EXCEPTION WHEN raise_exception THEN INSERT INTO results VALUES('D08','over-booking blocked by trigger','PASS'); END;

  BEGIN INSERT INTO donor(user_id,organization_name) SELECT user_id,'x' FROM app_user WHERE role='ADMIN' LIMIT 1;
        INSERT INTO results VALUES('D09','donor profile for non-DONOR user rejected by trigger','FAIL');
  EXCEPTION WHEN raise_exception THEN INSERT INTO results VALUES('D09','donor profile for non-DONOR user rejected by trigger','PASS'); END;

  BEGIN INSERT INTO pickup(request_id,agent_user_id) SELECT request_id,(SELECT user_id FROM app_user WHERE role='ADMIN' LIMIT 1) FROM rescue_request LIMIT 1;
        INSERT INTO results VALUES('D10','pickup agent must be PICKUP_AGENT (trigger)','FAIL');
  EXCEPTION WHEN raise_exception THEN INSERT INTO results VALUES('D10','pickup agent must be PICKUP_AGENT (trigger)','PASS'); END;

  BEGIN INSERT INTO location(address,city,latitude) VALUES('a','b',123);
        INSERT INTO results VALUES('D11','latitude out of range rejected','FAIL');
  EXCEPTION WHEN check_violation THEN INSERT INTO results VALUES('D11','latitude out of range rejected','PASS'); END;
END $$;

-- audit trigger
DO $$ DECLARE id INT; n INT; BEGIN
  SELECT donation_id INTO id FROM food_donation WHERE status='AVAILABLE' LIMIT 1;
  UPDATE food_donation SET status='CANCELLED' WHERE donation_id=id;
  SELECT COUNT(*) INTO n FROM donation_status_audit WHERE donation_id=id AND new_status='CANCELLED';
  INSERT INTO results VALUES('D12','status change writes audit row (trigger)', CASE WHEN n=1 THEN 'PASS' ELSE 'FAIL' END);
END $$;

-- expiry priority function
INSERT INTO results SELECT 'D13','calculate_expiry_priority buckets',
  CASE WHEN calculate_expiry_priority((NOW()+INTERVAL '1 hour')::timestamp)='CRITICAL'
        AND calculate_expiry_priority((NOW()+INTERVAL '4 hours')::timestamp)='HIGH'
        AND calculate_expiry_priority((NOW()+INTERVAL '12 hours')::timestamp)='MEDIUM'
        AND calculate_expiry_priority((NOW()+INTERVAL '3 days')::timestamp)='LOW' THEN 'PASS' ELSE 'FAIL' END;

-- full text search
INSERT INTO results SELECT 'D14','full-text search finds "biryani"',
  CASE WHEN EXISTS (SELECT 1 FROM food_donation WHERE search_vector @@ websearch_to_tsquery('english','biryani')) THEN 'PASS' ELSE 'FAIL' END;

-- full workflow: request -> accept -> assign -> pick up -> deliver
DO $$ DECLARE d INT; r INT; did INT; rid INT; agent INT; dn_user INT; ok BOOLEAN;
BEGIN
  SELECT donor_id,user_id INTO d,dn_user FROM donor ORDER BY donor_id LIMIT 1;
  SELECT recipient_id INTO r FROM recipient LIMIT 1;
  SELECT user_id INTO agent FROM app_user WHERE role='PICKUP_AGENT' LIMIT 1;
  INSERT INTO food_donation(donor_id,food_name,food_category,quantity,prepared_at,expiry_at)
    VALUES(d,'wf test','Bakery',5,NOW(),NOW()+INTERVAL '3 hours') RETURNING donation_id INTO did;
  INSERT INTO rescue_request(recipient_id,donation_id,requested_quantity) VALUES(r,did,5) RETURNING request_id INTO rid;
  CALL sp_review_request(rid, dn_user, 'ACCEPTED');
  CALL sp_assign_pickup(rid, agent);
  UPDATE pickup SET status='PICKED_UP' WHERE request_id=rid;
  UPDATE pickup SET status='DELIVERED' WHERE request_id=rid;
  ok := (SELECT status FROM rescue_request WHERE request_id=rid)='FULFILLED'
    AND (SELECT status FROM food_donation WHERE donation_id=did)='DISTRIBUTED'
    AND (SELECT delivery_time FROM pickup WHERE request_id=rid) IS NOT NULL;
  INSERT INTO results VALUES('D15','pickup DELIVERED cascades to FULFILLED + DISTRIBUTED', CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END);
END $$;

-- expiry sweep
DO $$ DECLARE d INT; did INT; n INT; BEGIN
  SELECT donor_id INTO d FROM donor LIMIT 1;
  ALTER TABLE food_donation DISABLE TRIGGER USER;      -- simulate data that aged past expiry
  INSERT INTO food_donation(donor_id,food_name,food_category,quantity,prepared_at,expiry_at)
    VALUES(d,'old','Dairy',1,NOW()-INTERVAL '2 days',NOW()-INTERVAL '1 day') RETURNING donation_id INTO did;
  ALTER TABLE food_donation ENABLE TRIGGER USER;
  PERFORM sp_expire_overdue();
  INSERT INTO results VALUES('D16','sp_expire_overdue marks overdue donations EXPIRED',
    CASE WHEN (SELECT status FROM food_donation WHERE donation_id=did)='EXPIRED' THEN 'PASS' ELSE 'FAIL' END);
END $$;

-- views / indexes exist
INSERT INTO results SELECT 'D17','views and GIN/B-tree indexes exist',
  CASE WHEN (SELECT COUNT(*) FROM pg_views WHERE viewname IN ('donor_donation_summary','v_available_donations','v_request_details'))=3
        AND (SELECT COUNT(*) FROM pg_indexes WHERE indexname IN ('idx_food_donation_fts','idx_food_donation_status_expiry'))=2 THEN 'PASS' ELSE 'FAIL' END;

SELECT id || ' | ' || outcome || ' | ' || scenario FROM results ORDER BY id;
SELECT 'TOTAL: ' || COUNT(*) FILTER (WHERE outcome='PASS') || ' passed, ' || COUNT(*) FILTER (WHERE outcome='FAIL') || ' failed' FROM results;
ROLLBACK;
