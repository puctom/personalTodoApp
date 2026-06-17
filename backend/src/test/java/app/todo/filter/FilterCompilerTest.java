package app.todo.filter;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.jooq.Condition;
import org.jooq.DSLContext;
import org.jooq.SQLDialect;
import org.jooq.impl.DSL;
import org.junit.jupiter.api.Test;

/**
 * Densest suite in the project (ADR-0008): per-comparator SQL rendering,
 * nesting/negation, and validation rejections — all without a database. JSON
 * uses single quotes for readability and is converted before parsing.
 */
class FilterCompilerTest {

  private static final ObjectMapper OM = new ObjectMapper();
  private static final DSLContext CTX = DSL.using(SQLDialect.POSTGRES);

  private static String sql(String json) throws Exception {
    JsonNode ast = OM.readTree(json.replace('\'', '"'));
    Condition condition = FilterCompiler.compile(FilterParser.parse(ast));
    return CTX.renderInlined(condition).toLowerCase();
  }

  // --- rendering ---------------------------------------------------------------

  @Test
  void statusNotIn() throws Exception {
    String sql = sql("{'field':'status','cmp':'not_in','value':['DONE','CANCELLED']}");
    assertThat(sql).contains("status").contains("not in").contains("done").contains("cancelled");
  }

  @Test
  void priorityGte() throws Exception {
    assertThat(sql("{'field':'priority','cmp':'gte','value':2}")).contains("priority").contains(">=");
  }

  @Test
  void categoryIsEmpty() throws Exception {
    String sql = sql("{'field':'category','cmp':'is_null'}");
    assertThat(sql).contains("task_categories").contains("count").contains("= 0");
  }

  @Test
  void categoryHasAllRendersExists() throws Exception {
    String sql = sql("{'field':'category','cmp':'has_all','value':[1,2]}");
    assertThat(sql).contains("exists").contains("task_categories");
  }

  @Test
  void categoryHasAnyRendersInClause() throws Exception {
    String sql = sql("{'field':'category','cmp':'has_any','value':[1,2]}");
    assertThat(sql).contains("exists").contains("in (1, 2)");
  }

  @Test
  void titleContainsRendersLike() throws Exception {
    String sql = sql("{'field':'title','cmp':'contains','value':'report'}");
    assertThat(sql).contains("like").contains("report");
  }

  @Test
  void dueWithinDays() throws Exception {
    String sql = sql("{'field':'due_time','cmp':'within_days','value':7}");
    assertThat(sql).contains("due_time").contains("is not null").contains("<=");
  }

  @Test
  void overdue() throws Exception {
    String sql = sql("{'field':'due_time','cmp':'overdue'}");
    assertThat(sql).contains("due_time").contains("is not null").contains("<");
  }

  @Test
  void completedBetween() throws Exception {
    String sql =
        sql(
            "{'field':'completed_at','cmp':'between',"
                + "'value':['2026-01-01T00:00:00Z','2026-12-31T00:00:00Z']}");
    assertThat(sql).contains("completed_at").contains("between");
  }

  @Test
  void searchMatchesRendersTsquery() throws Exception {
    String sql = sql("{'field':'search','cmp':'matches','value':'report'}");
    assertThat(sql).contains("@@").contains("websearch_to_tsquery").contains("report");
  }

  @Test
  void andOrNotNesting() throws Exception {
    String sql =
        sql(
            "{'op':'and','children':["
                + "{'op':'or','children':["
                + "{'field':'priority','cmp':'gte','value':2},"
                + "{'field':'due_time','cmp':'overdue'}]},"
                + "{'op':'not','child':{'field':'status','cmp':'eq','value':'DONE'}}]}");
    assertThat(sql).contains(" and ").contains(" or ").contains("not");
  }

  // --- validation -------------------------------------------------------------

  @Test
  void rejectsUnknownField() {
    assertThatThrownBy(() -> sql("{'field':'nope','cmp':'eq','value':1}"))
        .isInstanceOf(FilterValidationException.class);
  }

  @Test
  void rejectsComparatorNotAllowedOnField() {
    assertThatThrownBy(() -> sql("{'field':'status','cmp':'contains','value':'x'}"))
        .isInstanceOf(FilterValidationException.class);
  }

  @Test
  void rejectsTypeMismatch() {
    assertThatThrownBy(() -> sql("{'field':'priority','cmp':'eq','value':'high'}"))
        .isInstanceOf(FilterValidationException.class);
  }

  @Test
  void rejectsBetweenWithoutTwoValues() {
    assertThatThrownBy(
            () -> sql("{'field':'due_time','cmp':'between','value':['2026-01-01T00:00:00Z']}"))
        .isInstanceOf(FilterValidationException.class);
  }

  @Test
  void rejectsEmptyAndChildren() {
    assertThatThrownBy(() -> sql("{'op':'and','children':[]}"))
        .isInstanceOf(FilterValidationException.class);
  }

  @Test
  void rejectsTooDeepNesting() {
    String json = "{'field':'status','cmp':'eq','value':'DONE'}";
    for (int i = 0; i < 11; i++) {
      json = "{'op':'not','child':" + json + "}";
    }
    final String deep = json;
    assertThatThrownBy(() -> sql(deep)).isInstanceOf(FilterValidationException.class);
  }
}
