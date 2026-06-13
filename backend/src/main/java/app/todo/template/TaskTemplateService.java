package app.todo.template;

import static app.todo.db.Tables.TASK_TEMPLATES;

import app.todo.api.model.TaskTemplate;
import app.todo.api.model.TaskTemplateInput;
import app.todo.common.NotFoundException;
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

  public TaskTemplate create(TaskTemplateInput in) {
    TaskTemplatesRecord r = dsl.newRecord(TASK_TEMPLATES);
    r.setUserId(DEV_USER_ID);
    applyInput(r, in);
    r.store(); // UNIQUE(user_id, label) violation -> 409
    r.refresh();
    return toDto(r);
  }

  public TaskTemplate update(long id, TaskTemplateInput in) {
    TaskTemplatesRecord r =
        dsl.selectFrom(TASK_TEMPLATES)
            .where(TASK_TEMPLATES.ID.eq(id))
            .and(TASK_TEMPLATES.USER_ID.eq(DEV_USER_ID))
            .fetchOne();
    if (r == null) {
      throw new NotFoundException("Template " + id + " not found");
    }
    applyInput(r, in);
    r.update();
    r.refresh();
    return toDto(r);
  }

  public void delete(long id) {
    int n =
        dsl.deleteFrom(TASK_TEMPLATES)
            .where(TASK_TEMPLATES.ID.eq(id))
            .and(TASK_TEMPLATES.USER_ID.eq(DEV_USER_ID))
            .execute();
    if (n == 0) {
      throw new NotFoundException("Template " + id + " not found");
    }
  }

  private static void applyInput(TaskTemplatesRecord r, TaskTemplateInput in) {
    r.setLabel(in.getLabel());
    r.setDueOffsetDays(in.getDueOffsetDays());
    r.setDefaultPriority(in.getDefaultPriority() != null ? in.getDefaultPriority().shortValue() : null);
    r.setCategoryId(in.getCategoryId());
    r.setProjectId(in.getProjectId());
    r.setPosition(in.getPosition() != null ? in.getPosition() : 0);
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
