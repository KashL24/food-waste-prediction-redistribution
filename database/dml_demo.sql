-- =====================================================================
-- dml_demo.sql : INSERT / UPDATE / DELETE / SELECT inside a transaction
-- that is rolled back, so it can be re-run without changing data.
-- =====================================================================
SET timezone TO 'UTC';  -- see schema.sql
BEGIN;
INSERT INTO food_donation(donor_id,food_name,food_category,quantity,prepared_at,expiry_at)
VALUES (1,'Demo sandwiches','Packaged',5, NOW(), NOW() + INTERVAL '10 hours') RETURNING donation_id;   -- INSERT

UPDATE food_donation SET quantity = 7, description = 'Updated demo'
 WHERE food_name = 'Demo sandwiches';                                                                -- UPDATE
UPDATE food_donation SET status = 'CANCELLED' WHERE food_name = 'Demo sandwiches';                   -- UPDATE fires audit trigger
SELECT * FROM donation_status_audit ORDER BY audit_id DESC LIMIT 3;                                  -- SELECT

DELETE FROM donation_status_audit WHERE donation_id IN
  (SELECT donation_id FROM food_donation WHERE food_name='Demo sandwiches');                         -- DELETE (with subquery)
DELETE FROM food_donation WHERE food_name = 'Demo sandwiches';                                       -- DELETE
ROLLBACK;
