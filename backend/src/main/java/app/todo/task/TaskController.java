package app.todo.task;

import app.todo.api.TasksApi;
import app.todo.api.model.Task;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** Implements the generated contract interface (ADR-0003). */
@RestController
public class TaskController implements TasksApi {

  private final TaskService taskService;

  public TaskController(TaskService taskService) {
    this.taskService = taskService;
  }

  @Override
  public ResponseEntity<List<Task>> listTasks() {
    return ResponseEntity.ok(taskService.listActiveTasks());
  }
}
