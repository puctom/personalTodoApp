package app.todo.filter;

import static app.todo.filter.Cmp.AFTER;
import static app.todo.filter.Cmp.BEFORE;
import static app.todo.filter.Cmp.BETWEEN;
import static app.todo.filter.Cmp.CONTAINS;
import static app.todo.filter.Cmp.EQ;
import static app.todo.filter.Cmp.EXACT;
import static app.todo.filter.Cmp.GTE;
import static app.todo.filter.Cmp.HAS_ALL;
import static app.todo.filter.Cmp.HAS_ANY;
import static app.todo.filter.Cmp.IN;
import static app.todo.filter.Cmp.IS_NULL;
import static app.todo.filter.Cmp.LTE;
import static app.todo.filter.Cmp.MATCHES;
import static app.todo.filter.Cmp.NEQ;
import static app.todo.filter.Cmp.NONE_OF;
import static app.todo.filter.Cmp.NOT_IN;
import static app.todo.filter.Cmp.NOT_NULL;
import static app.todo.filter.Cmp.OVERDUE;
import static app.todo.filter.Cmp.WITHIN_DAYS;

import java.util.EnumSet;
import java.util.Set;

/** Filterable fields and the comparators each allows (ADR-0008, schema-driven). */
public enum Field {
  STATUS("status", EnumSet.of(EQ, NEQ, IN, NOT_IN)),
  PRIORITY("priority", EnumSet.of(EQ, NEQ, GTE, LTE, IN)),
  // Many-to-many (ADR-0011): set-membership comparators over the task's categories.
  // is_null/not_null mean "no categories" / "has categories".
  CATEGORY("category", EnumSet.of(HAS_ANY, HAS_ALL, EXACT, NONE_OF, IS_NULL, NOT_NULL)),
  PROJECT_ID("project_id", EnumSet.of(EQ, NEQ, IN, NOT_IN, IS_NULL, NOT_NULL)),
  TITLE("title", EnumSet.of(CONTAINS, EQ)),
  DESCRIPTION("description", EnumSet.of(CONTAINS)),
  LOCATION("location", EnumSet.of(CONTAINS, IS_NULL)),
  DUE_TIME("due_time", EnumSet.of(BEFORE, AFTER, BETWEEN, IS_NULL, NOT_NULL, WITHIN_DAYS, OVERDUE)),
  SCHEDULED_AT("scheduled_at", EnumSet.of(BEFORE, AFTER, BETWEEN, IS_NULL, NOT_NULL, WITHIN_DAYS)),
  COMPLETED_AT("completed_at", EnumSet.of(BEFORE, AFTER, BETWEEN, IS_NULL, NOT_NULL)),
  ESTIMATE_MINUTES("estimate_minutes", EnumSet.of(LTE, GTE, IS_NULL)),
  // Full-text search over title + description (ADR-0008); compiles to the
  // generated search_vec @@ websearch_to_tsquery(...).
  SEARCH("search", EnumSet.of(MATCHES));

  private final String wire;
  private final Set<Cmp> allowed;

  Field(String wire, Set<Cmp> allowed) {
    this.wire = wire;
    this.allowed = allowed;
  }

  public String wire() {
    return wire;
  }

  public boolean allows(Cmp cmp) {
    return allowed.contains(cmp);
  }

  static Field fromWire(String s) {
    for (Field f : values()) {
      if (f.wire.equals(s)) return f;
    }
    throw new FilterValidationException("Unknown field: " + s);
  }
}
