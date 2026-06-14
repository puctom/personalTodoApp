package app.todo.project;

import static app.todo.db.Tables.PROJECTS;

import app.todo.api.model.Project;
import app.todo.auth.CurrentUser;
import app.todo.db.tables.records.ProjectsRecord;
import java.util.List;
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
    return dsl
        .selectFrom(PROJECTS)
        .where(PROJECTS.USER_ID.eq(currentUser.id()))
        .orderBy(PROJECTS.NAME.asc())
        .fetch()
        .map(ProjectService::toDto);
  }

  public Project create(String name, Long categoryId) {
    ProjectsRecord r = dsl.newRecord(PROJECTS);
    r.setUserId(currentUser.id());
    r.setName(name);
    r.setCategoryId(categoryId);
    r.store(); // UNIQUE(user_id, name) violation -> 409
    r.refresh();
    return toDto(r);
  }

  private static Project toDto(ProjectsRecord r) {
    return new Project()
        .id(r.getId())
        .name(r.getName())
        .categoryId(r.getCategoryId())
        .archived(r.getArchived());
  }
}
