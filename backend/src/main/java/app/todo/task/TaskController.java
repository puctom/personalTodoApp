package app.todo.task;

import app.todo.api.TasksApi;
import app.todo.api.model.QuickAddRequest;
import app.todo.api.model.Task;
import app.todo.api.model.TaskInput;
import java.util.List;
import org.springframework.http.HttpStatus;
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
  public ResponseEntity<Task> quickAddTask(QuickAddRequest quickAddRequest) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(taskService.quickAdd(quickAddRequest.getTemplateId(), quickAddRequest.getTitle()));
  }
}
