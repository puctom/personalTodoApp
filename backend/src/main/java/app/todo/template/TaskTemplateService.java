package app.todo.template;

import static app.todo.db.Tables.TASK_TEMPLATES;

import app.todo.api.model.TaskTemplate;
import app.todo.db.tables.records.TaskTemplatesRecord;
import java.util.List;
import org.jooq.DSLContext;
import org.springframework.stereotype.Service;

@Service
public class TaskTemplateService {

  private static final long DEV_USER_ID = 1L;

  private final DSLContext dsl;

  public TaskTemplateService(DSLContext dsl) {
    this.dsl = dsl;
  }

  public List<TaskTemplate> list() {
    return dsl
        .selectFrom(TASK_TEMPLATES)
        .where(TASK_TEMPLATES.USER_ID.eq(DEV_USER_ID))
        .orderBy(TASK_TEMPLATES.POSITION.asc())
        .fetch()
        .map(TaskTemplateService::toDto);
  }

  private static TaskTemplate toDto(TaskTemplatesRecord r) {
    return new TaskTemplate()
        .id(r.getId())
        .label(r.getLabel())
        .dueOffsetDays(r.getDueOffsetDays())
        .defaultPriority(r.getDefaultPriority() != null ? r.getDefaultPriority().intValue() : null)
        .categoryId(r.getCategoryId())
        .projectId(r.getProjectId())
        .position(r.getPosition());
  }
}
