package app.todo.category;

import static app.todo.db.Tables.CATEGORIES;

import app.todo.api.model.Category;
import app.todo.auth.CurrentUser;
import app.todo.common.NotFoundException;
import app.todo.db.tables.records.CategoriesRecord;
import java.util.List;
import org.jooq.DSLContext;
import org.springframework.stereotype.Service;

@Service
public class CategoryService {

  private final DSLContext dsl;
  private final CurrentUser currentUser;

  public CategoryService(DSLContext dsl, CurrentUser currentUser) {
    this.dsl = dsl;
    this.currentUser = currentUser;
  }

  public List<Category> list() {
    return dsl
        .selectFrom(CATEGORIES)
        .where(CATEGORIES.USER_ID.eq(currentUser.id()))
        .orderBy(CATEGORIES.NAME.asc())
        .fetch()
        .map(CategoryService::toDto);
  }

  public Category create(String name) {
    CategoriesRecord r = dsl.newRecord(CATEGORIES);
    r.setUserId(currentUser.id());
    r.setName(name);
    r.store(); // UNIQUE(user_id, name) violation -> DataIntegrityViolationException -> 409
    r.refresh();
    return toDto(r);
  }

  public Category update(long id, String name) {
    CategoriesRecord r =
        dsl.selectFrom(CATEGORIES)
            .where(CATEGORIES.ID.eq(id))
            .and(CATEGORIES.USER_ID.eq(currentUser.id()))
            .fetchOne();
    if (r == null) {
      throw new NotFoundException("Category " + id + " not found");
    }
    r.setName(name);
    r.update(); // UNIQUE(user_id, name) violation -> 409
    r.refresh();
    return toDto(r);
  }

  /** Hard delete; ON DELETE CASCADE on the link tables de-assigns it from tasks/projects. */
  public void delete(long id) {
    int n =
        dsl.deleteFrom(CATEGORIES)
            .where(CATEGORIES.ID.eq(id))
            .and(CATEGORIES.USER_ID.eq(currentUser.id()))
            .execute();
    if (n == 0) {
      throw new NotFoundException("Category " + id + " not found");
    }
  }

  private static Category toDto(CategoriesRecord r) {
    return new Category().id(r.getId()).name(r.getName());
  }
}
