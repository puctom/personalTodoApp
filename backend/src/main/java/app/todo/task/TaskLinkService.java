package app.todo.task;

import static app.todo.db.Tables.TASKS;
import static app.todo.db.Tables.TASK_LINKS;

import app.todo.api.model.Task;
import app.todo.auth.CurrentUser;
import app.todo.common.BadRequestException;
import app.todo.common.NotFoundException;
import app.todo.db.tables.records.TasksRecord;
import java.util.List;
import org.jooq.DSLContext;
import org.springframework.stereotype.Service;

/**
 * Symmetric "relates-to" links between two of the user's tasks (ADR-0007). A link
 * is a single {@code task_links} row with {@code from_task_id < to_task_id}; the
 * relation is order-independent. Every access is scoped to the authenticated user.
 */
@Service
public class TaskLinkService {

  private final DSLContext dsl;
  private final CurrentUser currentUser;
  private final TaskService taskService;

  public TaskLinkService(DSLContext dsl, CurrentUser currentUser, TaskService taskService) {
    this.dsl = dsl;
    this.currentUser = currentUser;
    this.taskService = taskService;
  }

  /** The user's active tasks linked to {@code taskId}. */
  public List<Task> list(long taskId) {
    requireOwnedTask(taskId);
    return taskService.toDtos(
        dsl.selectFrom(TASKS)
            .where(TASKS.USER_ID.eq(currentUser.id()))
            .and(TASKS.DELETED_AT.isNull())
            .and(
                TASKS.ID.in(
                    dsl.select(TASK_LINKS.TO_TASK_ID)
                        .from(TASK_LINKS)
                        .where(TASK_LINKS.FROM_TASK_ID.eq(taskId))
                        .union(
                            dsl.select(TASK_LINKS.FROM_TASK_ID)
                                .from(TASK_LINKS)
                                .where(TASK_LINKS.TO_TASK_ID.eq(taskId)))))
            .orderBy(TASKS.DUE_TIME.asc().nullsLast(), TASKS.ID.asc())
            .fetch());
  }

  /** Links {@code taskId} to {@code otherTaskId}; returns the other task. */
  public Task link(long taskId, long otherTaskId) {
    if (taskId == otherTaskId) {
      throw new BadRequestException("A task cannot be linked to itself");
    }
    requireOwnedTask(taskId);
    TasksRecord other = requireOwnedTask(otherTaskId);
    long from = Math.min(taskId, otherTaskId);
    long to = Math.max(taskId, otherTaskId);
    dsl.insertInto(TASK_LINKS, TASK_LINKS.FROM_TASK_ID, TASK_LINKS.TO_TASK_ID)
        .values(from, to)
        .execute(); // duplicate PK -> DataIntegrityViolationException -> 409
    return taskService.toDtos(List.of(other)).get(0);
  }

  public void unlink(long taskId, long otherTaskId) {
    requireOwnedTask(taskId);
    long from = Math.min(taskId, otherTaskId);
    long to = Math.max(taskId, otherTaskId);
    int n =
        dsl.deleteFrom(TASK_LINKS)
            .where(TASK_LINKS.FROM_TASK_ID.eq(from))
            .and(TASK_LINKS.TO_TASK_ID.eq(to))
            .execute();
    if (n == 0) {
      throw new NotFoundException("Link between " + taskId + " and " + otherTaskId + " not found");
    }
  }

  /** Loads a task record scoped to the current user, or 404s. */
  private TasksRecord requireOwnedTask(long id) {
    TasksRecord r =
        dsl.selectFrom(TASKS)
            .where(TASKS.ID.eq(id))
            .and(TASKS.USER_ID.eq(currentUser.id()))
            .and(TASKS.DELETED_AT.isNull())
            .fetchOne();
    if (r == null) {
      throw new NotFoundException("Task " + id + " not found");
    }
    return r;
  }
}
