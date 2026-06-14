package app.todo.filter;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;

/**
 * Parses + structurally validates the JSON filter AST (ADR-0008): unknown
 * field/comparator, comparator-not-allowed-on-field, malformed boolean nodes,
 * depth > 10, nodes > 100 → {@link FilterValidationException} (HTTP 400). Value
 * shapes are validated at compile time by {@link FilterCompiler}.
 */
public final class FilterParser {

  private static final int MAX_DEPTH = 10;
  private static final int MAX_NODES = 100;

  private int nodeCount = 0;

  private FilterParser() {}

  public static FilterNode parse(JsonNode root) {
    return new FilterParser().parseNode(root, 1);
  }

  private FilterNode parseNode(JsonNode node, int depth) {
    if (depth > MAX_DEPTH) {
      throw new FilterValidationException("Filter nesting too deep (max " + MAX_DEPTH + ")");
    }
    if (++nodeCount > MAX_NODES) {
      throw new FilterValidationException("Filter has too many nodes (max " + MAX_NODES + ")");
    }
    if (node == null || !node.isObject()) {
      throw new FilterValidationException("Each filter node must be an object");
    }
    if (node.has("op")) return parseBool(node, depth);
    if (node.has("field")) return parseCond(node);
    throw new FilterValidationException("Filter node must have 'op' or 'field'");
  }

  private FilterNode parseBool(JsonNode node, int depth) {
    String op = node.get("op").asText();
    switch (op) {
      case "and", "or" -> {
        JsonNode children = node.get("children");
        if (children == null || !children.isArray() || children.isEmpty()) {
          throw new FilterValidationException("'" + op + "' requires a non-empty 'children' array");
        }
        List<FilterNode> parsed = new ArrayList<>();
        for (JsonNode child : children) {
          parsed.add(parseNode(child, depth + 1));
        }
        FilterNode.BoolOp boolOp = op.equals("and") ? FilterNode.BoolOp.AND : FilterNode.BoolOp.OR;
        return new FilterNode.Bool(boolOp, parsed);
      }
      case "not" -> {
        JsonNode child = node.get("child");
        if (child == null) {
          throw new FilterValidationException("'not' requires a 'child'");
        }
        return new FilterNode.Bool(FilterNode.BoolOp.NOT, List.of(parseNode(child, depth + 1)));
      }
      default -> throw new FilterValidationException("Unknown boolean op: " + op);
    }
  }

  private FilterNode parseCond(JsonNode node) {
    Field field = Field.fromWire(node.get("field").asText());
    JsonNode cmpNode = node.get("cmp");
    if (cmpNode == null) {
      throw new FilterValidationException("Condition on '" + field.wire() + "' requires 'cmp'");
    }
    Cmp cmp = Cmp.fromWire(cmpNode.asText());
    if (!field.allows(cmp)) {
      throw new FilterValidationException(
          "Comparator '" + cmp.wire() + "' not allowed on field '" + field.wire() + "'");
    }
    return new FilterNode.Cond(field, cmp, node.get("value"));
  }
}
