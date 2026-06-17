package app.todo.filter;

/** Comparators in the filter AST (ADR-0008). */
public enum Cmp {
  EQ("eq"),
  NEQ("neq"),
  IN("in"),
  NOT_IN("not_in"),
  GTE("gte"),
  LTE("lte"),
  IS_NULL("is_null"),
  NOT_NULL("not_null"),
  CONTAINS("contains"),
  BEFORE("before"),
  AFTER("after"),
  BETWEEN("between"),
  WITHIN_DAYS("within_days"),
  OVERDUE("overdue"),
  MATCHES("matches"),
  HAS_ANY("has_any"),
  HAS_ALL("has_all"),
  EXACT("exact"),
  NONE_OF("none_of");

  private final String wire;

  Cmp(String wire) {
    this.wire = wire;
  }

  public String wire() {
    return wire;
  }

  static Cmp fromWire(String s) {
    for (Cmp c : values()) {
      if (c.wire.equals(s)) return c;
    }
    throw new FilterValidationException("Unknown comparator: " + s);
  }
}
