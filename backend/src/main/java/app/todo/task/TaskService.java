package app.todo.task;

import static app.todo.db.Tables.TASKS;

import app.todo.api.model.Task;
import app.todo.api.model.TaskStatus;
import app.todo.db.tables.records.TasksRecord;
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
