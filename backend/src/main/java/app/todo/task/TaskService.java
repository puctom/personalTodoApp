package app.todo.task;

import static app.todo.db.Tables.TASKS;

import app.todo.api.model.Task;
import app.todo.api.model.TaskInput;
import app.todo.api.model.TaskStatus;
import app.todo.auth.CurrentUser;
import app.todo.common.NotFoundException;
import app.todo.db.tables.records.TasksRecord;
import app.todo.filter.FilterCompiler;
import app.todo.filter.FilterParser;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.OffsetDateTime;
import java.util.List;
import org.jooq.Condition;
import org.jooq.DSLContext;
import org.springframework.stereotype.Service;

@Service
public class TaskService {

  // Single point where tenancy + soft-delete scoping is conjoined (hard rule 5),
  // scoped to the authenticated user (ADR-0005).
  private final DSLContext dsl;
  private final CurrentUser currentUser;

  public TaskService(DSLContext dsl, CurrentUser currentUser) {
    this.dsl = dsl;
    this.currentUser = currentUser;
  }

  public List<Task> listActiveTasks() {
    return query(null);
  }

  /**
   * Lists active tasks matching an optional filter AST (ADR-0008). The user +
   * soft-delete scope is conjoined OUTSIDE the compiled filter so a filter can
   * never widen scope.
   */
  public List<Task> query(JsonNode filter) {
    Condition scope = TASKS.USER_ID.eq(currentUser.id()).and(TASKS.DELETED_AT.isNull());
    Condition where =
        (filter == null || filter.isNull())
            ? scope
            : scope.and(FilterCompiler.compile(FilterParser.parse(filter)));
    return dsl
        .selectFrom(TASKS)
        .where(where)
        .orderBy(TASKS.DUE_TIME.asc().nullsLast(), TASKS.ID.asc())
        .fetch()
        .map(TaskService::toDto);
  }

  public Task create(TaskInput in) {
    OffsetDateTime now = OffsetDateTime.now();
    TasksRecord r = dsl.newRecord(TASKS);
    r.setUserId(currentUser.id());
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
            .and(TASKS.USER_ID.eq(currentUser.id()))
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
            .and(TASKS.USER_ID.eq(currentUser.id()))
            .and(TASKS.DELETED_AT.isNull())
            .execute();
    if (n == 0) {
      throw new NotFoundException("Task " + id + " not found");
    }
  }

  private static void applyInput(TasksRecord r, TaskInput in) {
    r.setTitle(in.getTitle());
    r.setDescriptionMd(in.getDescriptionMd() != null ? in.getDescriptionMd() : "");
    r.setLocation(in.getLocation());
    r.setStatus(app.todo.db.enums.TaskStatus.valueOf(in.getStatus().name()));
    r.setPriority(in.getPriority().shortValue());
    r.setDueTime(in.getDueTime());
    r.setScheduledAt(in.getScheduledAt());
    r.setEstimateMinutes(in.getEstimateMinutes());
    r.setCategoryId(in.getCategoryId());
    r.setProjectId(in.getProjectId());
  }

  static Task toDto(TasksRecord r) {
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
        .scheduledAt(r.getScheduledAt())
        .estimateMinutes(r.getEstimateMinutes())
        .createdAt(r.getCreatedAt())
        .updatedAt(r.getUpdatedAt())
        .completedAt(r.getCompletedAt());
  }
}
