package app.todo.task;

import static app.todo.db.Tables.TASKS;
import static app.todo.db.Tables.TASK_TEMPLATES;

import app.todo.api.model.Task;
import app.todo.api.model.TaskInput;
import app.todo.api.model.TaskStatus;
import app.todo.common.NotFoundException;
import app.todo.db.tables.records.TaskTemplatesRecord;
import app.todo.db.tables.records.TasksRecord;
import java.time.OffsetDateTime;
import java.util.List;
import org.jooq.DSLContext;
import org.springframework.stereotype.Service;

@Service
public class TaskService {

  // Single point where tenancy + soft-delete scoping is conjoined (hard rule 5).
  // The user id is hardcoded until auth lands (Phase 4, ADR-0005).
  private static final long DEV_USER_ID = 1L;

  private final DSLContext dsl;

  public TaskService(DSLContext dsl) {
    this.dsl = dsl;
  }

  public List<Task> listActiveTasks() {
    return dsl
        .selectFrom(TASKS)
        .where(TASKS.USER_ID.eq(DEV_USER_ID))
        .and(TASKS.DELETED_AT.isNull())
        .orderBy(TASKS.DUE_TIME.asc().nullsLast(), TASKS.ID.asc())
        .fetch()
        .map(TaskService::toDto);
  }

  public Task create(TaskInput in) {
    OffsetDateTime now = OffsetDateTime.now();
    TasksRecord r = dsl.newRecord(TASKS);
    r.setUserId(DEV_USER_ID);
    applyInput(r, in);
    r.setUpdatedAt(now);
    r.setCompletedAt(in.getStatus() == TaskStatus.DONE ? now : null);
    r.store();
    r.refresh(); // pull DB defaults (created_at, etc.)
    return toDto(r);
  }

  public Task update(long id, TaskInput in) {
    TasksRecord r =
        dsl.selectFrom(TASKS)
            .where(TASKS.ID.eq(id))
            .and(TASKS.USER_ID.eq(DEV_USER_ID))
            .and(TASKS.DELETED_AT.isNull())
            .fetchOne();
    if (r == null) {
      throw new NotFoundException("Task " + id + " not found");
    }
    boolean wasDone = r.getStatus() == app.todo.db.enums.TaskStatus.DONE;
    OffsetDateTime now = OffsetDateTime.now();
    applyInput(r, in);
    r.setUpdatedAt(now);
    if (in.getStatus() == TaskStatus.DONE) {
      if (!wasDone) {
        r.setCompletedAt(now); // newly completed; keep prior timestamp otherwise
      }
    } else {
      r.setCompletedAt(null);
    }
    r.update();
    r.refresh();
    return toDto(r);
  }

  public void softDelete(long id) {
    OffsetDateTime now = OffsetDateTime.now();
    int n =
        dsl.update(TASKS)
            .set(TASKS.DELETED_AT, now)
            .set(TASKS.UPDATED_AT, now)
            .where(TASKS.ID.eq(id))
            .and(TASKS.USER_ID.eq(DEV_USER_ID))
            .and(TASKS.DELETED_AT.isNull())
            .execute();
    if (n == 0) {
      throw new NotFoundException("Task " + id + " not found");
    }
  }

  public Task quickAdd(long templateId, String title) {
    TaskTemplatesRecord t =
        dsl.selectFrom(TASK_TEMPLATES)
            .where(TASK_TEMPLATES.ID.eq(templateId))
            .and(TASK_TEMPLATES.USER_ID.eq(DEV_USER_ID))
            .fetchOne();
    if (t == null) {
      throw new NotFoundException("Template " + templateId + " not found");
    }
    OffsetDateTime now = OffsetDateTime.now();
    TasksRecord r = dsl.newRecord(TASKS);
    r.setUserId(DEV_USER_ID);
    r.setTitle(title);
    r.setStatus(app.todo.db.enums.TaskStatus.INBOX);
    r.setPriority(t.getDefaultPriority() != null ? t.getDefaultPriority() : (short) 1);
    if (t.getDueOffsetDays() != null) {
      r.setDueTime(now.plusDays(t.getDueOffsetDays()));
    }
    r.setCategoryId(t.getCategoryId());
    r.setProjectId(t.getProjectId());
    r.setUpdatedAt(now);
    r.store();
    r.refresh();
    return toDto(r);
  }

  private static void applyInput(TasksRecord r, TaskInput in) {
    r.setTitle(in.getTitle());
    r.setDescriptionMd(in.getDescriptionMd() != null ? in.getDescriptionMd() : "");
    r.setLocation(in.getLocation());
    r.setStatus(app.todo.db.enums.TaskStatus.valueOf(in.getStatus().name()));
    r.setPriority(in.getPriority().shortValue());
    r.setDueTime(in.getDueTime());
    r.setEstimateMinutes(in.getEstimateMinutes());
    r.setCategoryId(in.getCategoryId());
    r.setProjectId(in.getProjectId());
  }

  private static Task toDto(TasksRecord r) {
    return new Task()
        .id(r.getId())
        .categoryId(r.getCategoryId())
        .projectId(r.getProjectId())
        .title(r.getTitle())
        .descriptionMd(r.getDescriptionMd())
        .location(r.getLocation())
        .status(TaskStatus.fromValue(r.getStatus().getLiteral()))
        .priority(r.getPriority().intValue())
        .dueTime(r.getDueTime())
        .estimateMinutes(r.getEstimateMinutes())
        .createdAt(r.getCreatedAt())
        .updatedAt(r.getUpdatedAt())
        .completedAt(r.getCompletedAt());
  }
}
