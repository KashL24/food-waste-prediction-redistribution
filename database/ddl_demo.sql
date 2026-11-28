-- =====================================================================
-- ddl_demo.sql : demonstrates CREATE / ALTER / DROP on a scratch table.
-- Safe to run repeatedly; does not touch application tables.
-- =====================================================================
SET timezone TO 'UTC';  -- see schema.sql
DROP TABLE IF EXISTS demo_food_category;                      -- DROP
CREATE TABLE demo_food_category (                             -- CREATE
  category_id SERIAL PRIMARY KEY,
  category_name VARCHAR(60) NOT NULL UNIQUE,
  shelf_life_hours INT NOT NULL CHECK (shelf_life_hours > 0)
);
ALTER TABLE demo_food_category ADD COLUMN requires_refrigeration BOOLEAN NOT NULL DEFAULT FALSE;  -- ALTER ADD COLUMN
ALTER TABLE demo_food_category RENAME COLUMN shelf_life_hours TO max_shelf_life_hours;            -- ALTER RENAME
ALTER TABLE demo_food_category ALTER COLUMN max_shelf_life_hours SET DEFAULT 24;                  -- ALTER DEFAULT
ALTER TABLE demo_food_category ADD CONSTRAINT chk_shelf_cap CHECK (max_shelf_life_hours <= 720);  -- ALTER ADD CONSTRAINT
CREATE INDEX idx_demo_cat_name ON demo_food_category(category_name);                              -- CREATE INDEX
ALTER TABLE demo_food_category DROP CONSTRAINT chk_shelf_cap;                                     -- ALTER DROP CONSTRAINT
ALTER TABLE demo_food_category DROP COLUMN requires_refrigeration;                                -- ALTER DROP COLUMN
DROP INDEX idx_demo_cat_name;                                                                     -- DROP INDEX
DROP TABLE demo_food_category;                                                                    -- DROP TABLE
