package app.todo.template;

import app.todo.api.TaskTemplatesApi;
import app.todo.api.model.TaskTemplate;
import app.todo.api.model.TaskTemplateInput;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class TaskTemplateController implements TaskTemplatesApi {

  private final TaskTemplateService taskTemplateService;

  public TaskTemplateController(TaskTemplateService taskTemplateService) {
    this.taskTemplateService = taskTemplateService;
  }

  @Override
  public ResponseEntity<List<TaskTemplate>> listTaskTemplates() {
    return ResponseEntity.ok(taskTemplateService.list());
  }

  @Override
  public ResponseEntity<TaskTemplate> createTaskTemplate(TaskTemplateInput taskTemplateInput) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(taskTemplateService.create(taskTemplateInput));
  }

  @Override
  public ResponseEntity<TaskTemplate> updateTaskTemplate(
      Long id, TaskTemplateInput taskTemplateInput) {
    return ResponseEntity.ok(taskTemplateService.update(id, taskTemplateInput));
  }

  @Override
  public ResponseEntity<Void> deleteTaskTemplate(Long id) {
    taskTemplateService.delete(id);
    return ResponseEntity.noContent().build();
  }
}
