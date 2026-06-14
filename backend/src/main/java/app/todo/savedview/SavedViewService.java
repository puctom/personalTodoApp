package app.todo.savedview;

import static app.todo.db.Tables.SAVED_VIEWS;

import app.todo.api.model.SavedView;
import app.todo.api.model.SavedViewInput;
import app.todo.auth.CurrentUser;
import app.todo.common.NotFoundException;
import app.todo.db.tables.records.SavedViewsRecord;
import app.todo.filter.FilterParser;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.jooq.DSLContext;
import org.jooq.JSONB;
import org.springframework.stereotype.Service;

@Service
public class SavedViewService {

  private static final TypeReference<Map<String, Object>> MAP = new TypeReference<>() {};

  private final DSLContext dsl;
  private final ObjectMapper om;
  private final CurrentUser currentUser;

  public SavedViewService(DSLContext dsl, ObjectMapper om, CurrentUser currentUser) {
    this.dsl = dsl;
    this.om = om;
    this.currentUser = currentUser;
  }

  public List<SavedView> list() {
    return dsl
        .selectFrom(SAVED_VIEWS)
        .where(SAVED_VIEWS.USER_ID.eq(currentUser.id()))
        .orderBy(SAVED_VIEWS.POSITION.asc(), SAVED_VIEWS.ID.asc())
        .fetch()
        .map(this::toDto);
  }

  public SavedView create(SavedViewInput in) {
    validateFilter(in.getFilter());
    SavedViewsRecord r = dsl.newRecord(SAVED_VIEWS);
    r.setUserId(currentUser.id());
    applyInput(r, in);
    r.setUpdatedAt(OffsetDateTime.now());
    r.store(); // UNIQUE(user_id, name) -> 409
    r.refresh();
    return toDto(r);
  }

  public SavedView update(long id, SavedViewInput in) {
    validateFilter(in.getFilter());
    SavedViewsRecord r =
        dsl.selectFrom(SAVED_VIEWS)
            .where(SAVED_VIEWS.ID.eq(id))
            .and(SAVED_VIEWS.USER_ID.eq(currentUser.id()))
            .fetchOne();
    if (r == null) {
      throw new NotFoundException("Saved view " + id + " not found");
    }
    applyInput(r, in);
    r.setUpdatedAt(OffsetDateTime.now());
    r.update();
    r.refresh();
    return toDto(r);
  }

  public void delete(long id) {
    int n =
        dsl.deleteFrom(SAVED_VIEWS)
            .where(SAVED_VIEWS.ID.eq(id))
            .and(SAVED_VIEWS.USER_ID.eq(currentUser.id()))
            .execute();
    if (n == 0) {
      throw new NotFoundException("Saved view " + id + " not found");
    }
  }

  /** Reject an invalid filter AST before persisting it (throws 400). */
  private void validateFilter(Map<String, Object> filter) {
    if (filter != null) {
      FilterParser.parse(om.convertValue(filter, JsonNode.class));
    }
  }

  private void applyInput(SavedViewsRecord r, SavedViewInput in) {
    r.setName(in.getName());
    r.setFilterAst(toJsonb(in.getFilter(), "null"));
    r.setLayout(toJsonb(in.getLayout(), "{}"));
    r.setOnHomepage(in.getOnHomepage() != null ? in.getOnHomepage() : false);
    r.setPosition(in.getPosition() != null ? in.getPosition() : 0);
  }

  private JSONB toJsonb(Map<String, Object> value, String whenNull) {
    try {
      return JSONB.valueOf(value != null ? om.writeValueAsString(value) : whenNull);
    } catch (Exception e) {
      throw new IllegalStateException("Could not serialize JSON", e);
    }
  }

  private Map<String, Object> fromJsonb(JSONB jsonb) {
    if (jsonb == null) return null;
    try {
      return om.readValue(jsonb.data(), MAP); // "null" -> null, "{}" -> empty map
    } catch (Exception e) {
      throw new IllegalStateException("Could not read stored JSON", e);
    }
  }

  private SavedView toDto(SavedViewsRecord r) {
    return new SavedView()
        .id(r.getId())
        .name(r.getName())
        .filter(fromJsonb(r.getFilterAst()))
        .layout(fromJsonb(r.getLayout()))
        .onHomepage(r.getOnHomepage())
        .position(r.getPosition());
  }
}
