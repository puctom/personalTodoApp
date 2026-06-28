-- V6 renamed the single 'category_id' task field to the many-to-many 'category'
-- field (set comparators) but left existing saved-view filter ASTs untouched, so
-- they still reference the dropped field and now fail validation
-- ("Unknown field: category_id"). Rewrite them in place:
--   field  category_id -> category
--   cmp    eq | in     -> has_any        (set membership)
--          neq | not_in -> none_of
--          is_null / not_null            -> unchanged
--   scalar values are wrapped into an array for the set comparators.
-- The filter builder only ever produced a leaf cond or an and/or/not of conds,
-- so we recurse over children/child too. Functions are session-local (pg_temp)
-- and dropped automatically when the migration's connection closes.

CREATE FUNCTION pg_temp.fix_cat_cond(c jsonb) RETURNS jsonb AS $$
DECLARE
  cmp text;
  val jsonb;
BEGIN
  IF NOT (c ? 'field') OR c ->> 'field' <> 'category_id' THEN
    RETURN c;
  END IF;
  cmp := CASE c ->> 'cmp'
           WHEN 'eq' THEN 'has_any'
           WHEN 'in' THEN 'has_any'
           WHEN 'neq' THEN 'none_of'
           WHEN 'not_in' THEN 'none_of'
           ELSE c ->> 'cmp'
         END;
  val := c -> 'value';
  IF cmp IN ('has_any', 'none_of') AND val IS NOT NULL AND jsonb_typeof(val) <> 'array' THEN
    val := jsonb_build_array(val);
  END IF;
  RETURN jsonb_strip_nulls(jsonb_build_object('field', 'category', 'cmp', cmp, 'value', val));
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION pg_temp.fix_filter(f jsonb) RETURNS jsonb AS $$
DECLARE
  child jsonb;
  arr jsonb := '[]'::jsonb;
BEGIN
  IF f ? 'children' THEN
    FOR child IN SELECT jsonb_array_elements(f -> 'children') LOOP
      arr := arr || jsonb_build_array(pg_temp.fix_filter(child));
    END LOOP;
    RETURN jsonb_set(f, '{children}', arr);
  ELSIF f ? 'child' THEN
    RETURN jsonb_set(f, '{child}', pg_temp.fix_filter(f -> 'child'));
  ELSE
    RETURN pg_temp.fix_cat_cond(f);
  END IF;
END;
$$ LANGUAGE plpgsql;

UPDATE saved_views
SET filter_ast = pg_temp.fix_filter(filter_ast),
    updated_at = now()
WHERE filter_ast::text LIKE '%category_id%';
