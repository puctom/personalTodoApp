package app.todo.filter;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;

/** Parsed, validated filter AST (ADR-0008). */
public sealed interface FilterNode permits FilterNode.Bool, FilterNode.Cond {

  enum BoolOp {
    AND,
    OR,
    NOT
  }

  /** and/or hold 1..N children; not holds exactly one. */
  record Bool(BoolOp op, List<FilterNode> children) implements FilterNode {}

  /** A leaf condition; value stays a raw JsonNode, coerced per field at compile. */
  record Cond(Field field, Cmp cmp, JsonNode value) implements FilterNode {}
}
