package app.todo.filter;

import static app.todo.db.Tables.TASKS;
import static app.todo.db.Tables.TASK_CATEGORIES;

import app.todo.db.tables.records.TasksRecord;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import org.jooq.Condition;
import org.jooq.Field;
import org.jooq.TableField;
import org.jooq.impl.DSL;

/**
 * Compiles a validated {@link FilterNode} AST into a jOOQ {@link Condition}.
 * Everything is parameterized by construction (no string SQL). The service layer
 * conjoins user_id + deleted_at OUTSIDE this condition, so a filter can never
 * widen scope (ADR-0008, hard rule 5).
 */
public final class FilterCompiler {

  private FilterCompiler() {}

  public static Condition compile(FilterNode node) {
    return switch (node) {
      case FilterNode.Bool b -> compileBool(b);
      case FilterNode.Cond c -> compileCond(c);
    };
  }

  private static Condition compileBool(FilterNode.Bool b) {
    List<Condition> parts = new ArrayList<>();
    for (FilterNode child : b.children()) {
      parts.add(compile(child));
    }
    return switch (b.op()) {
      case AND -> DSL.and(parts);
      case OR -> DSL.or(parts);
      case NOT -> DSL.not(parts.get(0));
    };
  }

  private static Condition compileCond(FilterNode.Cond c) {
    Cmp cmp = c.cmp();
    JsonNode v = c.value();
    return switch (c.field()) {
      case STATUS -> statusCond(cmp, v);
      case PRIORITY -> shortCond(TASKS.PRIORITY, cmp, v);
      case CATEGORY -> categoryCond(cmp, v);
      case PROJECT_ID -> longCond(TASKS.PROJECT_ID, cmp, v);
      case TITLE -> textCond(TASKS.TITLE, cmp, v);
      case DESCRIPTION -> textCond(TASKS.DESCRIPTION_MD, cmp, v);
      case LOCATION -> textCond(TASKS.LOCATION, cmp, v);
      case DUE_TIME -> timestampCond(TASKS.DUE_TIME, cmp, v);
      case SCHEDULED_AT -> timestampCond(TASKS.SCHEDULED_AT, cmp, v);
      case COMPLETED_AT -> timestampCond(TASKS.COMPLETED_AT, cmp, v);
      case ESTIMATE_MINUTES -> intCond(TASKS.ESTIMATE_MINUTES, cmp, v);
      case SEARCH -> searchCond(cmp, v);
    };
  }

  // Set-membership over the task's categories (ADR-0011), via correlated subqueries
  // on task_categories. All parameterized (hard rule 4).
  private static Condition categoryCond(Cmp cmp, JsonNode v) {
    return switch (cmp) {
      case HAS_ANY -> intersects(longList(v));
      case NONE_OF -> DSL.not(intersects(longList(v)));
      case HAS_ALL -> hasAll(longList(v));
      case EXACT -> {
        List<Long> ids = longList(v).stream().distinct().toList();
        yield hasAll(ids).and(categoryCount().eq(ids.size()));
      }
      case IS_NULL -> categoryCount().eq(0); // no categories
      case NOT_NULL -> categoryCount().gt(0); // has categories
      default -> throw unsupported(cmp);
    };
  }

  /** EXISTS a link row for this task with a category in {@code ids}. */
  private static Condition intersects(List<Long> ids) {
    return DSL.exists(
        DSL.selectOne()
            .from(TASK_CATEGORIES)
            .where(TASK_CATEGORIES.TASK_ID.eq(TASKS.ID))
            .and(TASK_CATEGORIES.CATEGORY_ID.in(ids)));
  }

  /** Task has every category in {@code ids} (AND of per-id EXISTS). */
  private static Condition hasAll(List<Long> ids) {
    List<Condition> parts = new ArrayList<>();
    for (Long id : ids) {
      parts.add(intersects(List.of(id)));
    }
    return DSL.and(parts);
  }

  private static Field<Integer> categoryCount() {
    return DSL.field(
        DSL.selectCount().from(TASK_CATEGORIES).where(TASK_CATEGORIES.TASK_ID.eq(TASKS.ID)));
  }

  private static Condition searchCond(Cmp cmp, JsonNode v) {
    return switch (cmp) {
      // websearch_to_tsquery accepts user-facing syntax (quoted phrases, OR,
      // leading -) and never errors on malformed input. The query text is a bind
      // value ({1}); the regconfig and operator are static SQL (hard rule 4).
      case MATCHES ->
          DSL.condition(
              "{0} @@ websearch_to_tsquery('english', {1})", TASKS.SEARCH_VEC, DSL.val(reqText(v)));
      default -> throw unsupported(cmp);
    };
  }

  private static Condition statusCond(Cmp cmp, JsonNode v) {
    return switch (cmp) {
      case EQ -> TASKS.STATUS.eq(status(v));
      case NEQ -> TASKS.STATUS.ne(status(v));
      case IN -> TASKS.STATUS.in(statusList(v));
      case NOT_IN -> TASKS.STATUS.notIn(statusList(v));
      default -> throw unsupported(cmp);
    };
  }

  private static Condition longCond(TableField<TasksRecord, Long> f, Cmp cmp, JsonNode v) {
    return switch (cmp) {
      case EQ -> f.eq(reqLong(v));
      case NEQ -> f.ne(reqLong(v));
      case IN -> f.in(longList(v));
      case NOT_IN -> f.notIn(longList(v));
      case IS_NULL -> f.isNull();
      case NOT_NULL -> f.isNotNull();
      default -> throw unsupported(cmp);
    };
  }

  private static Condition shortCond(TableField<TasksRecord, Short> f, Cmp cmp, JsonNode v) {
    return switch (cmp) {
      case EQ -> f.eq(reqShort(v));
      case NEQ -> f.ne(reqShort(v));
      case GTE -> f.ge(reqShort(v));
      case LTE -> f.le(reqShort(v));
      case IN -> f.in(shortList(v));
      default -> throw unsupported(cmp);
    };
  }

  private static Condition intCond(TableField<TasksRecord, Integer> f, Cmp cmp, JsonNode v) {
    return switch (cmp) {
      case LTE -> f.le(reqInt(v));
      case GTE -> f.ge(reqInt(v));
      case IS_NULL -> f.isNull();
      default -> throw unsupported(cmp);
    };
  }

  private static Condition textCond(TableField<TasksRecord, String> f, Cmp cmp, JsonNode v) {
    return switch (cmp) {
      case CONTAINS -> f.containsIgnoreCase(reqText(v)); // jOOQ escapes %, _, \
      case EQ -> f.eq(reqText(v));
      case IS_NULL -> f.isNull();
      default -> throw unsupported(cmp);
    };
  }

  private static Condition timestampCond(
      TableField<TasksRecord, OffsetDateTime> f, Cmp cmp, JsonNode v) {
    return switch (cmp) {
      case BEFORE -> f.lt(reqInstant(v));
      case AFTER -> f.gt(reqInstant(v));
      case BETWEEN -> {
        OffsetDateTime[] pair = reqInstantPair(v);
        yield f.between(pair[0], pair[1]);
      }
      case IS_NULL -> f.isNull();
      case NOT_NULL -> f.isNotNull();
      case WITHIN_DAYS -> f.isNotNull().and(f.le(OffsetDateTime.now().plusDays(reqInt(v))));
      case OVERDUE -> f.isNotNull().and(f.lt(OffsetDateTime.now()));
      default -> throw unsupported(cmp);
    };
  }

  // --- value coercion (each throws 400 on a bad shape) -------------------------

  private static JsonNode req(JsonNode v) {
    if (v == null || v.isNull()) {
      throw new FilterValidationException("Comparator requires a value");
    }
    return v;
  }

  private static String reqText(JsonNode v) {
    req(v);
    if (!v.isTextual()) throw new FilterValidationException("Expected a string value");
    return v.asText();
  }

  private static long reqLong(JsonNode v) {
    req(v);
    if (!v.isIntegralNumber()) throw new FilterValidationException("Expected an integer value");
    return v.asLong();
  }

  private static int reqInt(JsonNode v) {
    return Math.toIntExact(reqLong(v));
  }

  private static short reqShort(JsonNode v) {
    long l = reqLong(v);
    if (l < Short.MIN_VALUE || l > Short.MAX_VALUE) {
      throw new FilterValidationException("Value out of range: " + l);
    }
    return (short) l;
  }

  private static OffsetDateTime reqInstant(JsonNode v) {
    String s = reqText(v);
    try {
      return OffsetDateTime.parse(s);
    } catch (RuntimeException e) {
      throw new FilterValidationException("Expected an ISO-8601 timestamp: " + s);
    }
  }

  private static OffsetDateTime[] reqInstantPair(JsonNode v) {
    JsonNode arr = reqArray(v);
    if (arr.size() != 2) {
      throw new FilterValidationException("'between' requires exactly two timestamps");
    }
    return new OffsetDateTime[] {reqInstant(arr.get(0)), reqInstant(arr.get(1))};
  }

  private static JsonNode reqArray(JsonNode v) {
    req(v);
    if (!v.isArray() || v.isEmpty()) {
      throw new FilterValidationException("Expected a non-empty array");
    }
    return v;
  }

  private static List<Long> longList(JsonNode v) {
    List<Long> out = new ArrayList<>();
    for (JsonNode n : reqArray(v)) out.add(reqLong(n));
    return out;
  }

  private static List<Short> shortList(JsonNode v) {
    List<Short> out = new ArrayList<>();
    for (JsonNode n : reqArray(v)) out.add(reqShort(n));
    return out;
  }

  private static app.todo.db.enums.TaskStatus status(JsonNode v) {
    String s = reqText(v);
    try {
      return app.todo.db.enums.TaskStatus.valueOf(s);
    } catch (IllegalArgumentException e) {
      throw new FilterValidationException("Invalid status: " + s);
    }
  }

  private static List<app.todo.db.enums.TaskStatus> statusList(JsonNode v) {
    List<app.todo.db.enums.TaskStatus> out = new ArrayList<>();
    for (JsonNode n : reqArray(v)) out.add(status(n));
    return out;
  }

  private static FilterValidationException unsupported(Cmp cmp) {
    // Should be unreachable: the parser rejects comparators not allowed on a field.
    return new FilterValidationException("Comparator not supported here: " + cmp.wire());
  }
}
