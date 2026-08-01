package app.todo.project;

import static app.todo.db.Tables.CATEGORIES;
import static app.todo.db.Tables.PROJECTS;
import static app.todo.db.Tables.PROJECT_CATEGORIES;

import app.todo.api.model.Project;
import app.todo.auth.CurrentUser;
import app.todo.common.NotFoundException;
import app.todo.db.tables.records.ProjectsRecord;
import java.util.List;
import java.util.Map;
import org.jooq.DSLContext;
import org.springframework.stereotype.Service;

@Service
public class ProjectService {

  private final DSLContext dsl;
  private final CurrentUser currentUser;

  public ProjectService(DSLContext dsl, CurrentUser currentUser) {
    this.dsl = dsl;
    this.currentUser = currentUser;
  }

  public List<Project> list() {
    List<ProjectsRecord> records =
        dsl.selectFrom(PROJECTS)
            .where(PROJECTS.USER_ID.eq(currentUser.id()))
            .orderBy(PROJECTS.NAME.asc())
            .fetch();
    if (records.isEmpty()) {
      return List.of();
    }
    Map<Long, List<Long>> impliedByProject =
        dsl.select(PROJECT_CATEGORIES.PROJECT_ID, PROJECT_CATEGORIES.CATEGORY_ID)
            .from(PROJECT_CATEGORIES)
            .where(PROJECT_CATEGORIES.PROJECT_ID.in(records.stream().map(ProjectsRecord::getId).toList()))
            .fetchGroups(PROJECT_CATEGORIES.PROJECT_ID, PROJECT_CATEGORIES.CATEGORY_ID);
    return records.stream()
        .map(r -> toDto(r, impliedByProject.getOrDefault(r.getId(), List.of())))
        .toList();
  }

  public Project create(String name) {
    ProjectsRecord r = dsl.newRecord(PROJECTS);
    r.setUserId(currentUser.id());
    r.setName(name);
    r.store(); // UNIQUE(user_id, name) violation -> 409
    r.refresh();
    return toDto(r, List.of());
  }

  public Project update(long id, String name, Boolean archived) {
    ProjectsRecord r = requireOwned(id);
    r.setName(name);
    if (archived != null) {
      r.setArchived(archived);
    }
    r.update(); // UNIQUE(user_id, name) violation -> 409
    r.refresh();
    return toDtoWithImplied(r);
  }

  /** Hard delete; tasks.project_id ON DELETE SET NULL de-assigns it from tasks. */
  public void delete(long id) {
    int n =
        dsl.deleteFrom(PROJECTS)
            .where(PROJECTS.ID.eq(id))
            .and(PROJECTS.USER_ID.eq(currentUser.id()))
            .execute();
    if (n == 0) {
      throw new NotFoundException("Project " + id + " not found");
    }
  }

  /** Adds a project→category implication (idempotent); returns the updated project. */
  public Project addCategory(long projectId, long categoryId) {
    ProjectsRecord r = requireOwned(projectId);
    requireOwnedCategory(categoryId);
    dsl.insertInto(PROJECT_CATEGORIES, PROJECT_CATEGORIES.PROJECT_ID, PROJECT_CATEGORIES.CATEGORY_ID)
        .values(projectId, categoryId)
        .onConflictDoNothing()
        .execute();
    return toDtoWithImplied(r);
  }

  public void removeCategory(long projectId, long categoryId) {
    requireOwned(projectId);
    int n =
        dsl.deleteFrom(PROJECT_CATEGORIES)
            .where(PROJECT_CATEGORIES.PROJECT_ID.eq(projectId))
            .and(PROJECT_CATEGORIES.CATEGORY_ID.eq(categoryId))
            .execute();
    if (n == 0) {
      throw new NotFoundException(
          "Implication project " + projectId + " -> category " + categoryId + " not found");
    }
  }

  private ProjectsRecord requireOwned(long id) {
    ProjectsRecord r =
        dsl.selectFrom(PROJECTS)
            .where(PROJECTS.ID.eq(id))
            .and(PROJECTS.USER_ID.eq(currentUser.id()))
            .fetchOne();
    if (r == null) {
      throw new NotFoundException("Project " + id + " not found");
    }
    return r;
  }

  private void requireOwnedCategory(long id) {
    boolean exists =
        dsl.fetchExists(
            CATEGORIES.where(CATEGORIES.ID.eq(id).and(CATEGORIES.USER_ID.eq(currentUser.id()))));
    if (!exists) {
      throw new NotFoundException("Category " + id + " not found");
    }
  }

  private Project toDtoWithImplied(ProjectsRecord r) {
    List<Long> implied =
        dsl.select(PROJECT_CATEGORIES.CATEGORY_ID)
            .from(PROJECT_CATEGORIES)
            .where(PROJECT_CATEGORIES.PROJECT_ID.eq(r.getId()))
            .fetch(PROJECT_CATEGORIES.CATEGORY_ID);
    return toDto(r, implied);
  }

  private static Project toDto(ProjectsRecord r, List<Long> categoryIds) {
    return new Project()
        .id(r.getId())
        .name(r.getName())
        .archived(r.getArchived())
        .categoryIds(categoryIds);
  }
}
