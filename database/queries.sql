-- =====================================================================
-- queries.sql : important queries (JOIN, GROUP BY, HAVING, ORDER BY,
-- aggregates, subqueries, CASE, window function, full-text search, views)
-- =====================================================================
-- Q1 SELECT + ORDER BY: soonest-expiring available food
SET timezone TO 'UTC';  -- see schema.sql
SELECT * FROM food_donation WHERE status='AVAILABLE' AND expiry_at>NOW() ORDER BY expiry_at ASC;

-- Q2 JOIN: donation with donor organisation and city
SELECT fd.donation_id, d.organization_name AS donor, l.city, fd.food_name, fd.quantity, fd.expiry_at
FROM food_donation fd JOIN donor d ON fd.donor_id=d.donor_id
LEFT JOIN location l ON l.location_id=d.location_id;

-- Q3 GROUP BY + aggregate
SELECT donor_id, COUNT(*) AS donation_count, SUM(quantity) AS total_kg
FROM food_donation GROUP BY donor_id ORDER BY total_kg DESC;

-- Q4 HAVING
SELECT donor_id, SUM(quantity) AS total_kg FROM food_donation GROUP BY donor_id HAVING SUM(quantity)>20;

-- Q5 Aggregate functions
SELECT COUNT(*) AS donation_count, AVG(quantity) AS avg_kg, MIN(quantity) AS min_kg,
       MAX(quantity) AS max_kg, SUM(quantity) AS total_kg FROM food_donation;

-- Q6 Subquery: requests larger than average
SELECT * FROM rescue_request WHERE requested_quantity>(SELECT AVG(requested_quantity) FROM rescue_request);

-- Q7 Correlated subquery: donations with no requests yet
SELECT fd.donation_id, fd.food_name FROM food_donation fd
WHERE NOT EXISTS (SELECT 1 FROM rescue_request r WHERE r.donation_id=fd.donation_id);

-- Q8 CASE urgency (same logic as calculate_expiry_priority())
SELECT donation_id, food_name, expiry_at,
 CASE WHEN expiry_at-NOW()<INTERVAL '2 hours' THEN 'CRITICAL'
      WHEN expiry_at-NOW()<INTERVAL '6 hours' THEN 'HIGH'
      WHEN expiry_at-NOW()<INTERVAL '24 hours' THEN 'MEDIUM' ELSE 'LOW' END AS urgency
FROM food_donation WHERE status='AVAILABLE' AND expiry_at>NOW() ORDER BY expiry_at;

-- Q9 Views
SELECT * FROM donor_donation_summary;
SELECT donation_id, food_name, remaining_kg, urgency FROM v_available_donations ORDER BY expiry_at;
SELECT * FROM v_request_details;

-- Q10 Full-text search with ranking
SELECT donation_id, food_name, ts_rank(search_vector, q) AS rank
FROM food_donation, websearch_to_tsquery('english','rice') q
WHERE search_vector @@ q ORDER BY rank DESC;

-- Q11 Window function: rank donors by rescued food
SELECT d.organization_name, COALESCE(SUM(r.requested_quantity),0) AS rescued_kg,
       RANK() OVER (ORDER BY COALESCE(SUM(r.requested_quantity),0) DESC) AS rnk
FROM donor d LEFT JOIN food_donation fd ON fd.donor_id=d.donor_id
LEFT JOIN rescue_request r ON r.donation_id=fd.donation_id AND r.status='FULFILLED'
GROUP BY d.organization_name;

-- Q12 Waste ratio per category (JOIN + GROUP BY + conditional aggregate)
SELECT food_category, COUNT(*) AS total,
       COUNT(*) FILTER (WHERE status='EXPIRED') AS expired,
       ROUND(100.0*COUNT(*) FILTER (WHERE status='EXPIRED')/COUNT(*),1) AS expired_pct
FROM food_donation GROUP BY food_category ORDER BY expired_pct DESC;

-- Q13 Stored procedure / function calls
-- CALL sp_review_request(1, 1, 'ACCEPTED');  CALL sp_assign_pickup(1, 5);  SELECT sp_expire_overdue();

-- Q14 Index usage evidence
EXPLAIN ANALYZE SELECT * FROM food_donation WHERE status='AVAILABLE' AND expiry_at>NOW() ORDER BY expiry_at;
