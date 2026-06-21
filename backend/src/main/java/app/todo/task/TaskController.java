package app.todo.task;

import app.todo.api.TasksApi;
import app.todo.api.model.ImportResult;
import app.todo.api.model.Task;
import app.todo.api.model.TaskExport;
import app.todo.api.model.TaskInput;
import app.todo.api.model.TaskLinkInput;
import app.todo.api.model.TaskQuery;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** Implements the generated contract interface (ADR-0003). */
@RestController
public class TaskController implements TasksApi {

  private final TaskService taskService;
  private final TaskLinkService taskLinkService;
  private final TaskTransferService taskTransferService;
  private final ObjectMapper objectMapper;

  public TaskController(
      TaskService taskService,
      TaskLinkService taskLinkService,
      TaskTransferService taskTransferService,
      ObjectMapper objectMapper) {
    this.taskService = taskService;
    this.taskLinkService = taskLinkService;
    this.taskTransferService = taskTransferService;
    this.objectMapper = objectMapper;
  }

  @Override
  public ResponseEntity<List<Task>> listTasks() {
    return ResponseEntity.ok(taskService.listActiveTasks());
  }

  @Override
  public ResponseEntity<List<Task>> queryTasks(TaskQuery taskQuery) {
    JsonNode filter =
        taskQuery.getFilter() == null
            ? null
            : objectMapper.convertValue(taskQuery.getFilter(), JsonNode.class);
    return ResponseEntity.ok(taskService.query(filter));
  }

  @Override
  public ResponseEntity<Task> createTask(TaskInput taskInput) {
    return ResponseEntity.status(HttpStatus.CREATED).body(taskService.create(taskInput));
  }

  @Override
  public ResponseEntity<Task> updateTask(Long id, TaskInput taskInput) {
    return ResponseEntity.ok(taskService.update(id, taskInput));
  }

  @Override
  public ResponseEntity<Void> deleteTask(Long id) {
    taskService.softDelete(id);
    return ResponseEntity.noContent().build();
  }

  @Override
  public ResponseEntity<TaskExport> exportTasks() {
    return ResponseEntity.ok(taskTransferService.export());
  }

  @Override
  public ResponseEntity<ImportResult> importTasks(TaskExport taskExport) {
    return ResponseEntity.ok(taskTransferService.importBundle(taskExport));
  }

  @Override
  public ResponseEntity<List<Task>> listTaskLinks(Long id) {
    return ResponseEntity.ok(taskLinkService.list(id));
  }

  @Override
  public ResponseEntity<Task> createTaskLink(Long id, TaskLinkInput taskLinkInput) {
    Task other = taskLinkService.link(id, taskLinkInput.getOtherTaskId());
    return ResponseEntity.status(HttpStatus.CREATED).body(other);
  }

  @Override
  public ResponseEntity<Void> deleteTaskLink(Long id, Long otherId) {
    taskLinkService.unlink(id, otherId);
    return ResponseEntity.noContent().build();
  }
}
